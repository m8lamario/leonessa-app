export type PitchRole = "PORTIERE" | "DIFENSORE" | "CENTROCAMPISTA" | "ATTACCANTE" | string;

/** Formazione fissa 1-2-2 su campo a 5: portiere, due mediani, due punte. */
export const FORMATION_1_2_2: ReadonlyArray<{ x: number; y: number }> = [
  { x: 50, y: 82 },
  { x: 26, y: 54 },
  { x: 74, y: 54 },
  { x: 26, y: 24 },
  { x: 74, y: 24 },
];

const ROLE_RANK: Record<string, number> = {
  PORTIERE: 0,
  DIFENSORE: 1,
  CENTROCAMPISTA: 2,
  ATTACCANTE: 3,
};

export function pitchPositions(roles: PitchRole[]): Array<{ x: number; y: number }> {
  const order = roles.map((role, index) => ({ role, index }));
  order.sort((left, right) => {
    const leftRank = ROLE_RANK[left.role] ?? 8;
    const rightRank = ROLE_RANK[right.role] ?? 8;
    return leftRank - rightRank || left.index - right.index;
  });
  const result: Array<{ x: number; y: number }> = roles.map(() => ({ x: 50, y: 50 }));
  order.forEach((item, slot) => {
    const spot = FORMATION_1_2_2[slot];
    if (spot) {
      result[item.index] = { x: spot.x, y: spot.y };
      return;
    }
    const col = slot % 2 === 0 ? 26 : 74;
    const row = 18 + Math.floor(slot / 2) * 16;
    result[item.index] = { x: col, y: Math.min(row, 82) };
  });
  return result;
}
