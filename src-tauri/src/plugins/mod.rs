//! Plugin permission model. No plugins ship in version 1.
//!
//! A plugin declares permissions in its manifest: `hosts:read`, `hosts:write`,
//! `session:open`, `health:probe`. There is no permission that returns a
//! password or a key. The host API given to plugins drops `auth` secrets
//! before it leaves the backend.

pub mod manifest;
