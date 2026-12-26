import { Channel, invoke } from "@tauri-apps/api/core";
import type { CommandResult, Host, HostInput, HostKeyProbe, SessionEvent, Settings, SftpEntry, SshPreview, StartedSession } from "./types";

/* One place for every backend call. Keeps module code free of strings. */

export const listHosts = () => invoke<Host[]>("list_hosts");

export const createHost = (input: HostInput) => invoke<Host>("create_host", { input });

export const updateHost = (id: string, input: HostInput) =>
  invoke<Host>("update_host", { id, input });

export const duplicateHost = (id: string) => invoke<Host>("duplicate_host", { id });

export const deleteHost = (id: string) => invoke<never>("delete_host", { id });

export const renameGroup = (from: string, to: string) =>
  invoke<Host[]>("rename_group", { from, to });

export const deleteGroup = (name: string) => invoke<Host[]>("delete_group", { name });

export const scanSshConfig = () => invoke<SshPreview>("scan_ssh_config");

export const importHosts = (inputs: HostInput[]) => invoke<Host[]>("import_hosts", { inputs });

/** Saves the password in the OS keychain. Nothing returns it to the UI. */
export const setHostPassword = (id: string, password: string) =>
  invoke<Host>("set_host_password", { id, password });

export const clearHostPassword = (id: string) => invoke<Host>("clear_host_password", { id });

export const probeHostKey = (hostId: string) =>
  invoke<HostKeyProbe>("probe_host_key", { hostId });

export const acceptHostKey = (hostId: string) =>
  invoke<void>("accept_host_key", { hostId });

export const clearHostKey = (hostId: string) =>
  invoke<void>("clear_host_key", { hostId });

export const getSettings = () => invoke<Settings>("get_settings");

export const saveSettings = (settings: Settings) =>
  invoke<Settings>("save_settings", { settings });

/** Starts ssh in a pseudo-terminal. Output arrives on the channel. */
export function startSession(
  hostId: string,
  cols: number,
  rows: number,
  onEvent: (event: SessionEvent) => void,
) {
  const channel = new Channel<SessionEvent>();
  channel.onmessage = onEvent;
  return invoke<StartedSession>("start_session", { hostId, cols, rows, onEvent: channel });
}

export const writeSession = (sessionId: string, data: string) =>
  invoke<null>("write_session", { sessionId, data });

export const resizeSession = (sessionId: string, cols: number, rows: number) =>
  invoke<null>("resize_session", { sessionId, cols, rows });

export const closeSession = (sessionId: string) =>
  invoke<null>("close_session", { sessionId });

export const sftpConnect = (hostId: string) => invoke<string>("sftp_connect", { hostId });

export const sftpList = (sessionId: string, path: string) =>
  invoke<SftpEntry[]>("sftp_list", { sessionId, path });

export const sftpMkdir = (sessionId: string, path: string) =>
  invoke<void>("sftp_mkdir", { sessionId, path });

export const sftpDelete = (sessionId: string, path: string, isDir: boolean) =>
  invoke<void>("sftp_delete", { sessionId, path, isDir });

export const sftpRename = (sessionId: string, from: string, to: string) =>
  invoke<void>("sftp_rename", { sessionId, from, to });

export const sftpDownload = (sessionId: string, remote: string, local: string) =>
  invoke<number>("sftp_download", { sessionId, remote, local });

export const sftpUpload = (sessionId: string, local: string, remote: string) =>
  invoke<number>("sftp_upload", { sessionId, local, remote });

export const sftpDisconnect = (sessionId: string) =>
  invoke<void>("sftp_disconnect", { sessionId });

export const runHostCommand = (hostId: string, command: string) =>
  invoke<CommandResult>("run_host_command", { hostId, command });

export const startTunnel = (hostId: string, spec: string) =>
  invoke<string>("start_tunnel", { hostId, spec });

export const stopTunnel = (tunnelId: string) =>
  invoke<void>("stop_tunnel", { tunnelId });

/** Backend errors arrive as a plain string. Fall back to a generic message. */
/** True on macOS. Key chords differ there. */
export const isMac = /Mac|iPhone|iPad/.test(navigator.platform);

export function errorText(error: unknown): string {
  if (typeof error === "string") return error;
  if (error instanceof Error) return error.message;
  return "Something went wrong.";
}
