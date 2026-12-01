// 换赛制时只修改这张表：新赛制 ID → 提供最后一个月统计的旧赛制 ID。
// 使用 /showdown/formats 中的 ID（区分大小写），不要填写月份或 BO3 后缀。
export const regulationStatsReuse: Readonly<Partial<Record<string, string>>> = {
  Gen9ChampionsVGC2026RegMD: "Gen9ChampionsVGC2026RegMC",
};