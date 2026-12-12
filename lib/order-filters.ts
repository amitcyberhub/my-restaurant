import { HttpError } from "./server-auth";
import { PAYMENT_FILTERS, sanitizeSearch, STATUS_FILTERS } from "./range";
import { isUuid } from "./validation";

/** Applies the Orders-screen filters (search, payment, status) to a Supabase query builder. */
export function applyOrderFilters(q: any, sp: URLSearchParams) {
  const payment = sp.get("payment") || "all";
  const status = sp.get("status") || "all";
  if (!(PAYMENT_FILTERS as readonly string[]).includes(payment)) throw new HttpError(400, "Invalid payment filter.");
  if (!(STATUS_FILTERS as readonly string[]).includes(status)) throw new HttpError(400, "Invalid status filter.");
  if (payment !== "all") q = q.eq("payment_status", payment);
  if (status !== "all") q = q.eq("status", status);

  const term = sanitizeSearch(sp.get("q") || "");
  if (term) {
    if (isUuid(term)) return q.eq("id", term.toLowerCase());
    const lower = term.toLowerCase();
    const parts: string[] = [];
    if (/^[0-9a-f]{1,8}$/.test(lower)) parts.push(`short_id.ilike.${lower}*`); // order number, e.g. a1b2c3d4
    parts.push(`customer_name.ilike.*${term}*`, `customer_mobile.ilike.*${term}*`);
    q = q.or(parts.join(","));
  }
  return q;
}
