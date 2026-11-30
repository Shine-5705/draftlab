import type { Dataset } from "../lib/types.ts";
export const SCOPES: [string, string, (page: string) => boolean][] = [
  ["2026", "All 2026", (p) => p.includes("2026")],
  ["lcs26", "LCS 2026", (p) => p.startsWith("LCS/2026")],
  ["intl26", "International 2026", (p) => /2026 (Mid-Season|Season World|Americas Cup)|Esports World Cup 2026$|Esports World Cup 2026\/(?!Online)/.test(p)],
  ["lta25", "LTA 2025", (p) => p.startsWith("LTA")],
  ["all", "2025 – 2026", () => true],
];
export function eventsFor(ds: Dataset, scope: string): string[] {
  const f = SCOPES.find((s) => s[0] === scope)?.[2] ?? (() => true);
  return [...new Set(ds.games.filter((g) => f(g.page)).map((g) => g.event))];
}
