"use client";
import { useEffect, useRef, useState } from "react";
import { inr, inrCompact } from "../lib/format";

export type Point = { label: string; value: number; note?: string };

function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(600);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const set = () => setW(Math.max(260, Math.floor(el.clientWidth)));
    set();
    const ro = new ResizeObserver(set);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return { ref, w };
}

function niceMax(v: number) {
  if (v <= 0) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  const n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
}

const PAD = { l: 48, r: 24, t: 14, b: 28 };

type Props = { data: Point[]; height?: number; kind: "bars" | "area"; empty?: string; valueFormat?: (n: number) => string };

/** Small dependency-free SVG chart: bars for months, a filled line for days. */
export function Chart({ data, height = 240, kind, empty = "No paid sales in this period yet.", valueFormat = inr }: Props) {
  const { ref, w } = useWidth();
  const [hover, setHover] = useState<number | null>(null);
  const max = niceMax(Math.max(0, ...data.map((d) => d.value)));
  const iw = w - PAD.l - PAD.r, ih = height - PAD.t - PAD.b;
  const hasData = data.some((d) => d.value > 0);
  const x = (i: number) => PAD.l + (kind === "bars" ? (iw / data.length) * (i + 0.5) : data.length > 1 ? (iw / (data.length - 1)) * i : iw / 2);
  const y = (v: number) => PAD.t + ih - (v / max) * ih;
  const step = Math.ceil(data.length / Math.max(2, Math.floor(iw / 62)));
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => max * f);
  const bw = Math.min(38, (iw / Math.max(1, data.length)) * 0.62);
  const line = data.map((d, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(d.value).toFixed(1)}`).join(" ");
  const area = data.length ? `${line} L${x(data.length - 1).toFixed(1)},${PAD.t + ih} L${x(0).toFixed(1)},${PAD.t + ih} Z` : "";
  const id = `g${kind}${data.length}`;
  const h = hover !== null ? data[hover] : null;

  return (
    <div className="chart" ref={ref} style={{ height }} onPointerLeave={() => setHover(null)}>
      <svg width={w} height={height} role="img" aria-label={`${kind === "bars" ? "Bar" : "Line"} chart of sales`}>
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#ed6a35" stopOpacity={kind === "area" ? 0.35 : 1} />
            <stop offset="100%" stopColor="#ffb703" stopOpacity={kind === "area" ? 0.02 : 0.9} />
          </linearGradient>
        </defs>
        {ticks.map((t, i) => (
          <g key={i}>
            <line x1={PAD.l} x2={w - PAD.r} y1={y(t)} y2={y(t)} stroke="#efe3d8" strokeDasharray={i ? "3 4" : undefined} />
            <text x={PAD.l - 8} y={y(t) + 4} textAnchor="end" className="chart-axis">{inrCompact(t)}</text>
          </g>
        ))}
        {data.map((d, i) => (i === data.length - 1 || (i % step === 0 && data.length - 1 - i >= step)) ? (
          <text key={i} x={x(i)} y={height - 8} textAnchor="middle" className="chart-axis">{d.label}</text>
        ) : null)}
        {kind === "bars" && data.map((d, i) => (
          <rect key={i} x={x(i) - bw / 2} y={y(d.value)} width={bw} height={Math.max(d.value > 0 ? 2 : 0, PAD.t + ih - y(d.value))} rx={5}
            fill={hover === i ? "#d9531f" : `url(#${id})`} />
        ))}
        {kind === "area" && hasData && (<>
          <path d={area} fill={`url(#${id})`} />
          <path d={line} fill="none" stroke="#ed6a35" strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" />
        </>)}
        {hover !== null && kind === "area" && <circle cx={x(hover)} cy={y(data[hover].value)} r={5} fill="#fff" stroke="#ed6a35" strokeWidth={3} />}
        {data.map((d, i) => (
          <rect key={`h${i}`} x={x(i) - (iw / data.length) / 2} y={PAD.t} width={iw / data.length} height={ih} fill="transparent"
            onPointerEnter={() => setHover(i)} onPointerDown={() => setHover(i)} />
        ))}
      </svg>
      {h && (
        <div className="chart-tip" style={{ left: Math.min(Math.max(x(hover!), 70), w - 70), top: Math.max(0, y(h.value) - 54) }}>
          <b>{valueFormat(h.value)}</b><span>{h.label}{h.note ? ` · ${h.note}` : ""}</span>
        </div>
      )}
      {!hasData && <div className="chart-empty">{empty}</div>}
    </div>
  );
}
