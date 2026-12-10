import { describe, expect, it } from "vitest";
import { distXZ, FIRST, HOME, SECOND } from "../world/fieldLayout";
import {
  firstBagCorners,
  foulSideOfBaseline,
  gradeRun,
  inLeftHandedBox,
  inRightHandedBox,
  lookAheadOnPolyline,
  pickRunCall,
  pointAlongPolyline,
  progressToSecond,
  runGuidePolyline,
  runLookTarget,
  sampleGuideDots,
  throughFirstPoint,
  throughTrack,
  wrapAngle,
  yawToward,
} from "./running";

function line(a: { x: number; z: number }, b: { x: number; z: number }, n = 12) {
  const out = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    out.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });
  }
  return out;
}

describe("batter's boxes", () => {
  it("puts a right-handed hitter on the third-base side", () => {
    expect(inRightHandedBox({ x: -4.6, z: -2.4 })).toBe(true);
    expect(inLeftHandedBox({ x: -4.6, z: -2.4 })).toBe(false);
    expect(inLeftHandedBox({ x: 4.6, z: -2.4 })).toBe(true);
  });
});

describe("first-base corners", () => {
  it("names the infield corner as the one toward second", () => {
    const c = firstBagCorners();
    const toSecond = (p: { x: number; z: number }) =>
      Math.hypot(p.x - SECOND.x, p.z - SECOND.z);
    expect(toSecond(c.inside)).toBeLessThan(toSecond(c.foul));
    expect(toSecond(c.inside)).toBeLessThan(toSecond(c.home));
  });
});

describe("run grading", () => {
  it("scores a straight run through first on a grounder", () => {
    const through = throughFirstPoint(18);
    const samples = line(HOME, FIRST).concat(line(FIRST, through));
    const g = gradeRun({ call: "through", samples, boxOk: true, contact: true });
    expect(g.touchedBag).toBe(true);
    expect(g.ranThrough).toBe(true);
    expect(g.stamp).toBe("safe");
    expect(g.points).toBeGreaterThanOrEqual(4);
  });

  it("wants a banana into the inside corner when taking second", () => {
    const inside = firstBagCorners().inside;
    const bowed = {
      x: (HOME.x + FIRST.x) / 2 + 8,
      z: (HOME.z + FIRST.z) / 2 + 2,
    };
    expect(foulSideOfBaseline(bowed)).toBeGreaterThan(0);
    const samples = line(HOME, bowed, 8).concat(line(bowed, inside, 8)).concat(line(inside, SECOND, 12));
    const g = gradeRun({ call: "goTwo", samples, boxOk: true, contact: true });
    expect(g.touchedInsideCorner).toBe(true);
    expect(g.reachedSecond).toBe(true);
    expect(g.banana).toBe(true);
    expect(g.stamp).toBe("double");
  });

  it("flags rounding first when the coach wanted a through-run", () => {
    const inside = firstBagCorners().inside;
    const samples = line(HOME, inside).concat(line(inside, SECOND));
    const g = gradeRun({ call: "through", samples, boxOk: true, contact: true });
    expect(g.note.toLowerCase()).toMatch(/second|turned/);
  });
});

describe("run guide dots", () => {
  it("lays pellets from home toward first, skipping the plate", () => {
    const through = sampleGuideDots(runGuidePolyline("through"), 4.4, 8);
    expect(through.length).toBeGreaterThan(8);
    expect(Math.hypot(through[0].x - HOME.x, through[0].z - HOME.z)).toBeGreaterThan(6);
    const two = sampleGuideDots(runGuidePolyline("goTwo"), 4.4, 8);
    expect(two.length).toBeGreaterThan(10);
  });
});

describe("path look-ahead", () => {
  it("aims down the baseline from home toward first", () => {
    const poly = runGuidePolyline("through");
    const look = lookAheadOnPolyline(poly, HOME, 12);
    expect(look.z).toBeLessThan(HOME.z);
    const yaw = yawToward(HOME, look);
    const firstYaw = yawToward(HOME, FIRST);
    expect(Math.abs(yaw - firstYaw)).toBeLessThan(0.2);
  });

  it("looks at second when rounding first", () => {
    const look = runLookTarget("goTwo", FIRST, { hitFirst: true });
    expect(Math.abs(wrapAngle(yawToward(FIRST, look) - yawToward(FIRST, SECOND)))).toBeLessThan(0.05);
    const through = runLookTarget("through", FIRST, { hitFirst: true });
    expect(Math.abs(wrapAngle(yawToward(FIRST, through) - yawToward(FIRST, SECOND)))).toBeGreaterThan(0.4);
  });
});

describe("base-running rails", () => {
  it("stops the through track past first, not toward second", () => {
    const track = throughTrack();
    const end = pointAlongPolyline(track, 999);
    expect(distXZ(end.point, FIRST)).toBeGreaterThan(10);
    expect(progressToSecond(end.point)).toBeLessThan(6);
  });

});

describe("forced outs", () => {
  it("marks an out when the defense beats the runner", () => {
    const through = throughFirstPoint(18);
    const samples = line(HOME, FIRST).concat(line(FIRST, through));
    const g = gradeRun({
      call: "through",
      samples,
      boxOk: true,
      contact: true,
      forcedOut: "1B",
    });
    expect(g.stamp).toBe("out");
    expect(g.note.toLowerCase()).toMatch(/out/);
  });
});

describe("coach call", () => {
  it("only runs through first", () => {
    expect(pickRunCall(() => 0.1)).toBe("through");
    expect(pickRunCall(() => 0.9)).toBe("through");
  });
});
