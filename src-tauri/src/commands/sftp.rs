use tauri::State;

use crate::core::hosts::model::Host;
use crate::core::sftp::session::{self, SftpEntry};
use crate::state::AppState;

fn host_by_id(state: &State<'_, AppState>, host_id: &str) -> Result<Host, String> {
    let store = state.hosts.lock().map_err(|_| "Host store is busy.".to_string())?;
    store.get(host_id)
}

#[tauri::command]
pub fn sftp_connect(state: State<'_, AppState>, host_id: String) -> Result<String, String> {
    let host = host_by_id(&state, &host_id)?;
    let config_dir = state.config_dir.clone();
    let sess = session::connect(&host, &config_dir)?;
    let id = session::new_id();
    let mut map = state.sftp.lock().map_err(|_| "SFTP store is busy.".to_string())?;
    map.insert(id.clone(), sess);
    Ok(id)
}

#[tauri::command]
pub fn sftp_list(
    state: State<'_, AppState>,
    session_id: String,
    path: String,
) -> Result<Vec<SftpEntry>, String> {
    let map = state.sftp.lock().map_err(|_| "SFTP store is busy.".to_string())?;
    let sess = map.get(&session_id).ok_or_else(|| "SFTP session not found.".to_string())?;
    session::list(&sess.sftp, &path)
}

#[tauri::command]
pub fn sftp_mkdir(
    state: State<'_, AppState>,
    session_id: String,
    path: String,
) -> Result<(), String> {
    let map = state.sftp.lock().map_err(|_| "SFTP store is busy.".to_string())?;
    let sess = map.get(&session_id).ok_or_else(|| "SFTP session not found.".to_string())?;
    session::mkdir(&sess.sftp, &path)
}

#[tauri::command]
pub fn sftp_delete(
    state: State<'_, AppState>,
    session_id: String,
    path: String,
    is_dir: bool,
) -> Result<(), String> {
    let map = state.sftp.lock().map_err(|_| "SFTP store is busy.".to_string())?;
    let sess = map.get(&session_id).ok_or_else(|| "SFTP session not found.".to_string())?;
    session::delete(&sess.sftp, &path, is_dir)
}

#[tauri::command]
pub fn sftp_rename(
    state: State<'_, AppState>,
    session_id: String,
    from: String,
    to: String,
) -> Result<(), String> {
    let map = state.sftp.lock().map_err(|_| "SFTP store is busy.".to_string())?;
    let sess = map.get(&session_id).ok_or_else(|| "SFTP session not found.".to_string())?;
    session::rename(&sess.sftp, &from, &to)
}

#[tauri::command]
pub fn sftp_download(
    state: State<'_, AppState>,
    session_id: String,
    remote: String,
    local: String,
) -> Result<u64, String> {
    let map = state.sftp.lock().map_err(|_| "SFTP store is busy.".to_string())?;
    let sess = map.get(&session_id).ok_or_else(|| "SFTP session not found.".to_string())?;
    session::download(&sess.sftp, &remote, &local)
}

#[tauri::command]
pub fn sftp_upload(
    state: State<'_, AppState>,
    session_id: String,
    local: String,
    remote: String,
) -> Result<u64, String> {
    let map = state.sftp.lock().map_err(|_| "SFTP store is busy.".to_string())?;
    let sess = map.get(&session_id).ok_or_else(|| "SFTP session not found.".to_string())?;
    session::upload(&sess.sftp, &local, &remote)
}

#[tauri::command]
pub fn sftp_disconnect(state: State<'_, AppState>, session_id: String) {
    let mut map = match state.sftp.lock() {
        Ok(m) => m,
        Err(_) => return,
    };
    map.remove(&session_id);
}

