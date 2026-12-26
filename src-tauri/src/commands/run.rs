use std::process::Command;

use tauri::State;

use crate::commands::hosts::lock;
use crate::core::ssh::command;
use crate::state::AppState;

#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CommandResult {
    pub host_id: String,
    pub stdout: String,
    pub stderr: String,
    pub exit_code: Option<i32>,
    pub error: Option<String>,
}

#[tauri::command]
pub fn run_host_command(
    state: State<'_, AppState>,
    host_id: String,
    command: String,
) -> Result<CommandResult, String> {
    let host = lock(&state)?.get(&host_id)?;

    if host.auth == crate::core::hosts::model::AuthKind::Password {
        return Ok(CommandResult {
            host_id,
            stdout: String::new(),
            stderr: String::new(),
            exit_code: None,
            error: Some("Password hosts are not supported for remote commands.".into()),
        });
    }

    if command.trim().is_empty() {
        return Err("Command is required.".into());
    }
    if command.chars().any(|c| c.is_control()) {
        return Err("Command has an invalid character.".into());
    }

    let known_hosts = state.config_dir.join("known_hosts");
    let known = if known_hosts.exists() { Some(known_hosts.as_path()) } else { None };
    let built = command::build(&host, known)?;

    let mut cmd = Command::new(&built.program);
    for arg in &built.args {
        cmd.arg(arg);
    }
    cmd.arg(&command);

    match cmd.output() {
        Ok(output) => Ok(CommandResult {
            host_id,
            stdout: String::from_utf8_lossy(&output.stdout).to_string(),
            stderr: String::from_utf8_lossy(&output.stderr).to_string(),
            exit_code: output.status.code(),
            error: None,
        }),
        Err(e) => Ok(CommandResult {
            host_id,
            stdout: String::new(),
            stderr: String::new(),
            exit_code: None,
            error: Some(format!("Cannot run ssh: {e}")),
        }),
    }
}