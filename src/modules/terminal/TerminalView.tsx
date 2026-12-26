import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { AlertTriangle, ClipboardPaste, Columns2, Copy, Eraser, Rows2, Search, X } from "lucide-react";
import { Terminal } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import { SearchAddon } from "@xterm/addon-search";
import type { ISearchOptions } from "@xterm/addon-search";
import { IconButton } from "../../app/ui/IconButton";
import { useTheme } from "../../app/providers/ThemeProvider";
import { useSettings } from "../../app/providers/SettingsProvider";
import { errorText, isMac } from "../../lib/ipc";
import type { Host, SessionStatus } from "../../lib/types";
import { terminalTheme } from "../themes/terminalSchemes";
import { SearchBar } from "./SearchBar";
import type { SearchDirection } from "./SearchBar";
import { ReconnectBar } from "./ReconnectBar";
import { useSession } from "./useSession";

type Props = {
  host: Host;
  active: boolean;
  onStatusChange?: (status: SessionStatus) => void;
  onClose: () => void;
  onSplitHorizontal?: () => void;
  onSplitVertical?: () => void;
};

type MenuState = { x: number; y: number; canCopy: boolean };

const statusLabel: Record<SessionStatus, string> = {
  connecting: "Connecting",
  connected: "Connected",
  exited: "Disconnected",
  error: "Failed",
};

/* Colours need the #RRGGBB form. The addon only reports the result count
   and highlights other matches when decorations are on. */
function searchOptions(theme: "dark" | "light", incremental: boolean): ISearchOptions {
  const decorations =
    theme === "dark"
      ? {
          matchBackground: "#5a4420",
          matchBorder: "#8f6a2c",
          matchOverviewRuler: "#e39c39",
          activeMatchBackground: "#e39c39",
          activeMatchBorder: "#ffd58a",
          activeMatchColorOverviewRuler: "#ffd58a",
        }
      : {
          matchBackground: "#ffe3a6",
          matchBorder: "#e0a94a",
          matchOverviewRuler: "#9d5f14",
          activeMatchBackground: "#e9a94a",
          activeMatchBorder: "#9d5f14",
          activeMatchColorOverviewRuler: "#9d5f14",
        };
  return { incremental, decorations };
}

export function TerminalView({ host, active, onStatusChange, onClose, onSplitHorizontal, onSplitVertical }: Props) {
  const { theme } = useTheme();
  const { settings } = useSettings();
  const containerRef = useRef<HTMLDivElement>(null);
  const termRef = useRef<Terminal | null>(null);
  const fitRef = useRef<FitAddon | null>(null);
  const searchRef = useRef<SearchAddon | null>(null);
  const actionsRef = useRef<{
    copy: () => void;
    paste: () => void;
    clear: () => void;
  } | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const hintTimer = useRef<number | null>(null);
  const themeRef = useRef(theme);
  themeRef.current = theme;

  const [searchOpen, setSearchOpen] = useState(false);
  const [results, setResults] = useState({ index: -1, count: 0 });
  const [menu, setMenu] = useState<MenuState | null>(null);
  const [hint, setHint] = useState<string | null>(null);

  const session = useSession({
    hostId: host.id,
    getSize: () => ({
      cols: termRef.current?.cols ?? 80,
      rows: termRef.current?.rows ?? 24,
    }),
    onOutput: (bytes) => termRef.current?.write(bytes),
    onReset: () => termRef.current?.reset(),
    onStatusChange,
  });

  const flash = useCallback((message: string) => {
    setHint(message);
    if (hintTimer.current) window.clearTimeout(hintTimer.current);
    hintTimer.current = window.setTimeout(() => setHint(null), 4000);
  }, []);

  const closeSearch = useCallback(() => {
    setSearchOpen(false);
    searchRef.current?.clearDecorations();
    setResults({ index: -1, count: 0 });
    termRef.current?.focus();
  }, []);

  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const term = new Terminal({
      fontFamily: settings?.terminalFont ?? '"SF Mono", ui-monospace, Menlo, Consolas, "Liberation Mono", monospace',
      fontSize: settings?.terminalFontSize ?? 13,
      lineHeight: 1.22,
      cursorBlink: true,
      cursorStyle: "bar",
      scrollback: 8000,
      macOptionIsMeta: true,
      // The search addon uses decorations to count and highlight matches.
      allowProposedApi: true,
      theme: terminalTheme(theme),
    });
    const fit = new FitAddon();
    const search = new SearchAddon();
    term.loadAddon(fit);
    term.loadAddon(search);
    term.open(container);

    const fitNow = () => {
      if (container.clientWidth > 0 && container.clientHeight > 0) fit.fit();
    };
    fitNow();

    termRef.current = term;
    fitRef.current = fit;
    searchRef.current = search;

    const copy = () => {
      const text = term.getSelection();
      if (!text) return;
      if (!navigator.clipboard?.writeText) {
        flash("Clipboard access is not available.");
        return;
      }
      navigator.clipboard
        .writeText(text)
        .catch(() => flash("Could not copy to the clipboard."));
    };
    const paste = () => {
      if (!navigator.clipboard?.readText) {
        flash("Clipboard access is not available.");
        return;
      }
      navigator.clipboard
        .readText()
        .then((text) => {
          if (text) term.paste(text);
        })
        .catch(() => flash("Could not read the clipboard."));
    };
    actionsRef.current = { copy, paste, clear: () => term.clear() };

    const dataSub = term.onData((data) => session.write(data));
    const resultSub = search.onDidChangeResults((event) =>
      setResults({ index: event.resultIndex, count: event.resultCount }),
    );

    term.attachCustomKeyEventHandler((event) => {
      if (event.type !== "keydown") return true;
      const key = event.key.toLowerCase();
      const copyChord = isMac
        ? event.metaKey && !event.ctrlKey && !event.altKey && key === "c"
        : event.ctrlKey && event.shiftKey && key === "c";
      const pasteChord = isMac
        ? event.metaKey && !event.ctrlKey && !event.altKey && key === "v"
        : event.ctrlKey && event.shiftKey && key === "v";

      if (copyChord) {
        event.preventDefault();
        copy();
        return false;
      }
      if (pasteChord) {
        event.preventDefault();
        paste();
        return false;
      }
      return true;
    });

    const onContextMenu = (event: MouseEvent) => {
      event.preventDefault();
      const menuWidth = 178;
      const menuHeight = 142;
      setMenu({
        x: Math.min(event.clientX, window.innerWidth - menuWidth - 8),
        y: Math.min(event.clientY, window.innerHeight - menuHeight - 8),
        canCopy: term.hasSelection(),
      });
    };
    const onAuxClick = (event: MouseEvent) => {
      if (event.button !== 1) return;
      event.preventDefault();
      paste();
    };
    container.addEventListener("contextmenu", onContextMenu);
    container.addEventListener("auxclick", onAuxClick);

    const resizeObserver = new ResizeObserver(() => {
      if (container.clientWidth === 0 || container.clientHeight === 0) return;
      fitNow();
      session.resize(term.cols, term.rows);
    });
    resizeObserver.observe(container);

    void session.connect();

    return () => {
      resizeObserver.disconnect();
      container.removeEventListener("contextmenu", onContextMenu);
      container.removeEventListener("auxclick", onAuxClick);
      dataSub.dispose();
      resultSub.dispose();
      term.dispose();
      termRef.current = null;
      fitRef.current = null;
      searchRef.current = null;
      actionsRef.current = null;
    };
    // The terminal is created once. Theme changes are applied below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const term = termRef.current;
    if (term) term.options.theme = terminalTheme(theme);
  }, [theme]);

  useEffect(() => {
    const term = termRef.current;
    if (!term || !settings) return;
    term.options.fontFamily = settings.terminalFont;
    term.options.fontSize = settings.terminalFontSize;
    const fit = fitRef.current;
    const container = containerRef.current;
    if (fit && container && container.clientWidth > 0 && container.clientHeight > 0) {
      fit.fit();
      session.resize(term.cols, term.rows);
    }
  }, [settings, session.resize]);

  useEffect(() => {
    if (!active) {
      setMenu(null);
      setSearchOpen(false);
      searchRef.current?.clearDecorations();
      setResults({ index: -1, count: 0 });
      return;
    }
    const id = window.setTimeout(() => {
      const term = termRef.current;
      const container = containerRef.current;
      if (!term || !container) return;
      if (container.clientWidth > 0 && container.clientHeight > 0) {
        fitRef.current?.fit();
        session.resize(term.cols, term.rows);
      }
      term.focus();
    }, 30);
    return () => window.clearTimeout(id);
  }, [active, session.resize]);

  useEffect(() => {
    if (!active) return;
    const onRun = (event: Event) => {
      const command = (event as CustomEvent<string>).detail;
      if (command) session.write(`${command}\n`);
    };
    window.addEventListener("shelldock:run-snippet", onRun);
    return () => window.removeEventListener("shelldock:run-snippet", onRun);
  }, [active, session.write]);

  useEffect(() => {
    if (!active) return;
    const onKey = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      const searchChord = isMac
        ? event.metaKey && !event.ctrlKey && !event.altKey && key === "f"
        : event.ctrlKey && event.shiftKey && key === "f";
      if (searchChord) {
        event.preventDefault();
        event.stopPropagation();
        setSearchOpen(true);
        return;
      }
      if (searchOpen && event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        closeSearch();
      }
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [active, closeSearch, searchOpen]);

  useEffect(() => {
    if (!menu) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setMenu(null);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenu(null);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [menu]);

  useEffect(() => {
    return () => {
      if (hintTimer.current) window.clearTimeout(hintTimer.current);
    };
  }, []);

  const find = (query: string, direction: SearchDirection) => {
    const search = searchRef.current;
    if (!search) return;
    if (!query) {
      search.clearDecorations();
      setResults({ index: -1, count: 0 });
      return;
    }
    const options = searchOptions(themeRef.current, direction === "incremental");
    try {
      if (direction === "previous") search.findPrevious(query, options);
      else search.findNext(query, options);
    } catch (e) {
      flash(`Search failed: ${errorText(e)}`);
    }
  };

  const reconnect = () => {
    const container = containerRef.current;
    if (container && container.clientWidth > 0) fitRef.current?.fit();
    void session.connect();
  };

  const frameStyle = {
    "--terminal-bg": theme === "dark" ? "#0b0f11" : "#fbf8f2",
  } as CSSProperties;

  const target = `${host.username}@${host.hostname}${host.port !== 22 ? `:${host.port}` : ""}`;

  return (
    <section className="terminal-view" aria-label={`Terminal for ${host.label}`}>
      <div className="terminal-frame" style={frameStyle}>
        <div className="terminal-container" ref={containerRef} />

        {searchOpen ? (
          <SearchBar
            onFind={find}
            onClose={closeSearch}
            resultIndex={results.index}
            resultCount={results.count}
          />
        ) : null}

        {session.notice ? (
          <div className="terminal-notice" role="status">
            <AlertTriangle size={14} strokeWidth={1.9} aria-hidden />
            <span>{session.notice}</span>
            <IconButton icon={X} label="Dismiss" variant="plain" onClick={session.dismissNotice} />
          </div>
        ) : null}

        {hint ? <div className="terminal-hint">{hint}</div> : null}

        {menu ? (
          <div
            ref={menuRef}
            className="terminal-menu"
            style={{ left: menu.x, top: menu.y }}
            role="menu"
          >
            <button
              type="button"
              role="menuitem"
              className="terminal-menu-item"
              disabled={!menu.canCopy}
              onClick={() => {
                actionsRef.current?.copy();
                setMenu(null);
              }}
            >
              <Copy size={13} strokeWidth={1.9} aria-hidden /> Copy
            </button>
            <button
              type="button"
              role="menuitem"
              className="terminal-menu-item"
              onClick={() => {
                actionsRef.current?.paste();
                setMenu(null);
              }}
            >
              <ClipboardPaste size={13} strokeWidth={1.9} aria-hidden /> Paste
            </button>
            <button
              type="button"
              role="menuitem"
              className="terminal-menu-item"
              onClick={() => {
                setMenu(null);
                setSearchOpen(true);
              }}
            >
              <Search size={13} strokeWidth={1.9} aria-hidden /> Find
            </button>
            <button
              type="button"
              role="menuitem"
              className="terminal-menu-item"
              onClick={() => {
                actionsRef.current?.clear();
                setMenu(null);
              }}
            >
              <Eraser size={13} strokeWidth={1.9} aria-hidden /> Clear
            </button>
          </div>
        ) : null}
      </div>

      {session.status === "exited" || session.status === "error" ? (
        <ReconnectBar
          failed={session.status === "error"}
          exitCode={session.exitCode}
          exitSignal={session.exitSignal}
          error={session.error}
          onReconnect={reconnect}
          onClose={onClose}
        />
      ) : null}

      <footer className="terminal-foot">
        <span className={`session-dot ${session.status}`} aria-hidden />
        <span className={`terminal-state ${session.status}`}>{statusLabel[session.status]}</span>
        <span className="terminal-target mono" title={target}>
          {target}
        </span>
        <span className="terminal-split">
          <IconButton
            icon={Columns2}
            label="Split side by side"
            variant="plain"
            onClick={() => onSplitHorizontal?.()}
          />
          <IconButton
            icon={Rows2}
            label="Split top and bottom"
            variant="plain"
            onClick={() => onSplitVertical?.()}
          />
        </span>
        <span className="spacer" />
        <span className="terminal-keys">
          <span>
            <kbd>{isMac ? "⌘C" : "Ctrl+Shift+C"}</kbd> copy
          </span>
          <span>
            <kbd>{isMac ? "⌘V" : "Ctrl+Shift+V"}</kbd> paste
          </span>
          <span>
            <kbd>{isMac ? "⌘F" : "Ctrl+Shift+F"}</kbd> find
          </span>
        </span>
      </footer>
    </section>
  );
}
