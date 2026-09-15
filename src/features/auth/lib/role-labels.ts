import type { ApplicationRole } from "@/types/auth";

export const ROLE_LABELS: Record<ApplicationRole, string> = {
  USER: "Utente",
  PLAYER: "Giocatore",
  STAFF: "Staff",
  SCHOOL_REP: "Rappresentante",
  ORGANIZER: "Organizzatore",
  ADMIN: "Amministratore",
};

export const PROFILE_ROLE_LABELS: Record<string, string> = {
  USER: "Supporter",
  PLAYER: "Giocatore",
  TEAM_STAFF: "Staff Squadra",
  LEONESSA_STAFF: "Staff Leonessa",
  STAFF: "Staff Leonessa",
  REPRESENTATIVE: "Rappresentante",
  SCHOOL_REP: "Rappresentante",
  SPONSOR: "Sponsor",
  ORGANIZER: "Organizzatore",
  ADMIN: "Amministratore",
};
