//! The app-owned `known_hosts` file.
//!
//! ShellDock keeps its own list of accepted host keys, separate from the
//! system `~/.ssh/known_hosts`. The ssh command is pointed at this file
//! with `StrictHostKeyChecking=yes`, so an unknown or changed key never
//! silently passes.

use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};

/// Path of the app-owned known_hosts file.
pub fn path(config_dir: &Path) -> PathBuf {
    config_dir.join("known_hosts")
}

/// The host field ssh and ssh-keyscan use for this host. Port 22 uses the
/// bare name; any other port uses the `[host]:port` form.
pub fn target(hostname: &str, port: u16) -> String {
    if port == 22 {
        hostname.to_string()
    } else {
        format!("[{}]:{}", hostname, port)
    }
}

fn read_all(config_dir: &Path) -> Vec<String> {
    let path = path(config_dir);
    match fs::read_to_string(&path) {
        Ok(raw) => raw
            .lines()
            .map(str::trim_end)
            .filter(|l| !l.trim().is_empty())
            .map(str::to_string)
            .collect(),
        Err(_) => Vec::new(),
    }
}

/// Lines saved for one host target.
pub fn saved_for(config_dir: &Path, target: &str) -> Vec<String> {
    read_all(config_dir)
        .into_iter()
        .filter(|line| {
            line.split_whitespace()
                .next()
                .map(|field| field == target)
                .unwrap_or(false)
        })
        .collect()
}

/// Remove every saved line for one host target. Returns the new full list.
pub fn remove_target(config_dir: &Path, target: &str) -> Result<(), String> {
    let lines: Vec<String> = read_all(config_dir)
        .into_iter()
        .filter(|line| {
            line.split_whitespace()
                .next()
                .map(|field| field != target)
                .unwrap_or(true)
        })
        .collect();
    write_all(config_dir, &lines)
}

/// Append new lines, keeping the file owner-only on Unix.
pub fn append(config_dir: &Path, new_lines: &[String]) -> Result<(), String> {
    let mut lines = read_all(config_dir);
    for line in new_lines {
        if !lines.iter().any(|existing| existing == line) {
            lines.push(line.clone());
        }
    }
    write_all(config_dir, &lines)
}

fn write_all(config_dir: &Path, lines: &[String]) -> Result<(), String> {
    fs::create_dir_all(config_dir)
        .map_err(|e| format!("Cannot create the config folder: {e}"))?;
    let path = path(config_dir);
    let tmp = path.with_extension("known_hosts.tmp");
    {
        let mut f = fs::File::create(&tmp)
            .map_err(|e| format!("Cannot write the known_hosts file: {e}"))?;
        for line in lines {
            writeln!(f, "{}", line)
                .map_err(|e| format!("Cannot write the known_hosts file: {e}"))?;
        }
        f.sync_all()
            .map_err(|e| format!("Cannot write the known_hosts file: {e}"))?;
    }
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = fs::set_permissions(&tmp, fs::Permissions::from_mode(0o600));
    }
    fs::rename(&tmp, &path).map_err(|e| format!("Cannot replace the known_hosts file: {e}"))?;
    Ok(())
}
