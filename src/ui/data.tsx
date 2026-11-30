import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { Dataset, Role } from "../lib/types.ts";
import { championRoles } from "../lib/analytics.ts";

export interface Validation { control: { drafts: number; withRepeat: number }; series: number; multiGameSeries: number; games: number; legalUnderHardFearless: number; checkedAt: string }
interface Ctx { ds: Dataset; roles: Map<string, Map<Role, number>>; icon: (name: string) => string; validation: Validation | null }
const C = createContext<Ctx | null>(null);
export const useData = () => useContext(C)!;

export function DataProvider({ children }: { children: ReactNode }) {
  const [ds, setDs] = useState<Dataset | null>(null);
  const [validation, setV] = useState<Validation | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    const base = import.meta.env.BASE_URL;
    fetch(`${base}data/draftlab.json`).then((r) => r.json()).then(setDs).catch((e) => setErr(String(e)));
    fetch(`${base}data/fearless-validation.json`).then((r) => r.json()).then(setV).catch(() => {});
  }, []);
  const value = useMemo(() => {
    if (!ds) return null;
    const ids = new Map(ds.champions.map((c) => [c.name, c.id]));
    const icon = (name: string) => `https://ddragon.leagueoflegends.com/cdn/${ds.meta.ddragon}/img/champion/${ids.get(name) ?? name}.png`;
    return { ds, roles: championRoles(ds), icon, validation };
  }, [ds, validation]);
  if (err) return <div className="page empty">Could not load data: {err}</div>;
  if (!value) return <div className="page empty">Loading 900+ pro drafts…</div>;
  return <C.Provider value={value}>{children}</C.Provider>;
}
