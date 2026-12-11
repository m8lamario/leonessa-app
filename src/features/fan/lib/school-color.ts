const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

export const FAN_FALLBACK_HOME = "#305cff";
export const FAN_FALLBACK_AWAY = "#f97316";

export function schoolTint(color: string | null | undefined, fallback = FAN_FALLBACK_HOME): string {
  const value = color?.trim() ?? "";
  return HEX.test(value) ? value : fallback;
}
