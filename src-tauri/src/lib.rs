use tauri::RunEvent;
use serde::{Deserialize, Serialize};

#[derive(Debug, Serialize, Deserialize)]
pub struct IpcRequest {
    pub channel: String,
    pub args: serde_json::Value,
}

#[tauri::command]
async fn dispatch_ipc(channel: String, args: serde_json::Value) -> Result<serde_json::Value, String> {
    let client = reqwest::Client::new();
    let res = client
        .post("http://127.0.0.1:32100/api/ipc")
        .json(&serde_json::json!({
            "channel": channel,
            "args": args
        }))
        .send()
        .await
        .map_err(|e| format!("Failed to dispatch to backend service: {}", e))?;

    let json: serde_json::Value = res
        .json()
        .await
        .map_err(|e| format!("Failed to parse response: {}", e))?;

    Ok(json)
}

#[tauri::command]
fn get_app_version() -> String {
    env!("CARGO_PKG_VERSION").to_string()
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_notification::init())
        .invoke_handler(tauri::generate_handler![
            dispatch_ipc,
            get_app_version
        ])
        .build(tauri::generate_context!())
        .expect("error while building tauri application");

    app.run(|_app_handle, event| {
        match event {
            RunEvent::Exit => {
                // Ensure backend child process termination if managed by Tauri
            }
            _ => {}
        }
    });
}
