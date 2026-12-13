export type PostLoginPath = "/dashboard" | "/onboarding" | "/profile" | "/player-workspace";

export function postLoginPath(callbackUrl: string, activeRole?: string | null): PostLoginPath {
  const destination: PostLoginPath =
    callbackUrl === "/dashboard" || callbackUrl === "/onboarding" || callbackUrl === "/profile"
      ? callbackUrl
      : "/dashboard";
  if (destination === "/dashboard" && activeRole === "PLAYER") {
    return "/player-workspace";
  }
  return destination;
}
