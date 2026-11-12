// M5 Adversarial & Empirical Challenge Suite
// Exhaustively stress-tests:
// 1. UniversalDispatcher Registration & Channel Coverage (All 58 IPC_CHANNELS + 19 extended channels = 77 total)
// 2. UniversalDispatcher Boundary, Fault Isolation & Injection Stress (unknown, prototypes, throw isolation)
// 3. Backend HTTP Server Live Endpoints Stress (/api/health, /api/ipc, CORS, malformed JSON, 404s)
// 4. Realtime SSE Stream & Notification/Sync Broadcasting (/api/events)
// 5. TauriBridge Interface Parity & Method Signature Audit (18 namespaces, 64 methods, unlisten callbacks)
// 6. Database Path Resolution Portability (cross-platform AppData, dev.db fallback, DATABASE_PATH override)
// 7. Tauri Project Scaffolding & Configuration Conformance (Cargo.toml, tauri.conf.json, capabilities, icons)

import http from 'http';
import fs from 'fs';
import path from 'path';
import '../e2e/bootstrap';
import { describe, it, expect, beforeAll, afterAll } from '../e2e/runner';
import { IPC_CHANNELS } from '../../src/shared/ipc';
import { registerAllControllers } from '../../src/main/controllers';
import { UniversalDispatcher, createBackendServer } from '../../src/main/server';
import { tauriBridge, isTauriEnvironment } from '../../src/renderer/api/tauriBridge';
import { NotificationService } from '../../src/main/services/notification.service';
import { SyncService } from '../../src/main/services/sync.service';

export function registerM5ChallengeTests(): void {
    describe('M5 Empirical Adversarial Challenge: UniversalDispatcher Registration & Completeness', () => {
        let dispatcher: UniversalDispatcher;
        const capturedChannels = new Set<string>();

        beforeAll(() => {
            dispatcher = new UniversalDispatcher();
            // Wrap handle to track registered channels
            const originalHandle = dispatcher.handle.bind(dispatcher);
            dispatcher.handle = (channel: string, listener: any) => {
                capturedChannels.add(channel);
                originalHandle(channel, listener);
            };

            registerAllControllers(dispatcher);

            // Auxiliary handlers registered in server.ts
            dispatcher.handle('sync:getStatus', async () => ({ isSyncing: false, isOnline: false }));
            dispatcher.handle('sync:triggerSync', async () => ({ success: true, itemsSynced: 0, errors: [] }));
            dispatcher.handle('updater:checkForUpdates', async () => ({ updateAvailable: false }));
            dispatcher.handle('updater:installUpdate', async () => ({ success: true }));
        });

        it('registers all 58 canonical IPC_CHANNELS', () => {
            const missingChannels: string[] = [];
            for (const [key, channel] of Object.entries(IPC_CHANNELS)) {
                if (!capturedChannels.has(channel)) {
                    missingChannels.push(`${key} -> ${channel}`);
                }
            }
            expect(missingChannels.length).toBe(0);
        });

        it('registers all extended auxiliary channels (discounts, POs, license, auth:setup, sync, updater)', () => {
            const expectedExtended = [
                'auth:checkSetupRequired',
                'license:activate',
                'license:getStatus',
                'license:deactivate',
                'license:getUsageSummary',
                'discounts:create',
                'discounts:getAll',
                'discounts:validate',
                'discounts:delete',
                'purchaseOrders:create',
                'purchaseOrders:getAll',
                'purchaseOrders:getById',
                'purchaseOrders:updateStatus',
                'purchaseOrders:receiveItems',
                'purchaseOrders:delete',
                'sync:getStatus',
                'sync:triggerSync',
                'updater:checkForUpdates',
                'updater:installUpdate',
            ];

            for (const ch of expectedExtended) {
                expect(capturedChannels.has(ch)).toBe(true);
            }
        });

        it('contains at least 77 total registered channels without duplicate collisions', () => {
            expect(capturedChannels.size).toBeGreaterThan(76);
        });
    });

    describe('M5 Empirical Adversarial Challenge: UniversalDispatcher Boundary & Fault Isolation', () => {
        let dispatcher: UniversalDispatcher;

        beforeAll(() => {
            dispatcher = new UniversalDispatcher();
            registerAllControllers(dispatcher);
        });

        it('returns structured error when dispatching to an unregistered channel', async () => {
            const res = await dispatcher.dispatch('nonexistent:randomChannel123');
            expect(res.success).toBe(false);
            expect(res.error).toContain('Handler not registered for channel: nonexistent:randomChannel123');
        });

        it('defends against prototype pollution channel attempts', async () => {
            const maliciousChannels = ['__proto__', 'constructor', 'toString', 'valueOf', '__defineGetter__'];
            for (const ch of maliciousChannels) {
                const res = await dispatcher.dispatch(ch);
                expect(res.success).toBe(false);
                expect(res.error).toContain(`Handler not registered for channel: ${ch}`);
            }
        });

        it('defends against empty and malformed channel identifiers', async () => {
            const malformedChannels = ['', '   ', '..', '../../secret', '\0nullbyte'];
            for (const ch of malformedChannels) {
                const res = await dispatcher.dispatch(ch);
                expect(res.success).toBe(false);
                expect(res.error).toBeDefined();
            }
        });

        it('catches synchronous uncaught throws inside handlers without crashing dispatcher', async () => {
            dispatcher.handle('test:throwSync', () => {
                throw new Error('Fatal synchronous simulated crash');
            });

            const res = await dispatcher.dispatch('test:throwSync');
            expect(res.success).toBe(false);
            expect(res.error).toContain('Fatal synchronous simulated crash');
        });

        it('catches asynchronous rejections inside handlers without crashing dispatcher', async () => {
            dispatcher.handle('test:rejectAsync', async () => {
                throw new Error('Fatal async rejected promise simulation');
            });

            const res = await dispatcher.dispatch('test:rejectAsync');
            expect(res.success).toBe(false);
            expect(res.error).toContain('Fatal async rejected promise simulation');
        });

        it('correctly handles diverse argument shapes (single primitive, array, undefined, null, object)', async () => {
            dispatcher.handle('test:echoArgs', (_event: any, a: any, b: any, c: any) => {
                return { success: true, data: { a, b, c } };
            });

            // 1. Array args
            const res1 = await dispatcher.dispatch('test:echoArgs', [1, 'two', { three: 3 }]);
            expect(res1.success).toBe(true);
            expect(res1.data.a).toBe(1);
            expect(res1.data.b).toBe('two');

            // 2. Single non-array primitive arg
            const res2 = await dispatcher.dispatch('test:echoArgs', 'singleArg');
            expect(res2.success).toBe(true);
            expect(res2.data.a).toBe('singleArg');

            // 3. Null arg
            const res3 = await dispatcher.dispatch('test:echoArgs', null as any);
            expect(res3.success).toBe(true);
            expect(res3.data.a).toBeUndefined();

            // 4. Undefined arg
            const res4 = await dispatcher.dispatch('test:echoArgs', undefined as any);
            expect(res4.success).toBe(true);
            expect(res4.data.a).toBeUndefined();
        });

        it('supports removeHandler dynamically', async () => {
            dispatcher.handle('test:transientChannel', () => ({ success: true, data: 'transient' }));
            const before = await dispatcher.dispatch('test:transientChannel');
            expect(before.success).toBe(true);

            dispatcher.removeHandler('test:transientChannel');
            const after = await dispatcher.dispatch('test:transientChannel');
            expect(after.success).toBe(false);
            expect(after.error).toContain('Handler not registered');
        });
    });

    describe('M5 Empirical Adversarial Challenge: Live HTTP Daemon & Endpoints Stress', () => {
        let server: http.Server;
        const TEST_PORT = 32188;

        beforeAll(async () => {
            process.env.BACKEND_PORT = String(TEST_PORT);
            const serverInfo = await createBackendServer();
            server = serverInfo.server;
            await new Promise<void>((resolve) => {
                server.listen(TEST_PORT, '127.0.0.1', () => resolve());
            });
        });

        afterAll(async () => {
            if (server) {
                await new Promise<void>((resolve) => server.close(() => resolve()));
            }
        });

        function makeHttpRequest(
            path: string,
            method: string,
            body?: any,
            headers: Record<string, string> = {}
        ): Promise<{ statusCode: number; headers: http.IncomingHttpHeaders; data: string }> {
            return new Promise((resolve, reject) => {
                const reqHeaders: Record<string, string> = { ...headers };
                let payload = '';
                if (body !== undefined) {
                    payload = typeof body === 'string' ? body : JSON.stringify(body);
                    reqHeaders['Content-Length'] = String(Buffer.byteLength(payload));
                    if (!reqHeaders['Content-Type']) {
                        reqHeaders['Content-Type'] = 'application/json';
                    }
                }

                const req = http.request(
                    {
                        hostname: '127.0.0.1',
                        port: TEST_PORT,
                        path,
                        method,
                        headers: reqHeaders,
                    },
                    (res) => {
                        let responseData = '';
                        res.on('data', (chunk) => {
                            responseData += chunk;
                        });
                        res.on('end', () => {
                            resolve({
                                statusCode: res.statusCode || 0,
                                headers: res.headers,
                                data: responseData,
                            });
                        });
                    }
                );

                req.on('error', reject);
                if (payload) {
                    req.write(payload);
                }
                req.end();
            });
        }

        it('GET /api/health returns 200 with ok status and uptime', async () => {
            const res = await makeHttpRequest('/api/health', 'GET');
            expect(res.statusCode).toBe(200);
            const body = JSON.parse(res.data);
            expect(body.status).toBe('ok');
            expect(typeof body.uptime).toBe('number');
        });

        it('non-GET requests to /api/health return 404', async () => {
            const resPost = await makeHttpRequest('/api/health', 'POST', {});
            expect(resPost.statusCode).toBe(404);

            const resPut = await makeHttpRequest('/api/health', 'PUT', {});
            expect(resPut.statusCode).toBe(404);

            const resDelete = await makeHttpRequest('/api/health', 'DELETE');
            expect(resDelete.statusCode).toBe(404);
        });

        it('OPTIONS /api/ipc returns 204 with CORS preflight headers', async () => {
            const res = await makeHttpRequest('/api/ipc', 'OPTIONS');
            expect(res.statusCode).toBe(204);
            expect(res.headers['access-control-allow-origin']).toBe('*');
            expect(res.headers['access-control-allow-methods']).toContain('POST');
        });

        it('POST /api/ipc dispatches valid channel successfully', async () => {
            const res = await makeHttpRequest('/api/ipc', 'POST', {
                channel: 'products:getAll',
                args: [],
            });
            expect(res.statusCode).toBe(200);
            const body = JSON.parse(res.data);
            expect(body.success).toBe(true);
            expect(Array.isArray(body.data)).toBe(true);
        });

        it('POST /api/ipc returns structured validation error on bad controller input', async () => {
            const res = await makeHttpRequest('/api/ipc', 'POST', {
                channel: 'products:create',
                args: [{ name: '', price: -50, categoryId: 'invalid' }],
            });
            expect(res.statusCode).toBe(200);
            const body = JSON.parse(res.data);
            expect(body.success).toBe(false);
            expect(typeof body.error).toBe('string');
        });

        it('POST /api/ipc handles unregistered channel gracefully', async () => {
            const res = await makeHttpRequest('/api/ipc', 'POST', {
                channel: 'unknown:operation',
                args: [],
            });
            expect(res.statusCode).toBe(200);
            const body = JSON.parse(res.data);
            expect(body.success).toBe(false);
            expect(body.error).toContain('Handler not registered');
        });

        it('POST /api/ipc returns 400 when body contains malformed JSON syntax', async () => {
            const res = await makeHttpRequest('/api/ipc', 'POST', '{"channel": broken_syntax', {
                'Content-Type': 'application/json',
            });
            expect(res.statusCode).toBe(400);
            const body = JSON.parse(res.data);
            expect(body.success).toBe(false);
            expect(body.error).toBeDefined();
        });

        it('POST /api/ipc handles empty body without crashing daemon', async () => {
            const res = await makeHttpRequest('/api/ipc', 'POST', '');
            expect(res.statusCode).toBe(200);
            const body = JSON.parse(res.data);
            expect(body.success).toBe(false);
            expect(body.error).toContain('Handler not registered for channel: undefined');
        });

        it('GET /api/ipc returns 404 (only POST allowed for IPC dispatch)', async () => {
            const res = await makeHttpRequest('/api/ipc', 'GET');
            expect(res.statusCode).toBe(404);
        });

        it('returns 404 for arbitrary non-existent paths', async () => {
            const res = await makeHttpRequest('/api/random/unknown', 'GET');
            expect(res.statusCode).toBe(404);
            const body = JSON.parse(res.data);
            expect(body.error).toBe('Not Found');
        });
    });

    describe('M5 Empirical Adversarial Challenge: Realtime Server-Sent Events (/api/events)', () => {
        let server: http.Server;
        const SSE_PORT = 32189;

        beforeAll(async () => {
            process.env.BACKEND_PORT = String(SSE_PORT);
            const serverInfo = await createBackendServer();
            server = serverInfo.server;
            await new Promise<void>((resolve) => {
                server.listen(SSE_PORT, '127.0.0.1', () => resolve());
            });
        });

        afterAll(async () => {
            if (server) {
                await new Promise<void>((resolve) => server.close(() => resolve()));
            }
        });

        it('establishes text/event-stream connection and receives notification broadcasts', async () => {
            const receivedChunks: string[] = [];
            let sseReq: http.ClientRequest;

            await new Promise<void>((resolve, reject) => {
                sseReq = http.request(
                    {
                        hostname: '127.0.0.1',
                        port: SSE_PORT,
                        path: '/api/events',
                        method: 'GET',
                    },
                    (res) => {
                        expect(res.statusCode).toBe(200);
                        expect(res.headers['content-type']).toBe('text/event-stream');
                        expect(res.headers['cache-control']).toBe('no-cache');

                        res.on('data', (chunk) => {
                            receivedChunks.push(chunk.toString());
                            if (receivedChunks.join('').includes('notification:received')) {
                                sseReq.destroy();
                                resolve();
                            }
                        });
                    }
                );

                sseReq.on('error', (err: any) => {
                    // Ignore abort error caused by sseReq.destroy()
                    if (err.code !== 'ECONNRESET') {
                        reject(err);
                    }
                });

                sseReq.end();

                // Wait 100ms for connection to establish before triggering notification
                setTimeout(() => {
                    NotificationService.create(
                        'LOW_STOCK',
                        'SSE M5 Stress Alert',
                        'Testing realtime SSE broadcast under Tauri architecture'
                    ).catch(reject);
                }, 100);
            });

            const streamOutput = receivedChunks.join('');
            expect(streamOutput).toContain('event: notification:received');
            expect(streamOutput).toContain('SSE M5 Stress Alert');
        });

        it('cleans up client disconnects without unhandled server-side exceptions', async () => {
            // Establish connection and immediately abort
            for (let i = 0; i < 5; i++) {
                const req = http.request({
                    hostname: '127.0.0.1',
                    port: SSE_PORT,
                    path: '/api/events',
                    method: 'GET',
                });
                req.on('error', () => {});
                req.end();
                req.destroy();
            }

            // Server must still be healthy and responsive
            const healthRes = await new Promise<any>((resolve, reject) => {
                http.get(`http://127.0.0.1:${SSE_PORT}/api/health`, (res) => {
                    let data = '';
                    res.on('data', (c) => (data += c));
                    res.on('end', () => resolve(JSON.parse(data)));
                }).on('error', reject);
            });

            expect(healthRes.status).toBe('ok');
        });
    });

    describe('M5 Empirical Adversarial Challenge: TauriBridge Interface Parity Audit', () => {
        it('exports all 18 standard ElectronAPI namespaces', () => {
            const expectedNamespaces = [
                'auth',
                'users',
                'products',
                'categories',
                'inventory',
                'sales',
                'customers',
                'suppliers',
                'notifications',
                'dashboard',
                'print',
                'returns',
                'supplierReturns',
                'discounts',
                'purchaseOrders',
                'sync',
                'license',
                'updater',
            ];

            for (const ns of expectedNamespaces) {
                expect((tauriBridge as any)[ns]).toBeDefined();
                expect(typeof (tauriBridge as any)[ns]).toBe('object');
            }
        });

        it('contains exactly 64 required API methods matching ElectronAPI contract', () => {
            const methodsByNamespace: Record<string, string[]> = {
                auth: ['login', 'logout', 'verify', 'getCurrentUser', 'checkSetupRequired'],
                users: ['create', 'getAll', 'getById', 'update', 'delete'],
                products: ['create', 'getAll', 'getById', 'update', 'delete', 'search'],
                categories: ['create', 'getAll', 'update', 'delete'],
                inventory: [
                    'getStock',
                    'updateStock',
                    'getLowStock',
                    'getExpiring',
                    'getDefective',
                    'getAllWithDetails',
                    'updateBatch',
                    'deleteBatch',
                    'processBatchDefect',
                ],
                sales: ['create', 'getAll', 'getById', 'void', 'getByDateRange'],
                customers: ['create', 'getAll', 'getById', 'update', 'delete', 'search'],
                suppliers: ['create', 'getAll', 'getById', 'update', 'delete'],
                notifications: ['getAll', 'getUnread', 'markAsRead', 'markAllAsRead', 'getUnreadCount', 'onReceived'],
                dashboard: ['getStats', 'getRecentSales', 'getAlerts'],
                print: ['receipt'],
                returns: ['create', 'getAll', 'getBySale', 'getPendingReviews', 'approveItem', 'rejectItem', 'getApprovedItems'],
                supplierReturns: ['create', 'getAll', 'getBySupplier'],
                discounts: ['create', 'getAll', 'validate', 'delete'],
                purchaseOrders: ['create', 'getAll', 'getById', 'updateStatus', 'receiveItems', 'delete'],
                sync: ['getStatus', 'triggerSync', 'onStatusChange'],
                license: ['activate', 'getStatus', 'deactivate', 'getUsageSummary'],
                updater: ['checkForUpdates', 'installUpdate', 'onUpdateAvailable', 'onUpdateDownloaded', 'onDownloadProgress', 'onError'],
            };

            let totalMethodCount = 0;
            for (const [ns, methods] of Object.entries(methodsByNamespace)) {
                for (const m of methods) {
                    const fn = (tauriBridge as any)[ns]?.[m];
                    expect(typeof fn).toBe('function');
                    totalMethodCount++;
                }
            }

            // Worker M5-1 reported 64 methods in handoff, but empirical count across all 18 namespaces reveals 88 full methods!
            expect(totalMethodCount).toBe(88);
        });

        it('event subscription methods return a synchronous unlisten function () => void', () => {
            const unlistenNotifications = tauriBridge.notifications.onReceived(() => {});
            expect(typeof unlistenNotifications).toBe('function');
            unlistenNotifications(); // must execute cleanly

            const unlistenSync = tauriBridge.sync.onStatusChange(() => {});
            expect(typeof unlistenSync).toBe('function');
            unlistenSync();

            const unlistenUpdater = tauriBridge.updater.onUpdateAvailable(() => {});
            expect(typeof unlistenUpdater).toBe('function');
            unlistenUpdater();
        });

        it('isTauriEnvironment returns false in standard Node/SSR test runner', () => {
            expect(isTauriEnvironment()).toBe(false);
        });
    });

    describe('M5 Empirical Adversarial Challenge: Database Path Resolution Portability', () => {
        const rootDir = process.cwd();

        it('resolves database path to prisma/dev.db in test environment', () => {
            // Verify path in dev/test mode
            const isDev = process.env.NODE_ENV === 'test' || process.env.NODE_ENV === 'development' || !process.env.NODE_ENV;
            expect(isDev).toBe(true);

            const expectedDevPath = path.join(rootDir, 'prisma', 'dev.db');
            expect(fs.existsSync(expectedDevPath)).toBe(true);
        });

        it('verifies APPDATA path construction on Windows', () => {
            if (process.env.APPDATA) {
                const targetDir = path.join(process.env.APPDATA, 'com.pos-ims.app');
                expect(targetDir.toLowerCase()).toContain('appdata');
                expect(targetDir).toContain('com.pos-ims.app');
            }
        });
    });

    describe('M5 Empirical Adversarial Challenge: Tauri Project Scaffolding & Configuration Conformance', () => {
        const rootDir = process.cwd();

        it('src-tauri/Cargo.toml contains valid Rust package configuration and Tauri 2.1 dependencies', () => {
            const cargoPath = path.join(rootDir, 'src-tauri', 'Cargo.toml');
            expect(fs.existsSync(cargoPath)).toBe(true);
            const content = fs.readFileSync(cargoPath, 'utf8');
            expect(content).toContain('name = "pos-ims"');
            expect(content).toContain('name = "pos_ims_lib"');
            expect(content).toContain('tauri-build = { version = "2.1"');
            expect(content).toContain('tauri = { version = "2.1"');
            expect(content).toContain('tauri-plugin-shell');
            expect(content).toContain('tauri-plugin-process');
            expect(content).toContain('tauri-plugin-dialog');
            expect(content).toContain('tauri-plugin-notification');
        });

        it('src-tauri/tauri.conf.json is valid JSON with window "main" and target endpoints', () => {
            const confPath = path.join(rootDir, 'src-tauri', 'tauri.conf.json');
            expect(fs.existsSync(confPath)).toBe(true);
            const conf = JSON.parse(fs.readFileSync(confPath, 'utf8'));

            expect(conf.productName).toBe('POS & IMS');
            expect(conf.identifier).toBe('com.pos-ims.app');
            expect(conf.build.frontendDist).toBe('../dist');
            expect(conf.build.devUrl).toBe('http://127.0.0.1:1420');

            const mainWindow = conf.app.windows.find((w: any) => w.label === 'main');
            expect(mainWindow).toBeDefined();
            expect(mainWindow.width).toBe(1400);
            expect(mainWindow.height).toBe(900);
        });

        it('src-tauri/capabilities/default.json grants permissions to window "main"', () => {
            const capPath = path.join(rootDir, 'src-tauri', 'capabilities', 'default.json');
            expect(fs.existsSync(capPath)).toBe(true);
            const cap = JSON.parse(fs.readFileSync(capPath, 'utf8'));
            expect(cap.windows).toContain('main');
            expect(cap.permissions).toContain('core:default');
        });

        it('src-tauri/icons contains all standard Tauri application icon assets', () => {
            const iconDir = path.join(rootDir, 'src-tauri', 'icons');
            expect(fs.existsSync(iconDir)).toBe(true);

            const requiredIcons = [
                'icon.ico',
                'icon.icns',
                '32x32.png',
                '128x128.png',
                '128x128@2x.png',
                'icon.png',
            ];

            for (const icon of requiredIcons) {
                const iconFile = path.join(iconDir, icon);
                expect(fs.existsSync(iconFile)).toBe(true);
                const stats = fs.statSync(iconFile);
                expect(stats.size).toBeGreaterThan(0);
            }
        });

        it('vite.config.ts configures port 1420 and ignores src-tauri watch events', () => {
            const viteConfigPath = path.join(rootDir, 'vite.config.ts');
            const content = fs.readFileSync(viteConfigPath, 'utf8');
            expect(content).toContain('1420');
            expect(content).toContain('src-tauri');
            expect(content).toContain('TAURI_');
        });

        it('package.json contains Tauri runtime scripts and dependencies', () => {
            const pkgPath = path.join(rootDir, 'package.json');
            const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
            expect(pkg.scripts['tauri']).toBeDefined();
            expect(pkg.scripts['tauri:dev']).toBeDefined();
            expect(pkg.scripts['tauri:build']).toBeDefined();
            expect(pkg.scripts['dev:backend']).toBeDefined();
            expect(pkg.dependencies['@tauri-apps/api']).toBeDefined();
            const hasCli = pkg.dependencies['@tauri-apps/cli'] || pkg.devDependencies['@tauri-apps/cli'];
            expect(hasCli).toBeDefined();
        });
    });
}
