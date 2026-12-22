"use client";

import { useState } from "react";
import Link from "next/link";
import { supabase } from "../../lib/supabase";

function dashboardFor(role: string) {
  if (["owner", "manager", "cashier", "kitchen", "waiter"].includes(role)) {
    return "/operations";
  }
  return "/";
}

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    setBusy(false);

    if (error) {
      setMsg(error.message);
      return;
    }

    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", data.user.id)
      .single();

    if (profileError || !profile?.role) {
      await supabase.auth.signOut();
      setMsg("This account does not have a staff role yet. Ask the Owner to assign one.");
      return;
    }

    location.href = dashboardFor(profile.role);
  }

  return (
    <main className="page login-screen">
      <section className="login-visual">
        <Link href="/" className="login-brand">
          <span className="login-brand-mark">✦</span>
          <span>MY RESTAURANT</span>
        </Link>
        <div>
          <span className="login-kicker">THE RESTAURANT TEAM EXPERIENCE</span>
          <h1>Every service,<br />beautifully in sync.</h1>
          <p>One workspace for orders, guest service, kitchen flow and restaurant management.</p>
        </div>
        <span className="login-kicker">GOOD FOOD · GREAT PEOPLE · SMOOTH SERVICE</span>
      </section>

      <form className="login-wrap panel" onSubmit={submit}>
        <span className="eyebrow">SECURE TEAM ACCESS</span>
        <h1>Welcome back.</h1>
        <p className="muted">Sign in with your restaurant staff account to open your role-based workspace.</p>

        <label htmlFor="staff-email">Email address</label>
        <input id="staff-email" type="email" autoComplete="username" value={email}
          onChange={(e) => setEmail(e.target.value)} placeholder="you@restaurant.com" required />

        <label htmlFor="staff-password">Password</label>
        <input id="staff-password" type="password" autoComplete="current-password" value={password}
          onChange={(e) => setPassword(e.target.value)} placeholder="Enter your password" required />

        <button className="btn" type="submit" style={{ width: "100%", marginTop: 12 }} disabled={busy}>
          {busy ? "Signing in…" : "Continue to workspace →"}
        </button>

        {msg && <p className="muted error" role="alert">{msg}</p>}
        <p className="muted" style={{ marginTop: 22, textAlign: "center", fontSize: 11 }}>
          Your access and dashboard are determined by your assigned staff role.
        </p>
        <Link href="/" className="text-link" style={{ display: "block", width: "fit-content", margin: "18px auto 0" }}>
          ← Back to customer website
        </Link>
      </form>
    </main>
  );
}
