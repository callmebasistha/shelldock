//! Permission set for plugins. No plugin host API exists in version 1.

#[allow(dead_code)]
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Permission {
    HostsRead,
    HostsWrite,
    SessionOpen,
    HealthProbe,
}