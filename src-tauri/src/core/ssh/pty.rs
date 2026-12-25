//! One pseudo-terminal per open tab.
//!
//! The system `ssh` command runs inside the pty. Output goes to the UI over a
//! Tauri channel as base64, so split UTF-8 characters stay intact. Input comes
//! back through a command. The saved password is read from the keychain only
//! when ssh shows its password prompt, and it is written straight into the pty.

use std::collections::HashMap;
use std::io::{Read, Write};
use std::sync::{Arc, Mutex, MutexGuard};
use std::thread;

use base64::Engine as _;
use portable_pty::{native_pty_system, Child, CommandBuilder, MasterPty, PtySize};
use serde::Serialize;
use tauri::ipc::Channel;
use tauri::{AppHandle, Manager};

use super::command;
use crate::core::hosts::model::{AuthKind, Host};
use crate::core::secrets::keychain;
use crate::state::AppState;

const MAX_COLS: u16 = 500;
const MAX_ROWS: u16 = 300;
const OUTPUT_CHUNK: usize = 8192;
const PROMPT_TAIL: usize = 512;

#[derive(Clone, Serialize)]
#[serde(tag = "type", rename_all = "camelCase")]
pub enum SessionEvent {
    Output { data: String },
    Exit { code: Option<i32>, signal: Option<String> },
    Notice { message: String },
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StartedSession {
    pub session_id: String,
}

struct PtySession {
    master: Box<dyn MasterPty>,
    writer: Arc<Mutex<Box<dyn Write + Send>>>,
    child: Arc<Mutex<Box<dyn Child + Send + Sync>>>,
}

#[derive(Default)]
pub struct SessionManager {
    sessions: Mutex<HashMap<String, PtySession>>,
}

impl SessionManager {
    pub fn new() -> Self {
        Self::default()
    }

    fn lock(&self) -> Result<MutexGuard<'_, HashMap<String, PtySession>>, String> {
        self.sessions
            .lock()
            .map_err(|_| "The terminal session list is not usable.".to_string())
    }

    fn insert(&self, id: String, session: PtySession) -> Result<(), String> {
        self.lock()?.insert(id, session);
        Ok(())
    }

    /// Stop a session and close its pty. A missing id is fine.
    pub fn close(&self, id: &str) {
        let session = self.lock().ok().and_then(|mut map| map.remove(id));
        if let Some(session) = session {
            if let Ok(mut child) = session.child.lock() {
                let _ = child.kill();
            }
        }
    }

    /// Drop a session that already ended. This does not kill anything.
    fn forget(&self, id: &str) {
        if let Ok(mut map) = self.lock() {
            map.remove(id);
        }
    }

    pub fn write(&self, id: &str, data: &str) -> Result<(), String> {
        let writer = {
            let map = self.lock()?;
            map.get(id)
                .map(|s| s.writer.clone())
                .ok_or_else(|| "This terminal session has ended.".to_string())?
        };
        let mut writer = writer
            .lock()
            .map_err(|_| "The terminal is not usable.".to_string())?;
        writer
            .write_all(data.as_bytes())
            .and_then(|_| writer.flush())
            .map_err(|e| format!("Cannot write to the terminal: {e}"))
    }

    pub fn resize(&self, id: &str, cols: u16, rows: u16) -> Result<(), String> {
        if cols == 0 || rows == 0 || cols > MAX_COLS || rows > MAX_ROWS {
            return Err("The terminal size is invalid.".into());
        }
        let map = self.lock()?;
        let session = map
            .get(id)
            .ok_or_else(|| "This terminal session has ended.".to_string())?;
        session
            .master
            .resize(PtySize {
                rows,
                cols,
                pixel_width: 0,
                pixel_height: 0,
            })
            .map_err(|e| format!("Cannot resize the terminal: {e}"))
    }
}

/// Starts ssh in a new pty and streams its output to `channel`.
pub fn start(
    app: AppHandle,
    host: Host,
    cols: u16,
    rows: u16,
    channel: Channel<SessionEvent>,
) -> Result<StartedSession, String> {
    if cols == 0 || rows == 0 || cols > MAX_COLS || rows > MAX_ROWS {
        return Err("The terminal size is invalid.".into());
    }

    let known_hosts_path = app
        .path()
        .app_config_dir()
        .ok()
        .map(|d| d.join("known_hosts"));
    let cmd = command::build(&host, known_hosts_path.as_deref())?;
    let pty_system = native_pty_system();
    let pair = pty_system
        .openpty(PtySize {
            rows,
            cols,
            pixel_width: 0,
            pixel_height: 0,
        })
        .map_err(|e| format!("Cannot open a terminal: {e}"))?;

    let mut builder = CommandBuilder::new(&cmd.program);
    for arg in &cmd.args {
        builder.arg(arg);
    }
    builder.env("TERM", "xterm-256color");

    let child = pair
        .slave
        .spawn_command(builder)
        .map_err(|e| format!("Cannot start ssh: {e}"))?;
    drop(pair.slave);

    let reader = pair
        .master
        .try_clone_reader()
        .map_err(|e| format!("Cannot read from the terminal: {e}"))?;
    let writer = pair
        .master
        .take_writer()
        .map_err(|e| format!("Cannot write to the terminal: {e}"))?;
    let writer = Arc::new(Mutex::new(writer));
    let child = Arc::new(Mutex::new(child));

    let session = PtySession {
        master: pair.master,
        writer: writer.clone(),
        child: child.clone(),
    };
    let id = uuid::Uuid::new_v4().to_string();

    {
        let state = app
            .try_state::<AppState>()
            .ok_or_else(|| "ShellDock state is not ready.".to_string())?;
        if let Err(e) = state.sessions.insert(id.clone(), session) {
            if let Ok(mut child) = child.lock() {
                let _ = child.kill();
            }
            return Err(e);
        }
    }

    let saved_password_for = if host.auth == AuthKind::Password && host.has_secret {
        Some(host.id.clone())
    } else {
        None
    };

    let app_for_reader = app.clone();
    let id_for_reader = id.clone();
    if let Err(e) = spawn_reader(
        app_for_reader,
        id_for_reader,
        reader,
        writer,
        child,
        channel,
        saved_password_for,
    ) {
        if let Some(state) = app.try_state::<AppState>() {
            state.sessions.close(&id);
        }
        return Err(format!("Cannot start the terminal reader: {e}"));
    }

    Ok(StartedSession { session_id: id })
}

#[allow(clippy::too_many_arguments)]
fn spawn_reader(
    app: AppHandle,
    id: String,
    mut reader: Box<dyn Read + Send>,
    writer: Arc<Mutex<Box<dyn Write + Send>>>,
    child: Arc<Mutex<Box<dyn Child + Send + Sync>>>,
    channel: Channel<SessionEvent>,
    saved_password_for: Option<String>,
) -> std::io::Result<()> {
    thread::Builder::new()
        .name(format!("shelldock-pty-{id}"))
        .spawn(move || {
            let mut buf = [0u8; OUTPUT_CHUNK];
            let mut tail: Vec<u8> = Vec::new();
            let mut password_done = saved_password_for.is_none();
            let mut channel_alive = true;

            loop {
                let n = match reader.read(&mut buf) {
                    Ok(0) => break,
                    Ok(n) => n,
                    Err(e) if e.kind() == std::io::ErrorKind::Interrupted => continue,
                    Err(_) => break,
                };
                let chunk = &buf[..n];

                if !password_done {
                    tail.extend_from_slice(chunk);
                    if tail.len() > PROMPT_TAIL {
                        let cut = tail.len() - PROMPT_TAIL;
                        tail.drain(..cut);
                    }
                    if prompt_seen(&tail) {
                        password_done = true;
                        if let Some(host_id) = saved_password_for.as_deref() {
                            fill_saved_password(host_id, &writer, &channel);
                        }
                    }
                }

                let data = base64::engine::general_purpose::STANDARD.encode(chunk);
                if channel.send(SessionEvent::Output { data }).is_err() {
                    channel_alive = false;
                    break;
                }
            }

            let (code, signal) = if channel_alive {
                match child.lock() {
                    Ok(mut child) => match child.wait() {
                        Ok(status) => (
                            Some(status.exit_code() as i32),
                            status.signal().map(str::to_string),
                        ),
                        Err(_) => (None, None),
                    },
                    Err(_) => (None, None),
                }
            } else {
                if let Ok(mut child) = child.lock() {
                    let _ = child.kill();
                }
                (None, None)
            };

            let _ = channel.send(SessionEvent::Exit { code, signal });

            if let Some(state) = app.try_state::<AppState>() {
                state.sessions.forget(&id);
            }
        })?;
    Ok(())
}

/// Sends the keychain password once, when ssh asks for it.
/// The password never goes to the frontend, a file or a log.
fn fill_saved_password(
    host_id: &str,
    writer: &Arc<Mutex<Box<dyn Write + Send>>>,
    channel: &Channel<SessionEvent>,
) {
    match keychain::password(host_id) {
        Ok(Some(password)) => {
            if let Ok(mut writer) = writer.lock() {
                let _ = writer.write_all(password.as_bytes());
                let _ = writer.write_all(b"\r");
                let _ = writer.flush();
            }
        }
        Ok(None) => {
            let _ = channel.send(SessionEvent::Notice {
                message: "No saved password was found. Type the password in the terminal.".into(),
            });
        }
        Err(e) => {
            let _ = channel.send(SessionEvent::Notice { message: e });
        }
    }
}

fn prompt_seen(tail: &[u8]) -> bool {
    const NEEDLE: &[u8] = b"password:";
    tail.windows(NEEDLE.len())
        .any(|window| window.eq_ignore_ascii_case(NEEDLE))
}
