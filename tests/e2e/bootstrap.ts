// E2E Test Preload & Environment Bootstrap
// Must execute BEFORE any Electron-dependent modules are imported.

const Module = require('module');

try {
    const electronPath = require.resolve('electron');
    require.cache[electronPath] = {
        id: electronPath,
        filename: electronPath,
        loaded: true,
        exports: {
            app: {
                isPackaged: false,
                getPath: () => process.cwd(),
                getAppPath: () => process.cwd(),
            },
            ipcMain: {
                handle: () => {},
                on: () => {},
                removeHandler: () => {},
            },
        },
    } as any;
} catch (e) {
    // ignore
}
