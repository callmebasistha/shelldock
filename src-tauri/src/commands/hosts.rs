//! Host commands. Thin: check the lock, call the store, return plain data.

use tauri::State;

use crate::core::hosts::model::{Host, HostInput};
use crate::state::AppState;

pub(crate) fn lock<'a>(state: &'a State<'_, AppState>) -> Result<std::sync::MutexGuard<'a, crate::core::hosts::store::HostStore>, String> {
    state.hosts.lock().map_err(|_| "Host store is busy. Try again.".to_string())
}

#[tauri::command]
pub fn list_hosts(state: State<'_, AppState>) -> Result<Vec<Host>, String> {
    Ok(lock(&state)?.list())
}

#[tauri::command]
pub fn create_host(state: State<'_, AppState>, input: HostInput) -> Result<Host, String> {
    lock(&state)?.create(input)
}

#[tauri::command]
pub fn update_host(state: State<'_, AppState>, id: String, input: HostInput) -> Result<Host, String> {
    lock(&state)?.update(&id, input)
}

#[tauri::command]
pub fn duplicate_host(state: State<'_, AppState>, id: String) -> Result<Host, String> {
    lock(&state)?.duplicate(&id)
}

#[tauri::command]
pub fn delete_host(state: State<'_, AppState>, id: String) -> Result<(), String> {
    lock(&state)?.delete(&id)?;
    // The host is gone, so its keychain entry must go too. A failure here is
    // not worth an error: the host is already deleted.
    let _ = crate::core::secrets::keychain::delete_password(&id);
    Ok(())
}

#[tauri::command]
pub fn rename_group(
    state: State<'_, AppState>,
    from: String,
    to: String,
) -> Result<Vec<Host>, String> {
    lock(&state)?.rename_group(&from, &to)
}

#[tauri::command]
pub fn delete_group(state: State<'_, AppState>, name: String) -> Result<Vec<Host>, String> {
    lock(&state)?.delete_group(&name)
}
