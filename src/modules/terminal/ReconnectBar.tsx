import { AlertTriangle, RotateCw, X } from "lucide-react";

type Props = {
  failed: boolean;
  exitCode: number | null;
  exitSignal: string | null;
  error: string | null;
  onReconnect: () => void;
  onClose: () => void;
};

function detail(failed: boolean, exitCode: number | null, exitSignal: string | null, error: string | null) {
  if (failed) return error ?? "The session did not start.";
  if (exitSignal) return `The session stopped (${exitSignal}).`;
  if (exitCode === 0 || exitCode === null) return "The remote shell closed.";
  return `ssh exited with code ${exitCode}.`;
}

export function ReconnectBar({ failed, exitCode, exitSignal, error, onReconnect, onClose }: Props) {
  return (
    <div className={`reconnect-bar${failed ? " failed" : ""}`} role="status">
      <AlertTriangle size={15} strokeWidth={1.9} aria-hidden className="reconnect-icon" />
      <span className="reconnect-text">
        <strong>{failed ? "Could not open the session" : "Session ended"}</strong>
        <span>{detail(failed, exitCode, exitSignal, error)}</span>
      </span>
      <button type="button" className="btn" onClick={onClose}>
        <X size={13} strokeWidth={2} aria-hidden /> Close tab
      </button>
      <button type="button" className="btn primary" onClick={onReconnect}>
        <RotateCw size={13} strokeWidth={2} aria-hidden /> Reconnect
      </button>
    </div>
  );
}
