import { addDays, isDateKey, startOfDay } from "./dates";
import { HttpError } from "./server-auth";

export type Range = { from: string | null; to: string | null; fromIso: string | null; toExclusiveIso: string | null };

/** Reads ?from=YYYY-MM-DD&to=YYYY-MM-DD (inclusive, restaurant time zone). Both optional. */
export function parseRange(sp: URLSearchParams, defaults: { from?: string | null; to?: string | null } = {}): Range {
  const from = sp.get("from") || defaults.from || null;
  const to = sp.get("to") || defaults.to || null;
  if (from && !isDateKey(from)) throw new HttpError(400, "Invalid 'from' date. Use YYYY-MM-DD.");
  if (to && !isDateKey(to)) throw new HttpError(400, "Invalid 'to' date. Use YYYY-MM-DD.");
  if (from && to && from > to) throw new HttpError(400, "'from' date must not be after 'to' date.");
  return {
    from, to,
    fromIso: from ? startOfDay(from).toISOString() : null,
    toExclusiveIso: to ? startOfDay(addDays(to, 1)).toISOString() : null,
  };
}

export const MAX_BUCKET_DAYS = 400;
export function daysBetween(from: string, to: string) {
  return Math.round((Date.parse(to + "T00:00:00Z") - Date.parse(from + "T00:00:00Z")) / 86400000) + 1;
}

export const PAYMENT_FILTERS = ["all", "paid", "pending", "failed", "refunded"] as const;
export const STATUS_FILTERS = ["all", "awaiting_cash", "pending_payment", "new", "preparing", "ready", "delivered", "cancelled"] as const;

/** Strip anything that could change the meaning of a PostgREST filter string. */
export function sanitizeSearch(v: string): string {
  return v.replace(/^#/, "").replace(/[^A-Za-z0-9 @._-]/g, "").trim().slice(0, 60);
}
