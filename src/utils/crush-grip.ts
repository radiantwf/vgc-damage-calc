import type { Move, Pokemon } from "../vendors/smogon/damage-calc-dist/index";

export function getCrushGripBasePower(
  move: Move | undefined,
  target: Pokemon | undefined,
): number | undefined {
  // A transformed Z/Max move has a different name and keeps its own power.
  if (!move?.named("Crush Grip") || !target || move.gen.num !== target.gen.num) {
    return undefined;
  }

  const hp = target.curHP();
  const maxHP = target.maxHP();
  if (move.gen.num === 4) {
    return Math.floor((hp * 120) / maxHP) + 1;
  }

  const scaledHP = 100 * Math.floor((hp * 4096) / maxHP);
  return Math.floor(Math.floor((120 * scaledHP + 2048 - 1) / 4096) / 100) || 1;
}