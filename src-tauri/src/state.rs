//! Shared app state. One instance lives for the whole app.

use std::path::PathBuf;
use std::sync::Mutex;

use crate::core::hosts::store::HostStore;
use crate::core::settings::store::SettingsStore;
use crate::core::ssh::pty::SessionManager;

pub struct AppState {
    pub hosts: Mutex<HostStore>,
    pub settings: Mutex<SettingsStore>,
    pub sessions: SessionManager,
    pub config_dir: PathBuf,
}

impl AppState {
    pub fn new(hosts: HostStore, settings: SettingsStore, config_dir: PathBuf) -> Self {
        Self {
            hosts: Mutex::new(hosts),
            settings: Mutex::new(settings),
            sessions: SessionManager::new(),
            config_dir,
        }
    }
}
