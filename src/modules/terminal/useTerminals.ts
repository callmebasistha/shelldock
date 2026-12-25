import { useCallback, useState } from "react";

export type TerminalTab = { id: string; hostId: string };

function newTabId() {
  return `tab-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/** Open terminal tabs. One tab per host in v1. */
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
      const tab = { id: newTabId(), hostId };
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

  return { tabs, activeId, setActiveId, openHost, closeTab, closeHost };
}
