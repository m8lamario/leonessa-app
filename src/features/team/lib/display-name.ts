import {
  playerInitialsForSurface,
  playerLabelForSurface,
  type LcsIdentitySource,
  type PlayerIdentitySurface,
} from "@/features/lcs/lib/identity";

export type TeamMemberNameSource = LcsIdentitySource;

function joinedName(first?: string | null, last?: string | null) {
  return [first, last].filter(Boolean).join(" ").trim();
}

export function teamMemberDisplayName(
  member: TeamMemberNameSource,
  surface: PlayerIdentitySurface = "authenticated",
): string {
  return playerLabelForSurface(member, surface);
}

export function teamMemberInitials(member: TeamMemberNameSource): string {
  return playerInitialsForSurface(member);
}

export function publicPlayerInitials(member: TeamMemberNameSource): string {
  return teamMemberInitials(member);
}

export function legacyTeamMemberDisplayName(member: TeamMemberNameSource): string {
  const fromUser = joinedName(member.user?.name, member.user?.surname);
  if (fromUser) return fromUser;
  const fromPlaceholder = joinedName(member.firstName, member.lastName);
  if (fromPlaceholder) return fromPlaceholder;
  if (member.jerseyNumber != null) return `Giocatore #${member.jerseyNumber}`;
  return "Giocatore";
}
