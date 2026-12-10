/**
 * At ballSpeed 1 the pitch covers the mound-to-plate distance in this many seconds.
 * The live ball-speed slider multiplies that, so a higher slider reaches the plate sooner.
 */
export const PITCH_SECONDS_AT_UNIT_SPEED = 0.55;

/**
 * Time into Baseball Hit.fbx when the barrel passes over home plate.
 * Sampled with the batter in the box, facing the mound, bat scaled like the game:
 * the barrel's closest pass to the plate is 1.30s into the 1.97s clip.
 */
export const BAT_CROSSES_PLATE_CLIP_SEC = 1.3;
export const HIT_CLIP_SEC = 1.967;
export const BAT_CROSSES_PLATE_FRAC = BAT_CROSSES_PLATE_CLIP_SEC / HIT_CLIP_SEC;

/** World units per second. `ballSpeed` is the live slider (1 = the base pitch). */
export function pitchTravelSpeed(distance: number, ballSpeed: number): number {
  const scale = Math.max(0.05, ballSpeed);
  return (distance / PITCH_SECONDS_AT_UNIT_SPEED) * scale;
}

export function timeToHomePlate(distance: number, speed: number): number {
  if (!(speed > 0)) return Number.POSITIVE_INFINITY;
  return distance / speed;
}

/**
 * Extra seconds before the measured plate-cross. The barrel's closest point is
 * later than the moment the swing reads as a hit, and the pitch eases in, so
 * the ball looks like it has arrived before that sample. This pulls the start
 * forward so the bat is through the zone as the ball gets to the plate.
 */
export const SWING_LEAD_SEC = 0.45;

/**
 * Seconds after the ball leaves the pitcher's hand to start the swing.
 * Negative means the swing has to begin before the release, during the windup.
 */
export function swingStartDelay(timeToPlate: number, batCrossSeconds: number): number {
  return timeToPlate - batCrossSeconds - SWING_LEAD_SEC;
}
