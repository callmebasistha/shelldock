import { useCallback, useEffect, useRef, useState } from "react";
import {
  closeSession,
  errorText,
  resizeSession,
  startSession,
  writeSession,
} from "../../lib/ipc";
import type { SessionStatus } from "../../lib/types";

type Options = {
  hostId: string;
  getSize: () => { cols: number; rows: number };
  onOutput: (bytes: Uint8Array) => void;
  onReset: () => void;
  onStatusChange?: (status: SessionStatus) => void;
};

function decode(base64: string): Uint8Array {
  const raw = atob(base64);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) out[i] = raw.charCodeAt(i);
  return out;
}

/**
 * One ssh session for one terminal tab.
 * A reconnect gets a new backend session id, so late messages from the old
 * session cannot touch the new one.
 */
export function useSession({
  hostId,
  getSize,
  onOutput,
  onReset,
  onStatusChange,
}: Options) {
  const [status, setStatus] = useState<SessionStatus>("connecting");
  const [exitCode, setExitCode] = useState<number | null>(null);
  const [exitSignal, setExitSignal] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const sessionRef = useRef<string | null>(null);
  const attemptRef = useRef(0);

  const outputRef = useRef(onOutput);
  const resetRef = useRef(onReset);
  const sizeRef = useRef(getSize);
  const statusChangeRef = useRef(onStatusChange);
  outputRef.current = onOutput;
  resetRef.current = onReset;
  sizeRef.current = getSize;
  statusChangeRef.current = onStatusChange;

  useEffect(() => {
    statusChangeRef.current?.(status);
  }, [status]);

  const connect = useCallback(async () => {
    const attempt = attemptRef.current + 1;
    attemptRef.current = attempt;

    const previous = sessionRef.current;
    sessionRef.current = null;
    if (previous) void closeSession(previous).catch(() => undefined);

    resetRef.current();
    setStatus("connecting");
    setExitCode(null);
    setExitSignal(null);
    setError(null);
    setNotice(null);

    let ended = false;

    try {
      const size = sizeRef.current();
      const started = await startSession(hostId, size.cols, size.rows, (event) => {
        if (attemptRef.current !== attempt) return;
        if (event.type === "output") {
          outputRef.current(decode(event.data));
        } else if (event.type === "notice") {
          setNotice(event.message);
        } else {
          ended = true;
          sessionRef.current = null;
          setExitCode(event.code);
          setExitSignal(event.signal);
          setStatus("exited");
        }
      });

      if (attemptRef.current !== attempt) {
        // The tab closed or reconnected while ssh was starting.
        void closeSession(started.sessionId).catch(() => undefined);
        return;
      }
      if (ended) return;

      sessionRef.current = started.sessionId;
      setStatus("connected");
    } catch (e) {
      if (attemptRef.current !== attempt) return;
      setError(errorText(e));
      setStatus("error");
    }
  }, [hostId]);

  useEffect(() => {
    return () => {
      attemptRef.current += 1;
      const id = sessionRef.current;
      sessionRef.current = null;
      if (id) void closeSession(id).catch(() => undefined);
    };
  }, []);

  const write = useCallback((data: string) => {
    const id = sessionRef.current;
    if (!id || !data) return;
    void writeSession(id, data).catch(() => undefined);
  }, []);

  const resize = useCallback((cols: number, rows: number) => {
    const id = sessionRef.current;
    if (!id || cols < 1 || rows < 1) return;
    void resizeSession(id, cols, rows).catch(() => undefined);
  }, []);

  const dismissNotice = useCallback(() => setNotice(null), []);

  return {
    status,
    exitCode,
    exitSignal,
    error,
    notice,
    connect,
    write,
    resize,
    dismissNotice,
  };
}
