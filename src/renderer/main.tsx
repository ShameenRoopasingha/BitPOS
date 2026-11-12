// Main Entry Point for Renderer Process
import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './index.css'

import { isTauriEnvironment, tauriBridge } from './api/tauriBridge'
import { mockApi } from './lib/mockApi'

// Inject API Bridge: Tauri desktop bridge -> Browser Mock API
if (isTauriEnvironment() || !window.electronAPI) {
    window.electronAPI = tauriBridge
    console.info('🚀 Tauri API bridge initialized.')
}

ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
        <App />
    </React.StrictMode>
)
