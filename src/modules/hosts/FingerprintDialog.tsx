import { AlertTriangle, KeyRound, ShieldAlert } from "lucide-react";
import { Dialog } from "../../app/ui/Dialog";
import type { Host, HostKeyProbe, ScannedKey } from "../../lib/types";

type Props = {
  host: Host;
  probe: HostKeyProbe;
  busy: boolean;
  onCancel: () => void;
  onTrust: () => void;
  onClear: () => void;
};

function KeyList({ keys, tone }: { keys: ScannedKey[]; tone: "normal" | "danger" }) {
  if (keys.length === 0) return <p className="faint">No key.</p>;
  return (
    <ul className="fingerprint-list">
      {keys.map((key, i) => (
        <li key={i} className={tone === "danger" ? "fingerprint-danger" : ""}>
          <span className="fingerprint-type mono">{key.keyType}</span>
          <span className="fingerprint-value mono">{key.fingerprint}</span>
        </li>
      ))}
    </ul>
  );
}

export function FingerprintDialog({ host, probe, busy, onCancel, onTrust, onClear }: Props) {
  const changed = probe.status === "changed";

  return (
    <Dialog
      title={changed ? "Host key changed" : "Trust this host key?"}
      onClose={onCancel}
      width={520}
      footer={
        changed ? (
          <>
            <button type="button" className="btn ghost" onClick={onCancel} disabled={busy}>
              Cancel
            </button>
            <button type="button" className="btn danger" onClick={onClear} disabled={busy}>
              {busy ? "Removing…" : "Remove saved key"}
            </button>
          </>
        ) : (
          <>
            <button type="button" className="btn ghost" onClick={onCancel} disabled={busy}>
              Cancel
            </button>
            <button type="button" className="btn primary" onClick={onTrust} disabled={busy}>
              {busy ? "Saving…" : "Trust and connect"}
            </button>
          </>
        )
      }
    >
      <div className="fingerprint-body">
        {changed ? (
          <>
            <p className="fingerprint-warning">
              <ShieldAlert size={16} strokeWidth={2} aria-hidden /> The key for{" "}
              <strong className="mono">{host.username}@{host.hostname}</strong> is not the one
              ShellDock saved. This can mean the server was rebuilt, or someone is
              impersonating it. ShellDock will not connect until you remove the
              saved key.
            </p>
            <h3 className="fingerprint-heading">Saved key</h3>
            <KeyList keys={probe.saved} tone="danger" />
            <h3 className="fingerprint-heading">Key offered now</h3>
            <KeyList keys={probe.current} tone="normal" />
          </>
        ) : (
          <>
            <p>
              <KeyRound size={14} strokeWidth={2} aria-hidden /> ShellDock has never connected to{" "}
              <strong className="mono">{host.username}@{host.hostname}</strong>. Check the
              fingerprint with your server operator, then trust it.
            </p>
            <KeyList keys={probe.current} tone="normal" />
            <p className="faint fingerprint-note">
              <AlertTriangle size={13} strokeWidth={1.9} aria-hidden /> ShellDock saves this key in
              its own known_hosts file and checks it on every future connection.
            </p>
          </>
        )}
      </div>
    </Dialog>
  );
}
