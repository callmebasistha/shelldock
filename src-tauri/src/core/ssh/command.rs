//! Builds the ssh argument vector.
//!
//! This is the only place that turns a host into an ssh call. Arguments are
//! separate strings, never a shell command. The values are checked again here,
//! even though the host store checks them, so this module is safe on its own.

use std::path::PathBuf;

use crate::core::hosts::model::{hostname_ok, username_ok, AuthKind, Host};

pub struct SshCommand {
    pub program: String,
    pub args: Vec<String>,
}

fn expand_home(path: &str) -> PathBuf {
    let is_home = path == "~" || path.starts_with("~/") || path.starts_with("~\\");
    if is_home {
        let home = std::env::var_os("HOME")
            .or_else(|| std::env::var_os("USERPROFILE"))
            .map(PathBuf::from);
        if let Some(home) = home {
            let rest = path.trim_start_matches('~').trim_start_matches(['/', '\\']);
            return if rest.is_empty() {
                home
            } else {
                home.join(rest)
            };
        }
    }
    PathBuf::from(path)
}

/// Returns the ssh program and its arguments. Never a shell string.
///
/// `known_hosts` is the app-owned file. When it is given, ssh is told to use
/// only that file and to check host keys strictly. When it is `None` (tests),
/// those options are left out.
pub fn build(host: &Host, known_hosts: Option<&std::path::Path>) -> Result<SshCommand, String> {
    if !hostname_ok(&host.hostname) {
        return Err("This host has an invalid address. Edit the host and check it.".into());
    }
    if !username_ok(&host.username) {
        return Err("This host has an invalid user. Edit the host and check it.".into());
    }
    if host.port == 0 {
        return Err("This host has an invalid port. Edit the host and check it.".into());
    }

    let mut args = vec![
        "-o".to_string(),
        "ConnectTimeout=15".to_string(),
        "-o".to_string(),
        "ServerAliveInterval=30".to_string(),
        "-o".to_string(),
        "ServerAliveCountMax=3".to_string(),
        "-p".to_string(),
        host.port.to_string(),
        "-l".to_string(),
        host.username.clone(),
    ];

    match host.auth {
        AuthKind::Key => {
            let path = host
                .key_path
                .as_deref()
                .filter(|p| !p.is_empty())
                .ok_or_else(|| "This host needs a private key file. Edit the host and choose one.".to_string())?;
            if path.chars().any(|c| c.is_control()) {
                return Err("The key file path has an invalid character.".into());
            }
            let expanded = expand_home(path);
            if !expanded.is_file() {
                return Err(format!("The key file was not found: {}", expanded.display()));
            }
            args.push("-i".into());
            args.push(path.to_string());
            args.push("-o".into());
            args.push("IdentitiesOnly=yes".into());
            args.push("-o".into());
            args.push("PreferredAuthentications=publickey".into());
        }
        AuthKind::Password => {
            // Only ask the server for a password. This keeps the prompt path
            // short, so the keychain password can be filled in reliably.
            args.push("-o".into());
            args.push("PubkeyAuthentication=no".into());
            args.push("-o".into());
            args.push("PreferredAuthentications=password,keyboard-interactive".into());
        }
        AuthKind::Agent => {
            args.push("-o".into());
            args.push("PreferredAuthentications=publickey".into());
        }
    }

    if let Some(path) = known_hosts {
        // ssh parses the -o value itself, so spaces in the path (common on
        // macOS, e.g. "Application Support") must be escaped. Otherwise ssh
        // reads the wrong file and host-key checking fails.
        let escaped = path.display().to_string().replace(' ', "\\ ");
        args.push("-o".into());
        args.push(format!("UserKnownHostsFile={}", escaped));
        args.push("-o".into());
        #[cfg(unix)]
        args.push("GlobalKnownHostsFile=/dev/null".into());
        #[cfg(windows)]
        args.push("GlobalKnownHostsFile=NUL".into());
        args.push("-o".into());
        args.push("StrictHostKeyChecking=yes".into());
        args.push("-o".into());
        args.push("HashKnownHosts=no".into());
        args.push("-o".into());
        args.push("UpdateHostKeys=no".into());
    }

    if let Some(jump) = &host.proxy_jump {
        if !jump.is_empty() {
            args.push("-J".into());
            args.push(jump.clone());
        }
    }

    for forward in &host.local_forwards {
        args.push("-L".into());
        args.push(forward.clone());
    }
    for forward in &host.remote_forwards {
        args.push("-R".into());
        args.push(forward.clone());
    }
    for forward in &host.dynamic_forwards {
        args.push("-D".into());
        args.push(forward.clone());
    }

    for option in &host.extra_options {
        args.push(option.clone());
    }

    args.push(host.hostname.clone());

    Ok(SshCommand {
        program: "ssh".into(),
        args,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::core::hosts::model::Host;

    fn host(auth: AuthKind) -> Host {
        Host {
            id: "h1".into(),
            label: "web".into(),
            hostname: "10.0.0.5".into(),
            port: 2222,
            username: "deploy".into(),
            group: None,
            auth,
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
    fn password_args_are_separate_and_safe() {
        let cmd = build(&host(AuthKind::Password), None).unwrap();
        assert_eq!(cmd.program, "ssh");
        assert_eq!(cmd.args.last().unwrap(), "10.0.0.5");
        assert!(cmd.args.windows(2).any(|w| w == ["-p", "2222"]));
        assert!(cmd.args.windows(2).any(|w| w == ["-l", "deploy"]));
        assert!(cmd
            .args
            .iter()
            .any(|a| a == "PreferredAuthentications=password,keyboard-interactive"));
        // The app never turns host verification off.
        assert!(!cmd.args.iter().any(|a| a.contains("StrictHostKeyChecking=no")));
        assert!(!cmd.args.iter().any(|a| a.contains(';')));
    }

    #[test]
    fn key_args_need_a_real_file() {
        let mut h = host(AuthKind::Key);
        h.key_path = Some("/no/such/key".into());
        assert!(build(&h, None).is_err());

        let dir = std::env::temp_dir().join(format!("shelldock-key-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(&dir).unwrap();
        let key = dir.join("id_test");
        std::fs::write(&key, "not a real key").unwrap();

        h.key_path = Some(key.to_string_lossy().to_string());
        let cmd = build(&h, None).unwrap();
        assert!(cmd.args.windows(2).any(|w| w == ["-i", h.key_path.as_deref().unwrap()]));
        assert!(cmd.args.iter().any(|a| a == "IdentitiesOnly=yes"));

        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn bad_values_are_refused_here_too() {
        let mut h = host(AuthKind::Agent);
        h.hostname = "-oProxyCommand=x".into();
        assert!(build(&h, None).is_err());

        let mut h = host(AuthKind::Agent);
        h.username = "root; rm -rf /".into();
        assert!(build(&h, None).is_err());
    }
}
