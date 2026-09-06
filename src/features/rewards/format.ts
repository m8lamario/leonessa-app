export function formatEconomyAmount(value: number, compact = false) {
  if (!Number.isFinite(value)) return "0";
  const amount = Math.trunc(value);
  if (compact && Math.abs(amount) >= 1000) {
    const rounded = Math.round((amount / 1000) * 10) / 10;
    const [whole, fraction] = String(rounded).split(".");
    return fraction ? `${whole},${fraction}k` : `${whole}k`;
  }
  return String(amount).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}
