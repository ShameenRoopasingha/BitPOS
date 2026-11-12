import http from 'http'
import dotenv from 'dotenv'
import path from 'path'

// Load environment variables from repository root .env
dotenv.config({ path: path.join(__dirname, '..', '..', '.env') })

import { initializeDatabase } from './database'
import { registerAllControllers, IpcHandlerRegistrar } from './controllers'
import { SyncService } from './services/sync.service'
import { NotificationService } from './services/notification.service'
import { InventoryService } from './services/inventory.service'
import { LicenseService } from './services/license.service'

const PORT = process.env.BACKEND_PORT ? parseInt(process.env.BACKEND_PORT, 10) : 32100

// Universal Controller Dispatcher Interface
export class UniversalDispatcher implements IpcHandlerRegistrar {
    private handlers = new Map<string, (...args: any[]) => Promise<any> | any>()

    handle(channel: string, listener: (...args: any[]) => Promise<any> | any): void {
        this.handlers.set(channel, listener)
    }

    on(channel: string, listener: (...args: any[]) => void): void {
        this.handlers.set(channel, listener)
    }

    removeHandler(channel: string): void {
        this.handlers.delete(channel)
    }

    async dispatch(channel: string, args: any[] = []): Promise<any> {
        const handler = this.handlers.get(channel)
        if (!handler) {
            console.warn(`[Backend] No handler registered for channel: ${channel}`)
            return { success: false, error: `Handler not registered for channel: ${channel}` }
        }
        try {
            const argsArray = Array.isArray(args) ? args : (args !== undefined && args !== null ? [args] : [])
            return await handler(null, ...argsArray)
        } catch (err: any) {
            console.error(`[Backend] Error executing channel '${channel}':`, err)
            return { success: false, error: err?.message || 'Internal server error' }
        }
    }
}

export async function createBackendServer(): Promise<{ server: http.Server; dispatcher: UniversalDispatcher; port: number }> {
    console.log('[Backend] Initializing database...')
    await initializeDatabase()

    const dispatcher = new UniversalDispatcher()
    registerAllControllers(dispatcher)

    // Auxiliary handlers (previously in electron/main.ts)
    const syncService = SyncService.getInstance()
    dispatcher.handle('sync:getStatus', async () => {
        return syncService.getStatus()
    })
    dispatcher.handle('sync:triggerSync', async () => {
        return syncService.triggerSync()
    })
    dispatcher.handle('updater:checkForUpdates', async () => {
        return { updateAvailable: false }
    })
    dispatcher.handle('updater:installUpdate', async () => {
        return { success: true }
    })

    // Realtime SSE event subscribers
    const sseClients = new Set<http.ServerResponse>()

    function broadcastEvent(type: string, data: any) {
        const payload = `event: ${type}\ndata: ${JSON.stringify(data)}\n\n`
        for (const client of sseClients) {
            try {
                client.write(payload)
            } catch (err) {
                sseClients.delete(client)
            }
        }
    }

    NotificationService.setNotificationSender((notification) => {
        broadcastEvent('notification:received', notification)
    })

    SyncService.setStatusNotifier((status) => {
        broadcastEvent('sync:statusChange', status)
    })

    // Initialize background sync & checks
    await syncService.initialize()

    InventoryService.checkExpiringItems()
    NotificationService.cleanupOrphanedNotifications()

    const checkLicenseExpiry = async () => {
        try {
            const status = await LicenseService.getInstance().getCurrentStatus()
            if (status.expiresAt) {
                const expires = new Date(status.expiresAt)
                const now = new Date()
                const daysLeft = Math.ceil((expires.getTime() - now.getTime()) / (1000 * 60 * 60 * 24))
                if (daysLeft <= 7) {
                    NotificationService.createSubscriptionExpiryAlert(daysLeft)
                }
            }
        } catch (err) {
            console.error('[Backend] License check error:', err)
        }
    }
    await checkLicenseExpiry()

    setInterval(() => {
        InventoryService.checkExpiringItems()
        checkLicenseExpiry()
    }, 1000 * 60 * 60)

    const server = http.createServer(async (req, res) => {
        res.setHeader('Access-Control-Allow-Origin', '*')
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization')

        if (req.method === 'OPTIONS') {
            res.writeHead(204)
            res.end()
            return
        }

        if (req.url === '/api/ipc' && req.method === 'POST') {
            let body = ''
            req.on('data', chunk => {
                body += chunk
            })
            req.on('end', async () => {
                try {
                    const parsed = JSON.parse(body || '{}')
                    const result = await dispatcher.dispatch(parsed.channel, parsed.args)
                    res.writeHead(200, { 'Content-Type': 'application/json' })
                    res.end(JSON.stringify(result))
                } catch (e: any) {
                    res.writeHead(400, { 'Content-Type': 'application/json' })
                    res.end(JSON.stringify({ success: false, error: e.message }))
                }
            })
            return
        }

        if (req.url === '/api/events' && req.method === 'GET') {
            res.writeHead(200, {
                'Content-Type': 'text/event-stream',
                'Cache-Control': 'no-cache',
                'Connection': 'keep-alive',
            })
            sseClients.add(res)
            req.on('close', () => {
                sseClients.delete(res)
            })
            return
        }

        if (req.url === '/api/health' && req.method === 'GET') {
            res.writeHead(200, { 'Content-Type': 'application/json' })
            res.end(JSON.stringify({ status: 'ok', uptime: process.uptime() }))
            return
        }

        res.writeHead(404, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ error: 'Not Found' }))
    })

    return { server, dispatcher, port: PORT }
}

// Start daemon if executed directly
if (require.main === module) {
    createBackendServer()
        .then(({ server, port }) => {
            server.listen(port, '127.0.0.1', () => {
                console.log(`[Backend] POS daemon listening on http://127.0.0.1:${port}`)
            })
        })
        .catch(err => {
            console.error('[Backend] Fatal startup failure:', err)
            process.exit(1)
        })
}
