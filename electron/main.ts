import dotenv from 'dotenv'
import path from 'path'

// Load .env from project root
dotenv.config({ path: path.join(__dirname, '..', '.env') })

import { app, BrowserWindow, ipcMain, dialog } from 'electron'
import { registerAllControllers } from '../src/main/controllers'
import { initializeDatabase } from '../src/main/database'
import { SyncService } from '../src/main/services/sync.service'
import { autoUpdater } from 'electron-updater'

// Handle unexpected crashes globally to prevent zombie processes
process.on('uncaughtException', (error) => {
    console.error('Uncaught Exception:', error)
    if (app.isReady()) {
        dialog.showErrorBox('Application Error', `An unexpected error occurred:\n\n${error.message}\n\nThe application will now close.`)
        app.quit()
    } else {
        process.exit(1)
    }
})

process.on('unhandledRejection', (reason: any) => {
    console.error('Unhandled Rejection:', reason)
    if (app.isReady()) {
        dialog.showErrorBox('Application Error', `An unexpected error occurred:\n\n${reason?.message || reason}\n\nThe application will now close.`)
        app.quit()
    } else {
        process.exit(1)
    }
})

let mainWindow: BrowserWindow | null = null
let syncService: SyncService | null = null

const isDev = process.env.NODE_ENV === 'development' || !app.isPackaged

if (isDev) {
    process.env['ELECTRON_DISABLE_SECURITY_WARNINGS'] = 'true'
} else {
    // Security Hardening for Production
    // Prevent debugger attachment
    app.on('browser-window-created', (event, win) => {
        win.webContents.on('devtools-opened', () => {
            console.error('DevTools opened in production! Closing app for security.');
            win.webContents.closeDevTools();
            app.quit();
        });
    });

    // Disable hardware acceleration to prevent some injection vectors
    // app.disableHardwareAcceleration();
}

async function createWindow() {
    mainWindow = new BrowserWindow({
        width: 1400,
        height: 900,
        minWidth: 1200,
        minHeight: 700,
        webPreferences: {
            preload: path.join(__dirname, 'preload.js'),
            contextIsolation: true,
            nodeIntegration: false,
        },
        show: false,
        titleBarStyle: 'hiddenInset',
    })

    // Initialize database
    await initializeDatabase()

    // Register IPC handlers
    registerAllControllers(ipcMain)

    // Set up real-time notification bridge
    const { NotificationService } = await import('../src/main/services/notification.service')
    const { InventoryService } = await import('../src/main/services/inventory.service')

    NotificationService.setNotificationSender((notification) => {
        mainWindow?.webContents.send('notification:received', notification)
    })

    // Initialize Sync Service
    syncService = SyncService.getInstance()

    // Set up sync status notifier
    SyncService.setStatusNotifier((status) => {
        mainWindow?.webContents.send('sync:statusChange', status)
    })

    // Initialize sync service (will check online status and set up intervals)
    await syncService.initialize()

    // Register sync IPC handlers
    ipcMain.handle('sync:getStatus', async () => {
        return syncService?.getStatus()
    })

    ipcMain.handle('sync:triggerSync', async () => {
        return syncService?.triggerSync()
    })

    // Auto Updater Setup
    ipcMain.handle('updater:checkForUpdates', async () => {
        try {
            return await autoUpdater.checkForUpdatesAndNotify()
        } catch (err) {
            console.error('Manual update check failed:', err)
            return null
        }
    })

    ipcMain.handle('updater:installUpdate', () => {
        autoUpdater.quitAndInstall()
    })

    autoUpdater.on('update-available', (info) => {
        mainWindow?.webContents.send('updater:update-available', info)
    })

    autoUpdater.on('update-downloaded', (info) => {
        mainWindow?.webContents.send('updater:update-downloaded', info)
    })

    autoUpdater.on('download-progress', (progressObj) => {
        mainWindow?.webContents.send('updater:download-progress', progressObj)
    })

    autoUpdater.on('error', (err) => {
        mainWindow?.webContents.send('updater:error', err?.message || err)
    })

    // Initial checks
    InventoryService.checkExpiringItems()
    NotificationService.cleanupOrphanedNotifications()
    
    const checkLicenseExpiry = async () => {
        const { LicenseService } = await import('../src/main/services/license.service');
        const status = await LicenseService.getInstance().getCurrentStatus();
        if (status.expiresAt) {
            const expires = new Date(status.expiresAt);
            const now = new Date();
            const daysLeft = Math.ceil((expires.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
            if (daysLeft <= 7) {
                NotificationService.createSubscriptionExpiryAlert(daysLeft);
            }
        }
    }
    checkLicenseExpiry();

    // Hourly background checks
    setInterval(() => {
        InventoryService.checkExpiringItems()
        checkLicenseExpiry()
    }, 1000 * 60 * 60)

    if (isDev && process.env.VITE_DEV_SERVER_URL) {
        mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL)
        mainWindow.webContents.openDevTools()
    } else if (isDev) {
        mainWindow.loadURL('http://localhost:6173')
        mainWindow.webContents.openDevTools()
    } else {
        mainWindow.loadFile(path.join(__dirname, '../dist/index.html'))
    }

    mainWindow.once('ready-to-show', () => {
        mainWindow?.show()
        
        if (!isDev) {
            setTimeout(() => {
                autoUpdater.checkForUpdatesAndNotify().catch((err) => {
                    console.error('Failed to check for updates:', err.message)
                })
            }, 5000)
        }
    })

    mainWindow.on('closed', () => {
        mainWindow = null
    })
}

const additionalData = { myKey: 'myValue' }
const gotTheLock = app.requestSingleInstanceLock(additionalData)

if (!gotTheLock) {
    app.quit()
} else {
    app.on('second-instance', (event, commandLine, workingDirectory, additionalData) => {
        // Someone tried to run a second instance, we should focus our window.
        if (mainWindow) {
            if (mainWindow.isMinimized()) mainWindow.restore()
            mainWindow.focus()
        }
    })

    app.whenReady().then(createWindow).catch((error) => {
        console.error('Failed to create window:', error)
        dialog.showErrorBox('Startup Error', `Failed to start the application:\n\n${error.message}`)
        app.quit()
    })
}

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
        app.quit()
    }
})

app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
        createWindow()
    }
})

// Clean up sync service on quit
app.on('before-quit', () => {
    syncService?.destroy()
})

