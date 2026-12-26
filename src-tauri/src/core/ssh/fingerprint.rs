//! Host-key scan and fingerprint compare.
//!
//! ShellDock never turns host checking off. Instead it runs `ssh-keyscan`
//! to learn the server's current key, shows the SHA256 fingerprint to the
//! user, and stores the accepted line in its own `known_hosts` file.

use std::collections::HashSet;
use std::io::Write;
use std::path::Path;
use std::process::{Command, Stdio};

use crate::core::hosts::model::{hostname_ok, Host};
use crate::core::ssh::known_hosts;

#[derive(Debug, Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ScannedKey {
    pub key_type: String,
    pub fingerprint: String,
    pub line: String,
}

#[derive(Debug, Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct HostKeyProbe {
    pub status: String, // "new", "known", "changed"
    pub current: Vec<ScannedKey>,
    pub saved: Vec<ScannedKey>,
}

fn validate_host(host: &Host) -> Result<(), String> {
    if !hostname_ok(&host.hostname) {
        return Err("This host has an invalid address. Edit the host and check it.".into());
    }
    if host.port == 0 {
        return Err("This host has an invalid port. Edit the host and check it.".into());
    }
    Ok(())
}

/// Run ssh-keyscan and return the server's current host keys.
pub fn scan(host: &Host) -> Result<Vec<ScannedKey>, String> {
    validate_host(host)?;

    let output = Command::new("ssh-keyscan")
        .arg("-p")
        .arg(host.port.to_string())
        .arg("-T")
        .arg("10")
        .arg(&host.hostname)
        .output()
        .map_err(|e| format!("Cannot run ssh-keyscan: {e}"))?;

    // ssh-keyscan prints keys to stdout and progress to stderr.
    let stdout = String::from_utf8_lossy(&output.stdout);
    let mut key_lines: Vec<String> = Vec::new();
    for line in stdout.lines() {
        let trimmed = line.trim();
        if trimmed.is_empty() || trimmed.starts_with('#') {
            continue;
        }
        // A valid key line has at least 3 fields.
        if trimmed.split_whitespace().count() >= 3 {
            key_lines.push(trimmed.to_string());
        }
    }

    if key_lines.is_empty() {
        let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
        if stderr.is_empty() {
            return Err("No host key was returned. The server may be down or blocking scans.".into());
        }
        return Err(format!("Host-key scan failed: {stderr}"));
    }

    // Compute fingerprints with ssh-keygen -lf -.
    let input = key_lines.join("\n") + "\n";
    let mut child = Command::new("ssh-keygen")
        .arg("-lf")
        .arg("-")
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| format!("Cannot run ssh-keygen: {e}"))?;

    if let Some(mut stdin) = child.stdin.take() {
        let _ = stdin.write_all(input.as_bytes());
    }
    let result = child
        .wait_with_output()
        .map_err(|e| format!("Cannot read ssh-keygen output: {e}"))?;

    let fp_stdout = String::from_utf8_lossy(&result.stdout);
    // Map each fingerprint line back to its key line. ssh-keygen outputs one
    // line per input key, in the same order.
    let mut scanned: Vec<ScannedKey> = Vec::new();
    let fp_lines: Vec<&str> = fp_stdout.lines().collect();
    for (i, key_line) in key_lines.iter().enumerate() {
        let parts: Vec<&str> = key_line.split_whitespace().collect();
        let key_type = parts.get(1).copied().unwrap_or("").to_string();
        let fingerprint = fp_lines
            .get(i)
            .and_then(|l| l.split_whitespace().nth(1))
            .unwrap_or("")
            .to_string();
        if fingerprint.is_empty() {
            continue;
        }
        scanned.push(ScannedKey {
            key_type,
            fingerprint,
            line: key_line.clone(),
        });
    }

    if scanned.is_empty() {
        return Err("Could not read the host-key fingerprint.".into());
    }
    Ok(scanned)
}

fn fingerprint_of_line(line: &str) -> Option<String> {
    let mut child = Command::new("ssh-keygen")
        .arg("-lf")
        .arg("-")
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .ok()?;
    if let Some(mut stdin) = child.stdin.take() {
        let _ = writeln!(stdin, "{}", line);
    }
    let result = child.wait_with_output().ok()?;
    let out = String::from_utf8_lossy(&result.stdout);
    out.lines()
        .next()
        .and_then(|l| l.split_whitespace().nth(1))
        .map(str::to_string)
}

fn saved_scanned(config_dir: &Path, target: &str) -> Vec<ScannedKey> {
    let lines = known_hosts::saved_for(config_dir, target);
    lines
        .into_iter()
        .filter_map(|line| {
            let parts: Vec<&str> = line.split_whitespace().collect();
            let key_type = parts.get(1).copied().unwrap_or("").to_string();
            let fingerprint = fingerprint_of_line(&line)?;
            Some(ScannedKey {
                key_type,
                fingerprint,
                line,
            })
        })
        .collect()
}

pub fn probe(config_dir: &Path, host: &Host) -> Result<HostKeyProbe, String> {
    let target = known_hosts::target(&host.hostname, host.port);
    let current = scan(host)?;
    let saved = saved_scanned(config_dir, &target);

    let current_fps: HashSet<String> = current.iter().map(|k| k.fingerprint.clone()).collect();
    let saved_fps: HashSet<String> = saved.iter().map(|k| k.fingerprint.clone()).collect();

    let status = if saved.is_empty() {
        "new"
    } else if !saved_fps.is_empty() && saved_fps.iter().any(|f| current_fps.contains(f)) {
        "known"
    } else {
        "changed"
    };

    Ok(HostKeyProbe {
        status: status.to_string(),
        current,
        saved,
    })
}

/// Trust the server's current key: re-scan and store it. Returns an error if
/// the re-scan fails. The caller should have shown the probe's fingerprints.
pub fn accept(config_dir: &Path, host: &Host) -> Result<(), String> {
    let target = known_hosts::target(&host.hostname, host.port);
    let current = scan(host)?;
    known_hosts::remove_target(config_dir, &target)?;
    known_hosts::append(
        config_dir,
        &current.iter().map(|k| k.line.clone()).collect::<Vec<_>>(),
    )?;
    Ok(())
}

/// Drop the saved key for this host. After this, the next probe is "new".
pub fn clear(config_dir: &Path, host: &Host) -> Result<(), String> {
    let target = known_hosts::target(&host.hostname, host.port);
    known_hosts::remove_target(config_dir, &target)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::core::hosts::model::{AuthKind, Host};

    fn host() -> Host {
        Host {
            id: "h".into(),
            label: "local".into(),
            hostname: "127.0.0.1".into(),
            port: 2222,
            username: "nobody".into(),
            group: None,
            auth: AuthKind::Agent,
            key_path: None,
            color: None,
            notes: None,
            proxy_jump: None,
            local_forwards: Vec::new(),
            remote_forwards: Vec::new(),
            dynamic_forwards: Vec::new(),
            extra_options: Vec::new(),
            has_secret: false,
        }
    }

    #[test]
    fn scan_local_sshd() {
        // Only meaningful if a test sshd is running on 127.0.0.1:2222.
        let result = scan(&host());
        match result {
            Ok(keys) => {
                assert!(!keys.is_empty());
                for k in &keys {
                    assert!(k.fingerprint.starts_with("SHA256:"));
                    assert!(!k.line.is_empty());
                }
            }
            Err(e) => {
                // Acceptable when no test server is running.
                eprintln!("scan skipped: {e}");
            }
        }
    }

    #[test]
    fn probe_round_trip() {
        let dir = std::env::temp_dir().join(format!("shelldock-kh-{}", uuid::Uuid::new_v4()));
        let _ = std::fs::create_dir_all(&dir);
        let h = host();
        // First probe should be "new" (no saved key) if server reachable.
        match probe(&dir, &h) {
            Ok(p) => {
                if p.status == "new" {
                    assert!(!p.current.is_empty());
                    // accept and re-probe -> known
                    if accept(&dir, &h).is_ok() {
                        let p2 = probe(&dir, &h).unwrap();
                        assert_eq!(p2.status, "known");
                    }
                }
            }
            Err(e) => eprintln!("probe skipped: {e}"),
        }
        let _ = std::fs::remove_dir_all(&dir);
    }
}
