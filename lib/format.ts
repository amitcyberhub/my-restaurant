export function inr(n: number | null | undefined): string {
  const v = Number(n || 0);
  const whole = Number.isInteger(v);
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: 2 }).format(v);
}
export function inrCompact(n: number): string {
  const v = Number(n || 0);
  if (v >= 10000000) return `₹${(v / 10000000).toFixed(1)}Cr`;
  if (v >= 100000) return `₹${(v / 100000).toFixed(1)}L`;
  if (v >= 1000) return `₹${(v / 1000).toFixed(1)}k`;
  return `₹${Math.round(v)}`;
}
export const pct = (v: number | null) => (v === null ? "new" : `${v > 0 ? "+" : ""}${v.toFixed(1)}%`);
