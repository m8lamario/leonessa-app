const staleRoutes = new Set<string>();

export function markRouteStale(path: string) {
  staleRoutes.add(path);
}

export function takeRouteStale(path: string) {
  const stale = staleRoutes.has(path);
  if (stale) staleRoutes.delete(path);
  return stale;
}
