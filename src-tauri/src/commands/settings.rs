//! Settings commands. Thin: lock, call store, return plain data.

use tauri::State;

use crate::core::settings::store::Settings;
use crate::state::AppState;

pub(crate) fn lock<'a>(
    state: &'a State<'_, AppState>,
) -> Result<std::sync::MutexGuard<'a, crate::core::settings::store::SettingsStore>, String> {
    state.settings.lock().map_err(|_| "Settings store is busy. Try again.".to_string())
}

#[tauri::command]
pub fn get_settings(state: State<'_, AppState>) -> Result<Settings, String> {
    Ok(lock(&state)?.get())
}

#[tauri::command]
pub fn save_settings(state: State<'_, AppState>, settings: Settings) -> Result<Settings, String> {
    lock(&state)?.set(settings)
}