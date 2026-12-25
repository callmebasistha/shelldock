# ShellDock

Lightweight desktop SSH client. Tauri 2, React, TypeScript, xterm.js.
Rust backend runs the system `ssh` command through a pseudo-terminal.
Hosts live in one local JSON file. Secrets stay in the OS keychain.

## Requirements

- Node 20 or newer, pnpm 10
- Rust stable (rustup). `cargo` must be on your PATH.
- On macOS: Xcode Command Line Tools. On Linux: `libwebkit2gtk-4.1-dev`,
  `libayatana-appindicator3-dev`, `librsvg2-dev`, `build-essential`.

## Run in development

```
pnpm install
pnpm tauri dev
```

## Build the installers

```
pnpm tauri build
```

The macOS `.dmg` and `.app` land in `src-tauri/target/release/bundle/`.
Linux and Windows installers must be built on those systems (see
`.github/workflows/release.yml`).

## Terminal

Select a host and click **Connect**, or double-click it in the list. The host
opens in a tab. Closing a tab ends its ssh session. If ssh exits, the tab shows
the exit code and a **Reconnect** button.

| Action | macOS | Windows / Linux |
| --- | --- | --- |
| Copy selection | `Cmd+C` | `Ctrl+Shift+C` |
| Paste | `Cmd+V` | `Ctrl+Shift+V` |
| Find in scrollback | `Cmd+F` | `Ctrl+Shift+F` |
| Close search | `Esc` | `Esc` |

Right-click the terminal for Copy, Paste, Find and Clear. A saved host password
is read from the keychain at the ssh password prompt. It is not shown in the
terminal or sent to the webview.

## Host keys

ShellDock keeps its own `known_hosts` file in the app config dir. The first
time you connect to a host, ShellDock scans its key with `ssh-keyscan` and
shows the SHA256 fingerprint. You must trust it before ShellDock saves it.
If the key later changes, ShellDock shows a red warning and blocks the
connection until you remove the saved key. ShellDock never runs ssh with
host checking turned off.

## Checks

```
pnpm build                 # type check and frontend build
cargo test --manifest-path src-tauri/Cargo.toml
```

## Where data lives

| OS | Host file |
| --- | --- |
| macOS | `~/Library/Application Support/com.shelldock.app/hosts.json` |
| Linux | `~/.config/com.shelldock.app/hosts.json` |
| Windows | `%APPDATA%\com.shelldock.app\hosts.json` |

Passwords and key passphrases never go in that file. They use the OS keychain.


## Version 1 report

Measured on macOS arm64 (Apple Silicon), release build:

- App bundle: 3.41 MiB
- Disk image (.dmg): 1.81 MiB
- Idle memory (RSS, main process): about 98 MB with no open terminal
- Frontend bundle: 648.73 kB (182.45 kB gzipped)
- Backend tests: 11 passing

