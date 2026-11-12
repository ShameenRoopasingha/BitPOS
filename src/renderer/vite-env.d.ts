/// <reference types="vite/client" />
/// <reference types="react" />
/// <reference types="react-dom" />

interface Window {
    electronAPI: import('../../shared/types/api').ElectronAPI
}
