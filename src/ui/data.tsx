import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { Dataset, Role } from "../lib/types.ts";
import { championRoles } from "../lib/analytics.ts";
import * as P from "../lib/predict.ts";

export interface Validation { control: { drafts: number; withRepeat: number }; series: number; multiGameSeries: number; games: number; legalUnderHardFearless: number; checkedAt: string }
export interface Backtest { summary: any; folds: any[]; slices: any[]; weights: P.Weights; baselines: Record<string, string>; protocol: string; candidates: string; evalDataset: string; generatedAt: string; ablations?: any[]; features: string[] }
export interface Predictor { st: P.State; w: P.Weights; tNow: number }
interface Ctx { ds: Dataset; roles: Map<string, Map<Role, number>>; icon: (name: string) => string; validation: Validation | null; backtest: Backtest | null; predictor: Predictor | null }
const C = createContext<Ctx | null>(null);
export const useData = () => useContext(C)!;

export function DataProvider({ children }: { children: ReactNode }) {
  const [ds, setDs] = useState<Dataset | null>(null);
  const [validation, setV] = useState<Validation | null>(null);
  const [backtest, setB] = useState<Backtest | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    const base = import.meta.env.BASE_URL;
    fetch(`${base}data/draftlab.json`).then((r) => r.json()).then(setDs).catch((e) => setErr(String(e)));
    fetch(`${base}data/fearless-validation.json`).then((r) => r.json()).then(setV).catch(() => {});
    fetch(`${base}data/backtest.json`).then((r) => r.json()).then(setB).catch(() => {});
  }, []);
  const value = useMemo(() => {
    if (!ds) return null;
    const ids = new Map(ds.champions.map((c) => [c.name, c.id]));
    const icon = (name: string) => `https://ddragon.leagueoflegends.com/cdn/${ds.meta.ddragon}/img/champion/${ids.get(name) ?? name}.png`;
    return { ds, roles: championRoles(ds), icon, validation, backtest, predictor: null as Predictor | null };
  }, [ds, validation, backtest]);
  // Predictor state: every game in the dataset, fed in time order (the same code the backtest uses).
  const predictor = useMemo<Predictor | null>(() => {
    if (!ds || !backtest) return null;
    const recs = ds.games.map((g) => P.fromGame(g));
    return { st: P.stateFrom(recs), w: backtest.weights, tNow: Math.max(...recs.map((r) => r.t)) + 1 };
  }, [ds, backtest]);
  if (err) return <div className="page empty">Could not load data: {err}</div>;
  if (!value) return <div className="page empty">Loading 900+ pro drafts…</div>;
  return <C.Provider value={{ ...value, predictor }}>{children}</C.Provider>;
}
