"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { api, type Me } from "../lib/client-api";
import { Banner, PasswordInput } from "./ui";

type Props = { portal: "owner" | "staff" };

const COPY = {
  owner: { title: "Owner sign in", sub: "Sales, staff and settings for MY RESTAURANT.", go: "/admin", other: { href: "/login", text: "Staff member? Use the staff login" } },
  staff: { title: "Staff sign in", sub: "Use the email and password the owner gave you.", go: "/staff", other: { href: "/admin-login", text: "Restaurant owner? Use the owner login" } },
};

function friendly(message: string) {
  const m = message.toLowerCase();
  if (m.includes("invalid login") || m.includes("invalid credentials")) return "Incorrect email or password.";
  if (m.includes("banned")) return "This account is inactive. Please contact the owner.";
  if (m.includes("email not confirmed")) return "This email is not confirmed yet. Please contact the owner.";
  return message;
}

export default function AuthForm({ portal }: Props) {
  const c = COPY[portal];
  const [email, setEmail] = useState(""), [password, setPassword] = useState("");
  const [msg, setMsg] = useState(""), [busy, setBusy] = useState(false), [info, setInfo] = useState("");

  useEffect(() => {
    const q = new URLSearchParams(location.search);
    if (q.get("msg")) setInfo(q.get("msg")!);
    if (q.get("reset") === "done") setInfo("Password updated. Please sign in with your new password.");
    // Already signed in with the right kind of account? Go straight in.
    supabase.auth.getSession().then(async ({ data }) => {
      if (!data.session || q.get("msg")) return;
      try {
        const me = await api<Me>("/api/auth/session");
        if ((portal === "owner") === (me.role === "owner")) location.replace(c.go);
      } catch { /* not valid: stay on the form */ }
    });
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setMsg(""); setInfo("");
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (error) { setBusy(false); setMsg(friendly(error.message)); return; }
    try {
      // The server checks the role in the database and whether this is the right portal.
      await api("/api/auth/session", { json: { portal } });
      location.href = c.go;
    } catch (err: any) {
      await supabase.auth.signOut();
      setBusy(false);
      setMsg(err?.message || "Could not sign in.");
    }
  }

  return (
    <main className={`auth auth-${portal}`}>
      <section className="auth-side" aria-hidden={false}>
        <Link className="brand" href="/"><span className="brand-mark">M</span><span>my<span className="brand-accent">restaurant</span><small>{portal === "owner" ? "OWNER PORTAL" : "TEAM PORTAL"}</small></span></Link>
        <div className="auth-side-copy">
          <h2>{portal === "owner" ? "Know how the day is going, at a glance." : "Your shift, one tap at a time."}</h2>
          <p>{portal === "owner" ? "Real sales from real orders: today, this month, best sellers and downloadable reports." : "See live orders, confirm payments and keep the kitchen moving."}</p>
        </div>
      </section>
      <section className="auth-main">
        <form className="auth-card" onSubmit={submit} noValidate={false}>
          <h1>{c.title}</h1>
          <p className="muted">{c.sub}</p>
          {info && <Banner kind="info">{info}</Banner>}
          {msg && <Banner kind="error">{msg}</Banner>}
          <label htmlFor="email">Email address</label>
          <input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" required />
          <label htmlFor="password">Password</label>
          <PasswordInput id="password" value={password} onChange={setPassword} />
          <div className="auth-row"><Link href={`/forgot-password?portal=${portal}`}>Forgot password?</Link></div>
          <button className="btn btn-block" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
          <p className="auth-alt"><Link href={c.other.href}>{c.other.text}</Link></p>
        </form>
      </section>
    </main>
  );
}
