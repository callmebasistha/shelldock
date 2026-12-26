import { useCallback, useState } from "react";

export type PaneNode =
  | { type: "leaf"; id: string; hostId: string }
  | { type: "split"; id: string; direction: "horizontal" | "vertical"; children: PaneNode[] };

export type TerminalTab = { id: string; hostId: string; layout: PaneNode };

function newId(prefix: string) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function makeLeaf(hostId: string): PaneNode {
  return { type: "leaf", id: newId("pane"), hostId };
}

function splitNode(
  node: PaneNode,
  paneId: string,
  direction: "horizontal" | "vertical",
  hostId: string,
): PaneNode {
  if (node.type === "leaf" && node.id === paneId) {
    return {
      type: "split",
      id: newId("split"),
      direction,
      children: [node, { type: "leaf", id: newId("pane"), hostId }],
    };
  }
  if (node.type === "split") {
    return {
      ...node,
      children: node.children.map((child) =>
        splitNode(child, paneId, direction, hostId),
      ),
    };
  }
  return node;
}

function removeNode(node: PaneNode, paneId: string): PaneNode | null {
  if (node.type === "leaf") {
    return node.id === paneId ? null : node;
  }
  const children = node.children
    .map((child) => removeNode(child, paneId))
    .filter((child): child is PaneNode => child !== null);
  if (children.length === 0) return null;
  if (children.length === 1) return children[0];
  return { ...node, children };
}

function paneHostId(node: PaneNode, paneId: string): string | null {
  if (node.type === "leaf") return node.id === paneId ? node.hostId : null;
  for (const child of node.children) {
    const found = paneHostId(child, paneId);
    if (found) return found;
  }
  return null;
}

/** Open terminal tabs. One tab can hold several split panes. */
export function useTerminals() {
  const [tabs, setTabs] = useState<TerminalTab[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);

  const openHost = useCallback(
    (hostId: string) => {
      const existing = tabs.find((tab) => tab.hostId === hostId);
      if (existing) {
        setActiveId(existing.id);
        return;
      }
      const tab = { id: newId("tab"), hostId, layout: makeLeaf(hostId) };
      setTabs((list) => [...list, tab]);
      setActiveId(tab.id);
    },
    [tabs],
  );

  const closeTab = useCallback(
    (id: string) => {
      const index = tabs.findIndex((tab) => tab.id === id);
      if (index < 0) return;
      const next = tabs.filter((tab) => tab.id !== id);
      setTabs(next);
      setActiveId((active) =>
        active === id ? (next[Math.min(index, next.length - 1)]?.id ?? null) : active,
      );
    },
    [tabs],
  );

  const closeHost = useCallback(
    (hostId: string) => {
      const tab = tabs.find((item) => item.hostId === hostId);
      if (tab) closeTab(tab.id);
    },
    [closeTab, tabs],
  );

  const splitPane = useCallback(
    (tabId: string, paneId: string, direction: "horizontal" | "vertical") => {
      setTabs((list) =>
        list.map((tab) => {
          if (tab.id !== tabId) return tab;
          const hostId = paneHostId(tab.layout, paneId) ?? tab.hostId;
          return { ...tab, layout: splitNode(tab.layout, paneId, direction, hostId) };
        }),
      );
    },
    [],
  );

  const closePane = useCallback((tabId: string, paneId: string) => {
    setTabs((list) => {
      const tab = list.find((t) => t.id === tabId);
      if (!tab) return list;
      const nextLayout = removeNode(tab.layout, paneId);
      if (!nextLayout) {
        // close the whole tab
        const index = list.findIndex((t) => t.id === tabId);
        const next = list.filter((t) => t.id !== tabId);
        setActiveId((active) =>
          active === tabId ? (next[Math.min(index, next.length - 1)]?.id ?? null) : active,
        );
        return next;
      }
      return list.map((t) =>
        t.id === tabId ? { ...t, layout: nextLayout } : t,
      );
    });
  }, []);

  return {
    tabs,
    activeId,
    setActiveId,
    openHost,
    closeTab,
    closeHost,
    splitPane,
    closePane,
  };
}