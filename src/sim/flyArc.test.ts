import { describe, expect, it } from "vitest";
import { CATCH_MAX_Y } from "../world/fieldLayout";
import { INPLAY_FLIGHT, INPLAY_GRAVITY, flatFlyHang, launchFly } from "./flyArc";

describe("outfield fly arc", () => {
  it("keeps the flat pop's hang time and horizontal speed, with a taller faster arc", () => {
    const target = { x: -29, z: -105 };
    const dist = Math.hypot(target.x, target.z);
    const flatVy = Math.sqrt(2 * INPLAY_GRAVITY * 13);
    const hang = flatFlyHang();
    const flatHoriz = dist / (INPLAY_FLIGHT * hang);

    const fly = launchFly(target.x, target.z, 52);

    expect(fly.hang).toBeCloseTo(hang, 6);
    expect(Math.hypot(fly.vx, fly.vz)).toBeCloseTo(flatHoriz, 5);
    expect(fly.peak).toBeGreaterThan(13);
    expect(fly.gravity).toBeGreaterThan(INPLAY_GRAVITY);
    expect(Math.hypot(fly.vx, fly.vy, fly.vz)).toBeGreaterThan(Math.hypot(flatHoriz, flatVy));

    const releaseY = 2.8;
    let y = releaseY;
    let vy = fly.vy;
    let x = 0;
    let z = 0;
    const steps = 800;
    const dTau = hang / steps;
    let peak = y;
    for (let i = 0; i < steps; i++) {
      vy -= fly.gravity * dTau * INPLAY_FLIGHT;
      y += vy * dTau * INPLAY_FLIGHT;
      x += fly.vx * dTau * INPLAY_FLIGHT;
      z += fly.vz * dTau * INPLAY_FLIGHT;
      peak = Math.max(peak, y);
    }

    expect(y).toBeCloseTo(releaseY, 0);
    expect(x).toBeCloseTo(target.x, 0);
    expect(z).toBeCloseTo(target.z, 0);
    expect(peak - releaseY).toBeCloseTo(fly.peak, 0);
  });

  it("lofts a line drive over the catch height and brings it down on the same hang", () => {
    const target = { x: 58, z: -92 };
    const fly = launchFly(target.x, target.z, 52);
    const releaseY = 2.8;

    expect(fly.hang).toBeCloseTo(flatFlyHang(), 6);
    expect(releaseY + fly.peak).toBeGreaterThan(CATCH_MAX_Y);
    expect(fly.peak).toBeGreaterThan(13);
  });
});
