import { ShowdownDataService } from "../services/showdown.utils/showdown.data.service";

import { StatID, StatsTable } from "../vendors/smogon/damage-calc-dist/index";
import { NatureData } from "../vendors/smogon/pokemon-showdown/sim/dex-data";

export const MovesetType = {
  Item: "Item",
  Move: "Move",
  TeraType: "TeraType",
  Ability: "Ability",
} as const;

export type MovesetTypeType = (typeof MovesetType)[keyof typeof MovesetType];

// Showdown格式数据
export class ShowdownFormats {
  private _regs: string[];
  private _yyyyMMs: Map<string, string[]>;
  private _rules: Map<string, string[]>;
  private _gens: Map<string, number>;
  private _games: Map<string, string>;
  private _cutlines: string[];
  private _regLabels: Map<string, string>;

  constructor(data: {
    regs: string[];
    yyyyMMs: Map<string, string[]>;
    rules: Map<string, string[]>;
    gens: Map<string, number>;
    games: Map<string, string>;
    cutlines: string[];
    regLabels?: Map<string, string>;
  }) {
    this._regs = data.regs;
    this._yyyyMMs = data.yyyyMMs;
    this._rules = data.rules;
    this._gens = data.gens;
    this._games = data.games;
    this._cutlines = data.cutlines;
    this._regLabels = data.regLabels ?? new Map<string, string>();
  }

  static fromJson(json: Record<string, unknown>): ShowdownFormats {
    const regsSet = new Set<string>();
    const yyyyMMs = new Map<string, string[]>();
    const regLabels = new Map<string, string>();

    const gameData = json.games as Record<string, string>;
    const gens = new Map<string, number>();
    const games = new Map<string, string>();
    for (const [key, value] of Object.entries(gameData)) {
      const splits = value.split(",");
      games.set(key, splits[0]);
      gens.set(splits[0], Number(splits[1]));
    }

    const regsData = json.regs as Record<string, string[]>;
    for (const [key, regs] of Object.entries(regsData)) {
      for (const reg of regs) {
        regsSet.add(reg);
        if (!yyyyMMs.has(reg)) {
          yyyyMMs.set(reg, []);
        }
        yyyyMMs.get(reg)!.push(key);
      }
    }

    const rulesData = json.rules as Record<string, string[]>;
    const rules = new Map<string, string[]>();
    for (const [key, value] of Object.entries(rulesData)) {
      const list = [...value];
      list.sort((a, b) => b.localeCompare(a)); // 降序排列
      rules.set(key, list);
    }

    // 对yyyyMMs的每个列表进行降序排列
    yyyyMMs.forEach((value) => {
      value.sort((a, b) => b.localeCompare(a));
    });

    const cutlines = [...(json.cutlines as string[])];
    cutlines.sort((a, b) => b.localeCompare(a)); // 降序排列
    const regs = Array.from(regsSet);

    return new ShowdownFormats({
      regs,
      yyyyMMs,
      rules,
      gens,
      games,
      cutlines,
      regLabels,
    });
  }

  get regs(): string[] {
    return this._regs;
  }

  get games(): string[] {
    return Array.from(new Set(this._games.values()));
  }

  getGame(reg?: string): string | undefined {
    if (!reg) {
      return undefined;
    }
    for (const [key, value] of this._games) {
      if (reg.startsWith(key)) {
        return value;
      }
    }
    return undefined;
  }

  get gameRegs(): Map<string, string[]> {
    const regs = new Map<string, string[]>();
    for (const game of this.games) {
      regs.set(game, []);
    }
    for (const reg of this._regs) {
      const game = this.getGame(reg);
      if (game) {
        regs.get(game)!.push(reg);
      }
    }
    return regs;
  }

  getYyyyMMList(reg?: string): string[] | undefined {
    if (!reg) {
      return undefined;
    }
    return this._yyyyMMs.get(reg);
  }

  getRuleList(reg?: string): string[] | undefined {
    if (!reg) {
      return undefined;
    }
    return this._rules.get(reg);
  }

  getRegLabel(reg?: string): string | undefined {
    if (!reg) {
      return undefined;
    }
    return this._regLabels.get(reg) ?? reg;
  }

  getGen(game?: string): number | undefined {
    if (!game) {
      return undefined;
    }
    return this._gens.get(game);
  }

  get cutlineList(): string[] {
    return this._cutlines;
  }
}

// 使用率响应数据
export interface PokemonUsage {
  pokemon: string;
  usage: number;
  rank: number;
}

// 配招使用率响应数据
export interface MovesetsUsage {
  name: string;
  usage: number;
}

function hasNumericValue(value: unknown): value is number {
  return typeof value === "number" && !Number.isNaN(value);
}

function parseOptionalNumber(value: unknown): number | undefined {
  if (value === null || value === undefined || value === "") {
    return undefined;
  }
  const parsed = Number(value);
  return Number.isNaN(parsed) ? undefined : parsed;
}

function buildStatsTableFromEvs(evs: number[]): StatsTable<number> {
  const ret = {} as StatsTable<number>;
  for (let i = 0; i < evs.length; i++) {
    switch (i) {
      case 0:
        ret.hp = evs[i];
        break;
      case 1:
        ret.atk = evs[i];
        break;
      case 2:
        ret.def = evs[i];
        break;
      case 3:
        ret.spa = evs[i];
        break;
      case 4:
        ret.spd = evs[i];
        break;
      case 5:
        ret.spe = evs[i];
        break;
    }
  }
  return ret;
}

// Chaos EVs分布数据
export class ChaosEVsSpread1 {
  readonly evs?: StatsTable<number>;
  readonly evs2?: StatsTable<number>;
  readonly percentage: number;

  constructor(data: { evs?: number[]; evs2?: number[]; percentage: number }) {
    if (data.evs?.length) {
      this.evs = buildStatsTableFromEvs(data.evs);
    }
    if (data.evs2?.length) {
      this.evs2 = buildStatsTableFromEvs(data.evs2);
    }

    this.percentage = data.percentage;
  }

  get key(): string {
    const evs = this.evs2 ?? this.evs ?? ({} as StatsTable<number>);
    return `${evs.hp}/${evs.atk}/${evs.def}/${evs.spa}/${evs.spd}/${evs.spe}`;
  }
}

// Chaos性格分布数据
export class ChaosNatureSpread1 {
  readonly nature: NatureData;
  readonly percentage: number;
  readonly evsSpreads: ChaosEVsSpread1[];

  constructor(data: {
    nature: NatureData;
    percentage: number;
    evsSpreads: ChaosEVsSpread1[];
  }) {
    this.nature = data.nature;
    this.percentage = data.percentage;
    this.evsSpreads = data.evsSpreads;
  }

  static fromJson(json: Record<string, unknown>): ChaosNatureSpread1 {
    const nature = ShowdownDataService.getNatureByString(json.nature as string);
    const percentage = Number(json.percentage);
    const detail = json.detail as Array<Record<string, unknown>>;

    const evsSpreads = detail.map(
      (e) =>
        new ChaosEVsSpread1({
          evs:
            typeof e.evs === "string"
              ? e.evs.split("/").map((ev) => parseInt(ev, 10) || 0)
              : undefined,
          evs2:
            typeof e.evs2 === "string"
              ? e.evs2.split("/").map((ev) => parseInt(ev, 10) || 0)
              : undefined,
          percentage: Number(e.percentage),
        }),
    );

    return new ChaosNatureSpread1({
      nature,
      percentage,
      evsSpreads,
    });
  }
}

// Chaos分布数据2
export class ChaosSpread2 {
  readonly stat?: StatID;
  readonly effect: number;
  readonly ev?: number;
  readonly ev2?: number;
  readonly percentage: number;

  constructor(data: {
    stat?: StatID;
    effect: number;
    ev?: number;
    ev2?: number;
    percentage: number;
  }) {
    this.stat = data.stat;
    this.effect = data.effect;
    this.ev = hasNumericValue(data.ev) ? data.ev : undefined;
    this.ev2 = hasNumericValue(data.ev2) ? data.ev2 : undefined;
    this.percentage = data.percentage;
  }

  static fromJson(json: Record<string, unknown>): ChaosSpread2 {
    return new ChaosSpread2({
      stat: (json.stat as string).toLowerCase() as StatID,
      effect: Number(json.effect),
      ev: parseOptionalNumber(json.ev),
      ev2: parseOptionalNumber(json.ev2),
      percentage: Number(json.percentage),
    });
  }
}

// Meta构建使用率数据
export class MetaBuildsUsage {
  readonly nature: NatureData;
  readonly evs?: StatsTable<number>;
  readonly evs2?: StatsTable<number>;
  readonly percentage: number;

  constructor(data: {
    nature: NatureData;
    evs?: StatsTable<number>;
    evs2?: StatsTable<number>;
    percentage: number;
  }) {
    this.nature = data.nature;
    this.evs = data.evs;
    this.evs2 = data.evs2;
    this.percentage = data.percentage;
  }

  static getListFromChaos1(
    chaosNatureSpread1: ChaosNatureSpread1[],
  ): MetaBuildsUsage[] {
    if (!chaosNatureSpread1 || chaosNatureSpread1.length === 0) {
      return [];
    }
    const metaBuilds = [] as MetaBuildsUsage[];
    chaosNatureSpread1.forEach((natureItem) => {
      metaBuilds.push(
        new MetaBuildsUsage({
          nature: natureItem.nature,
          percentage: natureItem.percentage,
        }),
      );
      natureItem.evsSpreads.forEach((evsItem) => {
        metaBuilds.push(
          new MetaBuildsUsage({
            nature: natureItem.nature,
            evs: evsItem.evs,
            evs2: evsItem.evs2,
            percentage: evsItem.percentage,
          }),
        );
      });
    });
    return metaBuilds;
  }
}

export function isEvsEqual(evs1: StatsTable<number>, evs2: StatsTable<number>) {
  return (
    evs1.hp === evs2.hp &&
    evs1.atk === evs2.atk &&
    evs1.def === evs2.def &&
    evs1.spa === evs2.spa &&
    evs1.spd === evs2.spd &&
    evs1.spe === evs2.spe
  );
}
