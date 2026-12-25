use tauri::State;

use crate::commands::hosts::lock;
use crate::core::ssh::fingerprint;
use crate::state::AppState;

#[tauri::command]
pub fn probe_host_key(
    state: State<'_, AppState>,
    host_id: String,
) -> Result<fingerprint::HostKeyProbe, String> {
    let host = lock(&state)?.get(&host_id)?;
    fingerprint::probe(&state.config_dir, &host)
}

#[tauri::command]
pub fn accept_host_key(state: State<'_, AppState>, host_id: String) -> Result<(), String> {
    let host = lock(&state)?.get(&host_id)?;
    fingerprint::accept(&state.config_dir, &host)
}

#[tauri::command]
pub fn clear_host_key(state: State<'_, AppState>, host_id: String) -> Result<(), String> {
    let host = lock(&state)?.get(&host_id)?;
    fingerprint::clear(&state.config_dir, &host)
}
