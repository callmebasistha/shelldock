use std::process::{Command, Stdio};

use tauri::State;

use crate::commands::hosts::lock;
use crate::core::ssh::command;
use crate::state::AppState;

#[tauri::command]
pub fn start_tunnel(
    state: State<'_, AppState>,
    host_id: String,
    spec: String,
) -> Result<String, String> {
    let host = lock(&state)?.get(&host_id)?;

    if host.auth == crate::core::hosts::model::AuthKind::Password {
        return Err("Password hosts are not supported for tunnels.".into());
    }
    if spec.trim().is_empty() {
        return Err("Tunnel spec is required.".into());
    }
    if spec.chars().any(|c| c.is_control()) {
        return Err("Tunnel spec has an invalid character.".into());
    }

    let known_hosts = state.config_dir.join("known_hosts");
    let known = if known_hosts.exists() { Some(known_hosts.as_path()) } else { None };
    let built = command::build(&host, known)?;

    let mut cmd = Command::new(&built.program);
    for arg in &built.args {
        cmd.arg(arg);
    }
    cmd.arg("-N");
    cmd.arg("-L");
    cmd.arg(spec.trim());
    cmd.stdin(Stdio::null());
    cmd.stdout(Stdio::null());
    cmd.stderr(Stdio::null());

    let child = cmd
        .spawn()
        .map_err(|e| format!("Cannot start the tunnel: {e}"))?;
    let id = uuid::Uuid::new_v4().to_string();
    state
        .tunnels
        .lock()
        .map_err(|_| "Tunnel list is not usable.".to_string())?
        .insert(id.clone(), child);
    Ok(id)
}

#[tauri::command]
pub fn stop_tunnel(state: State<'_, AppState>, tunnel_id: String) -> Result<(), String> {
    let mut map = state
        .tunnels
        .lock()
        .map_err(|_| "Tunnel list is not usable.".to_string())?;
    if let Some(mut child) = map.remove(&tunnel_id) {
        let _ = child.kill();
    }
    Ok(())
}