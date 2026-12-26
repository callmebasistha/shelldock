import { useState } from "react";
import { Cable, Square } from "lucide-react";
import { Dialog } from "../../app/ui/Dialog";
import { errorText, startTunnel, stopTunnel } from "../../lib/ipc";
import type { Host } from "../../lib/types";


type Props = {
  hosts: Host[];
  onClose: () => void;
};

export function TunnelDialog({ hosts, onClose }: Props) {
  const [hostId, setHostId] = useState(hosts[0]?.id ?? "");
  const [spec, setSpec] = useState("");
  const [tunnelId, setTunnelId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const start = async () => {
    if (!hostId || !spec.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const id = await startTunnel(hostId, spec.trim());
      setTunnelId(id);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const stop = async () => {
    if (!tunnelId) return;
    setBusy(true);
    try {
      await stopTunnel(tunnelId);
      setTunnelId(null);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog title="SSH tunnel" onClose={onClose} width={520}>
      <div className="tunnel-form">
        <label className="field">
          <span>Host</span>
          <select value={hostId} onChange={(e) => setHostId(e.target.value)}>
            {hosts.map((host) => (
              <option key={host.id} value={host.id}>
                {host.label}
              </option>
            ))}
          </select>
        </label>

        <label className="field">
          <span>Forward spec (localPort:remoteHost:remotePort)</span>
          <input
            value={spec}
            onChange={(e) => setSpec(e.target.value)}
            placeholder="5432:localhost:5432"
            spellCheck={false}
          />
        </label>

        <p className="form-hint">Starts `ssh -N -L spec`. Key or agent auth only.</p>

        <div className="dialog-foot" style={{ borderTop: 0, padding: 0 }}>
          <span className="form-error">{error}</span>
          {tunnelId ? (
            <button type="button" className="btn danger" onClick={() => void stop()} disabled={busy}>
              <Square size={13} strokeWidth={2} aria-hidden /> Stop
            </button>
          ) : (
            <button type="button" className="btn primary" onClick={() => void start()} disabled={busy || !hostId || !spec.trim()}>
              <Cable size={13} strokeWidth={2} aria-hidden /> Start
            </button>
          )}
        </div>

        {tunnelId ? <p className="faint">Tunnel running: {tunnelId.slice(0, 8)}</p> : null}
      </div>
    </Dialog>
  );
}