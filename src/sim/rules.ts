import { BASE_PATH, BASES, type BaseId, type PositionId } from "../world/fieldLayout";
import type { Player } from "../entities/Player";
import type { Ball } from "../entities/Ball";

/**
 * Bases where a runner can be put out by the ball at the bag (no tag).
 * If the batter-runner is out, first is open and every force is off —
 * trailing runners must be tagged.
 */
export function forceBases(occupied: Set<BaseId>, batterOut = false): Set<BaseId> {
  const forces = new Set<BaseId>();
  if (batterOut) return forces;
  forces.add("1B");
  if (occupied.has("1B")) forces.add("2B");
  if (occupied.has("1B") && occupied.has("2B")) forces.add("3B");
  if (occupied.has("1B") && occupied.has("2B") && occupied.has("3B")) forces.add("home");
  return forces;
}

/**
 * A runner who reaches a base is not safe yet while the batted ball is still in the air.
 * The call waits until it bounces or is caught, so a pop fly can still be an out.
 */
export function safeCallReady(ball: { mode: string }, bounced: boolean): boolean {
  return !(ball.mode === "inPlay" && !bounced);
}

/** The batter always runs; existing runners move only when the occupied bases force them. */
export function shouldAdvanceRunner(
  occupied: Set<BaseId>,
  destination: BaseId,
  isCurrentBatter = false,
): boolean {
  return isCurrentBatter || forceBases(occupied).has(destination);
}

/** Past second base, on the outfield side of home. */
const OUTFIELD_RADIUS = BASE_PATH * Math.SQRT2 + 4;

export function isOutfield(x: number, z: number): boolean {
  return z < 0 && Math.hypot(x, z) >= OUTFIELD_RADIUS;
}

/**
 * Who covers second on an outfield ball.
 * The camera looks out toward the fence, so -X is the left side of the screen
 * (left field) and +X is the right side (right field).
 * Left: second baseman. Right, including straightaway center: shortstop.
 */
export function outfieldSecondCover(ballX: number): Extract<PositionId, "2B" | "SS"> {
  return ballX < 0 ? "2B" : "SS";
}

export function isFair(x: number, z: number): boolean {
  if (z > 2) return false;
  const along = -z;
  if (along < 0) return false;
  return Math.abs(x) <= along + 1.5;
}

export function covering(players: Player[], base: BaseId, radius = 5): Player | undefined {
  const bag = BASES[base];
  return players.find((p) => !p.isRunner && p.distTo(bag) <= radius);
}

export function holderAtBase(ball: Ball, base: BaseId, radius = 5): boolean {
  if (ball.mode !== "held" || !ball.holder) return false;
  return ball.holder.distTo(BASES[base]) <= radius;
}

export type PlayGrade = "correct" | "partial" | "wrong" | "none";
