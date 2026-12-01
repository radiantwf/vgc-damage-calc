import type { StatID, StatsTable } from "../vendors/smogon/damage-calc-dist/index";

// 编辑器内部仍用传统 EV；原生 Champions 计算器和队伍文本使用能力点（SP）。
export function championsDisplayEvToActualEv(displayEv: number): number {
  const points = Math.max(0, Math.floor(displayEv));
  return points === 0 ? 0 : points * 8 - 4;
}

export function championsActualEvToDisplayEv(actualEv: number): number {
  const ev = Math.max(0, Math.floor(actualEv));
  return ev === 0 ? 0 : Math.max(1, Math.floor((ev + 4) / 8));
}

export function toChampionsStatPoints(evs: StatsTable): StatsTable {
  return Object.fromEntries(
    (Object.keys(evs) as StatID[]).map((stat) => [
      stat,
      Math.min(32, championsActualEvToDisplayEv(evs[stat])),
    ]),
  ) as StatsTable;
}