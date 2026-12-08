"use client";

import { createContext, useCallback, useContext, useEffect, useId, useMemo, useState } from "react";
import { useLinkStatus } from "next/link";

import styles from "./nav-progress.module.css";

type NavPendingContextValue = {
  setPending: (id: string, pending: boolean) => void;
};

const NavPendingContext = createContext<NavPendingContextValue>({
  setPending: () => {},
});

export function NavProgressProvider({ children }: { children: React.ReactNode }) {
  const [pendingIds, setPendingIds] = useState<ReadonlySet<string>>(new Set());

  const setPending = useCallback((id: string, pending: boolean) => {
    setPendingIds((current) => {
      const has = current.has(id);
      if (pending === has) return current;
      const next = new Set(current);
      if (pending) next.add(id);
      else next.delete(id);
      return next;
    });
  }, []);

  const pending = pendingIds.size > 0;
  const value = useMemo(() => ({ setPending }), [setPending]);

  return (
    <NavPendingContext.Provider value={value}>
      <div aria-hidden="true" className={styles.bar} data-pending={pending || undefined} />
      {children}
    </NavPendingContext.Provider>
  );
}

export function NavPendingBeacon() {
  const id = useId();
  const { pending } = useLinkStatus();
  const { setPending } = useContext(NavPendingContext);

  useEffect(() => {
    setPending(id, pending);
    return () => setPending(id, false);
  }, [id, pending, setPending]);

  return <span aria-hidden="true" className={styles.beacon} data-pending={pending || undefined} />;
}
