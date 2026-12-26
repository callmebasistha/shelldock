import { useState } from "react";
import { Play, Plus, Trash2 } from "lucide-react";
import { Dialog } from "../../app/ui/Dialog";
import { useSettings } from "../../app/providers/SettingsProvider";
import type { Snippet } from "../../lib/types";
import { IconButton } from "../../app/ui/IconButton";

type Props = {
  onClose: () => void;
};

function newId() {
  return crypto.randomUUID();
}

export function SnippetsDialog({ onClose }: Props) {
  const { settings, update } = useSettings();
  const snippets = settings?.snippets ?? [];
  const [name, setName] = useState("");
  const [command, setCommand] = useState("");
  const [description, setDescription] = useState("");
  const [editing, setEditing] = useState<string | null>(null);

  const saveSnippet = async () => {
    if (!name.trim() || !command.trim()) return;
    const next: Snippet = {
      id: editing ?? newId(),
      name: name.trim(),
      command,
      description: description.trim() || null,
    };
    const others = snippets.filter((s) => s.id !== (editing ?? next.id));
    await update({ snippets: [...others, next] });
    setName("");
    setCommand("");
    setDescription("");
    setEditing(null);
  };

  const remove = async (id: string) => {
    await update({ snippets: snippets.filter((s) => s.id !== id) });
  };

  const run = (snippet: Snippet) => {
    window.dispatchEvent(new CustomEvent("shelldock:run-snippet", { detail: snippet.command }));
  };

  const startEdit = (snippet: Snippet) => {
    setEditing(snippet.id);
    setName(snippet.name);
    setCommand(snippet.command);
    setDescription(snippet.description ?? "");
  };

  return (
    <Dialog title="Snippets" onClose={onClose} width={520}>
      <div className="snippet-form">
        <input
          type="text"
          placeholder="Name"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <textarea
          placeholder="Command"
          value={command}
          onChange={(e) => setCommand(e.target.value)}
          rows={3}
        />
        <input
          type="text"
          placeholder="Description (optional)"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
        <div className="dialog-foot" style={{ borderTop: 0, padding: 0 }}>
          <button type="button" className="btn" onClick={() => void saveSnippet()}>
            <Plus size={14} strokeWidth={2} aria-hidden /> {editing ? "Update" : "Add"}
          </button>
          {editing ? (
            <button
              type="button"
              className="btn ghost"
              onClick={() => {
                setEditing(null);
                setName("");
                setCommand("");
                setDescription("");
              }}
            >
              Cancel
            </button>
          ) : null}
        </div>
      </div>

      <ul className="snippet-list">
        {snippets.length === 0 ? (
          <li className="faint">No snippets yet.</li>
        ) : (
          snippets.map((snippet) => (
            <li key={snippet.id} className="snippet-item">
              <div className="snippet-meta">
                <strong>{snippet.name}</strong>
                {snippet.description ? <span className="faint">{snippet.description}</span> : null}
                <code className="snippet-command">{snippet.command}</code>
              </div>
              <div className="snippet-actions">
                <IconButton icon={Play} label="Run in active terminal" variant="plain" onClick={() => run(snippet)} />
                <button type="button" className="btn ghost" onClick={() => startEdit(snippet)}>
                  Edit
                </button>
                <IconButton icon={Trash2} label="Delete" variant="plain" onClick={() => void remove(snippet.id)} />
              </div>
            </li>
          ))
        )}
      </ul>
    </Dialog>
  );
}