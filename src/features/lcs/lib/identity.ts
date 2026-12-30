import { isLcsRosterS2SEnabled, lcsPersonalDataTtlMs } from "./flags";

export type PlayerIdentitySurface =
  | "authenticated"
  | "fantasy"
  | "vote"
  | "staff_live"
  | "public_card"
  | "og"
  | "push";

export type LcsIdentitySource = {
  jerseyNumber?: number | null;
  firstName?: string | null;
  lastName?: string | null;
  user?: { name?: string | null; surname?: string | null } | null;
  externalPlayerId?: string | null;
  profileAllowed?: boolean | null;
  statsAllowed?: boolean | null;
  photoAllowed?: boolean | null;
  lcsDisplayLabel?: string | null;
  lcsFullName?: string | null;
  lcsInitials?: string | null;
  lcsVisibilityConfirmedAt?: Date | string | null;
  erasedAt?: Date | string | null;
  team?: { school?: { name?: string | null; shortName?: string | null } | null } | null;
};

export type ResolvedPlayerIdentity = {
  label: string;
  initials: string;
  photoAllowed: boolean;
  statsAllowed: boolean;
  profileAllowed: boolean;
  confirmationFresh: boolean;
  showsResolvedName: boolean;
  schoolName: string | null;
};

export const LCS_IDENTITY_SELECT = {
  externalPlayerId: true,
  profileAllowed: true,
  statsAllowed: true,
  photoAllowed: true,
  lcsDisplayLabel: true,
  lcsFullName: true,
  lcsInitials: true,
  lcsVisibilityConfirmedAt: true,
  erasedAt: true,
} as const;

function present(value: Date | string | null | undefined): boolean {
  return value != null && value !== "";
}

function joinedName(first?: string | null, last?: string | null) {
  return [first, last].filter(Boolean).join(" ").trim();
}

export function isLcsVisibilityFresh(
  confirmedAt: Date | string | null | undefined,
  now = new Date(),
  ttlMs = lcsPersonalDataTtlMs(),
): boolean {
  if (confirmedAt == null || confirmedAt === "") return false;
  const at = confirmedAt instanceof Date ? confirmedAt : new Date(confirmedAt);
  if (Number.isNaN(at.getTime())) return false;
  return now.getTime() - at.getTime() <= ttlMs;
}

export function reducedPlayerLabel(member: LcsIdentitySource): string {
  const initials = localInitials(member);
  const school =
    member.team?.school?.shortName?.trim() || member.team?.school?.name?.trim() || null;
  if (member.jerseyNumber != null && initials) {
    return school ? `${school} #${member.jerseyNumber} ${initials}` : `#${member.jerseyNumber} ${initials}`;
  }
  if (member.jerseyNumber != null) {
    return school ? `${school} #${member.jerseyNumber}` : `Giocatore #${member.jerseyNumber}`;
  }
  if (initials) return school ? `${school} ${initials}` : initials;
  return school ?? "Giocatore";
}

function localDisplayName(member: LcsIdentitySource): string {
  const fromUser = joinedName(member.user?.name, member.user?.surname);
  if (fromUser) return fromUser;
  const fromPlaceholder = joinedName(member.firstName, member.lastName);
  if (fromPlaceholder) return fromPlaceholder;
  if (member.jerseyNumber != null) return `Giocatore #${member.jerseyNumber}`;
  return "Giocatore";
}

function compactInitials(value: string | null | undefined): string | null {
  const letters = value?.match(/[A-Za-zÀ-ÖØ-öø-ÿ]/g);
  if (!letters || letters.length === 0) return null;
  return letters.slice(0, 3).map((letter) => letter.toUpperCase()).join("");
}

export function localInitials(member: LcsIdentitySource): string {
  const stored = compactInitials(member.lcsInitials);
  if (stored) return stored;
  const fromUser = [member.user?.name, member.user?.surname]
    .map((value) => value?.trim().slice(0, 1).toUpperCase() ?? "")
    .join("");
  if (fromUser) return fromUser;
  const fromPlaceholder = [member.firstName, member.lastName]
    .map((value) => value?.trim().slice(0, 1).toUpperCase() ?? "")
    .join("");
  if (fromPlaceholder) return fromPlaceholder;
  if (member.jerseyNumber != null) return String(member.jerseyNumber);
  return "G";
}

/**
 * Iniziali non identificanti da etichetta LCS (`#10 M. R.`, `Anna B.`, nome completo).
 * Non usa il nome completo se non è stato passato esplicitamente (già filtrato dal chiamante).
 */
export function initialsFromLcsProjection(input: {
  displayLabel?: string | null;
  fullName?: string | null;
}): string | null {
  const source = (input.fullName?.trim() || input.displayLabel?.trim() || "").trim();
  if (!source) return null;
  const withoutJersey = source.replace(/^#\d+\s*/, "").trim();
  if (!withoutJersey) return null;
  const letters: string[] = [];
  for (const token of withoutJersey.split(/\s+/).filter(Boolean)) {
    const letter = token.replace(/[^A-Za-zÀ-ÖØ-öø-ÿ]/g, "").charAt(0);
    if (letter) letters.push(letter.toUpperCase());
  }
  if (letters.length === 0) return null;
  return letters.slice(0, 3).join("");
}

export function lcsRosterPersonalFields(
  player: {
    displayLabel?: string | null;
    fullName?: string | null;
    photoUrl?: string | null;
    position?: string | null;
    version?: number | null;
    visibility?: {
      profileAllowed?: boolean | null;
      statsAllowed?: boolean | null;
      photoAllowed?: boolean | null;
    } | null;
  },
  now = new Date(),
) {
  const profileAllowed = Boolean(player.visibility?.profileAllowed);
  const consentedFullName = profileAllowed ? player.fullName?.trim() || null : null;
  const initials = initialsFromLcsProjection({
    displayLabel: player.displayLabel,
    fullName: consentedFullName,
  });
  let firstName: string | null = null;
  let lastName: string | null = null;
  if (consentedFullName) {
    const parts = consentedFullName.split(/\s+/).filter(Boolean);
    firstName = parts[0] ?? null;
    lastName = parts.slice(1).join(" ") || null;
  }
  return {
    lcsPosition: player.position ?? null,
    lcsDisplayLabel: player.displayLabel?.trim() || null,
    lcsFullName: consentedFullName,
    lcsInitials: initials,
    profileAllowed,
    statsAllowed: Boolean(player.visibility?.statsAllowed),
    photoAllowed: Boolean(player.visibility?.photoAllowed),
    fullSurnameAllowed: Boolean(consentedFullName),
    lcsVisibilityVersion: player.version ?? null,
    lcsVisibilityConfirmedAt: now,
    erasedAt: null as Date | null,
    firstName,
    lastName,
    avatarUrl:
      profileAllowed && player.visibility?.photoAllowed ? player.photoUrl?.trim() || null : null,
  };
}

function isResolvedName(label: string, member: LcsIdentitySource): boolean {
  const trimmed = label.trim();
  if (!trimmed) return false;
  if (trimmed === reducedPlayerLabel(member)) return false;
  if (/^#\d+/.test(trimmed)) return false;
  return /[A-Za-zÀ-ÖØ-öø-ÿ]/.test(trimmed) && trimmed.length > 2;
}

/**
 * Helper unico di identità (ADR-046 integrato 30/12/2026).
 * A flag rose spento i chiamanti usano il percorso legacy.
 */
export function resolvePlayerIdentity(
  member: LcsIdentitySource,
  surface: PlayerIdentitySurface,
  now = new Date(),
): ResolvedPlayerIdentity {
  const schoolName =
    member.team?.school?.shortName?.trim() || member.team?.school?.name?.trim() || null;
  const initials = localInitials(member);
  const erased = present(member.erasedAt);
  const confirmationFresh = !erased && isLcsVisibilityFresh(member.lcsVisibilityConfirmedAt, now);
  const profileAllowed = Boolean(member.profileAllowed) && confirmationFresh && !erased;
  const statsAllowed = Boolean(member.statsAllowed) && confirmationFresh && !erased;
  const photoAllowed = Boolean(member.photoAllowed) && profileAllowed;

  const reduced = reducedPlayerLabel(member);
  const resolved =
    member.lcsDisplayLabel?.trim() ||
    member.lcsFullName?.trim() ||
    null;

  if (surface === "staff_live") {
    const label = resolved || reduced;
    return {
      label,
      initials,
      photoAllowed: false,
      statsAllowed,
      profileAllowed,
      confirmationFresh,
      showsResolvedName: isResolvedName(label, member),
      schoolName,
    };
  }

  if (surface === "push") {
    return {
      label: reduced,
      initials,
      photoAllowed: false,
      statsAllowed: false,
      profileAllowed: false,
      confirmationFresh,
      showsResolvedName: false,
      schoolName,
    };
  }

  if (surface === "public_card" || surface === "og") {
    if (profileAllowed && resolved) {
      return {
        label: resolved,
        initials,
        photoAllowed: false,
        statsAllowed,
        profileAllowed: true,
        confirmationFresh,
        showsResolvedName: true,
        schoolName,
      };
    }
    return {
      label: reduced,
      initials,
      photoAllowed: false,
      statsAllowed: false,
      profileAllowed: false,
      confirmationFresh,
      showsResolvedName: false,
      schoolName,
    };
  }

  if (profileAllowed && resolved) {
    return {
      label: resolved,
      initials,
      photoAllowed,
      statsAllowed,
      profileAllowed: true,
      confirmationFresh,
      showsResolvedName: true,
      schoolName,
    };
  }

  return {
    label: reduced,
    initials,
    photoAllowed: false,
    statsAllowed,
    profileAllowed: false,
    confirmationFresh,
    showsResolvedName: false,
    schoolName,
  };
}

export function playerLabelForSurface(
  member: LcsIdentitySource,
  surface: PlayerIdentitySurface = "authenticated",
): string {
  if (isLcsRosterS2SEnabled() && member.externalPlayerId) {
    return resolvePlayerIdentity(member, surface).label;
  }
  return localDisplayName(member);
}

export function playerInitialsForSurface(member: LcsIdentitySource): string {
  if (isLcsRosterS2SEnabled() && member.externalPlayerId) {
    return resolvePlayerIdentity(member, "authenticated").initials;
  }
  return localInitials(member);
}

export function playerPhotoUrlForSurface(
  member: LcsIdentitySource & { avatarUrl?: string | null },
  surface: PlayerIdentitySurface = "authenticated",
): string | null {
  const avatar = member.avatarUrl?.trim() || null;
  if (!avatar) return null;
  if (!isLcsRosterS2SEnabled() || !member.externalPlayerId) return avatar;
  const identity = resolvePlayerIdentity(member, surface);
  if (surface === "public_card" || surface === "og" || surface === "push") return null;
  return identity.photoAllowed ? avatar : null;
}
