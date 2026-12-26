import { useState } from "react";
import { KeyRound, Trash2 } from "lucide-react";
import { Dialog } from "../../app/ui/Dialog";
import { errorText } from "../../lib/ipc";
import { emptyHostInput } from "../../lib/types";
import type { AuthKind, Host, HostInput, SecretAction } from "../../lib/types";

function toInput(host: Host): HostInput {
  return {
    label: host.label,
    hostname: host.hostname,
    port: host.port,
    username: host.username,
    group: host.group,
    auth: host.auth,
    keyPath: host.keyPath,
    color: host.color,
    notes: host.notes,
    proxyJump: host.proxyJump,
    localForwards: host.localForwards,
    remoteForwards: host.remoteForwards,
    dynamicForwards: host.dynamicForwards,
    extraOptions: host.extraOptions,
  };
}

type Props = {
  host: Host | null;
  groups: string[];
  onCancel: () => void;
  onSave: (input: HostInput, secret: SecretAction) => Promise<void>;
};

export function HostEditor({ host, groups, onCancel, onSave }: Props) {
  const [form, setForm] = useState<HostInput>(host ? toInput(host) : { ...emptyHostInput });
  const [port, setPort] = useState(String(host?.port ?? 22));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [password, setPassword] = useState("");
  const [saveSecret, setSaveSecret] = useState(true);
  const [clearSecret, setClearSecret] = useState(false);
  const hasStoredSecret = Boolean(host?.hasSecret) && !clearSecret;

  const set = <K extends keyof HostInput>(key: K, value: HostInput[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const clean: HostInput = {
        ...form,
        label: form.label.trim(),
        hostname: form.hostname.trim(),
        username: form.username.trim(),
        port: Number.parseInt(port, 10) || 0,
        group: form.group?.trim() || null,
        keyPath: form.keyPath?.trim() || null,
        notes: form.notes?.trim() || null,
        proxyJump: form.proxyJump?.trim() || null,
        localForwards: (form.localForwards ?? []).map((s) => s.trim()).filter(Boolean),
        remoteForwards: (form.remoteForwards ?? []).map((s) => s.trim()).filter(Boolean),
        dynamicForwards: (form.dynamicForwards ?? []).map((s) => s.trim()).filter(Boolean),
        extraOptions: (form.extraOptions ?? []).map((s) => s.trim()).filter(Boolean),
      };
      const secret: SecretAction = clearSecret
        ? { kind: "clear" }
        : password && saveSecret
          ? { kind: "save", password }
          : { kind: "none" };
      await onSave(clean, secret);
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  };

  return (
    <Dialog
      title={host ? "Edit host" : "New host"}
      onClose={onCancel}
      width={520}
      footer={
        <>
          <span className="form-error">{error}</span>
          <button type="button" className="btn ghost" onClick={onCancel}>
            Cancel
          </button>
          <button type="submit" form="host-form" className="btn primary" disabled={busy}>
            {host ? "Save changes" : "Add host"}
          </button>
        </>
      }
    >
      <form id="host-form" className="form" onSubmit={submit} autoComplete="off">
        <label className="field">
          <span>Name</span>
          <input
            value={form.label}
            onChange={(e) => set("label", e.target.value)}
            placeholder="Production web"
            autoFocus
            required
          />
        </label>

        <label className="field">
          <span>Group</span>
          <input
            value={form.group ?? ""}
            onChange={(e) => set("group", e.target.value)}
            placeholder="Optional, for example Work"
            list="host-group-options"
            autoComplete="off"
          />
          <datalist id="host-group-options">
            {groups.map((g) => (
              <option key={g} value={g} />
            ))}
          </datalist>
        </label>

        <label className="field">
          <span>Host address</span>
          <input
            value={form.hostname}
            onChange={(e) => set("hostname", e.target.value)}
            placeholder="10.0.0.12 or server.example.com"
            spellCheck={false}
            required
          />
        </label>

        <div className="field-row">
          <label className="field">
            <span>User</span>
            <input
              value={form.username}
              onChange={(e) => set("username", e.target.value)}
              placeholder="root"
              spellCheck={false}
              required
            />
          </label>
          <label className="field field-narrow">
            <span>Port</span>
            <input
              value={port}
              inputMode="numeric"
              onChange={(e) => setPort(e.target.value.replace(/[^0-9]/g, ""))}
              required
            />
          </label>
        </div>

        <label className="field">
          <span>Login</span>
          <select
            value={form.auth}
            onChange={(e) => set("auth", e.target.value as AuthKind)}
          >
            <option value="key">Private key</option>
            <option value="agent">SSH agent</option>
            <option value="password">Password</option>
          </select>
        </label>

        {form.auth === "key" ? (
          <label className="field">
            <span>Private key file</span>
            <input
              value={form.keyPath ?? ""}
              onChange={(e) => set("keyPath", e.target.value)}
              placeholder="~/.ssh/id_ed25519"
              spellCheck={false}
              required
            />
          </label>
        ) : null}

        {form.auth === "password" ? (
          <div className="field secret-field">
            <span>Password</span>
            {hasStoredSecret ? (
              <div className="secret-saved">
                <KeyRound size={13} strokeWidth={2} aria-hidden />
                <span>Saved in the system keychain.</span>
                <button
                  type="button"
                  className="btn ghost secret-forget"
                  onClick={() => {
                    setClearSecret(true);
                    setPassword("");
                  }}
                >
                  <Trash2 size={12} strokeWidth={2} aria-hidden /> Forget
                </button>
              </div>
            ) : (
              <>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={
                    clearSecret ? "Removed when you save" : saveSecret ? "Password" : "Not saved"
                  }
                  autoComplete="new-password"
                  spellCheck={false}
                  disabled={clearSecret || !saveSecret}
                />
                <label className="check-line">
                  <input
                    type="checkbox"
                    checked={saveSecret}
                    onChange={(e) => setSaveSecret(e.target.checked)}
                    disabled={clearSecret}
                  />
                  <span>Save in the system keychain</span>
                </label>
                {clearSecret ? (
                  <p className="form-hint">
                    The saved password is removed when you save.{" "}
                    <button
                      type="button"
                      className="link-btn"
                      onClick={() => setClearSecret(false)}
                    >
                      Keep it
                    </button>
                  </p>
                ) : null}
              </>
            )}
          </div>
        ) : null}

        <label className="field">
          <span>Jump host (optional)</span>
          <input
            value={form.proxyJump ?? ""}
            onChange={(e) => set("proxyJump", e.target.value)}
            placeholder="user@bastion.example.com:22"
            spellCheck={false}
          />
        </label>

        <label className="field">
          <span>Local forwards (one per line)</span>
          <textarea
            value={(form.localForwards ?? []).join("\n")}
            onChange={(e) => set("localForwards", e.target.value.split("\n"))}
            rows={2}
            placeholder="8080:localhost:80"
          />
        </label>

        <label className="field">
          <span>Remote forwards (one per line)</span>
          <textarea
            value={(form.remoteForwards ?? []).join("\n")}
            onChange={(e) => set("remoteForwards", e.target.value.split("\n"))}
            rows={2}
            placeholder="9090:localhost:9090"
          />
        </label>

        <label className="field">
          <span>Dynamic forwards (one per line)</span>
          <textarea
            value={(form.dynamicForwards ?? []).join("\n")}
            onChange={(e) => set("dynamicForwards", e.target.value.split("\n"))}
            rows={2}
            placeholder="1080"
          />
        </label>

        <label className="field">
          <span>Extra SSH options (one per line)</span>
          <textarea
            value={(form.extraOptions ?? []).join("\n")}
            onChange={(e) => set("extraOptions", e.target.value.split("\n"))}
            rows={2}
            placeholder="-o ServerAliveInterval=60"
          />
        </label>

        <label className="field">
          <span>Notes</span>
          <textarea
            value={form.notes ?? ""}
            onChange={(e) => set("notes", e.target.value)}
            rows={2}
            placeholder="Optional"
          />
        </label>

        <p className="form-hint">
          {form.auth === "password" && !saveSecret
            ? "Without the keychain, ShellDock asks for the password each time you connect."
            : "Secrets stay in the system keychain. The host file never holds one."}
        </p>
      </form>
    </Dialog>
  );
}
