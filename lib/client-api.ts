"use client";
import { useEffect, useState } from "react";
import { supabase } from "./supabase";

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}

async function authHeaders(): Promise<Record<string, string>> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

/** Calls one of our protected API routes with the signed-in user's token. Throws ApiError with a readable message. */
export async function api<T = any>(path: string, init: { method?: string; json?: unknown } = {}): Promise<T> {
  const res = await fetch(path, {
    method: init.method || (init.json !== undefined ? "POST" : "GET"),
    headers: { ...(await authHeaders()), ...(init.json !== undefined ? { "Content-Type": "application/json" } : {}) },
    body: init.json !== undefined ? JSON.stringify(init.json) : undefined,
    cache: "no-store",
  });
  let data: any = null;
  try { data = await res.json(); } catch { /* not JSON */ }
  if (!res.ok) throw new ApiError(res.status, data?.error || `Request failed (${res.status}).`);
  return data as T;
}

/** Downloads a CSV from a protected route (a plain <a href> cannot send the login token). */
export async function downloadFile(path: string) {
  const res = await fetch(path, { headers: await authHeaders(), cache: "no-store" });
  if (!res.ok) {
    let msg = `Download failed (${res.status}).`;
    try { msg = (await res.json()).error || msg; } catch { /* ignore */ }
    throw new ApiError(res.status, msg);
  }
  const name = /filename="?([^";]+)"?/.exec(res.headers.get("Content-Disposition") || "")?.[1] || "report.csv";
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement("a");
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export type Me = { id: string; role: string; full_name: string | null; staff_code: string | null; email: string | null; today?: string; tz?: string };

/**
 * Page guard. Asks the SERVER who this user is (role comes from the database).
 * `allow` lists the roles that may see the page; anyone else is signed out and sent to the right login page.
 * (The API routes enforce the same rules again, so this is only about showing the right screen.)
 */
export function useSession(allow: readonly string[], loginPath: string) {
  const [me, setMe] = useState<Me | null>(null);
  const [checking, setChecking] = useState(true);
  useEffect(() => {
    let alive = true;
    (async () => {
      const { data } = await supabase.auth.getSession();
      if (!data.session) { location.replace(loginPath); return; }
      try {
        const m = await api<Me>("/api/auth/session");
        if (!alive) return;
        if (!allow.includes(m.role)) {
          await supabase.auth.signOut();
          location.replace(`${loginPath}?msg=${encodeURIComponent("That account cannot open this area. Please use the correct login.")}`);
          return;
        }
        setMe(m);
      } catch (e: any) {
        await supabase.auth.signOut();
        location.replace(`${loginPath}?msg=${encodeURIComponent(e?.message || "Please sign in again.")}`);
        return;
      }
      if (alive) setChecking(false);
    })();
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return { me, checking };
}
