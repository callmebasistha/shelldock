//! Host model and input checks.
//!
//! Every value here is used to build an ssh argument later, so validation is
//! strict and happens on the Rust side, not in the UI.

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum AuthKind {
    Password,
    Key,
    Agent,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Host {
    pub id: String,
    pub label: String,
    pub hostname: String,
    pub port: u16,
    pub username: String,
    pub group: Option<String>,
    pub auth: AuthKind,
    pub key_path: Option<String>,
    pub color: Option<String>,
    pub notes: Option<String>,
    /// Optional jump host spec, e.g. "user@bastion:22". Passed to ssh as -J.
    #[serde(default)]
    pub proxy_jump: Option<String>,
    #[serde(default)]
    pub local_forwards: Vec<String>,
    #[serde(default)]
    pub remote_forwards: Vec<String>,
    #[serde(default)]
    pub dynamic_forwards: Vec<String>,
    #[serde(default)]
    pub extra_options: Vec<String>,
    /// True when a password for this host sits in the keychain. A flag only,
    /// never the secret. Not part of `HostInput`: the UI cannot set it.
    #[serde(default)]
    pub has_secret: bool,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HostInput {
    pub label: String,
    pub hostname: String,
    pub port: u16,
    pub username: String,
    pub group: Option<String>,
    pub auth: AuthKind,
    pub key_path: Option<String>,
    pub color: Option<String>,
    pub notes: Option<String>,
    #[serde(default)]
    pub proxy_jump: Option<String>,
    #[serde(default)]
    pub local_forwards: Vec<String>,
    #[serde(default)]
    pub remote_forwards: Vec<String>,
    #[serde(default)]
    pub dynamic_forwards: Vec<String>,
    #[serde(default)]
    pub extra_options: Vec<String>,
}

fn clean(value: &str) -> String {
    value.trim().to_string()
}

fn has_control_chars(value: &str) -> bool {
    value.chars().any(|c| c.is_control())
}

/// Host values become ssh arguments later. These checks live here so both the
/// store and the ssh command builder use the same rule.
pub(crate) fn hostname_ok(value: &str) -> bool {
    !value.is_empty()
        && value.len() <= 253
        && !value.starts_with('-')
        && value
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '-' | '_' | ':' | '[' | ']'))
}

pub(crate) fn username_ok(value: &str) -> bool {
    !value.is_empty()
        && value.len() <= 64
        && !value.starts_with('-')
        && value
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '_' | '-'))
}

/// Group names are plain labels. Returns the trimmed name, or a message.
pub fn validate_group_name(name: &str) -> Result<String, String> {
    let name = clean(name);
    if name.is_empty() {
        return Err("Group name is required.".into());
    }
    if name.chars().count() > 64 {
        return Err("Group name is too long (64 characters max).".into());
    }
    if has_control_chars(&name) {
        return Err("Group name has an invalid character.".into());
    }
    Ok(name)
}

impl Host {
    /// The host with the keychain flag set. Callers save the result.
    pub fn with_secret(&mut self, has_secret: bool) {
        self.has_secret = has_secret;
    }

    /// A password needs the keychain. Nothing else takes one.
    pub fn accepts_password(&self) -> bool {
        self.auth == AuthKind::Password
    }
}

impl HostInput {
    /// Returns the trimmed input, or a message for the first bad field.
    pub fn validated(mut self) -> Result<Self, String> {
        self.label = clean(&self.label);
        self.hostname = clean(&self.hostname);
        self.username = clean(&self.username);

        if self.label.is_empty() {
            return Err("Name is required.".into());
        }
        if self.label.chars().count() > 80 {
            return Err("Name is too long (80 characters max).".into());
        }
        if has_control_chars(&self.label) {
            return Err("Name has an invalid character.".into());
        }

        if self.hostname.is_empty() {
            return Err("Host address is required.".into());
        }
        if self.hostname.chars().count() > 253 {
            return Err("Host address is too long.".into());
        }
        if !hostname_ok(&self.hostname) {
            return Err("Host address has an invalid character.".into());
        }

        if self.username.is_empty() {
            return Err("User is required.".into());
        }
        if self.username.chars().count() > 64 {
            return Err("User is too long.".into());
        }
        if !username_ok(&self.username) {
            return Err("User has an invalid character.".into());
        }

        if self.port == 0 {
            return Err("Port must be between 1 and 65535.".into());
        }

        self.group = match self.group {
            Some(g) if g.trim().is_empty() => None,
            Some(g) => Some(validate_group_name(&g)?),
            None => None,
        };

        self.key_path = match self.key_path {
            Some(p) => {
                let p = clean(&p);
                if p.is_empty() {
                    None
                } else {
                    Some(p)
                }
            }
            None => None,
        };

        if self.auth == AuthKind::Key && self.key_path.is_none() {
            return Err("Key login needs a private key file.".into());
        }

        self.notes = self.notes.and_then(|n| {
            let n = n.trim().to_string();
            if n.is_empty() {
                None
            } else {
                Some(n)
            }
        });

        self.proxy_jump = match self.proxy_jump {
            Some(p) => {
                let p = clean(&p);
                if p.is_empty() {
                    None
                } else if has_control_chars(&p) {
                    return Err("Jump host has an invalid character.".into());
                } else {
                    Some(p)
                }
            }
            None => None,
        };

        for list in [&mut self.local_forwards, &mut self.remote_forwards, &mut self.dynamic_forwards] {
            let mut cleaned = Vec::new();
            for item in list.drain(..) {
                let item = clean(&item);
                if item.is_empty() {
                    continue;
                }
                if has_control_chars(&item) {
                    return Err("Port forward has an invalid character.".into());
                }
                cleaned.push(item);
            }
            *list = cleaned;
        }

        let mut cleaned = Vec::new();
        for item in self.extra_options.drain(..) {
            let item = clean(&item);
            if item.is_empty() {
                continue;
            }
            if has_control_chars(&item) {
                return Err("SSH option has an invalid character.".into());
            }
            cleaned.push(item);
        }
        self.extra_options = cleaned;

        self.color = self.color.and_then(|c| {
            let c = clean(&c);
            if c.len() == 7 && c.starts_with('#') && c[1..].chars().all(|ch| ch.is_ascii_hexdigit()) {
                Some(c)
            } else {
                None
            }
        });

        Ok(self)
    }
}
