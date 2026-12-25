import { useSettings } from "../../app/providers/SettingsProvider";

const UI_FONTS = [
  { label: "System default", value: "-apple-system, BlinkMacSystemFont, \"Segoe UI\", Roboto, Ubuntu, \"Helvetica Neue\", Arial, sans-serif" },
  { label: "Inter", value: "\"Inter\", -apple-system, BlinkMacSystemFont, \"Segoe UI\", sans-serif" },
  { label: "SF Pro", value: "\"SF Pro Text\", -apple-system, BlinkMacSystemFont, sans-serif" },
];

const TERMINAL_FONTS = [
  { label: "SF Mono", value: "\"SF Mono\", ui-monospace, Menlo, Consolas, \"Liberation Mono\", monospace" },
  { label: "JetBrains Mono", value: "\"JetBrains Mono\", ui-monospace, Menlo, Consolas, monospace" },
  { label: "Fira Code", value: "\"Fira Code\", ui-monospace, Menlo, Consolas, monospace" },
  { label: "Cascadia Code", value: "\"Cascadia Code\", ui-monospace, Menlo, Consolas, monospace" },
];

export function FontSettings() {
  const { settings, update } = useSettings();
  if (!settings) return <p className="faint">Loading settings...</p>;

  return (
    <div className="form">
      <div className="field">
        <span>Interface font</span>
        <select
          value={settings.uiFont}
          onChange={(e) => void update({ uiFont: e.target.value })}
        >
          {UI_FONTS.map((f) => (
            <option key={f.label} value={f.value}>
              {f.label}
            </option>
          ))}
        </select>
      </div>

      <div className="field">
        <span>Interface font size ({settings.uiFontSize}px)</span>
        <input
          type="range"
          min={11}
          max={16}
          step={1}
          value={settings.uiFontSize}
          onChange={(e) => void update({ uiFontSize: Number(e.target.value) })}
        />
      </div>

      <div className="field">
        <span>Terminal font</span>
        <select
          value={settings.terminalFont}
          onChange={(e) => void update({ terminalFont: e.target.value })}
        >
          {TERMINAL_FONTS.map((f) => (
            <option key={f.label} value={f.value}>
              {f.label}
            </option>
          ))}
        </select>
      </div>

      <div className="field">
        <span>Terminal font size ({settings.terminalFontSize}px)</span>
        <input
          type="range"
          min={10}
          max={18}
          step={1}
          value={settings.terminalFontSize}
          onChange={(e) => void update({ terminalFontSize: Number(e.target.value) })}
        />
      </div>
    </div>
  );
}