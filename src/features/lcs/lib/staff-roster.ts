export type OverlayRosterInputPlayer = {
  localId: string;
  teamId: string;
  name: string;
  jerseyNumber: number | null;
};

export type OverlayRosterPlayer = {
  id: string;
  name: string;
  jerseyNumber: number | null;
};

/**
 * Classifica la rosa operativa staff per squadra locale (`teamId`),
 * senza duplicati e senza usare la rosa snapshot come fallback di lato.
 */
export function overlayRosterSides(input: {
  players: OverlayRosterInputPlayer[];
  homeTeamId: string;
  awayTeamId: string;
}): { home: OverlayRosterPlayer[]; away: OverlayRosterPlayer[] } {
  const home: OverlayRosterPlayer[] = [];
  const away: OverlayRosterPlayer[] = [];
  const seen = new Set<string>();
  for (const player of input.players) {
    if (seen.has(player.localId)) continue;
    seen.add(player.localId);
    const mapped = {
      id: player.localId,
      name: player.name,
      jerseyNumber: player.jerseyNumber,
    };
    if (player.teamId === input.homeTeamId) home.push(mapped);
    else if (player.teamId === input.awayTeamId) away.push(mapped);
  }
  return { home, away };
}
