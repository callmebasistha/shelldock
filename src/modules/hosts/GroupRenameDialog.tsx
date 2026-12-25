import { useState } from "react";
import { Dialog } from "../../app/ui/Dialog";
import { errorText } from "../../lib/ipc";

type Props = {
  group: string;
  onCancel: () => void;
  onRename: (newName: string) => Promise<void>;
};

export function GroupRenameDialog({ group, onCancel, onRename }: Props) {
  const [name, setName] = useState(group);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await onRename(name);
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  };

  return (
    <Dialog
      title="Rename group"
      onClose={onCancel}
      width={400}
      footer={
        <>
          <span className="form-error">{error}</span>
          <button type="button" className="btn ghost" onClick={onCancel}>
            Cancel
          </button>
          <button type="submit" form="group-form" className="btn primary" disabled={busy}>
            Rename
          </button>
        </>
      }
    >
      <form id="group-form" className="form" onSubmit={submit}>
        <label className="field">
          <span>Group name</span>
          <input value={name} onChange={(e) => setName(e.target.value)} autoFocus required />
        </label>
        <p className="form-hint">Every host in "{group}" gets the new name.</p>
      </form>
    </Dialog>
  );
}
