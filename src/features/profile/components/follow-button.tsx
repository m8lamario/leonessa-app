"use client";

import { useRouter } from "next/navigation";
import { useOptimistic, useState, useTransition } from "react";
import { UserCheck, UserPlus } from "lucide-react";

import { nextFollowCounts } from "../lib/follow-domain";
import styles from "../profile.module.css";

type FollowButtonProps = {
  profileId: string;
  initialFollowing: boolean;
  initialFollowerCount: number;
  onStateChange?: (state: { following: boolean; followerCount: number }) => void;
};

type FollowState = {
  following: boolean;
  followerCount: number;
};

export function FollowButton({
  profileId,
  initialFollowing,
  initialFollowerCount,
  onStateChange,
}: FollowButtonProps) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [state, setState] = useState<FollowState>({
    following: initialFollowing,
    followerCount: initialFollowerCount,
  });
  const [optimistic, setOptimistic] = useOptimistic(state, (_current, next: FollowState) => next);
  const [pending, startTransition] = useTransition();

  function toggleFollow() {
    if (pending) return;
    setError(null);
    const base = state;
    const nextFollowing = !base.following;
    const nextCount = nextFollowCounts({
      followerCount: base.followerCount,
      following: base.following,
      nextFollowing,
    });
    const nextState = { following: nextFollowing, followerCount: nextCount };

    startTransition(async () => {
      setOptimistic(nextState);
      onStateChange?.(nextState);
      try {
        const response = await fetch(`/api/users/${profileId}/follow`, {
          method: nextFollowing ? "POST" : "DELETE",
          credentials: "same-origin",
        });
        const body = (await response.json()) as {
          result?: { following?: boolean; followerCount?: number };
          message?: string;
        };
        if (!response.ok) {
          onStateChange?.(base);
          setError(body.message ?? "Operazione non riuscita. Riprova.");
          return;
        }
        const confirmed: FollowState = {
          following: typeof body.result?.following === "boolean" ? body.result.following : nextFollowing,
          followerCount: typeof body.result?.followerCount === "number" ? body.result.followerCount : nextCount,
        };
        setState(confirmed);
        onStateChange?.(confirmed);
        router.refresh();
      } catch {
        onStateChange?.(base);
        setError("Errore di rete. Riprova.");
      }
    });
  }

  return (
    <div className={styles.followActions}>
      <button
        aria-pressed={optimistic.following}
        className={optimistic.following ? styles.followButtonActive : styles.followButton}
        disabled={pending}
        onClick={toggleFollow}
        type="button"
      >
        {optimistic.following ? <UserCheck aria-hidden="true" size={16} /> : <UserPlus aria-hidden="true" size={16} />}
        {optimistic.following ? "Segui già" : "Segui"}
      </button>
      {error ? (
        <p className={styles.formError} role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
