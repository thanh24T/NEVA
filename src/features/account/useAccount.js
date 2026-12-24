import React, { useState, useEffect } from "react";
import { AppState } from "react-native";
import { api } from "../../api/client";

export function useAccount(user, page) {
  const [portfolio, update] = useState(user),
    [ready, start] = useState(true);
  const { account, watch, version } = portfolio;
  const writing = React.useRef(false);
  const [syncFailed, setSyncFailed] = useState(false);
  async function mutate(route, body) {
    if (writing.current) return;
    writing.current = true;
    start(false);
    try {
      const next = await api(route, { ...body, version });
      update(next);
      setSyncFailed(false);
      return next;
    } catch (e) {
      if (e.status === 409) update(await api("me"));
      throw e;
    } finally {
      writing.current = false;
      start(true);
    }
  }
  const hasPerps = Object.values(account.positions).some(
    (p) => p.size && p.perp,
  );
  useEffect(() => {
    const monitoring = page === 1 || page === 2;
    if (!monitoring && !hasPerps) return;
    let active = true,
      pending = false;
    const sync = async () => {
      if (pending || writing.current || AppState.currentState === "background")
        return;
      pending = true;
      try {
        const next = await api("me");
        if (!active || writing.current) return;
        update((old) => (next.version > old.version ? next : old));
        setSyncFailed(false);
      } catch {
        if (active) setSyncFailed(true);
      } finally {
        pending = false;
      }
    };
    sync();
    const timer = setInterval(sync, monitoring ? 2000 : 4000);
    const listener = AppState.addEventListener("change", (state) => {
      if (state === "active") sync();
    });
    return () => {
      active = false;
      clearInterval(timer);
      listener.remove();
    };
  }, [hasPerps, page]);
  return { portfolio, account, watch, ready, mutate, syncFailed };
}
