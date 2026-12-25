//! Password commands. The password goes to the keychain and stops there:
//! no command returns it. The host file keeps only a true/false flag.

use tauri::State;

use crate::commands::hosts::lock;
use crate::core::hosts::model::Host;
use crate::core::secrets::keychain;
use crate::state::AppState;

const MAX_PASSWORD_CHARS: usize = 1024;

#[tauri::command]
pub fn set_host_password(
    state: State<'_, AppState>,
    id: String,
    password: String,
) -> Result<Host, String> {
    if password.is_empty() {
        return Err("The password is empty.".into());
    }
    if password.chars().count() > MAX_PASSWORD_CHARS {
        return Err("The password is too long.".into());
    }

    {
        let store = lock(&state)?;
        let host = store.get(&id)?;
        if !host.accepts_password() {
            return Err("This host does not use a password. Set Login to Password first.".into());
        }
    }

    keychain::save_password(&id, &password)?;
    lock(&state)?.set_has_secret(&id, true)
}

#[tauri::command]
pub fn clear_host_password(state: State<'_, AppState>, id: String) -> Result<Host, String> {
    lock(&state)?.get(&id)?;
    keychain::delete_password(&id)?;
    lock(&state)?.set_has_secret(&id, false)
}
