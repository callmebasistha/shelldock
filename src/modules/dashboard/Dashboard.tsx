import { Activity, Server, Terminal, Users } from "lucide-react";
import type { Host } from "../../lib/types";
import { IconButton } from "../../app/ui/IconButton";

type Props = {
  hosts: Host[];
  openHostIds: Set<string>;
  onConnect: (host: Host) => void;
  onNew: () => void;
};

export function Dashboard({ hosts, openHostIds, onConnect, onNew }: Props) {
  const groups = new Set(hosts.map((h) => h.group).filter(Boolean));
  const withSecret = hosts.filter((h) => h.hasSecret).length;

  return (
    <div className="dashboard">
      <header className="dashboard-head">
        <h1>Dashboard</h1>
        <p className="faint">Overview of your hosts and sessions.</p>
      </header>

      <div className="dashboard-stats">
        <div className="stat-card">
          <Server size={16} strokeWidth={1.8} aria-hidden />
          <div>
            <strong>{hosts.length}</strong>
            <span>Hosts</span>
          </div>
        </div>
        <div className="stat-card">
          <Users size={16} strokeWidth={1.8} aria-hidden />
          <div>
            <strong>{groups.size}</strong>
            <span>Groups</span>
          </div>
        </div>
        <div className="stat-card">
          <Terminal size={16} strokeWidth={1.8} aria-hidden />
          <div>
            <strong>{openHostIds.size}</strong>
            <span>Open sessions</span>
          </div>
        </div>
        <div className="stat-card">
          <Activity size={16} strokeWidth={1.8} aria-hidden />
          <div>
            <strong>{withSecret}</strong>
            <span>Saved passwords</span>
          </div>
        </div>
      </div>

      <section className="dashboard-section">
        <div className="dashboard-section-head">
          <h2>Hosts</h2>
          <button type="button" className="btn" onClick={onNew}>
            <IconButton icon={Server} label="New host" variant="plain" onClick={onNew} />
            New host
          </button>
        </div>
        {hosts.length === 0 ? (
          <p className="faint">No hosts yet. Add one to get started.</p>
        ) : (
          <ul className="dashboard-hosts">
            {hosts.slice(0, 12).map((host) => (
              <li key={host.id} className="dashboard-host">
                <div>
                  <strong>{host.label}</strong>
                  <span className="faint">
                    {host.username}@{host.hostname}
                    {host.port !== 22 ? `:${host.port}` : ""}
                  </span>
                </div>
                <button type="button" className="btn ghost" onClick={() => onConnect(host)}>
                  Connect
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}