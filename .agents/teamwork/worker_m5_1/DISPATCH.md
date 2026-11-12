# Dispatch: Worker M5-1 (Tauri Desktop Migration Implementation)

**Timestamp**: 2026-10-05T04:17:00Z
**Assignee**: `worker_m5_1`
**Type**: `teamwork_preview_worker`
**Working Directory**: `E:/Bitgard/pos/.agents/teamwork/worker_m5_1/`
**Parent Conversation ID**: `f992ad38-b65e-4104-bf38-822676860d5e`

## Mandatory Directives
1. You MUST read `ORIGINAL_REQUEST.md` at `E:/Bitgard/pos/.agents/teamwork/ORIGINAL_REQUEST.md` before starting work.
2. Read `PROJECT.md` at `E:/Bitgard/pos/PROJECT.md`.
3. Read the Explorer blueprints:
   - `E:/Bitgard/pos/.agents/teamwork/explorer_m5_1/handoff.md` (Tauri Core & Rust Scaffold)
   - `E:/Bitgard/pos/.agents/teamwork/explorer_m5_2/handoff.md` (Tauri IPC & API Bridge Parity)
   - `E:/Bitgard/pos/.agents/teamwork/explorer_m5_3/handoff.md` (Build Pipelines, Vite & Decommissioning)

## Mandatory Integrity Warning
DO NOT CHEAT. All implementations must be genuine. DO NOT hardcode test results, create dummy/facade implementations, or circumvent the intended task. A teamwork_preview_auditor will independently verify your work. Integrity violations WILL be detected and your work WILL be rejected.

## Exclusive Write Ownership
You own exclusive write access to:
- `src-tauri/` (all files: `Cargo.toml`, `build.rs`, `tauri.conf.json`, `capabilities/default.json`, `src/main.rs`, `src/lib.rs`, `icons/`)
- `src/main/server.ts`
- `src/main/database/index.ts`
- `src/main/controllers/index.ts`
- `src/renderer/api/tauriBridge.ts`
- `src/renderer/main.tsx`
- `vite.config.ts`
- `package.json`

## Implementation Tasks

### 1. Tauri Core & Rust Scaffold (`src-tauri/`)
- Create `src-tauri/Cargo.toml` with Tauri 2.1 dependencies as designed in `explorer_m5_1/handoff.md`.
- Create `src-tauri/build.rs` running `tauri_build::build()`.
- Create `src-tauri/tauri.conf.json` with window geometry 1400x900 (min 1200x700), `identifier: "com.pos-ims.app"`, `productName: "POS & IMS"`, `frontendDist: "../dist"`.
- Create `src-tauri/capabilities/default.json` with permissions.
- Create `src-tauri/src/main.rs` and `src-tauri/src/lib.rs` implementing `dispatch_ipc` command and Tauri app initialization.
- Provide application icons in `src-tauri/icons/` (copy from build resources or create standard placeholders).

### 2. Backend Daemon & Controller Decoupling
- Create `src/main/server.ts` exposing `http://127.0.0.1:32100/api/ipc` with `UniversalDispatcher` routing all registered controller handlers.
- Update `src/main/database/index.ts` so SQLite DB path is resolved portably (using env, AppData, or local `prisma/dev.db`) without requiring Electron's `app.getPath`.
- Update `src/main/controllers/index.ts` if needed to accept any registrar conforming to `{ handle: (channel: string, listener: Function) => void }`.

### 3. Frontend Drop-in Tauri API Bridge
- Create `src/renderer/api/tauriBridge.ts` implementing `ElectronAPI` for all 18 namespaces and 64 methods using HTTP POST to `http://127.0.0.1:32100/api/ipc` or Tauri `invoke('dispatch_ipc')`. Support Server-Sent Events / EventSource for `notifications.onReceived` and `sync.onStatusChange`.
- Update `src/renderer/main.tsx` to mount `window.electronAPI = tauriBridge` before rendering React app, so all 27 frontend components work seamlessly with zero changes needed in UI files.

### 4. Build Pipelines & Package Configuration
- Update `vite.config.ts` with Tauri configuration (`clearScreen: false`, `server: { port: 1420, strictPort: true, host: '127.0.0.1' }`, `build: { outDir: 'dist' }`). Keep `vite.config.web.ts` intact.
- Update `package.json` to add Tauri scripts (`tauri`, `tauri:dev`, `tauri:build`, `dev:backend`, `dev:all`) and `@tauri-apps/api`, `@tauri-apps/cli`.

## Verification Commands
After implementation, run:
1. `npx tsc --noEmit` (Must pass with 0 errors)
2. `npx tsc -b` (Must pass with 0 errors)
3. `npm run build:web` (Must build production Vite web bundle cleanly)
4. `cargo check --manifest-path src-tauri/Cargo.toml` (Must verify Rust code compiles cleanly)
5. `npx tsx tests/e2e/run-all.ts` (All 184 tests across 34 suites must pass)

## Deliverable
Write your completion report to `E:/Bitgard/pos/.agents/teamwork/worker_m5_1/handoff.md`.
Notify parent orchestrator via `send_message`.
