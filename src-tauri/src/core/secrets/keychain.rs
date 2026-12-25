//! Secret storage in the OS keychain.
//!
//! One entry per host: service `shelldock`, account = host id.
//! A password goes in and never comes back to the UI. Only the terminal
//! asks for it, at connect time.

use keyring::Entry;

const SERVICE: &str = "shelldock";

fn entry(host_id: &str) -> Result<Entry, String> {
    Entry::new(SERVICE, host_id).map_err(|e| format!("Cannot open the keychain: {e}"))
}

pub fn save_password(host_id: &str, password: &str) -> Result<(), String> {
    entry(host_id)?
        .set_password(password)
        .map_err(|e| format!("Cannot save the password in the keychain: {e}"))
}

/// Removes the entry. A missing entry is not an error.
pub fn delete_password(host_id: &str) -> Result<(), String> {
    match entry(host_id)?.delete_credential() {
        Ok(()) => Ok(()),
        Err(keyring::Error::NoEntry) => Ok(()),
        Err(e) => Err(format!("Cannot remove the password from the keychain: {e}")),
    }
}

/// Reads the password for a host. Used by the terminal from step 6 on.
#[allow(dead_code)]
pub fn password(host_id: &str) -> Result<Option<String>, String> {
    match entry(host_id)?.get_password() {
        Ok(p) => Ok(Some(p)),
        Err(keyring::Error::NoEntry) => Ok(None),
        Err(e) => Err(format!("Cannot read the password from the keychain: {e}")),
    }
}

