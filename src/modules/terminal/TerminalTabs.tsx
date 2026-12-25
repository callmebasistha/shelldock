import { Terminal, X } from "lucide-react";
import type { Host, SessionStatus } from "../../lib/types";

export type TabView = { id: string; host: Host };

type Props = {
  tabs: TabView[];
  activeId: string | null;
  statuses: Record<string, SessionStatus>;
  onActivate: (id: string) => void;
  onClose: (id: string) => void;
};

export function TerminalTabs({ tabs, activeId, statuses, onActivate, onClose }: Props) {
  if (tabs.length === 0) return null;

  return (
    <div className="terminal-tabs" role="tablist" aria-label="Terminal sessions">
      {tabs.map((tab) => {
        const selected = tab.id === activeId;
        const status = statuses[tab.id];
        return (
          <div
            key={tab.id}
            className={`terminal-tab${selected ? " active" : ""}`}
            onAuxClick={(event) => {
              if (event.button === 1) {
                event.preventDefault();
                onClose(tab.id);
              }
            }}
          >
            <button
              type="button"
              role="tab"
              aria-selected={selected}
              className="terminal-tab-main"
              onClick={() => onActivate(tab.id)}
              title={`${tab.host.username}@${tab.host.hostname}`}
            >
              <Terminal size={13} strokeWidth={1.9} aria-hidden className="terminal-tab-icon" />
              <span className="terminal-tab-label">{tab.host.label}</span>
              {status ? (
                <span
                  className={`session-dot ${status}`}
                  aria-label={status}
                  title={status === "connected" ? "Connected" : status}
                />
              ) : null}
            </button>
            <button
              type="button"
              className="terminal-tab-close"
              aria-label={`Close ${tab.host.label}`}
              title={`Close ${tab.host.label}`}
              onClick={() => onClose(tab.id)}
            >
              <X size={12} strokeWidth={2} aria-hidden />
            </button>
          </div>
        );
      })}
    </div>
  );
}
