//! Import commands: read `~/.ssh/config` and add the chosen entries.

use std::fs;

use serde::Serialize;
use tauri::{AppHandle, Manager, State};

use crate::commands::hosts::lock;
use crate::core::hosts::import_ssh;
use crate::core::hosts::model::{Host, HostInput};
use crate::state::AppState;

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PreviewEntry {
    pub label: String,
    pub hostname: String,
    pub port: u16,
    pub username: String,
    pub user_inherited: bool,
    pub key_path: Option<String>,
    pub duplicate: bool,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SshPreview {
    pub path: String,
    pub exists: bool,
    pub entries: Vec<PreviewEntry>,
    pub warnings: Vec<String>,
}

#[tauri::command]
pub fn scan_ssh_config(app: AppHandle, state: State<'_, AppState>) -> Result<SshPreview, String> {
    let home = app
        .path()
        .home_dir()
        .map_err(|e| format!("Cannot find your home folder: {e}"))?;
    let path = home.join(".ssh").join("config");
    let shown = path.display().to_string();

    if !path.exists() {
        return Ok(SshPreview {
            path: shown,
            exists: false,
            entries: Vec::new(),
            warnings: Vec::new(),
        });
    }

    let text = fs::read_to_string(&path)
        .map_err(|e| format!("Cannot read {shown}: {e}"))?;

    let os_user = std::env::var("USER")
        .or_else(|_| std::env::var("USERNAME"))
        .unwrap_or_default();

    let mut warnings = Vec::new();
    if text.to_ascii_lowercase().contains("include ") {
        warnings.push("Include lines are not followed in this version.".to_string());
    }

    let existing = lock(&state)?.list();
    let entries = import_ssh::parse(&text, &os_user)
        .into_iter()
        .map(|entry| {
            let duplicate = existing.iter().any(|h| {
                (h.hostname == entry.hostname && h.username == entry.username && h.port == entry.port)
                    || h.label == entry.label
            });
            PreviewEntry {
                label: entry.label,
                hostname: entry.hostname,
                port: entry.port,
                username: entry.username,
                user_inherited: entry.user_inherited,
                key_path: entry.key_path,
                duplicate,
            }
        })
        .collect();

    Ok(SshPreview {
        path: shown,
        exists: true,
        entries,
        warnings,
    })
}

#[tauri::command]
pub fn import_hosts(state: State<'_, AppState>, inputs: Vec<HostInput>) -> Result<Vec<Host>, String> {
    lock(&state)?.create_many(inputs)
}
