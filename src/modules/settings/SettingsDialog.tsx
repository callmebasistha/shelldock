import { useState } from "react";
import { Dialog } from "../../app/ui/Dialog";
import { useSettings } from "../../app/providers/SettingsProvider";
import { useTheme } from "../../app/providers/ThemeProvider";
import { FontSettings } from "./FontSettings";
import { PluginSettings } from "./PluginSettings";
import { ShortcutSettings } from "./ShortcutSettings";

type Props = {
  onClose: () => void;
};

type Tab = "appearance" | "fonts" | "shortcuts" | "plugins";

export function SettingsDialog({ onClose }: Props) {
  const [tab, setTab] = useState<Tab>("appearance");
  const { settings } = useSettings();
  const { mode, setMode } = useTheme();

  return (
    <Dialog title="Settings" onClose={onClose} width={520}>
      <div className="settings">
        <div className="settings-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            className={`settings-tab${tab === "appearance" ? " active" : ""}`}
            onClick={() => setTab("appearance")}
          >
            Appearance
          </button>
          <button
            type="button"
            role="tab"
            className={`settings-tab${tab === "fonts" ? " active" : ""}`}
            onClick={() => setTab("fonts")}
          >
            Fonts
          </button>
          <button
            type="button"
            role="tab"
            className={`settings-tab${tab === "shortcuts" ? " active" : ""}`}
            onClick={() => setTab("shortcuts")}
          >
            Shortcuts
          </button>
          <button
            type="button"
            role="tab"
            className={`settings-tab${tab === "plugins" ? " active" : ""}`}
            onClick={() => setTab("plugins")}
          >
            Plugins
          </button>
        </div>

        <div className="settings-body">
          {tab === "appearance" ? (
            <div className="field">
              <span>Theme</span>
              <select value={mode} onChange={(e) => setMode(e.target.value as "light" | "dark" | "system")}>
                <option value="dark">Dark</option>
                <option value="light">Light</option>
                <option value="system">System</option>
              </select>
              <p className="form-hint">Warm ink and copper. No blue or purple gradients.</p>
            </div>
          ) : null}

          {tab === "fonts" ? <FontSettings /> : null}

          {tab === "shortcuts" ? <ShortcutSettings /> : null}

          {tab === "plugins" ? <PluginSettings /> : null}
        </div>

        <p className="form-hint settings-note">
          Settings are saved to your config folder. {settings ? "Synced." : "Loading..."}
        </p>
      </div>
    </Dialog>
  );
}