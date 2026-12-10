import { timingSafeEqualString } from "@/lib/timing-safe";

export function isAuthorizedCronRequest(
  request: Request,
  secret = process.env.CRON_SECRET,
): boolean {
  if (!secret) return false;
  const header = request.headers.get("authorization") ?? "";
  return timingSafeEqualString(header, `Bearer ${secret}`);
}
