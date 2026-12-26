import { useCallback, useEffect, useState } from "react";
import {
  ArrowUp,
  Download,
  Folder,
  FolderPlus,
  Home,
  Pencil,
  RefreshCw,
  Trash2,
  Upload,
} from "lucide-react";
import { Dialog } from "../../app/ui/Dialog";
import { IconButton } from "../../app/ui/IconButton";
import { errorText } from "../../lib/ipc";
import {
  sftpConnect,
  sftpDelete,
  sftpDisconnect,
  sftpDownload,
  sftpList,
  sftpMkdir,
  sftpRename,
  sftpUpload,
} from "../../lib/ipc";
import type { Host, SftpEntry } from "../../lib/types";

type Props = {
  host: Host;
  onClose: () => void;
};

export function SftpDialog({ host, onClose }: Props) {
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [path, setPath] = useState("/");
  const [entries, setEntries] = useState<SftpEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [showNewFolder, setShowNewFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");
  const [renaming, setRenaming] = useState<SftpEntry | null>(null);
  const [renameName, setRenameName] = useState("");

  const loadPath = useCallback(
    async (sid: string, p: string) => {
      setLoading(true);
      setError(null);
      try {
        const list = await sftpList(sid, p);
        setEntries(list);
        setPath(p);
        setSelected(null);
      } catch (e) {
        setError(errorText(e));
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    let sid: string | null = null;
    let active = true;
    (async () => {
      try {
        sid = await sftpConnect(host.id);
        if (!active) return;
        setSessionId(sid);
        await loadPath(sid, "/");
      } catch (e) {
        if (active) {
          setError(errorText(e));
          setLoading(false);
        }
      }
    })();
    return () => {
      active = false;
      if (sid) void sftpDisconnect(sid);
    };
  }, [host.id, loadPath]);

  const handleClose = () => {
    if (sessionId) void sftpDisconnect(sessionId);
    onClose();
  };

  const parentPath = () => {
    if (path === "/") return "/";
    const parts = path.split("/").filter(Boolean);
    parts.pop();
    return parts.length ? "/" + parts.join("/") : "/";
  };

  const createFolder = async () => {
    if (!sessionId || !newFolderName.trim()) return;
    const target = (path.endsWith("/") ? path : path + "/") + newFolderName.trim();
    try {
      await sftpMkdir(sessionId, target);
      setShowNewFolder(false);
      setNewFolderName("");
      await loadPath(sessionId, path);
    } catch (e) {
      setError(errorText(e));
    }
  };

  const removeEntry = async (entry: SftpEntry) => {
    if (!sessionId) return;
    try {
      await sftpDelete(sessionId, entry.path, entry.isDir);
      await loadPath(sessionId, path);
    } catch (e) {
      setError(errorText(e));
    }
  };

  const doRename = async () => {
    if (!sessionId || !renaming || !renameName.trim()) return;
    const parent = renaming.path.split("/").slice(0, -1).join("/") || "/";
    const target = (parent.endsWith("/") ? parent : parent + "/") + renameName.trim();
    try {
      await sftpRename(sessionId, renaming.path, target);
      setRenaming(null);
      setRenameName("");
      await loadPath(sessionId, path);
    } catch (e) {
      setError(errorText(e));
    }
  };

  const downloadEntry = async (entry: SftpEntry) => {
    if (!sessionId) return;
    const local = window.prompt("Save to local path:", entry.name);
    if (!local) return;
    try {
      await sftpDownload(sessionId, entry.path, local);
    } catch (e) {
      setError(errorText(e));
    }
  };

  const uploadFile = async () => {
    if (!sessionId) return;
    const local = window.prompt("Local file path to upload:");
    if (!local) return;
    const name = local.split("/").pop() || "upload";
    const target = (path.endsWith("/") ? path : path + "/") + name;
    try {
      await sftpUpload(sessionId, local, target);
      await loadPath(sessionId, path);
    } catch (e) {
      setError(errorText(e));
    }
  };

  return (
    <Dialog title={`Files: ${host.label}`} onClose={handleClose} width={760}>
      <div className="sftp-body">
        <div className="sftp-toolbar">
          <IconButton icon={Home} label="Home" onClick={() => sessionId && loadPath(sessionId, "/")} />
          <IconButton
            icon={ArrowUp}
            label="Up"
            onClick={() => sessionId && loadPath(sessionId, parentPath())}
            disabled={path === "/"}
          />
          <IconButton
            icon={RefreshCw}
            label="Refresh"
            onClick={() => sessionId && loadPath(sessionId, path)}
          />
          <button type="button" className="btn" onClick={uploadFile} disabled={!sessionId}>
            <Upload size={13} strokeWidth={2} aria-hidden /> Upload
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => setShowNewFolder((v) => !v)}
            disabled={!sessionId}
          >
            <FolderPlus size={13} strokeWidth={2} aria-hidden /> New folder
          </button>
          <span className="sftp-path mono">{path}</span>
        </div>

        {showNewFolder ? (
          <div className="sftp-newfolder">
            <input
              className="input"
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              placeholder="Folder name"
              autoFocus
            />
            <button type="button" className="btn primary" onClick={createFolder}>
              Create
            </button>
            <button
              type="button"
              className="btn ghost"
              onClick={() => {
                setShowNewFolder(false);
                setNewFolderName("");
              }}
            >
              Cancel
            </button>
          </div>
        ) : null}

        {renaming ? (
          <div className="sftp-newfolder">
            <input
              className="input"
              value={renameName}
              onChange={(e) => setRenameName(e.target.value)}
              placeholder="New name"
              autoFocus
            />
            <button type="button" className="btn primary" onClick={doRename}>
              Rename
            </button>
            <button
              type="button"
              className="btn ghost"
              onClick={() => {
                setRenaming(null);
                setRenameName("");
              }}
            >
              Cancel
            </button>
          </div>
        ) : null}

        {error ? <p className="form-error">{error}</p> : null}

        <div className="sftp-list">
          {loading ? (
            <p className="faint">Loading…</p>
          ) : entries.length === 0 ? (
            <p className="faint">This folder is empty.</p>
          ) : (
            <ul className="sftp-entries">
              {entries.map((entry) => (
                <li
                  key={entry.path}
                  className={`sftp-entry ${selected === entry.path ? "selected" : ""}`}
                  onClick={() => setSelected(entry.path)}
                  onDoubleClick={() => {
                    if (entry.isDir) void loadPath(sessionId!, entry.path);
                  }}
                >
                  <span className="sftp-entry-icon">
                    {entry.isDir ? (
                      <Folder size={14} strokeWidth={2} aria-hidden />
                    ) : (
                      <span className="sftp-file-mark" />
                    )}
                  </span>
                  <span className="sftp-entry-name">{entry.name}</span>
                  <span className="sftp-entry-size mono">
                    {entry.isDir ? "—" : formatSize(entry.size)}
                  </span>
                  <span className="sftp-entry-actions" onClick={(e) => e.stopPropagation()}>
                    {!entry.isDir ? (
                      <IconButton
                        icon={Download}
                        label="Download"
                        onClick={() => void downloadEntry(entry)}
                      />
                    ) : null}
                    <IconButton
                      icon={Pencil}
                      label="Rename"
                      onClick={() => {
                        setRenaming(entry);
                        setRenameName(entry.name);
                      }}
                    />
                    <IconButton
                      icon={Trash2}
                      label="Delete"
                      variant="danger"
                      onClick={() => void removeEntry(entry)}
                    />
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </Dialog>
  );
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
}