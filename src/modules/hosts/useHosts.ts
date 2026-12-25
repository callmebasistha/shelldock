import { useCallback, useEffect, useState } from "react";
import {
  clearHostPassword,
  createHost,
  deleteGroup as deleteGroupIpc,
  deleteHost,
  duplicateHost,
  errorText,
  importHosts,
  listHosts,
  renameGroup as renameGroupIpc,
  setHostPassword,
  updateHost,
} from "../../lib/ipc";
import type { Host, HostInput } from "../../lib/types";

export function useHosts() {
  const [hosts, setHosts] = useState<Host[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    try {
      setHosts(await listHosts());
      setError(null);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const create = useCallback(async (input: HostInput) => {
    const host = await createHost(input);
    setHosts((list) => [...list, host]);
    return host;
  }, []);

  const update = useCallback(async (id: string, input: HostInput) => {
    const host = await updateHost(id, input);
    setHosts((list) => list.map((h) => (h.id === id ? host : h)));
    return host;
  }, []);

  const duplicate = useCallback(async (id: string) => {
    const host = await duplicateHost(id);
    setHosts((list) => [...list, host]);
    return host;
  }, []);

  const remove = useCallback(async (id: string) => {
    await deleteHost(id);
    setHosts((list) => list.filter((h) => h.id !== id));
  }, []);

  const importMany = useCallback(async (inputs: HostInput[]) => {
    const created = await importHosts(inputs);
    setHosts((list) => [...list, ...created]);
    return created;
  }, []);

  const replaceHost = (host: Host) =>
    setHosts((list) => list.map((h) => (h.id === host.id ? host : h)));

  const savePassword = useCallback(async (id: string, password: string) => {
    replaceHost(await setHostPassword(id, password));
  }, []);

  const clearPassword = useCallback(async (id: string) => {
    replaceHost(await clearHostPassword(id));
  }, []);

  const renameGroup = useCallback(async (from: string, to: string) => {
    setHosts(await renameGroupIpc(from, to));
  }, []);

  const removeGroup = useCallback(async (name: string) => {
    setHosts(await deleteGroupIpc(name));
  }, []);

  return {
    hosts,
    loading,
    error,
    setError,
    reload,
    create,
    update,
    duplicate,
    remove,
    importMany,
    savePassword,
    clearPassword,
    renameGroup,
    removeGroup,
  };
}
