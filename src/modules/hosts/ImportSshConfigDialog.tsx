import { useEffect, useMemo, useState } from "react";
import { FileInput, Fingerprint, KeyRound } from "lucide-react";
import { Dialog } from "../../app/ui/Dialog";
import { errorText, scanSshConfig } from "../../lib/ipc";
import type { HostInput, PreviewEntry, SshPreview } from "../../lib/types";

type Props = {
  groups: string[];
  onCancel: () => void;
  onImport: (inputs: HostInput[]) => Promise<void>;
};

function entryAuth(entry: PreviewEntry) {
  if (entry.keyPath) return { icon: KeyRound, label: "Private key" };
  return { icon: Fingerprint, label: "SSH agent" };
}

export function ImportSshConfigDialog({ groups, onCancel, onImport }: Props) {
  const [preview, setPreview] = useState<SshPreview | null>(null);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [group, setGroup] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    scanSshConfig()
      .then((data) => {
        if (!alive) return;
        setPreview(data);
        setSelected(new Set(data.entries.map((e, i) => (e.duplicate ? -1 : i)).filter((i) => i >= 0)));
      })
      .catch((e) => alive && setError(errorText(e)));
    return () => {
      alive = false;
    };
  }, []);

  const entries = preview?.entries ?? [];
  const allSelected = entries.length > 0 && selected.size === entries.length;

  const selectedCount = useMemo(
    () => entries.filter((_, i) => selected.has(i)).length,
    [entries, selected],
  );

  const toggle = (index: number) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  };

  const toggleAll = () => {
    setSelected(allSelected ? new Set() : new Set(entries.map((_, i) => i)));
  };

  const submit = async () => {
    if (selectedCount === 0) return;
    setBusy(true);
    setError(null);
    try {
      const groupName = group.trim() || null;
      const inputs: HostInput[] = entries
        .filter((_, i) => selected.has(i))
        .map((entry) => ({
          label: entry.label,
          hostname: entry.hostname,
          port: entry.port,
          username: entry.username,
          group: groupName,
          auth: entry.keyPath ? "key" : "agent",
          keyPath: entry.keyPath,
          color: null,
          notes: null,
          proxyJump: null,
          localForwards: [],
          remoteForwards: [],
          dynamicForwards: [],
          extraOptions: [],
        }));
      await onImport(inputs);
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  };

  return (
    <Dialog
      title="Import from ssh config"
      onClose={onCancel}
      width={580}
      footer={
        <>
          <span className="form-error">{error}</span>
          <button type="button" className="btn ghost" onClick={onCancel}>
            Cancel
          </button>
          <button
            type="button"
            className="btn primary"
            onClick={() => void submit()}
            disabled={busy || selectedCount === 0}
          >
            {selectedCount > 0 ? `Import ${selectedCount}` : "Import"}
          </button>
        </>
      }
    >
      {!preview && !error ? <p className="muted">Reading your ssh config...</p> : null}

      {preview ? (
        <div className="import">
          <p className="import-path mono">
            <FileInput size={13} strokeWidth={1.8} aria-hidden /> {preview.path}
          </p>

          {!preview.exists ? (
            <p className="muted">This file does not exist yet. Nothing to import.</p>
          ) : entries.length === 0 ? (
            <p className="muted">No host block with a fixed address was found.</p>
          ) : (
            <>
              {preview.warnings.map((w) => (
                <p key={w} className="import-warning">
                  {w}
                </p>
              ))}

              <div className="import-tools">
                <button type="button" className="btn ghost" onClick={toggleAll}>
                  {allSelected ? "Select none" : "Select all"}
                </button>
                <span className="faint">{entries.length} found</span>
              </div>

              <ul className="import-list">
                {entries.map((entry, index) => {
                  const auth = entryAuth(entry);
                  const Icon = auth.icon;
                  return (
                    <li key={`${entry.label}-${index}`}>
                      <label className={`import-row${selected.has(index) ? " checked" : ""}`}>
                        <input
                          type="checkbox"
                          checked={selected.has(index)}
                          onChange={() => toggle(index)}
                        />
                        <span className="host-text">
                          <span className="host-label">
                            {entry.label}
                            {entry.duplicate ? <span className="import-dup">already added</span> : null}
                          </span>
                          <span className="host-target">
                            <Icon size={12} strokeWidth={1.8} aria-hidden className="host-auth-icon" />
                            {entry.username}@{entry.hostname}
                            {entry.port !== 22 ? `:${entry.port}` : ""}
                            {entry.userInherited ? <span className="import-note">user from system</span> : null}
                          </span>
                        </span>
                      </label>
                    </li>
                  );
                })}
              </ul>

              <label className="field">
                <span>Put imported hosts in a group (optional)</span>
                <input
                  value={group}
                  onChange={(e) => setGroup(e.target.value)}
                  placeholder="For example Work"
                  list="import-group-options"
                />
                <datalist id="import-group-options">
                  {groups.map((g) => (
                    <option key={g} value={g} />
                  ))}
                </datalist>
              </label>

              <p className="form-hint">
                Your ssh config file is only read. ShellDock does not change it.
              </p>
            </>
          )}
        </div>
      ) : null}
    </Dialog>
  );
}
