import { Cable, Code, FileInput, LayoutDashboard, Play, Plus, Search, Settings as SettingsIcon, Zap } from "lucide-react";
import { HostList } from "../../modules/hosts/HostList";
import type { Host } from "../../lib/types";
import { IconButton } from "../ui/IconButton";
import { Logo } from "../ui/Logo";

type Props = {
  hosts: Host[];
  total: number;
  loading: boolean;
  query: string;
  onQueryChange: (value: string) => void;
  selectedId: string | null;
  onSelect: (id: string) => void;
  onNew: () => void;
  onConnect: (host: Host) => void;
  openHostIds: Set<string>;
  onEdit: (host: Host) => void;
  onDuplicate: (host: Host) => void;
  onDelete: (host: Host) => void;
  onRenameGroup: (group: string) => void;
  onDeleteGroup: (group: string) => void;
  onImport: () => void;
  onQuickConnect: () => void;
  onSettings: () => void;
  onSnippets: () => void;
  onDashboard: () => void;
  onMultiHost: () => void;
  onTunnel: () => void;
};

export function Sidebar({
  hosts,
  total,
  loading,
  query,
  onQueryChange,
  selectedId,
  onSelect,
  onNew,
  onConnect,
  openHostIds,
  onEdit,
  onDuplicate,
  onDelete,
  onRenameGroup,
  onDeleteGroup,
  onImport,
  onQuickConnect,
  onSettings,
  onSnippets,
  onDashboard,
  onMultiHost,
  onTunnel,
}: Props) {
  return (
    <>
      <div className="sidebar-head">
        <div className="brand">
          <span className="brand-mark">
            <Logo size={18} />
          </span>
          <span className="brand-name">ShellDock</span>
        </div>
      </div>

      <div className="sidebar-search">
        <label className="search-field">
          <Search size={13} strokeWidth={1.8} aria-hidden className="search-icon" />
          <input
            type="search"
            placeholder="Search hosts"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            spellCheck={false}
          />
        </label>
      </div>

      <div className="sidebar-body">
        {loading ? (
          <p className="faint sidebar-note">Loading hosts...</p>
        ) : total === 0 ? (
          <div className="sidebar-empty">
            <p className="faint">No hosts yet.</p>
            <button type="button" className="btn" onClick={onNew}>
              <Plus size={14} strokeWidth={2} aria-hidden /> Add your first host
            </button>
          </div>
        ) : (
          <HostList
            hosts={hosts}
            selectedId={selectedId}
            openHostIds={openHostIds}
            onSelect={onSelect}
            onConnect={onConnect}
            onEdit={onEdit}
            onDuplicate={onDuplicate}
            onDelete={onDelete}
            onRenameGroup={onRenameGroup}
            onDeleteGroup={onDeleteGroup}
          />
        )}
        {!loading && total > 0 && hosts.length === 0 ? (
          <p className="faint sidebar-note">No host matches this search.</p>
        ) : null}
      </div>

      <div className="sidebar-foot">
        <button type="button" className="btn" onClick={onNew}>
          <Plus size={14} strokeWidth={2} aria-hidden /> New host
        </button>
        <IconButton icon={Zap} label="Quick connect (Cmd/Ctrl+K)" onClick={onQuickConnect} />
        <IconButton icon={FileInput} label="Import from ~/.ssh/config" onClick={onImport} />
        <IconButton icon={Code} label="Snippets" onClick={onSnippets} />
        <IconButton icon={LayoutDashboard} label="Dashboard" onClick={onDashboard} />
        <IconButton icon={Play} label="Multi-host command" onClick={onMultiHost} />
        <IconButton icon={Cable} label="SSH tunnel" onClick={onTunnel} />
        <IconButton icon={SettingsIcon} label="Settings" onClick={onSettings} />
      </div>
    </>
  );
}
