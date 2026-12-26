//! Shared app state. One instance lives for the whole app.

use std::path::PathBuf;
use std::sync::Mutex;

use crate::core::hosts::store::HostStore;
use crate::core::settings::store::SettingsStore;
use crate::core::sftp::session::SftpMap;
use crate::core::ssh::pty::SessionManager;
use std::process::Child;

pub struct AppState {
    pub hosts: Mutex<HostStore>,
    pub settings: Mutex<SettingsStore>,
    pub sessions: SessionManager,
    pub sftp: SftpMap,
    pub tunnels: Mutex<std::collections::HashMap<String, Child>>,
    pub config_dir: PathBuf,
}

impl AppState {
    pub fn new(hosts: HostStore, settings: SettingsStore, config_dir: PathBuf) -> Self {
        Self {
            hosts: Mutex::new(hosts),
            settings: Mutex::new(settings),
            sessions: SessionManager::new(),
            sftp: Mutex::new(std::collections::HashMap::new()),
            tunnels: Mutex::new(std::collections::HashMap::new()),
            config_dir,
        }
    }
}
