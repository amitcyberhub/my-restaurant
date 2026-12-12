"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useSession } from "../../lib/client-api";
import { supabase } from "../../lib/supabase";
import Overview from "../../components/admin/Overview";
import OrdersPanel from "../../components/admin/OrdersPanel";
import ReportsPanel from "../../components/admin/ReportsPanel";
import StaffPanel from "../../components/admin/StaffPanel";
import { MenuPanel, SettingsPanel, TablesPanel } from "../../components/admin/Manage";

const I = ({ d }: { d: string }) => <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>;
const SECTIONS = [
  { id: "overview", label: "Overview", icon: "M3 3h8v8H3zM13 3h8v5h-8zM13 10h8v11h-8zM3 13h8v8H3z" },
  { id: "orders", label: "Orders", icon: "M6 2h12v20l-3-2-3 2-3-2-3 2zM9 7h6M9 11h6M9 15h4" },
  { id: "reports", label: "Reports", icon: "M4 20V10M10 20V4M16 20v-8M22 20H2" },
  { id: "staff", label: "Staff", icon: "M16 19v-1a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v1M9.5 10a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM21 19v-1a4 4 0 0 0-3-3.9M16 3.1a3.5 3.5 0 0 1 0 6.8" },
  { id: "menu", label: "Menu", icon: "M4 12h16a8 8 0 0 1-16 0zM8 8c0-2 2-2 2-4M13 8c0-2 2-2 2-4" },
  { id: "tables", label: "Tables & QR", icon: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h3v3h-3zM20 14v7M14 20h3" },
  { id: "settings", label: "Settings", icon: "M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0M14 4v4M8 10v4M16 16v4" },
] as const;

export default function Admin() {
  const { me, checking } = useSession(["owner"], "/admin-login");
  const [section, setSection] = useState<string>("overview");
  const [nav, setNav] = useState(false);

  useEffect(() => {
    const read = () => { const h = location.hash.slice(1); if (SECTIONS.some((s) => s.id === h)) setSection(h); };
    read(); window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);
  const go = (id: string) => { location.hash = id; setSection(id); setNav(false); window.scrollTo({ top: 0 }); };
  async function logout() { await supabase.auth.signOut(); location.href = "/admin-login"; }

  if (checking || !me) return <main className="dash-loading">Checking owner access…</main>;
  const current = SECTIONS.find((s) => s.id === section) || SECTIONS[0];
  const first = (me.full_name || "Owner").split(" ")[0];

  return (
    <div className="dash">
      <header className="dash-top">
        <button className="burger" onClick={() => setNav(true)} aria-label="Open menu"><svg width="22" height="22" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" fill="none"><path d="M3 6h18M3 12h18M3 18h18" /></svg></button>
        <b>{current.label}</b>
      </header>
      {nav && <div className="scrim" onClick={() => setNav(false)} />}
      <aside className={`side ${nav ? "open" : ""}`}>
        <Link className="brand side-brand" href="/"><span className="brand-mark">M</span><span>my<span className="brand-accent">restaurant</span><small>OWNER DASHBOARD</small></span></Link>
        <nav aria-label="Dashboard sections">
          {SECTIONS.map((s) => (
            <button key={s.id} className={s.id === section ? "on" : ""} aria-current={s.id === section ? "page" : undefined} onClick={() => go(s.id)}><I d={s.icon} />{s.label}</button>
          ))}
        </nav>
        <div className="side-foot">
          <Link href="/staff" className="side-link">Open staff order board</Link>
          <div className="who"><span className="avatar">{first[0]?.toUpperCase()}</span><span><b>{me.full_name || "Owner"}</b><small>{me.email}</small></span></div>
          <button className="signout" onClick={logout}>Sign out</button>
        </div>
      </aside>
      <main className="dash-main">
        <div className="dash-title"><h1>{section === "overview" ? `Welcome back, ${first}` : current.label}</h1></div>
        {section === "overview" && <Overview onOpen={go} />}
        {section === "orders" && <OrdersPanel role={me.role} />}
        {section === "reports" && <ReportsPanel today={me.today || new Date().toISOString().slice(0, 10)} />}
        {section === "staff" && <StaffPanel />}
        {section === "menu" && <MenuPanel />}
        {section === "tables" && <TablesPanel />}
        {section === "settings" && <SettingsPanel />}
      </main>
    </div>
  );
}
