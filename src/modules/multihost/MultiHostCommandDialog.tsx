import { useState } from "react";
import { Terminal } from "lucide-react";
import { Dialog } from "../../app/ui/Dialog";
import { errorText, runHostCommand } from "../../lib/ipc";
import type { CommandResult, Host } from "../../lib/types";


type Props = {
  hosts: Host[];
  onClose: () => void;
};

export function MultiHostCommandDialog({ hosts, onClose }: Props) {
  const [selected, setSelected] = useState<Set<string>>(new Set(hosts.map((h) => h.id)));
  const [command, setCommand] = useState("");
  const [results, setResults] = useState<CommandResult[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggle = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const run = async () => {
    if (!command.trim() || selected.size === 0) return;
    setBusy(true);
    setError(null);
    setResults([]);
    const out: CommandResult[] = [];
    for (const id of selected) {
      try {
        const result = await runHostCommand(id, command);
        out.push(result);
        setResults([...out]);
      } catch (e) {
        out.push({
          hostId: id,
          stdout: "",
          stderr: "",
          exitCode: null,
          error: errorText(e),
        });
        setResults([...out]);
      }
    }
    setBusy(false);
  };

  const hostById = new Map(hosts.map((h) => [h.id, h]));

  return (
    <Dialog title="Multi-host command" onClose={onClose} width={640}>
      <div className="multihost-form">
        <label className="field">
          <span>Command</span>
          <textarea
            value={command}
            onChange={(e) => setCommand(e.target.value)}
            rows={3}
            placeholder="uptime"
          />
        </label>

        <div className="field">
          <span>Hosts</span>
          <ul className="multihost-hosts">
            {hosts.map((host) => (
              <li key={host.id}>
                <label>
                  <input
                    type="checkbox"
                    checked={selected.has(host.id)}
                    onChange={() => toggle(host.id)}
                  />
                  {host.label}{" "}
                  <span className="faint">
                    ({host.username}@{host.hostname})
                  </span>
                </label>
              </li>
            ))}
          </ul>
        </div>

        <div className="dialog-foot" style={{ borderTop: 0, padding: 0 }}>
          <span className="form-error">{error}</span>
          <button
            type="button"
            className="btn primary"
            onClick={() => void run()}
            disabled={busy || selected.size === 0 || !command.trim()}
          >
            <Terminal size={13} strokeWidth={2} aria-hidden /> {busy ? "Running..." : "Run"}
          </button>
        </div>
      </div>

      {results.length > 0 ? (
        <div className="multihost-results">
          {results.map((r) => {
            const host = hostById.get(r.hostId);
            return (
              <div key={r.hostId} className="multihost-result">
                <strong>{host?.label ?? r.hostId}</strong>
                {r.error ? <p className="form-error">{r.error}</p> : null}
                <p className="faint">Exit: {r.exitCode ?? "n/a"}</p>
                {r.stdout ? <pre>{r.stdout}</pre> : null}
                {r.stderr ? <pre className="stderr">{r.stderr}</pre> : null}
              </div>
            );
          })}
        </div>
      ) : null}
    </Dialog>
  );
}