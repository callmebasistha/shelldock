import type { Host, SessionStatus } from "../../lib/types";
import { TerminalView } from "./TerminalView";

type TabView = { id: string; host: Host };

type Props = {
  tabs: TabView[];
  activeId: string | null;
  visible: boolean;
  onStatus: (tabId: string, status: SessionStatus) => void;
  onClose: (tabId: string) => void;
};

export function TerminalPanes({ tabs, activeId, visible, onStatus, onClose }: Props) {
  return (
    <div className="terminal-panes" hidden={!visible}>
      {tabs.map((tab) => (
        <div
          key={tab.id}
          className="terminal-pane"
          role="tabpanel"
          hidden={tab.id !== activeId}
        >
          <TerminalView
            host={tab.host}
            active={visible && tab.id === activeId}
            onStatusChange={(status) => onStatus(tab.id, status)}
            onClose={() => onClose(tab.id)}
          />
        </div>
      ))}
    </div>
  );
}
