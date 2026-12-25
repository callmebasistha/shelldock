# ShellDock — Version 1 Plan

Lightweight desktop SSH client. Tauri 2 + React + TypeScript + xterm.js.
Rust backend runs the system `ssh` command through portable-pty.

## Folder structure

```
ShellDock/
├─ package.json
├─ pnpm-lock.yaml
├─ index.html
├─ vite.config.ts
├─ tsconfig.json
├─ PLAN.md
├─ ARCHITECTURE.md
├─ .github/workflows/release.yml      # build dmg / msi / deb / rpm / AppImage
├─ src/                               # React frontend
│  ├─ main.tsx
│  ├─ App.tsx
│  ├─ app/
│  │  ├─ layout/
│  │  │  ├─ AppShell.tsx              # title bar, sidebar slot, main slot
│  │  │  ├─ Sidebar.tsx
│  │  │  └─ StatusBar.tsx             # (v2: customizable)
│  │  └─ providers/
│  │     ├─ ThemeProvider.tsx
│  │     ├─ SettingsProvider.tsx
│  │     └─ ToastProvider.tsx
│  ├─ modules/                        # one folder per feature
│  │  ├─ hosts/
│  │  │  ├─ HostList.tsx
│  │  │  ├─ HostSearch.tsx
│  │  │  ├─ HostEditor.tsx             # add / edit / duplicate
│  │  │  ├─ GroupPicker.tsx
│  │  │  └─ ImportSshConfigDialog.tsx
│  │  ├─ terminal/
│  │  │  ├─ TerminalTabs.tsx
│  │  │  ├─ TerminalView.tsx           # xterm.js
│  │  │  ├─ SearchBar.tsx              # scrollback search
│  │  │  ├─ ReconnectBar.tsx
│  │  │  └─ useSession.ts
│  │  ├─ quickconnect/
│  │  │  └─ QuickConnect.tsx           # Ctrl/Cmd+K
│  │  ├─ settings/
│  │  │  ├─ SettingsDialog.tsx
│  │  │  ├─ FontSettings.tsx
│  │  │  └─ ShortcutSettings.tsx
│  │  └─ themes/
│  │     ├─ appThemes.ts
│  │     └─ terminalSchemes.ts
│  ├─ lib/
│  │  ├─ ipc.ts                        # typed invoke() wrapper
│  │  ├─ shortcuts.ts
│  │  └─ types.ts                      # shared with Rust (serde names)
│  └─ styles/
│     ├─ global.css
│     └─ tokens.css                    # light / dark variables
└─ src-tauri/
   ├─ Cargo.toml
   ├─ tauri.conf.json
   ├─ build.rs
   ├─ icons/
   └─ src/
      ├─ main.rs
      ├─ lib.rs                        # setup + command registration
      ├─ state.rs                      # AppState: hosts, sessions, settings
      ├─ commands/                     # thin layer, one file per module
      │  ├─ hosts.rs
      │  ├─ sessions.rs
      │  ├─ import.rs
      │  ├─ settings.rs
      │  └─ secrets.rs
      ├─ core/
      │  ├─ hosts/
      │  │  ├─ model.rs                # Host, Group, HostAuth
      │  │  ├─ store.rs                # JSON file read/write, atomic save
      │  │  └─ search.rs
      │  ├─ ssh/
      │  │  ├─ command.rs              # builds ArgVEC, never a shell string
      │  │  ├─ pty.rs                  # portable-pty session, stream to UI
      │  │  ├─ fingerprint.rs          # ssh-keyscan + SHA256 compare
      │  │  └─ known_hosts.rs          # app-owned known_hosts file
      │  ├─ secrets/
      │  │  └─ keychain.rs             # keyring crate, service "shelldock"
      │  └─ settings/
      │     └─ store.rs
      └─ plugins/
         └─ manifest.rs                # permission model, no plugins in v1
```

## Data and secrets

- Hosts: `hosts.json` in the app config dir. Atomic write (temp file + rename).
- Settings: `settings.json` in the same dir.
- Secrets: OS keychain only. Service `shelldock`, account = host id.
  `hosts.json` holds `auth: "key" | "password"`, the key path, and a flag
  `hasSecret: true` (a password for this host is in the keychain). It never
  holds a password or a key body.

## SSH call safety

- One function, `core/ssh/command.rs`, makes the argument vector.
- `portable-pty` `CommandBuilder` gets args one by one. No string join, no shell.
- Port and user are validated (digits, safe chars). Paths are passed as args.
- `-o UserKnownHostsFile=<app config>/known_hosts` and
  `-o StrictHostKeyChecking=yes` after the fingerprint is confirmed.
- Unknown host: ShellDock runs `ssh-keyscan`, shows the SHA256 fingerprint,
  the user accepts, and we save the line to our own `known_hosts`.
- Changed fingerprint: red dialog, host is blocked until the user clears the
  saved key. We never run ssh with `StrictHostKeyChecking=no`.

## Password login

The password stays in the keychain. The backend watches the pty output for the
`password:` prompt and writes the keychain value into the pty. The password
never touches the disk and never goes into an env var or a script.

## Build order (one feature per step, I report how to run and test each)

1. Scaffold: Tauri 2 + Vite + React + TS. App shell, light/dark tokens.
2. Host store: JSON file, add / edit / duplicate / delete.
3. Groups and host search.
4. Import from `~/.ssh/config` (read only, no write back to that file).
5. Keychain secrets and key / password login.
6. Terminal: portable-pty + xterm.js, tabs, copy/paste, scrollback search, reconnect.
7. Fingerprint check and change warning.
8. Quick connect with Ctrl/Cmd+K.
9. Settings: font, theme, shortcuts.
10. Installers, then report installer sizes and memory use.

## Installers — what this machine can and cannot build

- macOS `.dmg` (arm64): buildable here.
- Linux `.deb`, `.rpm`, `.AppImage`: need a Linux machine or CI.
- Windows `.msi`, `.exe`: need Windows or CI.

I will add a GitHub Actions workflow that builds all four on their own runners.
I cannot produce the Linux and Windows installers on this Mac, and I will say so
in the report.

## Structure kept ready for later (no code in v1)

- `modules/sftp`, `modules/panes`, `modules/snippets`, `modules/tunnel`,
  `modules/dashboard`, `modules/plugins` — created as empty folders with a README.
- Plugin permission set: `hosts:read`, `hosts:write`, `session:open`,
  `health:probe`. No permission grants `secret:read`. The backend API for
  plugins never returns a password or a key.
