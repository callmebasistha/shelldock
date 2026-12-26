use std::collections::HashMap;
use std::fs;
use std::io::{Read, Write};
use std::net::TcpStream;
use std::path::Path;
use std::sync::Mutex;

use base64::Engine;
use ssh2::Session;
use uuid::Uuid;

use crate::core::hosts::model::Host;
use crate::core::secrets::keychain;
use crate::core::ssh::known_hosts;

#[derive(Debug, Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SftpEntry {
    pub name: String,
    pub path: String,
    pub is_dir: bool,
    pub size: u64,
    pub modified: Option<u64>,
}

pub struct SftpSession {
    pub sftp: ssh2::Sftp,
    _session: ssh2::Session,
}

/// Connect to a host over SFTP. The host key must already be trusted.
pub fn connect(host: &Host, config_dir: &std::path::Path) -> Result<SftpSession, String> {
    let target = known_hosts::target(&host.hostname, host.port);
    let saved = known_hosts::saved_for(config_dir, &target);
    if saved.is_empty() {
        return Err("This host key is not trusted yet. Connect with the terminal first.".into());
    }

    let tcp = TcpStream::connect((host.hostname.as_str(), host.port))
        .map_err(|e| format!("Cannot reach the server: {e}"))?;
    let mut sess = Session::new().map_err(|e| format!("Cannot create SSH session: {e}"))?;
    sess.set_tcp_stream(tcp);
    sess.handshake().map_err(|e| format!("SSH handshake failed: {e}"))?;

    // Verify the server key against the trusted list.
    let host_key = sess
        .host_key()
        .ok_or_else(|| "The server did not send a host key.".to_string())?;
    let key_blob = host_key.0.to_vec();
    let b64 = base64::engine::general_purpose::STANDARD.encode(&key_blob);
    let trusted = saved.iter().any(|line| {
        line.split_whitespace()
            .nth(2)
            .map(|field| field == b64)
            .unwrap_or(false)
    });
    if !trusted {
        return Err("The host key changed. Reconnect with the terminal to review it.".into());
    }

    // Authenticate.
    match host.auth {
        crate::core::hosts::model::AuthKind::Password => {
            let pw = keychain::password(&host.id)?
                .ok_or_else(|| "No password is stored for this host.".to_string())?;
            sess.userauth_password(&host.username, &pw)
                .map_err(|e| format!("Password login failed: {e}"))?;
        }
        crate::core::hosts::model::AuthKind::Key => {
            let key_path = host
                .key_path
                .as_deref()
                .ok_or_else(|| "This host has no key file.".to_string())?;
            sess.userauth_pubkey_file(&host.username, None, Path::new(key_path), None)
                .map_err(|e| format!("Key login failed: {e}"))?;
        }
        crate::core::hosts::model::AuthKind::Agent => {
            sess.userauth_agent(&host.username)
                .map_err(|e| format!("Agent login failed: {e}"))?;
        }
    }
    if !sess.authenticated() {
        return Err("Authentication failed.".into());
    }

    let sftp = sess.sftp().map_err(|e| format!("Cannot open SFTP: {e}"))?;
    Ok(SftpSession {
        sftp,
        _session: sess,
    })
}

pub fn list(sftp: &ssh2::Sftp, path: &str) -> Result<Vec<SftpEntry>, String> {
    let remote_path = if path.is_empty() { "/" } else { path };
    let entries = sftp
        .readdir(Path::new(remote_path))
        .map_err(|e| format!("Cannot read the folder: {e}"))?;
    let mut out = Vec::new();
    for (p, stat) in entries {
        let name = p
            .file_name()
            .map(|n| n.to_string_lossy().to_string())
            .unwrap_or_default();
        if name.is_empty() || name == "." || name == ".." {
            continue;
        }
        let full = if remote_path.ends_with('/') {
            format!("{}{}", remote_path, name)
        } else {
            format!("{}/{}", remote_path.trim_end_matches('/'), name)
        };
        out.push(SftpEntry {
            name,
            path: full,
            is_dir: stat.is_dir(),
            size: stat.size.unwrap_or(0),
            modified: stat.mtime.map(|t| t as u64),
        });
    }
    // Folders first, then files, both sorted by name.
    out.sort_by(|a, b| match (a.is_dir, b.is_dir) {
        (true, false) => std::cmp::Ordering::Less,
        (false, true) => std::cmp::Ordering::Greater,
        _ => a.name.to_lowercase().cmp(&b.name.to_lowercase()),
    });
    Ok(out)
}

pub fn mkdir(sftp: &ssh2::Sftp, path: &str) -> Result<(), String> {
    sftp.mkdir(Path::new(path), 0o755)
        .map_err(|e| format!("Cannot create the folder: {e}"))
}

pub fn delete(sftp: &ssh2::Sftp, path: &str, is_dir: bool) -> Result<(), String> {
    if is_dir {
        sftp.rmdir(Path::new(path))
            .map_err(|e| format!("Cannot remove the folder: {e}"))
    } else {
        sftp.unlink(Path::new(path))
            .map_err(|e| format!("Cannot delete the file: {e}"))
    }
}

pub fn rename(sftp: &ssh2::Sftp, from: &str, to: &str) -> Result<(), String> {
    sftp.rename(Path::new(from), Path::new(to), None)
        .map_err(|e| format!("Cannot rename: {e}"))
}

pub fn download(sftp: &ssh2::Sftp, remote: &str, local: &str) -> Result<u64, String> {
    let mut remote_file = sftp
        .open(Path::new(remote))
        .map_err(|e| format!("Cannot open the remote file: {e}"))?;
    let mut buf = Vec::new();
    remote_file
        .read_to_end(&mut buf)
        .map_err(|e| format!("Cannot read the remote file: {e}"))?;
    fs::write(local, &buf).map_err(|e| format!("Cannot write the local file: {e}"))?;
    Ok(buf.len() as u64)
}

pub fn upload(sftp: &ssh2::Sftp, local: &str, remote: &str) -> Result<u64, String> {
    let data = fs::read(local).map_err(|e| format!("Cannot read the local file: {e}"))?;
    let mut remote_file = sftp
        .create(Path::new(remote))
        .map_err(|e| format!("Cannot create the remote file: {e}"))?;
    remote_file
        .write_all(&data)
        .map_err(|e| format!("Cannot write the remote file: {e}"))?;
    remote_file
        .flush()
        .map_err(|e| format!("Cannot finish the upload: {e}"))?;
    Ok(data.len() as u64)
}

// Helper for state storage.
pub type SftpMap = Mutex<HashMap<String, SftpSession>>;

pub fn new_id() -> String {
    Uuid::new_v4().to_string()
}