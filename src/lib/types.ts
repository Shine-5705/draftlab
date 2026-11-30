export type Side = "blue" | "red";
export type ActionType = "ban" | "pick";
export type Role = "Top" | "Jungle" | "Mid" | "Bot" | "Support";
export const ROLES: Role[] = ["Top", "Jungle", "Mid", "Bot", "Support"];

export interface Slot { champion: string; role: Role | null; player: string | null }
export interface SideObjectives {
  dragons: number | null; barons: number | null; towers: number | null; heralds: number | null;
  grubs: number | null; atakhans: number | null; gold: number | null; kills: number | null;
}
export interface Game {
  id: string; match: string; event: string; page: string; n: number; date: string; patch: string | null;
  blue: string; red: string; winner: Side; minutes: number | null;
  actions: [Side, ActionType, string | null][];
  roster: Record<Side, Slot[]>;
  obj: Record<Side, SideObjectives>;
}
export interface Champion { id: string; name: string; tags: string[] }
export interface Dataset {
  meta: { source: string; license: string; championsSource: string; ddragon: string; fetchedAt: string; games: number; dropped: number;
    teams: number; events: string[]; unknownChampionNames: string[] };
  champions: Champion[];
  games: Game[];
}
