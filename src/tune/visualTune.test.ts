import { afterEach, describe, expect, it } from "vitest";
import {
  DEFAULT_TUNE,
  exportTuneDocument,
  parseTuneJson,
  patchTune,
  resetTune,
  getTune,
  TUNE_KIND,
} from "./visualTune";

afterEach(() => {
  resetTune();
});

describe("visual tune", () => {
  it("clamps and round-trips export JSON", () => {
    patchTune({
      playerHeight: 11.2,
      ballRadius: 0.8,
      catchRadius: 99,
      animPitch: 99,
      ballSpeed: 0.1,
      runnerSpeed: 9,
    });
    const doc = exportTuneDocument();
    expect(doc.kind).toBe(TUNE_KIND);
    expect(doc.values.playerHeight).toBeCloseTo(11.2);
    expect(doc.values.ballRadius).toBeCloseTo(0.8);
    expect(doc.values.catchRadius).toBe(18);
    expect(doc.values.animPitch).toBe(8);
    expect(doc.values.ballSpeed).toBe(0.25);
    expect(doc.values.runnerSpeed).toBe(2);
    expect(doc.changed).toEqual(
      expect.arrayContaining([
        "playerHeight",
        "ballRadius",
        "catchRadius",
        "animPitch",
        "ballSpeed",
        "runnerSpeed",
      ]),
    );

    resetTune();
    expect(getTune().playerHeight).toBe(DEFAULT_TUNE.playerHeight);

    const parsed = parseTuneJson(JSON.stringify(doc));
    expect(parsed.playerHeight).toBeCloseTo(11.2);
    expect(parsed.ballRadius).toBeCloseTo(0.8);
  });

  it("accepts a flat values object", () => {
    const parsed = parseTuneJson(JSON.stringify({ ballRadius: 0.5, nope: 3 }));
    expect(parsed.ballRadius).toBeCloseTo(0.5);
    expect(parsed.playerHeight).toBe(DEFAULT_TUNE.playerHeight);
  });
});
