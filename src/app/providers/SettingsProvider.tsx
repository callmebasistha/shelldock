import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { getSettings, saveSettings } from "../../lib/ipc";
import type { Settings } from "../../lib/types";
import { useTheme } from "./ThemeProvider";

type SettingsContextValue = {
  settings: Settings | null;
  loading: boolean;
  update: (next: Partial<Settings>) => Promise<void>;
};

const SettingsContext = createContext<SettingsContextValue | null>(null);

const DEFAULTS: Settings = {
  theme: "dark",
  uiFont: "-apple-system, BlinkMacSystemFont, \"Segoe UI\", Roboto, Ubuntu, \"Helvetica Neue\", Arial, sans-serif",
  uiFontSize: 13,
  terminalFont: "\"SF Mono\", ui-monospace, Menlo, Consolas, \"Liberation Mono\", monospace",
  terminalFontSize: 13,
  snippets: [],
  plugins: [
    { id: "aws-ssm", enabled: false },
    { id: "hetzner-cloud", enabled: false },
    { id: "host-health", enabled: false },
    { id: "docker", enabled: false },
    { id: "tomcat-deploy", enabled: false },
  ],
};

export function SettingsProvider({ children }: { children: ReactNode }) {
  const theme = useTheme();
  const [settings, setSettings] = useState<Settings | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const loaded = await getSettings();
        if (cancelled) return;
        setSettings(loaded);
      } catch {
        if (!cancelled) setSettings(DEFAULTS);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Apply theme and fonts whenever settings change.
  useEffect(() => {
    if (!settings) return;
    if (settings.theme === "light" || settings.theme === "dark" || settings.theme === "system") {
      theme.setMode(settings.theme as "light" | "dark" | "system");
    }
    document.documentElement.style.setProperty("--font-ui", settings.uiFont);
    document.body.style.fontSize = `${settings.uiFontSize}px`;
  }, [settings, theme]);

  const update = useCallback(
    async (next: Partial<Settings>) => {
      setSettings((prev) => {
        const base = prev ?? DEFAULTS;
        const merged = { ...base, ...next };
        void saveSettings(merged).catch(() => {});
        return merged;
      });
    },
    [],
  );

  const value = useMemo(() => ({ settings, loading, update }), [settings, loading, update]);

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings(): SettingsContextValue {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error("useSettings must be used inside SettingsProvider");
  return ctx;
}