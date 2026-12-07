import type { Metadata } from "next";

import { AuthCard } from "@/features/auth/components/auth-card";
import { LoginForm } from "@/features/auth/components/login-form";
import { shouldShowGoogleSignIn } from "@/lib/dev-fallbacks";

export const metadata: Metadata = {
  title: "Accedi | Leonessa",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ callbackUrl?: string }>;
}) {
  const params = await searchParams;
  const googleEnabled = shouldShowGoogleSignIn({
    nodeEnv: process.env.NODE_ENV,
    vercelEnv: process.env.VERCEL_ENV,
    googleId: process.env.AUTH_GOOGLE_ID,
    googleSecret: process.env.AUTH_GOOGLE_SECRET,
  });

  return (
    <AuthCard title="Accedi">
      <LoginForm callbackUrl={params.callbackUrl ?? "/dashboard"} googleEnabled={googleEnabled} />
    </AuthCard>
  );
}
