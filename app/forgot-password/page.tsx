"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { supabase } from "../../lib/supabase";
import { Banner } from "../../components/ui";

export default function ForgotPassword() {
  const [email, setEmail] = useState(""), [busy, setBusy] = useState(false), [done, setDone] = useState(false), [err, setErr] = useState("");
  const [portal, setPortal] = useState<"owner" | "staff">("staff");
  useEffect(() => { setPortal(new URLSearchParams(location.search).get("portal") === "owner" ? "owner" : "staff"); }, []);
  const back = portal === "owner" ? "/admin-login" : "/login";

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr("");
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${location.origin}/reset-password?portal=${portal}` });
    setBusy(false);
    // Same message whether or not the email exists, so nobody can probe which emails have accounts.
    if (error && /rate|too many|seconds/i.test(error.message)) setErr("Too many requests. Please wait a minute and try again.");
    else setDone(true);
  }

  return (
    <main className={`auth auth-${portal}`}>
      <section className="auth-side">
        <Link className="brand" href="/"><span className="brand-mark">M</span><span>my<span className="brand-accent">restaurant</span><small>{portal === "owner" ? "OWNER PORTAL" : "TEAM PORTAL"}</small></span></Link>
        <div className="auth-side-copy"><h2>Locked out? It happens.</h2><p>We will email a secure link to set a new password.</p></div>
      </section>
      <section className="auth-main">
        <form className="auth-card" onSubmit={submit}>
          <h1>Reset your password</h1>
          {done ? (
            <>
              <Banner kind="ok">If an account exists for {email.trim()}, a reset link is on its way. Check your inbox and spam folder.</Banner>
              <p className="muted">Staff who cannot receive email can ask the owner to set a new password from the Staff screen.</p>
            </>
          ) : (
            <>
              <p className="muted">Enter the email you sign in with.</p>
              {err && <Banner kind="error">{err}</Banner>}
              <label htmlFor="email">Email address</label>
              <input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" required />
              <button className="btn btn-block" disabled={busy}>{busy ? "Sending…" : "Send reset link"}</button>
            </>
          )}
          <p className="auth-alt"><Link href={back}>Back to sign in</Link></p>
        </form>
      </section>
    </main>
  );
}
