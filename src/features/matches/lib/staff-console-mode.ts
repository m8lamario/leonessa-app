export function isStaffManagedMatch(managedBy: string) {
  return managedBy === "STAFF";
}

export function isLcsManagedBy(managedBy: string) {
  return managedBy === "LCS";
}

export function canControlOfficialMatch(match: {
  managedBy: string;
  lcsLiveControlsEnabled?: boolean;
}) {
  if (isStaffManagedMatch(match.managedBy)) return true;
  return isLcsManagedBy(match.managedBy) && Boolean(match.lcsLiveControlsEnabled);
}

export function canTakeOverOfficialMatch(managedBy: string) {
  return managedBy === "ESL";
}

export function staffMatchSourceLabel(managedBy: string) {
  if (managedBy === "STAFF") return "Gestita dallo staff";
  if (managedBy === "LCS") return "Gestita da LegaCalcioStudenti";
  return "Gestita da ESL";
}

export function staffMatchSourceBadge(managedBy: string) {
  if (managedBy === "STAFF") return " · staff";
  if (managedBy === "LCS") return " · LCS";
  return " · ESL";
}
