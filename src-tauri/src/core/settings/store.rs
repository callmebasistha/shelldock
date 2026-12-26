//! Settings storage: one JSON file in the app config dir.
//!
//! Saves are atomic (temp file + rename) and owner-only on Unix.

use std::fs;
use std::io::Write;
use std::path::PathBuf;

use serde::{Deserialize, Serialize};

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct PluginState {
    pub id: String,
    #[serde(default)]
    pub enabled: bool,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Snippet {
    pub id: String,
    pub name: String,
    pub command: String,
    #[serde(default)]
    pub description: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Settings {
    #[serde(default = "default_theme")]
    pub theme: String,
    #[serde(default = "default_ui_font")]
    pub ui_font: String,
    #[serde(default = "default_ui_font_size")]
    pub ui_font_size: u32,
    #[serde(default = "default_terminal_font")]
    pub terminal_font: String,
    #[serde(default = "default_terminal_font_size")]
    pub terminal_font_size: u32,
    #[serde(default)]
    pub snippets: Vec<Snippet>,
    #[serde(default)]
    pub plugins: Vec<PluginState>,
}

fn default_theme() -> String {
    "dark".into()
}
fn default_ui_font() -> String {
    "-apple-system, BlinkMacSystemFont, \"Segoe UI\", Roboto, Ubuntu, \"Helvetica Neue\", Arial, sans-serif".into()
}
fn default_ui_font_size() -> u32 {
    13
}
fn default_terminal_font() -> String {
    "\"SF Mono\", ui-monospace, Menlo, Consolas, \"Liberation Mono\", monospace".into()
}
fn default_terminal_font_size() -> u32 {
    13
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            theme: default_theme(),
            ui_font: default_ui_font(),
            ui_font_size: default_ui_font_size(),
            terminal_font: default_terminal_font(),
            terminal_font_size: default_terminal_font_size(),
            snippets: Vec::new(),
            plugins: vec![
                PluginState { id: "aws-ssm".into(), enabled: false },
                PluginState { id: "hetzner-cloud".into(), enabled: false },
                PluginState { id: "host-health".into(), enabled: false },
                PluginState { id: "docker".into(), enabled: false },
                PluginState { id: "tomcat-deploy".into(), enabled: false },
            ],
        }
    }
}

pub struct SettingsStore {
    path: PathBuf,
    settings: Settings,
}

impl SettingsStore {
    pub fn open(path: PathBuf) -> Result<Self, String> {
        let settings = if path.exists() {
            let raw = fs::read_to_string(&path)
                .map_err(|e| format!("Cannot read the settings file: {e}"))?;
            if raw.trim().is_empty() {
                Settings::default()
            } else {
                serde_json::from_str(&raw).unwrap_or_default()
            }
        } else {
            Settings::default()
        };
        Ok(Self { path, settings })
    }

    pub fn get(&self) -> Settings {
        self.settings.clone()
    }

    pub fn set(&mut self, settings: Settings) -> Result<Settings, String> {
        self.settings = settings;
        self.save()?;
        Ok(self.settings.clone())
    }

    fn save(&self) -> Result<(), String> {
        let json = serde_json::to_string_pretty(&self.settings)
            .map_err(|e| format!("Cannot write the settings file: {e}"))?;

        if let Some(dir) = self.path.parent() {
            fs::create_dir_all(dir).map_err(|e| format!("Cannot create {dir:?}: {e}"))?;
        }

        let tmp = self.path.with_extension("json.tmp");
        {
            let mut f = fs::File::create(&tmp)
                .map_err(|e| format!("Cannot write the settings file: {e}"))?;
            f.write_all(json.as_bytes())
                .map_err(|e| format!("Cannot write the settings file: {e}"))?;
            f.sync_all()
                .map_err(|e| format!("Cannot write the settings file: {e}"))?;
        }

        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            let _ = fs::set_permissions(&tmp, fs::Permissions::from_mode(0o600));
        }

        fs::rename(&tmp, &self.path).map_err(|e| format!("Cannot replace the settings file: {e}"))
    }
}