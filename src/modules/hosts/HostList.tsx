import { useState } from "react";
import {
  ChevronRight,
  Copy,
  Fingerprint,
  KeyRound,
  Lock,
  Pencil,
  Terminal,
  Trash2,
} from "lucide-react";
import { IconButton } from "../../app/ui/IconButton";
import type { Host } from "../../lib/types";

type Props = {
  hosts: Host[];
  selectedId: string | null;
  openHostIds: Set<string>;
  onSelect: (id: string) => void;
  onConnect: (host: Host) => void;
  onEdit: (host: Host) => void;
  onDuplicate: (host: Host) => void;
  onDelete: (host: Host) => void;
  onRenameGroup: (group: string) => void;
  onDeleteGroup: (group: string) => void;
};

const COLLAPSE_KEY = "shelldock.collapsedGroups";

function loadCollapsed(): Set<string> {
  try {
    const raw = localStorage.getItem(COLLAPSE_KEY);
    return new Set<string>(raw ? (JSON.parse(raw) as string[]) : []);
  } catch {
    return new Set();
  }
}

function byLabel(a: Host, b: Host) {
  return a.label.localeCompare(b.label, undefined, { sensitivity: "base" });
}

function groupHosts(hosts: Host[]) {
  const map = new Map<string, Host[]>();
  const ungrouped: Host[] = [];

  for (const host of hosts) {
    if (host.group) {
      const list = map.get(host.group) ?? [];
      list.push(host);
      map.set(host.group, list);
    } else {
      ungrouped.push(host);
    }
  }

  return {
    groups: [...map.entries()]
      .map(([name, list]) => ({ name, hosts: [...list].sort(byLabel) }))
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" })),
    ungrouped: ungrouped.sort(byLabel),
  };
}

function AuthIcon({ host }: { host: Host }) {
  const Icon = host.auth === "key" ? KeyRound : host.auth === "agent" ? Fingerprint : Lock;
  return <Icon size={12} strokeWidth={1.8} aria-hidden className="host-auth-icon" />;
}

function HostRow({
  host,
  selected,
  open,
  onSelect,
  onConnect,
  onEdit,
  onDuplicate,
  onDelete,
}: {
  host: Host;
  selected: boolean;
  open: boolean;
  onSelect: (id: string) => void;
  onConnect: (host: Host) => void;
  onEdit: (host: Host) => void;
  onDuplicate: (host: Host) => void;
  onDelete: (host: Host) => void;
}) {
  return (
    <div
      className={`host-row${selected ? " selected" : ""}`}
      role="button"
      tabIndex={0}
      onClick={() => onSelect(host.id)}
      onDoubleClick={() => onConnect(host)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect(host.id);
        }
      }}
    >
      <span className="host-dot" style={host.color ? { background: host.color } : undefined} aria-hidden />
      <span className="host-text">
        <span className="host-label-line">
          <span className="host-label">{host.label}</span>
          {open ? (
            <span className="host-live" role="img" aria-label="Terminal open" title="Terminal open" />
          ) : null}
        </span>
        <span className="host-target">
          <AuthIcon host={host} />
          {host.username}@{host.hostname}
          {host.port !== 22 ? `:${host.port}` : ""}
        </span>
      </span>
      <span
        className="host-actions"
        onClick={(e) => e.stopPropagation()}
        onDoubleClick={(e) => e.stopPropagation()}
      >
        <IconButton icon={Terminal} label="Connect" variant="plain" onClick={() => onConnect(host)} />
        <IconButton icon={Pencil} label="Edit host" variant="plain" onClick={() => onEdit(host)} />
        <IconButton icon={Copy} label="Duplicate host" variant="plain" onClick={() => onDuplicate(host)} />
        <IconButton icon={Trash2} label="Delete host" variant="plain" onClick={() => onDelete(host)} />
      </span>
    </div>
  );
}

export function HostList({
  hosts,
  selectedId,
  openHostIds,
  onSelect,
  onConnect,
  onEdit,
  onDuplicate,
  onDelete,
  onRenameGroup,
  onDeleteGroup,
}: Props) {
  const [collapsed, setCollapsed] = useState<Set<string>>(loadCollapsed);
  const { groups, ungrouped } = groupHosts(hosts);

  const toggle = (name: string) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      localStorage.setItem(COLLAPSE_KEY, JSON.stringify([...next]));
      return next;
    });
  };

  const row = (host: Host) => (
    <HostRow
      key={host.id}
      host={host}
      selected={host.id === selectedId}
      open={openHostIds.has(host.id)}
      onSelect={onSelect}
      onConnect={onConnect}
      onEdit={onEdit}
      onDuplicate={onDuplicate}
      onDelete={onDelete}
    />
  );

  return (
    <div className="host-tree">
      {groups.map((group) => {
        const isCollapsed = collapsed.has(group.name);
        return (
          <section key={group.name} className="group">
            <div
              className="group-head"
              role="button"
              tabIndex={0}
              onClick={() => toggle(group.name)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  toggle(group.name);
                }
              }}
              title={isCollapsed ? "Show hosts" : "Hide hosts"}
            >
              <ChevronRight
                size={12}
                strokeWidth={2}
                aria-hidden
                className={`group-chevron${isCollapsed ? "" : " open"}`}
              />
              <span className="group-name">{group.name}</span>
              <span className="group-count">{group.hosts.length}</span>
              <span
                className="group-actions"
                onClick={(e) => e.stopPropagation()}
                onDoubleClick={(e) => e.stopPropagation()}
              >
                <IconButton
                  icon={Pencil}
                  label="Rename group"
                  variant="plain"
                  onClick={() => onRenameGroup(group.name)}
                />
                <IconButton
                  icon={Trash2}
                  label="Delete group"
                  variant="plain"
                  onClick={() => onDeleteGroup(group.name)}
                />
              </span>
            </div>
            {isCollapsed ? null : group.hosts.map(row)}
          </section>
        );
      })}

      {ungrouped.length > 0 ? (
        <section className="group">
          {groups.length > 0 ? (
            <div className="group-head group-head-static">
              <span className="group-name faint">Ungrouped</span>
              <span className="group-count">{ungrouped.length}</span>
            </div>
          ) : null}
          {ungrouped.map(row)}
        </section>
      ) : null}
    </div>
  );
}
