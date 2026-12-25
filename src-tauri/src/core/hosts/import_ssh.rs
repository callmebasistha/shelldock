//! Read `~/.ssh/config` and turn it into host entries.
//!
//! The file is only read. ShellDock never writes to it.
//! Wildcard blocks (`Host *`, `Host web?.prod`) are skipped, because they
//! describe rules, not one server. `Match` blocks are skipped too.
//! `Include` lines are not followed in version 1; the UI shows a warning.

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct SshConfigEntry {
    pub label: String,
    pub hostname: String,
    pub port: u16,
    pub username: String,
    pub user_inherited: bool,
    pub key_path: Option<String>,
}

#[derive(Default)]
struct Block {
    patterns: Vec<String>,
    host_name: Option<String>,
    user: Option<String>,
    port: Option<u16>,
    identity: Option<String>,
}

fn unquote(value: &str) -> String {
    value.trim().trim_matches('"').trim_matches('\'').to_string()
}

/// Parse ssh config text. `os_user` fills in a missing `User` value.
pub fn parse(text: &str, os_user: &str) -> Vec<SshConfigEntry> {
    let mut blocks: Vec<Block> = Vec::new();
    let mut current: Option<Block> = None;

    for raw in text.lines() {
        let line = raw.trim();
        if line.is_empty() || line.starts_with('#') {
            continue;
        }

        let mut parts = line.splitn(2, char::is_whitespace);
        let key = parts.next().unwrap_or("").to_ascii_lowercase();
        let value = parts.next().unwrap_or("");

        match key.as_str() {
            "host" => {
                if let Some(block) = current.take() {
                    blocks.push(block);
                }
                let patterns = value.split_whitespace().map(unquote).collect::<Vec<_>>();
                current = Some(Block {
                    patterns,
                    ..Default::default()
                });
            }
            // A Match block adds rules, not a server. End the current block.
            "match" => {
                if let Some(block) = current.take() {
                    blocks.push(block);
                }
            }
            "hostname" => {
                if let Some(block) = current.as_mut() {
                    if block.host_name.is_none() {
                        block.host_name = Some(unquote(value));
                    }
                }
            }
            "user" => {
                if let Some(block) = current.as_mut() {
                    if block.user.is_none() {
                        block.user = Some(unquote(value));
                    }
                }
            }
            "port" => {
                if let Some(block) = current.as_mut() {
                    if block.port.is_none() {
                        block.port = unquote(value).parse::<u16>().ok().filter(|p| *p > 0);
                    }
                }
            }
            "identityfile" => {
                if let Some(block) = current.as_mut() {
                    if block.identity.is_none() {
                        block.identity = Some(unquote(value));
                    }
                }
            }
            _ => {}
        }
    }

    if let Some(block) = current.take() {
        blocks.push(block);
    }

    let mut entries = Vec::new();
    for block in blocks {
        if block.patterns.is_empty() {
            continue;
        }
        // Rules for many servers, not one server.
        if block
            .patterns
            .iter()
            .any(|p| p.contains('*') || p.contains('?') || p.starts_with('!'))
        {
            continue;
        }
        // "Host web web2" means two names for the same server. Both are added.
        for pattern in &block.patterns {
            let hostname = block.host_name.clone().unwrap_or_else(|| pattern.clone());
            let user_inherited = block.user.is_none();
            entries.push(SshConfigEntry {
                label: pattern.clone(),
                hostname,
                port: block.port.unwrap_or(22),
                username: block
                    .user
                    .clone()
                    .unwrap_or_else(|| os_user.to_string()),
                user_inherited,
                key_path: block.identity.clone(),
            });
        }
    }

    entries
}

#[cfg(test)]
mod tests {
    use super::*;

    const SAMPLE: &str = r#"
# main work box
Host work
    HostName 10.0.0.10
    User deploy
    Port 2222
    IdentityFile ~/.ssh/id_ed25519

Host db
    HostName db.example.com
    User postgres

Host *
    ServerAliveInterval 60

Host web web2
    HostName web.example.com

Host wild?
    HostName nope.example.com

Match host *.example.com
    User shared
"#;

    #[test]
    fn parses_real_entries_and_skips_rules() {
        let entries = parse(SAMPLE, "bigyan");
        let labels: Vec<_> = entries.iter().map(|e| e.label.as_str()).collect();
        assert_eq!(labels, vec!["work", "db", "web", "web2"]);

        let work = &entries[0];
        assert_eq!(work.hostname, "10.0.0.10");
        assert_eq!(work.username, "deploy");
        assert_eq!(work.port, 2222);
        assert_eq!(work.key_path.as_deref(), Some("~/.ssh/id_ed25519"));
        assert!(!work.user_inherited);

        let db = &entries[1];
        assert_eq!(db.port, 22);
        assert!(!db.user_inherited);

        let web = &entries[2];
        assert_eq!(web.hostname, "web.example.com");
        assert!(web.user_inherited);
        assert_eq!(web.username, "bigyan");
    }

    #[test]
    fn empty_text_gives_nothing() {
        assert!(parse("", "user").is_empty());
        assert!(parse("# only a comment\n", "user").is_empty());
    }
}
