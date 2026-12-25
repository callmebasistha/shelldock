import { isMac } from "../../lib/ipc";

const mod = isMac ? "Cmd" : "Ctrl";

const SHORTCUTS = [
  { keys: `${mod}+K`, action: "Open quick connect" },
  { keys: `${mod}+F`, action: "Find in terminal" },
  { keys: isMac ? "Cmd+C" : "Ctrl+Shift+C", action: "Copy selection" },
  { keys: isMac ? "Cmd+V" : "Ctrl+Shift+V", action: "Paste" },
  { keys: "Middle click", action: "Paste" },
  { keys: "Right click", action: "Open terminal menu" },
  { keys: "Double click host", action: "Connect" },
  { keys: "Esc", action: "Close dialog or search" },
];

export function ShortcutSettings() {
  return (
    <div className="shortcut-list">
      {SHORTCUTS.map((s) => (
        <div key={s.action} className="shortcut-row">
          <kbd className="kbd">{s.keys}</kbd>
          <span>{s.action}</span>
        </div>
      ))}
      <p className="form-hint">
        Shortcut editing will come in a later version. These are the defaults.
      </p>
    </div>
  );
}