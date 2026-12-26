import { useEffect, useMemo, useState } from "react";
import { Plus } from "lucide-react";
import { AppShell } from "./app/layout/AppShell";
import { Sidebar } from "./app/layout/Sidebar";
import { ConfirmDialog } from "./app/ui/ConfirmDialog";
import { HostDetail } from "./modules/hosts/HostDetail";
import { FingerprintDialog } from "./modules/hosts/FingerprintDialog";
import { QuickConnect } from "./modules/quickconnect/QuickConnect";
import { SettingsDialog } from "./modules/settings/SettingsDialog";
import { HostEditor } from "./modules/hosts/HostEditor";
import { GroupRenameDialog } from "./modules/hosts/GroupRenameDialog";
import { ImportSshConfigDialog } from "./modules/hosts/ImportSshConfigDialog";
import { Logo } from "./app/ui/Logo";
import { useHosts } from "./modules/hosts/useHosts";
import { acceptHostKey, clearHostKey, errorText, probeHostKey } from "./lib/ipc";
import { TerminalPanes } from "./modules/terminal/TerminalPanes";
import { Dashboard } from "./modules/dashboard/Dashboard";
import { MultiHostCommandDialog } from "./modules/multihost/MultiHostCommandDialog";
import { TunnelDialog } from "./modules/tunnel/TunnelDialog";
import { SftpDialog } from "./modules/sftp/SftpDialog";
import { SnippetsDialog } from "./modules/snippets/SnippetsDialog";
import { TerminalTabs } from "./modules/terminal/TerminalTabs";
import { useTerminals } from "./modules/terminal/useTerminals";
import type { Host, HostInput, HostKeyProbe, SecretAction, SessionStatus } from "./lib/types";
import "./styles/global.css";
import "./styles/layout.css";
import "./styles/hosts.css";
import "./styles/terminal.css";
import "./styles/quickconnect.css";
import "./styles/settings.css";
import "./styles/sftp.css";

type EditorState = { mode: "new" } | { mode: "edit"; host: Host } | null;

export default function App() {
  const store = useHosts();
  const terminals = useTerminals();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showDetail, setShowDetail] = useState(true);
  const [tabStatus, setTabStatus] = useState<Record<string, SessionStatus>>({});
  const [query, setQuery] = useState("");
  const [editor, setEditor] = useState<EditorState>(null);
  const [toDelete, setToDelete] = useState<Host | null>(null);
  const [renamingGroup, setRenamingGroup] = useState<string | null>(null);
  const [deletingGroup, setDeletingGroup] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [keyCheck, setKeyCheck] = useState<{
    host: Host;
    probe: HostKeyProbe;
  } | null>(null);
  const [keyBusy, setKeyBusy] = useState(false);
  const [quickOpen, setQuickOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [sftpHost, setSftpHost] = useState<Host | null>(null);
  const [snippetsOpen, setSnippetsOpen] = useState(false);
  const [dashboardOpen, setDashboardOpen] = useState(false);
  const [multiHostOpen, setMultiHostOpen] = useState(false);
  const [tunnelOpen, setTunnelOpen] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && (e.key === "k" || e.key === "K")) {
        e.preventDefault();
        setQuickOpen((v) => !v);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return store.hosts;
    return store.hosts.filter((h) =>
      [h.label, h.hostname, h.username, h.group ?? "", h.notes ?? ""].some((v) =>
        v.toLowerCase().includes(q),
      ),
    );
  }, [store.hosts, query]);

  const groups = useMemo(() => {
    const names = new Set<string>();
    for (const host of store.hosts) if (host.group) names.add(host.group);
    return [...names].sort((a, b) => a.localeCompare(b));
  }, [store.hosts]);

  const selected = store.hosts.find((h) => h.id === selectedId) ?? null;

  const openTabs = useMemo(
    () =>
      terminals.tabs.flatMap((tab) => {
        const host = store.hosts.find((h) => h.id === tab.hostId);
        return host ? [{ id: tab.id, host }] : [];
      }),
    [store.hosts, terminals.tabs],
  );
  const detailVisible = showDetail || openTabs.length === 0;

  const doConnect = (host: Host) => {
    setSelectedId(host.id);
    terminals.openHost(host.id);
    setShowDetail(false);
  };

  const connectHost = async (host: Host) => {
    try {
      const probe = await probeHostKey(host.id);
      if (probe.status === "known") {
        doConnect(host);
        return;
      }
      setKeyCheck({ host, probe });
    } catch (e) {
      store.setError(errorText(e));
    }
  };

  const trustHostKey = async () => {
    if (!keyCheck) return;
    const { host } = keyCheck;
    setKeyBusy(true);
    try {
      await acceptHostKey(host.id);
      setKeyCheck(null);
      doConnect(host);
    } catch (e) {
      store.setError(errorText(e));
    } finally {
      setKeyBusy(false);
    }
  };

  const clearSavedHostKey = async () => {
    if (!keyCheck) return;
    const { host } = keyCheck;
    setKeyBusy(true);
    try {
      await clearHostKey(host.id);
      const probe = await probeHostKey(host.id);
      if (probe.status === "known") {
        setKeyCheck(null);
        doConnect(host);
      } else {
        setKeyCheck({ host, probe });
      }
    } catch (e) {
      store.setError(errorText(e));
    } finally {
      setKeyBusy(false);
    }
  };

  const closeTab = (id: string) => {
    terminals.closeTab(id);
    setTabStatus((prev) => {
      if (!(id in prev)) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });
  };

  const changeTabStatus = (tabId: string, status: SessionStatus) => {
    setTabStatus((prev) => (prev[tabId] === status ? prev : { ...prev, [tabId]: status }));
  };

  /* Host data first, then the secret. Both must succeed before the dialog closes. */
  const saveHost = async (input: HostInput, secret: SecretAction) => {
    let id: string;
    let out: Host;
    if (editor?.mode === "edit") {
      id = editor.host.id;
      out = await store.update(id, input);
    } else {
      out = await store.create(input);
      id = out.id;
      setSelectedId(id);
    }

    if (secret.kind === "save") {
      if (out.auth !== "password") {
        throw new Error("Set Login to Password to save a password.");
      }
      await store.savePassword(id, secret.password);
    } else if (secret.kind === "clear") {
      await store.clearPassword(id);
    }
    setEditor(null);
  };

  const duplicateHost = async (host: Host) => {
    try {
      const copy = await store.duplicate(host.id);
      setSelectedId(copy.id);
    } catch (e) {
      store.setError(typeof e === "string" ? e : "Cannot duplicate this host.");
    }
  };

  const confirmDelete = async () => {
    if (!toDelete) return;
    const id = toDelete.id;
    setToDelete(null);
    try {
      await store.remove(id);
      terminals.closeHost(id);
      if (selectedId === id) setSelectedId(null);
    } catch (e) {
      store.setError(typeof e === "string" ? e : "Cannot delete this host.");
    }
  };

  return (
    <>
      <AppShell
        sidebar={
          <Sidebar
            hosts={filtered}
            total={store.hosts.length}
            loading={store.loading}
            query={query}
            onQueryChange={setQuery}
            selectedId={selectedId}
            onSelect={(id) => {
              setSelectedId(id);
              setShowDetail(true);
            }}
            onNew={() => setEditor({ mode: "new" })}
            onConnect={connectHost}
            openHostIds={new Set(openTabs.map((tab) => tab.host.id))}
            onEdit={(host) => setEditor({ mode: "edit", host })}
            onDuplicate={(host) => void duplicateHost(host)}
            onDelete={setToDelete}
            onRenameGroup={setRenamingGroup}
            onDeleteGroup={setDeletingGroup}
            onImport={() => setImporting(true)}
            onQuickConnect={() => setQuickOpen(true)}
            onSettings={() => setSettingsOpen(true)}
            onSnippets={() => setSnippetsOpen(true)}
            onDashboard={() => setDashboardOpen(true)}
            onMultiHost={() => setMultiHostOpen(true)}
            onTunnel={() => setTunnelOpen(true)}
          />
        }
        main={
          <div className="main-body">
            <TerminalTabs
              tabs={openTabs}
              activeId={detailVisible ? null : terminals.activeId}
              statuses={tabStatus}
              onActivate={(id) => {
                terminals.setActiveId(id);
                setShowDetail(false);
              }}
              onClose={closeTab}
            />

            <div className="main-detail" hidden={!detailVisible}>
              {dashboardOpen ? (
                <Dashboard
                  hosts={store.hosts}
                  openHostIds={new Set(openTabs.map((tab) => tab.host.id))}
                  onConnect={(host) => {
                    setDashboardOpen(false);
                    void connectHost(host);
                  }}
                  onNew={() => setEditor({ mode: "new" })}
                />
              ) : selected ? (
                <HostDetail
                  host={selected}
                  onConnect={() => connectHost(selected)}
                  onSftp={() => setSftpHost(selected)}
                  onEdit={() => setEditor({ mode: "edit", host: selected })}
                  onDuplicate={() => void duplicateHost(selected)}
                  onDelete={() => setToDelete(selected)}
                />
              ) : (
                <div className="empty-state">
                  <span className="empty-mark">
                    <Logo size={46} />
                  </span>
                  <h2>{store.hosts.length === 0 ? "No hosts yet" : "No host selected"}</h2>
                  <p>
                    {store.hosts.length === 0
                      ? "Add a host to start. Your hosts stay on this machine."
                      : "Pick a host on the left to see its details."}
                  </p>
                  {store.hosts.length === 0 ? (
                    <button type="button" className="btn" onClick={() => setEditor({ mode: "new" })}>
                      <Plus size={14} strokeWidth={2} aria-hidden /> New host
                    </button>
                  ) : null}
                </div>
              )}
            </div>

            <TerminalPanes
              tabs={terminals.tabs}
              hosts={store.hosts}
              activeId={terminals.activeId}
              visible={!detailVisible}
              onStatus={changeTabStatus}
              onClosePane={terminals.closePane}
              onSplit={terminals.splitPane}
            />
          </div>
        }
      />

      {store.error ? (
        <div className="toast" role="alert">
          <span>{store.error}</span>
          <button type="button" className="btn ghost" onClick={() => store.setError(null)}>
            Dismiss
          </button>
        </div>
      ) : null}

      {editor ? (
        <HostEditor
          host={editor.mode === "edit" ? editor.host : null}
          groups={groups}
          onCancel={() => setEditor(null)}
          onSave={saveHost}
        />
      ) : null}

      {importing ? (
        <ImportSshConfigDialog
          groups={groups}
          onCancel={() => setImporting(false)}
          onImport={async (inputs) => {
            const created = await store.importMany(inputs);
            setImporting(false);
            if (created[0]) setSelectedId(created[0].id);
          }}
        />
      ) : null}

      {renamingGroup ? (
        <GroupRenameDialog
          group={renamingGroup}
          onCancel={() => setRenamingGroup(null)}
          onRename={async (name) => {
            await store.renameGroup(renamingGroup, name);
            setRenamingGroup(null);
          }}
        />
      ) : null}

      {deletingGroup ? (
        <ConfirmDialog
          title="Delete group"
          message={`Delete the group "${deletingGroup}"? Its hosts stay in your list, without a group.`}
          confirmLabel="Delete group"
          onCancel={() => setDeletingGroup(null)}
          onConfirm={() => {
            const name = deletingGroup;
            setDeletingGroup(null);
            void store.removeGroup(name).catch((e) => store.setError(String(e)));
          }}
        />
      ) : null}

      {toDelete ? (
        <ConfirmDialog
          title="Delete host"
          message={`Delete "${toDelete.label}"? This removes it from your host list.`}
          confirmLabel="Delete"
          onCancel={() => setToDelete(null)}
          onConfirm={() => void confirmDelete()}
        />
      ) : null}

      {settingsOpen ? <SettingsDialog onClose={() => setSettingsOpen(false)} /> : null}

      {sftpHost ? (
        <SftpDialog host={sftpHost} onClose={() => setSftpHost(null)} />
      ) : null}

      {snippetsOpen ? <SnippetsDialog onClose={() => setSnippetsOpen(false)} /> : null}

      {multiHostOpen ? (
        <MultiHostCommandDialog hosts={store.hosts} onClose={() => setMultiHostOpen(false)} />
      ) : null}

      {tunnelOpen ? (
        <TunnelDialog hosts={store.hosts} onClose={() => setTunnelOpen(false)} />
      ) : null}

      {quickOpen ? (
        <QuickConnect
          hosts={store.hosts}
          onClose={() => setQuickOpen(false)}
          onConnect={(host) => {
            setQuickOpen(false);
            void connectHost(host);
          }}
        />
      ) : null}

      {keyCheck ? (
        <FingerprintDialog
          host={keyCheck.host}
          probe={keyCheck.probe}
          busy={keyBusy}
          onCancel={() => setKeyCheck(null)}
          onTrust={() => void trustHostKey()}
          onClear={() => void clearSavedHostKey()}
        />
      ) : null}
    </>
  );
}
