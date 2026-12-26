//! Host storage: one JSON file in the app config dir.
//!
//! Saves are atomic (temp file + rename) and the file is owner-only on Unix.
//! No secret is ever written here. Secrets live in the OS keychain.

use std::fs;
use std::io::Write;
use std::path::PathBuf;

use serde::{Deserialize, Serialize};

use super::model::{validate_group_name, Host, HostInput};

const FILE_VERSION: u32 = 1;

#[derive(Debug, Serialize, Deserialize)]
struct HostFile {
    #[serde(default = "default_version")]
    version: u32,
    #[serde(default)]
    hosts: Vec<Host>,
}

fn default_version() -> u32 {
    FILE_VERSION
}

pub struct HostStore {
    path: PathBuf,
    hosts: Vec<Host>,
}

impl HostStore {
    pub fn open(path: PathBuf) -> Result<Self, String> {
        let hosts = if path.exists() {
            let raw = fs::read_to_string(&path)
                .map_err(|e| format!("Cannot read the host file: {e}"))?;
            if raw.trim().is_empty() {
                Vec::new()
            } else {
                let file: HostFile = serde_json::from_str(&raw)
                    .map_err(|e| format!("The host file is damaged: {e}"))?;
                file.hosts
            }
        } else {
            Vec::new()
        };

        Ok(Self { path, hosts })
    }

    pub fn list(&self) -> Vec<Host> {
        self.hosts.clone()
    }

    fn make_host(input: HostInput) -> Host {
        Host {
            id: new_id(),
            label: input.label,
            hostname: input.hostname,
            port: input.port,
            username: input.username,
            group: input.group,
            auth: input.auth,
            key_path: input.key_path,
            color: input.color,
            notes: input.notes,
            proxy_jump: input.proxy_jump,
            local_forwards: input.local_forwards,
            remote_forwards: input.remote_forwards,
            dynamic_forwards: input.dynamic_forwards,
            extra_options: input.extra_options,
            has_secret: false,
        }
    }

    pub fn create(&mut self, input: HostInput) -> Result<Host, String> {
        let host = Self::make_host(input.validated()?);
        self.hosts.push(host.clone());
        self.save()?;
        Ok(host)
    }

    /// Add many hosts in one write. Every input is checked before the first write,
    /// so a bad entry leaves the list as it was.
    pub fn create_many(&mut self, inputs: Vec<HostInput>) -> Result<Vec<Host>, String> {
        let mut checked = Vec::with_capacity(inputs.len());
        for input in inputs {
            checked.push(input.validated()?);
        }
        let created: Vec<Host> = checked.into_iter().map(Self::make_host).collect();
        self.hosts.extend(created.iter().cloned());
        self.save()?;
        Ok(created)
    }

    pub fn update(&mut self, id: &str, input: HostInput) -> Result<Host, String> {
        let input = input.validated()?;
        let slot = self
            .hosts
            .iter_mut()
            .find(|h| h.id == id)
            .ok_or_else(|| "Host not found.".to_string())?;

        slot.label = input.label;
        slot.hostname = input.hostname;
        slot.port = input.port;
        slot.username = input.username;
        slot.group = input.group;
        slot.auth = input.auth;
        slot.key_path = input.key_path;
        slot.color = input.color;
        slot.notes = input.notes;
        slot.proxy_jump = input.proxy_jump;
        slot.local_forwards = input.local_forwards;
        slot.remote_forwards = input.remote_forwards;
        slot.dynamic_forwards = input.dynamic_forwards;
        slot.extra_options = input.extra_options;

        let updated = slot.clone();
        self.save()?;
        Ok(updated)
    }

    pub fn duplicate(&mut self, id: &str) -> Result<Host, String> {
        let source = self
            .hosts
            .iter()
            .find(|h| h.id == id)
            .cloned()
            .ok_or_else(|| "Host not found.".to_string())?;

        let copy = Host {
            id: new_id(),
            label: format!("{} copy", source.label),
            has_secret: false,
            ..source
        };
        self.hosts.push(copy.clone());
        self.save()?;
        Ok(copy)
    }

    /// Rename a group on every host that uses it. Returns the full host list.
    pub fn rename_group(&mut self, from: &str, to: &str) -> Result<Vec<Host>, String> {
        let to = validate_group_name(to)?;
        if self.hosts.iter().all(|h| h.group.as_deref() != Some(from)) {
            return Err("Group not found.".into());
        }
        if to == from {
            return Ok(self.list());
        }
        if self.hosts.iter().any(|h| h.group.as_deref() == Some(to.as_str())) {
            return Err("A group with that name already exists.".into());
        }
        for host in &mut self.hosts {
            if host.group.as_deref() == Some(from) {
                host.group = Some(to.clone());
            }
        }
        self.save()?;
        Ok(self.list())
    }

    /// Remove a group. Its hosts stay, without a group. Returns the full host list.
    pub fn delete_group(&mut self, name: &str) -> Result<Vec<Host>, String> {
        if self.hosts.iter().all(|h| h.group.as_deref() != Some(name)) {
            return Err("Group not found.".into());
        }
        for host in &mut self.hosts {
            if host.group.as_deref() == Some(name) {
                host.group = None;
            }
        }
        self.save()?;
        Ok(self.list())
    }

    /// Finds one host. Used before a keychain write, so a bad id fails first.
    pub fn get(&self, id: &str) -> Result<Host, String> {
        self.hosts
            .iter()
            .find(|h| h.id == id)
            .cloned()
            .ok_or_else(|| "Host not found.".to_string())
    }

    /// Sets the "password in keychain" flag. The secret itself is not here.
    pub fn set_has_secret(&mut self, id: &str, has_secret: bool) -> Result<Host, String> {
        let slot = self
            .hosts
            .iter_mut()
            .find(|h| h.id == id)
            .ok_or_else(|| "Host not found.".to_string())?;
        slot.with_secret(has_secret);
        let host = slot.clone();
        self.save()?;
        Ok(host)
    }

    pub fn delete(&mut self, id: &str) -> Result<(), String> {
        let before = self.hosts.len();
        self.hosts.retain(|h| h.id != id);
        if self.hosts.len() == before {
            return Err("Host not found.".to_string());
        }
        self.save()
    }

    fn save(&self) -> Result<(), String> {
        let file = HostFile {
            version: FILE_VERSION,
            hosts: self.hosts.clone(),
        };
        let json = serde_json::to_string_pretty(&file)
            .map_err(|e| format!("Cannot write the host file: {e}"))?;

        if let Some(dir) = self.path.parent() {
            fs::create_dir_all(dir).map_err(|e| format!("Cannot create {dir:?}: {e}"))?;
        }

        let tmp = self.path.with_extension("json.tmp");
        {
            let mut f = fs::File::create(&tmp)
                .map_err(|e| format!("Cannot write the host file: {e}"))?;
            f.write_all(json.as_bytes())
                .map_err(|e| format!("Cannot write the host file: {e}"))?;
            f.sync_all()
                .map_err(|e| format!("Cannot write the host file: {e}"))?;
        }

        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            let _ = fs::set_permissions(&tmp, fs::Permissions::from_mode(0o600));
        }

        fs::rename(&tmp, &self.path).map_err(|e| format!("Cannot replace the host file: {e}"))
    }
}

fn new_id() -> String {
    uuid::Uuid::new_v4().to_string()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::core::hosts::model::AuthKind;

    fn temp_store() -> (HostStore, PathBuf) {
        let dir = std::env::temp_dir().join(format!("shelldock-test-{}", new_id()));
        let path = dir.join("hosts.json");
        let store = HostStore::open(path.clone()).expect("store opens");
        (store, path)
    }

    fn input(label: &str) -> HostInput {
        HostInput {
            label: label.into(),
            hostname: "10.0.0.5".into(),
            port: 22,
            username: "deploy".into(),
            group: Some("Work".into()),
            auth: AuthKind::Agent,
            key_path: None,
            color: None,
            notes: None,
            proxy_jump: None,
            local_forwards: Vec::new(),
            remote_forwards: Vec::new(),
            dynamic_forwards: Vec::new(),
            extra_options: Vec::new(),
        }
    }

    #[test]
    fn create_duplicate_delete_and_reload() {
        let (mut store, path) = temp_store();

        let host = store.create(input("web-1")).unwrap();
        assert_eq!(host.username, "deploy");
        assert_eq!(store.list().len(), 1);

        let copy = store.duplicate(&host.id).unwrap();
        assert_eq!(copy.label, "web-1 copy");
        assert_ne!(copy.id, host.id);
        assert_eq!(store.list().len(), 2);

        store.update(&copy.id, input("web-2")).unwrap();

        let reopened = HostStore::open(path.clone()).unwrap();
        assert_eq!(reopened.list().len(), 2);
        assert!(reopened.list().iter().any(|h| h.label == "web-2"));

        store.delete(&host.id).unwrap();
        assert_eq!(store.list().len(), 1);
        assert!(store.delete(&host.id).is_err());

        let _ = std::fs::remove_dir_all(path.parent().unwrap());
    }

    #[test]
    fn groups_rename_and_delete() {
        let (mut store, path) = temp_store();

        let a = store.create(input("a")).unwrap();
        let mut other = input("b");
        other.group = Some("Ops".into());
        let b = store.create(other).unwrap();

        let renamed = store.rename_group("Work", "Prod").unwrap();
        assert!(renamed.iter().any(|h| h.id == a.id && h.group.as_deref() == Some("Prod")));
        assert!(renamed.iter().any(|h| h.id == b.id && h.group.as_deref() == Some("Ops")));

        // A group name already in use is refused.
        assert!(store.rename_group("Prod", "Ops").is_err());
        // An empty name is refused.
        assert!(store.rename_group("Prod", "  ").is_err());

        let after = store.delete_group("Prod").unwrap();
        assert!(after.iter().all(|h| h.group.as_deref() != Some("Prod")));
        assert_eq!(after.len(), 2);

        let reopened = HostStore::open(path.clone()).unwrap();
        assert_eq!(reopened.list().len(), 2);
        assert!(reopened.list().iter().all(|h| h.group.as_deref() != Some("Prod")));

        let _ = std::fs::remove_dir_all(path.parent().unwrap());
    }

    #[test]
    fn secret_flag_round_trip_and_old_file() {
        let (mut store, path) = temp_store();

        let host = store.create(input("web")).unwrap();
        assert!(!host.has_secret);

        let flagged = store.set_has_secret(&host.id, true).unwrap();
        assert!(flagged.has_secret);
        // A copy never inherits the keychain entry of the source host.
        let copy = store.duplicate(&host.id).unwrap();
        assert!(!copy.has_secret);

        assert!(store.set_has_secret("no-such-host", true).is_err());

        let reopened = HostStore::open(path.clone()).unwrap();
        assert!(reopened.list().iter().any(|h| h.id == host.id && h.has_secret));

        // A host file written before the flag existed still loads.
        std::fs::write(
            &path,
            r#"{"version":1,"hosts":[{"id":"a","label":"a","hostname":"h","port":22,"username":"u","group":null,"auth":"agent","keyPath":null,"color":null,"notes":null}]}"#,
        )
        .unwrap();
        let old = HostStore::open(path.clone()).unwrap();
        assert!(!old.list()[0].has_secret);

        let _ = std::fs::remove_dir_all(path.parent().unwrap());
    }

    #[test]
    fn bad_input_is_refused() {
        let (mut store, _path) = temp_store();

        let mut shell = input("bad");
        shell.hostname = "host; rm -rf /".into();
        assert!(store.create(shell).is_err());

        let mut dash = input("bad");
        dash.username = "-oProxyCommand=x".into();
        assert!(store.create(dash).is_err());

        let mut key = input("bad");
        key.auth = AuthKind::Key;
        key.key_path = None;
        assert!(store.create(key).is_err());

        assert!(store.list().is_empty());
    }
}
