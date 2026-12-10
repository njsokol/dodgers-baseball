/** Ball.step multiplies in-play motion and gravity by this. */
export const INPLAY_FLIGHT = 0.5;
/** Default in-play gravity. Ball.step does velocity.y -= gravity * dt * ballSpeed * flight. */
export const INPLAY_GRAVITY = 32;
/**
 * Peak above the release point for the original flat pop.
 * Horizontal hang time stays anchored to this, so a taller arc does not change
 * when the ball arrives — it only travels faster along the longer path.
 */
const FLAT_PEAK = 13;

export type FlyLaunch = {
  vx: number;
  vz: number;
  vy: number;
  /** In-play gravity while this fly is airborne. */
  gravity: number;
  /** Ball-speed-scaled time until the ball falls back to release height. */
  hang: number;
  /** Height above the release point. */
  peak: number;
};

/** Hang time of the original flat pop, in ball-speed-scaled seconds. */
export function flatFlyHang(): number {
  const vy = Math.sqrt(2 * INPLAY_GRAVITY * FLAT_PEAK);
  return (2 * vy) / (INPLAY_GRAVITY * INPLAY_FLIGHT);
}

/**
 * Fly or line drive that lands on (x, z) in the same hang time as the flat pop.
 * launchAngleDeg is the geometric angle at release. A steeper angle is a longer
 * path, so vertical speed and gravity both rise and the horizontal speed does not.
 */
export function launchFly(x: number, z: number, launchAngleDeg: number): FlyLaunch {
  const dist = Math.hypot(x, z) || 1;
  const hang = flatFlyHang();
  const angle = Math.min(80, Math.max(5, launchAngleDeg)) * (Math.PI / 180);
  const horiz = dist / (INPLAY_FLIGHT * hang);
  const vy = horiz * Math.tan(angle);
  const gravity = (2 * vy) / (INPLAY_FLIGHT * hang);
  const peak = (vy * vy) / (2 * gravity);
  return {
    vx: (x / dist) * horiz,
    vz: (z / dist) * horiz,
    vy,
    gravity,
    hang,
    peak,
  };
}
