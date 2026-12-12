"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { signOutClearingOfficialQueue } from "@/features/auth/lib/sign-out";
import { Bell, ClipboardList, LayoutDashboard, LogOut, Settings, UserRound } from "lucide-react";
import type { Route } from "next";

import { markRouteStale } from "@/shared/lib/route-bust";

import { NavPendingBeacon } from "../nav-progress";

import styles from "./AccountMenu.module.css";
import {
  contextOptionLabel,
  nextSelectableIndex,
  shouldShowContextSwitcher,
  type AccountContextOption,
} from "./account-menu.model";

type AccountMenuProps = {
  userId: string;
  userInitials: string;
  unreadCount: number;
  contexts: AccountContextOption[];
  controlCenterHref: string | null;
};

export function AccountMenu({
  userId,
  userInitials,
  unreadCount,
  contexts,
  controlCenterHref,
}: AccountMenuProps) {
  const panelId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const badge = unreadCount > 9 ? "9+" : String(unreadCount);
  const showSwitcher = shouldShowContextSwitcher(contexts);

  function closeMenu() {
    setOpen(false);
    setError(null);
    triggerRef.current?.focus();
  }

  useEffect(() => {
    if (!open) return;
    router.refresh();
  }, [open, router]);

  useEffect(() => {
    if (!open) return;

    function onPointerDown(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) {
        closeMenu();
      }
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        closeMenu();
        return;
      }

      if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
      const items = rootRef.current?.querySelectorAll<HTMLElement>("[data-menu-index]");
      if (!items || items.length === 0) return;
      event.preventDefault();
      const current = Array.from(items).findIndex((item) => item === document.activeElement);
      const next = nextSelectableIndex(current < 0 ? 0 : current, event.key === "ArrowDown" ? 1 : -1, items.length);
      items[next]?.focus();
    }

    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  async function switchContext(option: AccountContextOption) {
    if (option.isActive || pendingId) return;
    setPendingId(option.assignmentId);
    setError(null);
    try {
      const response = await fetch("/api/account/context", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ assignmentId: option.assignmentId }),
      });
      const body = (await response.json()) as {
        data?: { homePath?: string };
        message?: string;
        code?: string;
      };
      if (!response.ok) {
        setError(body.message ?? "Impossibile cambiare contesto.");
        return;
      }
      closeMenu();
      const homePath = body.data?.homePath ?? option.homePath;
      markRouteStale(homePath);
      router.push(homePath as Route);
      router.refresh();
    } catch {
      setError("Impossibile cambiare contesto.");
    } finally {
      setPendingId(null);
    }
  }

  return (
    <div className={styles.root} ref={rootRef}>
      <button
        aria-controls={panelId}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label={unreadCount > 0 ? `Menu account, ${unreadCount} notifiche non lette` : "Menu account"}
        className={styles.trigger}
        onClick={() => setOpen((current) => !current)}
        ref={triggerRef}
        type="button"
      >
        {userInitials}
        {unreadCount > 0 ? <span className={styles.badge}>{badge}</span> : null}
      </button>
      {open ? (
        <div className={styles.panel} id={panelId} role="menu" aria-label="Account">
          <p className={styles.kicker}>Account</p>
          {showSwitcher ? (
            <div className={styles.contextBlock}>
              <p className={styles.contextTitle} id={`${panelId}-context`}>
                Visualizza come
              </p>
              <div aria-labelledby={`${panelId}-context`} className={styles.contextList} role="group">
                {contexts.map((option, index) => (
                  <button
                    aria-current={option.isActive ? "true" : undefined}
                    className={option.isActive ? styles.contextActive : styles.contextItem}
                    data-menu-index={index}
                    disabled={pendingId !== null}
                    key={option.assignmentId}
                    onClick={() => void switchContext(option)}
                    role="menuitemradio"
                    type="button"
                    aria-checked={option.isActive}
                  >
                    <span className={styles.radio} aria-hidden="true" />
                    {contextOptionLabel(option)}
                  </button>
                ))}
              </div>
              <p aria-live="polite" className={styles.contextError}>
                {error}
              </p>
            </div>
          ) : null}
          <Link
            className={styles.item}
            data-menu-index={showSwitcher ? contexts.length : 0}
            href={`/u/${userId}` as Route}
            onClick={() => closeMenu()}
            role="menuitem"
          >
            <NavPendingBeacon />
            <UserRound aria-hidden="true" size={16} />
            Profilo
          </Link>
          <Link
            className={styles.item}
            data-menu-index={showSwitcher ? contexts.length + 1 : 1}
            href={"/notifiche" as Route}
            onClick={() => closeMenu()}
            role="menuitem"
          >
            <NavPendingBeacon />
            <Bell aria-hidden="true" size={16} />
            Notifiche
            {unreadCount > 0 ? <span className={styles.itemBadge}>{badge}</span> : null}
          </Link>
          <Link
            className={styles.item}
            data-menu-index={showSwitcher ? contexts.length + 2 : 2}
            href={"/profile/candidature" as Route}
            onClick={() => closeMenu()}
            role="menuitem"
          >
            <NavPendingBeacon />
            <ClipboardList aria-hidden="true" size={16} />
            Candidature
          </Link>
          <Link
            className={styles.item}
            data-menu-index={showSwitcher ? contexts.length + 3 : 3}
            href={"/profile/impostazioni" as Route}
            onClick={() => closeMenu()}
            role="menuitem"
          >
            <NavPendingBeacon />
            <Settings aria-hidden="true" size={16} />
            Impostazioni
          </Link>
          {controlCenterHref ? (
            <Link
              className={styles.item}
              data-menu-index={showSwitcher ? contexts.length + 4 : 4}
              href={controlCenterHref as Route}
              onClick={() => closeMenu()}
              role="menuitem"
            >
              <NavPendingBeacon />
              <LayoutDashboard aria-hidden="true" size={16} />
              Control Center
            </Link>
          ) : null}
          <button
            className={styles.logout}
            data-menu-index={showSwitcher ? contexts.length + (controlCenterHref ? 5 : 4) : controlCenterHref ? 5 : 4}
            onClick={() => void signOutClearingOfficialQueue("/login")}
            role="menuitem"
            type="button"
          >
            <LogOut aria-hidden="true" size={16} />
            Esci
          </button>
        </div>
      ) : null}
    </div>
  );
}
