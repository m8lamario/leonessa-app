export type TeamMemberNameSource = {
  jerseyNumber?: number | null;
  user?: { name?: string | null; surname?: string | null } | null;
};

function joinedName(first?: string | null, last?: string | null) {
  return [first, last].filter(Boolean).join(" ").trim();
}

export function teamMemberDisplayName(member: TeamMemberNameSource): string {
  const fromUser = joinedName(member.user?.name, member.user?.surname);
  if (fromUser) return fromUser;
  if (member.jerseyNumber != null) return `Giocatore #${member.jerseyNumber}`;
  return "Giocatore";
}

export function teamMemberInitials(member: TeamMemberNameSource): string {
  const letters = [member.user?.name, member.user?.surname]
    .map((value) => value?.trim().slice(0, 1).toUpperCase() ?? "")
    .join("");
  if (letters) return letters;
  if (member.jerseyNumber != null) return String(member.jerseyNumber);
  return "G";
}

export function publicPlayerInitials(member: TeamMemberNameSource): string {
  return teamMemberInitials(member);
}
