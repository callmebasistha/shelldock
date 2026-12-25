//! Terminal session commands. Thin: find the host, then call the pty layer.

use tauri::ipc::Channel;
use tauri::{AppHandle, State};

use crate::commands::hosts::lock;
use crate::core::ssh::pty::{self, SessionEvent, StartedSession};
use crate::state::AppState;

#[tauri::command]
pub fn start_session(
    app: AppHandle,
    state: State<'_, AppState>,
    host_id: String,
    cols: u16,
    rows: u16,
    on_event: Channel<SessionEvent>,
) -> Result<StartedSession, String> {
    let host = lock(&state)?.get(&host_id)?;
    pty::start(app, host, cols, rows, on_event)
}

#[tauri::command]
pub fn write_session(
    state: State<'_, AppState>,
    session_id: String,
    data: String,
) -> Result<(), String> {
    state.sessions.write(&session_id, &data)
}

#[tauri::command]
pub fn resize_session(
    state: State<'_, AppState>,
    session_id: String,
    cols: u16,
    rows: u16,
) -> Result<(), String> {
    state.sessions.resize(&session_id, cols, rows)
}

/// Closing a tab closes its session. A session that already ended is fine.
#[tauri::command]
pub fn close_session(state: State<'_, AppState>, session_id: String) -> Result<(), String> {
    state.sessions.close(&session_id);
    Ok(())
}
