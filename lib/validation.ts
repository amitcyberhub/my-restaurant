import { HttpError } from "./server-auth";

export function cleanName(v: unknown): string {
  const s = String(v ?? "").trim().replace(/\s+/g, " ");
  if (s.length < 2 || s.length > 80) throw new HttpError(400, "Enter the staff member's full name (2 to 80 characters).");
  return s;
}
export function cleanEmail(v: unknown): string {
  const s = String(v ?? "").trim().toLowerCase();
  if (s.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s)) throw new HttpError(400, "Enter a valid email address.");
  return s;
}
export function cleanPhone(v: unknown): string | null {
  const raw = String(v ?? "").replace(/[\s-]/g, "").replace(/^\+?91/, "");
  if (!raw) return null;
  if (!/^[6-9]\d{9}$/.test(raw)) throw new HttpError(400, "Enter a valid 10-digit Indian mobile number or leave it empty.");
  return raw;
}
export function checkPassword(v: unknown): string {
  const s = typeof v === "string" ? v : "";
  if (s.length < 8 || s.length > 72) throw new HttpError(400, "Password must be 8 to 72 characters long.");
  if (!/[A-Za-z]/.test(s) || !/\d/.test(s)) throw new HttpError(400, "Password must contain at least one letter and one number.");
  return s;
}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (s: unknown): boolean => typeof s === "string" && UUID.test(s);
