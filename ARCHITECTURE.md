# ShellDock Architecture

## Rules

1. The Rust core stays small. Each feature is a folder in `src-tauri/src/core/`
   with a matching thin command file in `src-tauri/src/commands/`.
2. The frontend has one module folder per feature in `src/modules/`.
3. Tauri commands take and return plain serde structs. The same names live in
   `src/lib/types.ts`.
4. Secrets stay in the OS keychain. No secret goes to disk, a log line, the
   environment, or a plugin.
5. No shell string is built from user input. Arguments go to `CommandBuilder`
   one by one.

## Data flow

```
React module  ->  lib/ipc.ts (typed invoke)  ->  commands/<module>.rs
                                              ->  core/<module>/...
                                                   |
                        JSON files in app config dir (hosts, settings)
                        OS keychain (passwords, passphrases)
```

## Files on disk

| File | Contents | Secret? |
| --- | --- | --- |
| `<app config>/hosts.json` | host list, groups, auth type, key path | no |
| `<app config>/settings.json` | theme, font, shortcuts | no |
| `<app config>/known_hosts` | fingerprints confirmed by the user | no |
| OS keychain, service `shelldock` | password or key passphrase, account = host id | yes |

## Plugin contract (later)

A plugin declares permissions in its manifest: `hosts:read`, `hosts:write`,
`session:open`, `health:probe`. There is no permission that returns a password
or a key. The host API given to plugins drops `auth` secrets before it leaves
the backend.
