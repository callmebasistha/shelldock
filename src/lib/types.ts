/* Shapes shared with Rust. Rust uses serde camelCase, so names match 1:1. */

export type AuthKind = "password" | "key" | "agent";

export type Host = {
  id: string;
  label: string;
  hostname: string;
  port: number;
  username: string;
  group: string | null;
  auth: AuthKind;
  keyPath: string | null;
  color: string | null;
  notes: string | null;
  proxyJump: string | null;
  localForwards: string[];
  remoteForwards: string[];
  dynamicForwards: string[];
  extraOptions: string[];
  /** A password is saved in the system keychain. The password itself never leaves Rust. */
  hasSecret: boolean;
};

export type HostInput = Omit<Host, "id" | "hasSecret">;

export type PreviewEntry = {
  label: string;
  hostname: string;
  port: number;
  username: string;
  userInherited: boolean;
  keyPath: string | null;
  duplicate: boolean;
};

export type SshPreview = {
  path: string;
  exists: boolean;
  entries: PreviewEntry[];
  warnings: string[];
};

/** What the editor asks the backend to do with the stored password. */
export type SecretAction =
  | { kind: "none" }
  | { kind: "save"; password: string }
  | { kind: "clear" };

/** One message from a running terminal session. */
export type SessionEvent =
  | { type: "output"; data: string }
  | { type: "exit"; code: number | null; signal: string | null }
  | { type: "notice"; message: string };

export type StartedSession = { sessionId: string };

export type SftpEntry = {
  name: string;
  path: string;
  isDir: boolean;
  size: number;
  modified: number | null;
};

export type ScannedKey = {
  keyType: string;
  fingerprint: string;
  line: string;
};

export type HostKeyProbe = {
  status: "new" | "known" | "changed";
  current: ScannedKey[];
  saved: ScannedKey[];
};

export type SessionStatus = "connecting" | "connected" | "exited" | "error";

export type PluginState = {
  id: string;
  enabled: boolean;
};

export type Snippet = {
  id: string;
  name: string;
  command: string;
  description: string | null;
};

export type CommandResult = {
  hostId: string;
  stdout: string;
  stderr: string;
  exitCode: number | null;
  error: string | null;
};

export type Settings = {
  theme: string;
  uiFont: string;
  uiFontSize: number;
  terminalFont: string;
  terminalFontSize: number;
  snippets: Snippet[];
  plugins: PluginState[];
};

export const emptyHostInput: HostInput = {
  label: "",
  hostname: "",
  port: 22,
  username: "",
  group: null,
  auth: "key",
  keyPath: null,
  color: null,
  notes: null,
  proxyJump: null,
  localForwards: [],
  remoteForwards: [],
  dynamicForwards: [],
  extraOptions: [],
};
