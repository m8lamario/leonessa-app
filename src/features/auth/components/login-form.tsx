"use client";

import { useRouter } from "next/navigation";
import { signIn } from "next-auth/react";
import { FormEvent, useState } from "react";
import Link from "next/link";

import { postLoginPath } from "@/features/auth/lib/post-login-path";
import { Button } from "@/shared/components/ui";

import styles from "../auth.module.css";
import { AuthModeSwitch } from "./auth-mode-switch";

export function LoginForm({
  callbackUrl = "/dashboard",
  googleEnabled,
}: {
  callbackUrl?: string;
  googleEnabled: boolean;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setPending(true);

    const formData = new FormData(event.currentTarget);
    const result = await signIn("credentials", {
      email: formData.get("email"),
      password: formData.get("password"),
      redirect: false,
    });

    if (!result || result.error) {
      setError("Email o password non validi.");
      setPending(false);
      return;
    }

    let activeRole: string | undefined;
    const destinationGuess = postLoginPath(callbackUrl);
    if (destinationGuess === "/dashboard") {
      try {
        const response = await fetch("/api/account/contexts");
        if (response.ok) {
          const payload = (await response.json()) as { data?: { activeRole?: string } };
          activeRole = payload.data?.activeRole;
        }
      } catch {
        activeRole = undefined;
      }
    }
    router.push(postLoginPath(callbackUrl, activeRole));
    router.refresh();
  }

  return (
    <>
      {googleEnabled ? (
        <>
          <Button
            className={`${styles.fullWidth} ${styles.googleButton}`}
            disabled={pending}
            type="button"
            variant="secondary"
            onClick={() => signIn("google", { callbackUrl })}
          >
            <span className={styles.googleMark} aria-hidden="true">
              G
            </span>
            Continua con Google
          </Button>
          <div className={styles.divider} aria-hidden="true">
            <span />
            oppure
            <span />
          </div>
        </>
      ) : null}
      <form className={`${styles.form} ${styles.loginForm}`} onSubmit={handleSubmit}>
        <label>
          Email
          <input name="email" type="email" autoComplete="email" required />
        </label>
        <label>
          Password
          <input name="password" type="password" autoComplete="current-password" required />
        </label>
        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}
        <Button className={styles.fullWidth} disabled={pending} type="submit">
          {pending ? "Accesso in corso..." : "Accedi"}
        </Button>
      </form>
      <Link className={styles.forgotPassword} href="/forgot-password">
        Password dimenticata?
      </Link>
      <footer className={styles.authFooter}>
        <p>Non hai un account?</p>
        <AuthModeSwitch activeMode="login" />
      </footer>
    </>
  );
}
