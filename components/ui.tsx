"use client";
import { useEffect, useState, type ReactNode } from "react";

export function Banner({ kind = "info", children, onClose }: { kind?: "info" | "error" | "ok"; children: ReactNode; onClose?: () => void }) {
  return (
    <div className={`banner banner-${kind}`} role={kind === "error" ? "alert" : "status"}>
      <span>{children}</span>
      {onClose && <button type="button" className="banner-x" onClick={onClose} aria-label="Dismiss">×</button>}
    </div>
  );
}

const CLASS_LABEL: Record<string, string> = { paid: "Paid", pending: "Pending", cancelled: "Cancelled", refunded: "Refunded", failed: "Failed" };
export function Pill({ tone, children }: { tone: string; children?: ReactNode }) {
  return <span className={`pill pill-${tone}`}>{children ?? CLASS_LABEL[tone] ?? tone}</span>;
}

export const STATUS_LABEL: Record<string, string> = {
  pending_payment: "Awaiting online payment", awaiting_cash: "Awaiting cash", new: "New", preparing: "Preparing", ready: "Ready", delivered: "Delivered", cancelled: "Cancelled",
};
export const PAYMENT_LABEL: Record<string, string> = { pending: "Pending", paid: "Paid", failed: "Failed", refunded: "Refunded" };
export const METHOD_LABEL: Record<string, string> = { cash: "Cash", razorpay: "Razorpay (UPI/Card)", upi: "UPI" };

export function PasswordInput({ id, value, onChange, autoComplete = "current-password", placeholder, minLength }: { id: string; value: string; onChange: (v: string) => void; autoComplete?: string; placeholder?: string; minLength?: number }) {
  const [show, setShow] = useState(false);
  return (
    <div className="pw">
      <input id={id} type={show ? "text" : "password"} value={value} onChange={(e) => onChange(e.target.value)} autoComplete={autoComplete} placeholder={placeholder} minLength={minLength} required />
      <button type="button" className="pw-toggle" onClick={() => setShow((s) => !s)} aria-pressed={show} aria-label={show ? "Hide password" : "Show password"}>{show ? "Hide" : "Show"}</button>
    </div>
  );
}

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="modal-back" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal ${wide ? "modal-wide" : ""}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-head"><h3>{title}</h3><button type="button" className="modal-x" onClick={onClose} aria-label="Close">×</button></div>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}

export function Skeleton({ h = 90 }: { h?: number }) { return <div className="skeleton" style={{ height: h }} aria-hidden />; }

/** Cryptographically random password that always satisfies the password rules (letters + digits). */
export function generatePassword(len = 12): string {
  const sets = ["ABCDEFGHJKLMNPQRSTUVWXYZ", "abcdefghijkmnpqrstuvwxyz", "23456789"];
  const all = sets.join("");
  const rnd = (n: number) => { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] % n; };
  const chars = sets.map((s) => s[rnd(s.length)]);
  while (chars.length < len) chars.push(all[rnd(all.length)]);
  for (let i = chars.length - 1; i > 0; i--) { const j = rnd(i + 1); [chars[i], chars[j]] = [chars[j], chars[i]]; }
  return chars.join("");
}
