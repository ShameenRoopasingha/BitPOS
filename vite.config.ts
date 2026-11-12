import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'

// Host for remote debugging / mobile if needed
const host = process.env.TAURI_DEV_HOST

// https://vitejs.dev/config/
export default defineConfig({
    plugins: [react()],
    base: './',

    resolve: {
        alias: {
            '@': path.resolve(__dirname, './src'),
            '@shared': path.resolve(__dirname, './src/shared'),
            '@renderer': path.resolve(__dirname, './src/renderer'),
            '@main': path.resolve(__dirname, './src/main')
        }
    },

    // Vite options tailored for Tauri development:
    // 1. Prevent Vite from clearing terminal screen, preserving Rust compiler error messages
    clearScreen: false,

    // 2. Tauri expects a fixed dev server port; fail immediately if port is unavailable
    server: {
        port: 5173,
        strictPort: true,
        host: host || '127.0.0.1',
        hmr: host
            ? {
                protocol: 'ws',
                host,
                port: 5174,
            }
            : undefined,
        watch: {
            // 3. Prevent Vite from watching Rust build artifacts in src-tauri
            ignored: ['**/src-tauri/**']
        }
    },

    // 4. Expose Tauri environment variables (TAURI_*) to the frontend code
    envPrefix: [
        'VITE_',
        'TAURI_ENV_*',
        'TAURI_PLATFORM',
        'TAURI_ARCH',
        'TAURI_FAMILY',
        'TAURI_PLATFORM_VERSION',
        'TAURI_PLATFORM_TYPE',
        'TAURI_DEBUG'
    ],

    build: {
        outDir: 'dist',
        // Tauri desktop targets evergreen WebView2 / modern browser engines
        target: process.env.TAURI_ENV_PLATFORM === 'windows' ? 'chrome105' : 'safari13',
        // Don't minify in debug builds
        minify: !process.env.TAURI_ENV_DEBUG ? 'esbuild' : false,
        // Produce sourcemaps in debug builds
        sourcemap: !!process.env.TAURI_ENV_DEBUG,
        rollupOptions: {
            input: {
                main: path.resolve(__dirname, 'index.html')
            }
        }
    }
})
