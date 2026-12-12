"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { supabase } from "../../lib/supabase";
import { Banner, PasswordInput } from "../../components/ui";

export default function ResetPassword() {
  const [ready, setReady] = useState(false), [checking, setChecking] = useState(true);
  const [pw, setPw] = useState(""), [pw2, setPw2] = useState(""), [msg, setMsg] = useState(""), [busy, setBusy] = useState(false);
  const [portal, setPortal] = useState<"owner" | "staff">("staff");

  useEffect(() => {
    setPortal(new URLSearchParams(location.search).get("portal") === "owner" ? "owner" : "staff");
    // The e-mail link signs the browser in with a short-lived "recovery" session.
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY" || event === "SIGNED_IN") { setReady(true); setChecking(false); }
    });
    supabase.auth.getSession().then(({ data }) => { if (data.session) setReady(true); setChecking(false); });
    return () => sub.subscription.unsubscribe();
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setMsg("");
    if (pw.length < 8 || !/[A-Za-z]/.test(pw) || !/\d/.test(pw)) { setMsg("Use at least 8 characters with a letter and a number."); return; }
    if (pw !== pw2) { setMsg("The two passwords do not match."); return; }
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password: pw });
    if (error) { setBusy(false); setMsg(error.message); return; }
    await supabase.auth.signOut();
    location.href = `${portal === "owner" ? "/admin-login" : "/login"}?reset=done`;
  }

  return (
    <main className={`auth auth-${portal}`}>
      <section className="auth-side">
        <Link className="brand" href="/"><span className="brand-mark">M</span><span>my<span className="brand-accent">restaurant</span><small>{portal === "owner" ? "OWNER PORTAL" : "TEAM PORTAL"}</small></span></Link>
        <div className="auth-side-copy"><h2>Choose a new password.</h2><p>Pick something only you know. The owner never sees it.</p></div>
      </section>
      <section className="auth-main">
        <form className="auth-card" onSubmit={submit}>
          <h1>New password</h1>
          {checking ? <p className="muted">Checking your reset link…</p> : !ready ? (
            <>
              <Banner kind="error">This reset link is invalid or has expired.</Banner>
              <p className="auth-alt"><Link href={`/forgot-password?portal=${portal}`}>Request a new link</Link></p>
            </>
          ) : (
            <>
              {msg && <Banner kind="error">{msg}</Banner>}
              <label htmlFor="pw">New password</label>
              <PasswordInput id="pw" value={pw} onChange={setPw} autoComplete="new-password" minLength={8} />
              <label htmlFor="pw2">Confirm new password</label>
              <PasswordInput id="pw2" value={pw2} onChange={setPw2} autoComplete="new-password" minLength={8} />
              <button className="btn btn-block" disabled={busy}>{busy ? "Saving…" : "Save new password"}</button>
            </>
          )}
        </form>
      </section>
    </main>
  );
}
