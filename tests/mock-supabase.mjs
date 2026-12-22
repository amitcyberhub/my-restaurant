// Minimal in-memory imitation of the Supabase HTTP API (Auth + PostgREST) used ONLY for local testing.
import http from "node:http";
import { randomUUID } from "node:crypto";

export function createMock(seed) {
  const db = structuredClone(seed.tables);           // table name -> rows
  const users = structuredClone(seed.users);         // id -> {id,email,last_sign_in_at,banned}
  const tokens = seed.tokens;                        // token -> user id
  const calls = [];                                  // log of auth admin calls

  const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
  const val = (row, col) => row[col];
  function test(row, col, op, v) {
    const x = val(row, col);
    switch (op) {
      case "eq": return String(x) === v;
      case "neq": return String(x) !== v;
      case "gte": return cmp(String(x), v) >= 0;
      case "lt": return cmp(String(x), v) < 0;
      case "lte": return cmp(String(x), v) <= 0;
      case "ilike": { const re = new RegExp("^" + v.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*") + "$", "i"); return re.test(String(x ?? "")); }
      case "in": return v.replace(/^\(|\)$/g, "").split(",").includes(String(x));
      default: throw new Error("mock: unsupported op " + op);
    }
  }
  function splitTop(s) { const out = []; let d = 0, cur = ""; for (const ch of s) { if (ch === "(") d++; if (ch === ")") d--; if (ch === "," && d === 0) { out.push(cur); cur = ""; } else cur += ch; } if (cur) out.push(cur); return out; }
  function evalExpr(row, e) {
    if (e.startsWith("and(")) return splitTop(e.slice(4, -1)).every((p) => evalExpr(row, p));
    const [col, op, ...rest] = e.split("."); return test(row, col, op, rest.join("."));
  }
  function filterRows(rows, params) {
    return rows.filter((r) => {
      for (const [k, v] of params) {
        if (["select", "order", "limit", "offset", "on_conflict", "columns"].includes(k)) continue;
        if (k === "or") { if (!splitTop(v.slice(1, -1)).some((p) => evalExpr(r, p))) return false; continue; }
        const [op, ...rest] = v.split("."); if (!test(r, k, op, rest.join("."))) return false;
      }
      return true;
    });
  }
  function userJson(u) { return { id: u.id, aud: "authenticated", role: "authenticated", email: u.email, last_sign_in_at: u.last_sign_in_at ?? null, user_metadata: u.user_metadata || {}, app_metadata: {}, created_at: new Date().toISOString() }; }

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, "http://x");
    let body = ""; for await (const c of req) body += c;
    const json = body ? JSON.parse(body) : null;
    const send = (code, obj, headers = {}) => { res.writeHead(code, { "Content-Type": "application/json", ...headers }); res.end(obj === undefined ? "" : JSON.stringify(obj)); };
    const p = url.pathname;

    if (p === "/auth/v1/user") {
      const t = (req.headers.authorization || "").replace(/^Bearer\s+/i, "");
      const uid = tokens[t]; if (!uid) return send(401, { message: "invalid JWT", code: 401 });
      return send(200, userJson(users[uid]));
    }
    if (p === "/auth/v1/admin/users" && req.method === "GET") return send(200, { users: Object.values(users).map(userJson), aud: "authenticated" });
    if (p === "/auth/v1/admin/users" && req.method === "POST") {
      calls.push({ op: "createUser", email: json.email, hasPassword: !!json.password });
      if (Object.values(users).some((u) => u.email === json.email)) return send(422, { code: "email_exists", msg: "A user with this email address has already been registered" });
      const id = randomUUID(); users[id] = { id, email: json.email, user_metadata: json.user_metadata };
      return send(200, userJson(users[id]));
    }
    let m = p.match(/^\/auth\/v1\/admin\/users\/([^/]+)$/);
    if (m) {
      const u = users[m[1]];
      if (!u) return send(404, { msg: "User not found" });
      if (req.method === "GET") return send(200, userJson(u));
      if (req.method === "PUT") { calls.push({ op: "updateUser", id: m[1], keys: Object.keys(json), ban: json.ban_duration, passwordSet: !!json.password }); return send(200, userJson(u)); }
      if (req.method === "DELETE") { delete users[m[1]]; calls.push({ op: "deleteUser", id: m[1] }); return send(200, {}); }
    }

    m = p.match(/^\/rest\/v1\/([a-z_]+)$/);
    if (m) {
      const table = m[1]; db[table] ||= [];
      const prefer = req.headers.prefer || "";
      const single = (req.headers.accept || "").includes("vnd.pgrst.object");
      const params = [...url.searchParams.entries()];
      if (req.method === "GET") {
        let rows = filterRows(db[table], params);
        const total = rows.length;
        const ord = url.searchParams.get("order");
        if (ord) { const parts = ord.split(",").map((x) => x.split(".")); rows = [...rows].sort((a, b) => { for (const [c, d] of parts) { const r = cmp(a[c], b[c]); if (r) return d === "desc" ? -r : r; } return 0; }); }
        const sel = url.searchParams.get("select");
        if (sel && sel !== "*") { const cols = splitTop(sel).map((c) => c.split("(")[0].trim()); rows = rows.map((r) => Object.fromEntries(Object.entries(r).filter(([k]) => cols.includes(k)))); }
        const off = Number(url.searchParams.get("offset") || 0), lim = url.searchParams.get("limit");
        rows = rows.slice(off, lim ? off + Number(lim) : undefined);
        const hdr = prefer.includes("count=exact") ? { "Content-Range": `${rows.length ? off : "*"}-${off + rows.length - 1}/${total}` } : {};
        if (single) { if (rows.length !== 1) return send(406, { code: "PGRST116", message: "no rows" }); return send(200, rows[0], hdr); }
        return send(200, rows, hdr);
      }
      if (req.method === "POST") {
        const items = Array.isArray(json) ? json : [json]; const out = [];
        for (const it of items) {
          const row = { id: randomUUID(), created_at: new Date().toISOString(), ...it };
          if (prefer.includes("merge-duplicates")) { const i = db[table].findIndex((r) => r.id === it.id); if (i >= 0) { db[table][i] = { ...db[table][i], ...it }; out.push(db[table][i]); continue; } }
          db[table].push(row); out.push(row);
        }
        return prefer.includes("return=representation") ? send(201, single ? out[0] : out) : send(201);
      }
      if (req.method === "PATCH") {
        const rows = filterRows(db[table], params); rows.forEach((r) => Object.assign(r, json));
        return prefer.includes("return=representation") ? send(200, single ? rows[0] : rows) : send(204);
      }
      if (req.method === "DELETE") { const rows = filterRows(db[table], params); db[table] = db[table].filter((r) => !rows.includes(r)); return send(204); }
    }
    send(404, { message: "mock: not found " + p });
  });
  return { server, db, users, calls };
}
