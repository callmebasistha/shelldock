import { Copy, FolderOpen, KeyRound, Pencil, Terminal, Trash2 } from "lucide-react";
import { IconButton } from "../../app/ui/IconButton";
import type { Host } from "../../lib/types";

type Props = {
  host: Host;
  onConnect: () => void;
  onSftp: () => void;
  onEdit: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
};

const authLabel: Record<Host["auth"], string> = {
  key: "Private key",
  agent: "SSH agent",
  password: "Password",
};

export function HostDetail({ host, onConnect, onSftp, onEdit, onDuplicate, onDelete }: Props) {
  return (
    <section className="host-detail">
      <header className="host-detail-head">
        <div>
          <h1>{host.label}</h1>
          <p className="mono host-target-line">
            {host.username}@{host.hostname}:{host.port}
          </p>
        </div>
        <div className="host-detail-actions">
          <IconButton icon={Pencil} label="Edit host" onClick={onEdit} />
          <IconButton icon={Copy} label="Duplicate host" onClick={onDuplicate} />
          <IconButton icon={Trash2} label="Delete host" variant="danger" onClick={onDelete} />
          <button type="button" className="btn primary" onClick={onConnect}>
            <Terminal size={13} strokeWidth={2} aria-hidden /> Connect
          </button>
          <button type="button" className="btn" onClick={onSftp}>
            <FolderOpen size={13} strokeWidth={2} aria-hidden /> Files
          </button>
        </div>
      </header>

      <dl className="host-facts">
        <div>
          <dt>Host</dt>
          <dd className="mono">{host.hostname}</dd>
        </div>
        <div>
          <dt>User</dt>
          <dd className="mono">{host.username}</dd>
        </div>
        <div>
          <dt>Port</dt>
          <dd className="mono">{host.port}</dd>
        </div>
        <div>
          <dt>Login</dt>
          <dd>{authLabel[host.auth]}</dd>
        </div>
        <div>
          <dt>Group</dt>
          <dd>{host.group ?? <span className="faint">None</span>}</dd>
        </div>
        {host.auth === "key" ? (
          <div>
            <dt>Key file</dt>
            <dd className="mono">{host.keyPath ?? "Not set"}</dd>
          </div>
        ) : null}
        {host.proxyJump ? (
          <div>
            <dt>Jump host</dt>
            <dd className="mono">{host.proxyJump}</dd>
          </div>
        ) : null}
        {host.localForwards.length ? (
          <div>
            <dt>Local forwards</dt>
            <dd className="mono">{host.localForwards.join(", ")}</dd>
          </div>
        ) : null}
        {host.remoteForwards.length ? (
          <div>
            <dt>Remote forwards</dt>
            <dd className="mono">{host.remoteForwards.join(", ")}</dd>
          </div>
        ) : null}
        {host.dynamicForwards.length ? (
          <div>
            <dt>Dynamic forwards</dt>
            <dd className="mono">{host.dynamicForwards.join(", ")}</dd>
          </div>
        ) : null}
        {host.extraOptions.length ? (
          <div>
            <dt>Extra SSH options</dt>
            <dd className="mono">{host.extraOptions.join(", ")}</dd>
          </div>
        ) : null}
        {host.auth === "password" ? (
          <div>
            <dt>Password</dt>
            <dd>
              {host.hasSecret ? (
                <span className="secret-badge">
                  <KeyRound size={12} strokeWidth={2} aria-hidden /> In keychain
                </span>
              ) : (
                <span className="faint">Asked at connect</span>
              )}
            </dd>
          </div>
        ) : null}
      </dl>

      {host.notes ? (
        <div className="host-notes">
          <h3>Notes</h3>
          <p>{host.notes}</p>
        </div>
      ) : null}

      <p className="host-detail-tip faint">
        Connect opens a terminal tab. ShellDock runs your system ssh command inside a
        pseudo-terminal.
      </p>
    </section>
  );
}
