import type { ReactNode } from "react";
import { useData } from "./data.tsx";
import { wilson } from "../lib/stats.ts";

export function Champ({ name, size, sub }: { name: string | null; size?: "lg"; sub?: ReactNode }) {
  const { icon } = useData();
  if (!name) return <span className="champ faint">—</span>;
  return (
    <span className="champ">
      <img className={`ico ${size ?? ""}`} src={icon(name)} alt="" loading="eager" />
      <span style={{ minWidth: 0 }}><span>{name}</span>{sub && <div className="small muted">{sub}</div>}</span>
    </span>
  );
}
export function Bar({ v }: { v: number }) { return <div className="bar"><i style={{ width: `${Math.min(100, v * 100)}%` }} /></div>; }
export function Card({ title, note, children, right }: { title: string; note?: ReactNode; children: ReactNode; right?: ReactNode }) {
  return <section className="card"><div className="card-h"><h2>{title}</h2>{note && <span className="muted">{note}</span>}<span className="spacer" />{right}</div>{children}</section>;
}
/** Win-loss with a 95% Wilson interval in the tooltip; marks small samples. */
export function WL({ w, n }: { w: number; n: number }) {
  const [lo, hi] = wilson(w, n);
  return <span className="num" title={`${w}-${n - w}; win share ${Math.round((w / Math.max(1, n)) * 100)}%, 95% interval ${Math.round(lo * 100)}–${Math.round(hi * 100)}%`}>
    {w}-{n - w}{n < 5 && <span className="faint"> ·small n</span>}</span>;
}
export function Seg<T extends string | number>({ value, options, onChange }: { value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return <div className="seg">{options.map(([v, l]) => <button key={String(v)} className={v === value ? "on" : ""} onClick={() => onChange(v)}>{l}</button>)}</div>;
}
export const short = (t: string) => t.replace(/^Team /, "").replace(" Esports", "");
