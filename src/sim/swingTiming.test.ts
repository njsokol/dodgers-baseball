import { describe, expect, it } from "vitest";
import {
  BAT_CROSSES_PLATE_CLIP_SEC,
  SWING_LEAD_SEC,
  pitchTravelSpeed,
  swingStartDelay,
  timeToHomePlate,
} from "./swingTiming";

describe("swing timing", () => {
  it("reaches the plate in distance / speed, and speed follows the slider", () => {
    const distance = 46;
    const slow = pitchTravelSpeed(distance, 0.55);
    const fast = pitchTravelSpeed(distance, 1.1);
    expect(timeToHomePlate(distance, slow)).toBeCloseTo(1, 5);
    expect(timeToHomePlate(distance, fast)).toBeCloseTo(0.5, 5);
    expect(fast).toBeCloseTo(slow * 2, 5);
  });

  it("starts the swing time-to-plate minus the moment the bat crosses", () => {
    const distance = 46;
    const speed = pitchTravelSpeed(distance, 0.55);
    const travel = timeToHomePlate(distance, speed);
    const batCross = BAT_CROSSES_PLATE_CLIP_SEC / 4.85;
    expect(swingStartDelay(travel, batCross)).toBeCloseTo(travel - batCross - SWING_LEAD_SEC, 5);
    expect(swingStartDelay(travel, batCross)).toBeGreaterThan(0);
    expect(swingStartDelay(travel, batCross)).toBeLessThan(travel - batCross);
    expect(swingStartDelay(0.2, 1)).toBeLessThan(0);
  });
});
