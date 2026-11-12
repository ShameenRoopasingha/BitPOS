# Dispatch: Explorer M5-1 (Tauri Core & Rust Scaffold)

**Timestamp**: 2026-10-05T04:05:00Z
**Assignee**: `explorer_m5_1`
**Type**: `teamwork_preview_explorer`
**Working Directory**: `E:/Bitgard/pos/.agents/teamwork/explorer_m5_1/`
**Parent Conversation ID**: `f992ad38-b65e-4104-bf38-822676860d5e`

## Mandatory Directives
1. You MUST read `ORIGINAL_REQUEST.md` at `E:/Bitgard/pos/.agents/teamwork/ORIGINAL_REQUEST.md` before starting work.
2. Read `PROJECT.md` at `E:/Bitgard/pos/PROJECT.md`.

## Investigation Scope
Investigate the Tauri Core configuration and Rust application scaffold for Milestone M5:
1. Check system tooling: check availability of `rustc`, `cargo`, `tauri` via command inspection.
2. Check existing `src-tauri` directory if present, or existing Tauri configurations.
3. Design the Tauri structure: `src-tauri/Cargo.toml`, `src-tauri/tauri.conf.json`, `src-tauri/src/main.rs`.
4. Determine the desktop architecture: How the Tauri application executes on Windows (WebView2), window configuration, permissions, and command registration.
5. Provide a concrete blueprint for `src-tauri/` setup.

## Deliverable
Write your investigation report to `E:/Bitgard/pos/.agents/teamwork/explorer_m5_1/handoff.md`.
Notify parent orchestrator via `send_message`.
