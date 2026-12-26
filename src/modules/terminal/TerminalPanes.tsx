import type { Host, SessionStatus } from "../../lib/types";
import { TerminalView } from "./TerminalView";
import type { PaneNode, TerminalTab } from "./useTerminals";

type Props = {
  tabs: TerminalTab[];
  hosts: Host[];
  activeId: string | null;
  visible: boolean;
  onStatus: (tabId: string, status: SessionStatus) => void;
  onClosePane: (tabId: string, paneId: string) => void;
  onSplit: (tabId: string, paneId: string, direction: "horizontal" | "vertical") => void;
};

export function TerminalPanes({
  tabs,
  hosts,
  activeId,
  visible,
  onStatus,
  onClosePane,
  onSplit,
}: Props) {
  const hostById = new Map(hosts.map((h) => [h.id, h]));

  const renderNode = (
    tab: TerminalTab,
    node: PaneNode,
    active: boolean,
  ) => {
    if (node.type === "leaf") {
      const host = hostById.get(node.hostId);
      if (!host) return null;
      return (
        <TerminalView
          key={node.id}
          host={host}
          active={active}
          onStatusChange={(status) => onStatus(tab.id, status)}
          onClose={() => onClosePane(tab.id, node.id)}
          onSplitHorizontal={() => onSplit(tab.id, node.id, "horizontal")}
          onSplitVertical={() => onSplit(tab.id, node.id, "vertical")}
        />
      );
    }
    const className =
      node.direction === "horizontal" ? "split-row" : "split-column";
    return (
      <div className={`split-container ${className}`} key={node.id}>
        {node.children.map((child) => (
          <div className="split-child" key={child.id}>
            {renderNode(tab, child, active)}
          </div>
        ))}
      </div>
    );
  };

  return (
    <div className="terminal-panes" hidden={!visible}>
      {tabs.map((tab) => (
        <div
          key={tab.id}
          className="terminal-pane"
          role="tabpanel"
          hidden={tab.id !== activeId}
        >
          {renderNode(tab, tab.layout, visible && tab.id === activeId)}
        </div>
      ))}
    </div>
  );
}