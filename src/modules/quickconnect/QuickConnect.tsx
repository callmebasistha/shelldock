import { useEffect, useMemo, useRef, useState } from "react";
import { Search, Terminal } from "lucide-react";
import { Dialog } from "../../app/ui/Dialog";
import type { Host } from "../../lib/types";
import { isMac } from "../../lib/ipc";

type Props = {
  hosts: Host[];
  onClose: () => void;
  onConnect: (host: Host) => void;
};

function matches(host: Host, q: string): boolean {
  if (!q) return true;
  const hay = [host.label, host.hostname, host.username, host.group ?? "", host.notes ?? ""]
    .join(" ")
    .toLowerCase();
  return q
    .split(/\s+/)
    .filter(Boolean)
    .every((token) => hay.includes(token));
}

export function QuickConnect({ hosts, onClose, onConnect }: Props) {
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    return hosts
      .filter((h) => matches(h, q))
      .sort((a, b) => a.label.localeCompare(b.label, undefined, { sensitivity: "base" }))
      .slice(0, 12);
  }, [hosts, query]);

  useEffect(() => {
    setIndex(0);
  }, [query]);

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setIndex((i) => Math.min(i + 1, Math.max(0, results.length - 1)));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setIndex((i) => Math.max(i - 1, 0));
      } else if (e.key === "Enter") {
        e.preventDefault();
        const host = results[index];
        if (host) onConnect(host);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [results, index, onConnect]);

  const mod = isMac ? "Cmd" : "Ctrl";

  return (
    <Dialog title="Quick connect" onClose={onClose} width={560}>
      <div className="quick-connect">
        <label className="quick-search">
          <Search size={14} strokeWidth={1.8} aria-hidden className="quick-search-icon" />
          <input
            ref={inputRef}
            type="text"
            placeholder="Search hosts by name, host or group"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            spellCheck={false}
            aria-label="Quick connect search"
          />
        </label>

        <ul className="quick-list" role="listbox" aria-label="Hosts">
          {results.length === 0 ? (
            <li className="quick-empty faint">
              {hosts.length === 0 ? "No hosts yet. Add one in the sidebar." : "No host matches this search."}
            </li>
          ) : (
            results.map((host, i) => (
              <li
                key={host.id}
                role="option"
                aria-selected={i === index}
                className={`quick-row${i === index ? " selected" : ""}`}
                onMouseEnter={() => setIndex(i)}
                onClick={() => onConnect(host)}
              >
                <span className="host-dot" style={host.color ? { background: host.color } : undefined} aria-hidden />
                <span className="quick-text">
                  <span className="quick-label">{host.label}</span>
                  <span className="quick-target mono">
                    {host.username}@{host.hostname}
                    {host.port !== 22 ? `:${host.port}` : ""}
                  </span>
                </span>
                {host.group ? <span className="quick-group">{host.group}</span> : null}
                <Terminal size={13} strokeWidth={1.8} aria-hidden className="quick-connect-icon" />
              </li>
            ))
          )}
        </ul>

        <div className="quick-foot faint">
          <span>
            <kbd className="kbd">↑</kbd> <kbd className="kbd">↓</kbd> navigate
          </span>
          <span>
            <kbd className="kbd">Enter</kbd> connect
          </span>
          <span>
            <kbd className="kbd">Esc</kbd> close
          </span>
          <span className="quick-mod">{mod}+K to open</span>
        </div>
      </div>
    </Dialog>
  );
}