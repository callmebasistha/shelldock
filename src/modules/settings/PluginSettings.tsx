import { useSettings } from "../../app/providers/SettingsProvider";

const labels: Record<string, string> = {
  "aws-ssm": "AWS SSM",
  "hetzner-cloud": "Hetzner Cloud",
  "host-health": "Host health",
  docker: "Docker",
  "tomcat-deploy": "Tomcat WAR deploy",
};

export function PluginSettings() {
  const { settings, update } = useSettings();
  const plugins = settings?.plugins ?? [];

  const toggle = async (id: string) => {
    const next = plugins.map((p) =>
      p.id === id ? { ...p, enabled: !p.enabled } : p,
    );
    await update({ plugins: next });
  };

  return (
    <div className="plugin-settings">
      <p className="form-hint">
        Plugins are not implemented yet. These toggles store your choice for later.
      </p>
      <ul className="plugin-list">
        {plugins.map((plugin) => (
          <li key={plugin.id} className="plugin-row">
            <label>
              <input
                type="checkbox"
                checked={plugin.enabled}
                onChange={() => void toggle(plugin.id)}
              />
              {labels[plugin.id] ?? plugin.id}
            </label>
          </li>
        ))}
      </ul>
    </div>
  );
}