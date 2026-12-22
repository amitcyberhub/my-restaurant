import Link from "next/link";

export default function Home() {
  return <main>
    <section className="hero">
      <p>RESTAURANT ORDERING SYSTEM</p>
      <h1>My Restaurant</h1>
      <p>QR ordering · Waiter service · Kitchen queue · Admin management</p>
    </section>
    <section className="grid">
      <div className="card"><h2>Customer</h2><p className="muted">Scan a table QR code and open its menu.</p><Link className="btn" href="/menu?table=1">Open sample menu</Link></div>
      <div className="card"><h2>Waiter</h2><p className="muted">View orders and update service status.</p><Link className="btn" href="/staff">Open staff panel</Link></div>
      <div className="card"><h2>Kitchen</h2><p className="muted">View incoming orders and prepare them.</p><Link className="btn" href="/staff?view=kitchen">Open kitchen panel</Link></div>
      <div className="card"><h2>Admin</h2><p className="muted">Manage tables and create table links.</p><Link className="btn" href="/admin">Open admin setup</Link></div>
    </section>
    <p className="muted">Starter project: configure Supabase and secure staff authentication before public launch.</p>
  </main>;
}