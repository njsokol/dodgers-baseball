import { describe, expect, it } from "vitest";
import { FIELDER_SPOTS, type BaseId } from "../world/fieldLayout";
import { isOutfield, outfieldSecondCover, safeCallReady, shouldAdvanceRunner } from "./rules";

describe("runner advancement", () => {
  it("always sends the current batter to first", () => {
    expect(shouldAdvanceRunner(new Set<BaseId>(), "1B", true)).toBe(true);
  });

  it("sends a runner from first when forced by the batter", () => {
    expect(shouldAdvanceRunner(new Set<BaseId>(["1B"]), "2B")).toBe(true);
  });

  it("allows a runner on second to stay when there is no force", () => {
    expect(shouldAdvanceRunner(new Set<BaseId>(["2B"]), "3B")).toBe(false);
  });

  it("sends a runner from second when first and second are occupied", () => {
    expect(shouldAdvanceRunner(new Set<BaseId>(["1B", "2B"]), "3B")).toBe(true);
  });
});

describe("outfield coverage", () => {
  it("treats the outfield grass as outfield and the infield as not", () => {
    expect(isOutfield(FIELDER_SPOTS.LF.x, FIELDER_SPOTS.LF.z)).toBe(true);
    expect(isOutfield(FIELDER_SPOTS.RF.x, FIELDER_SPOTS.RF.z)).toBe(true);
    expect(isOutfield(FIELDER_SPOTS.SS.x, FIELDER_SPOTS.SS.z)).toBe(false);
    expect(isOutfield(FIELDER_SPOTS["1B"].x, FIELDER_SPOTS["1B"].z)).toBe(false);
  });

  it("sends the second baseman to second on the left side and the shortstop on the right", () => {
    expect(outfieldSecondCover(FIELDER_SPOTS.LF.x)).toBe("2B");
    expect(outfieldSecondCover(-1)).toBe("2B");
    expect(outfieldSecondCover(FIELDER_SPOTS.RF.x)).toBe("SS");
    expect(outfieldSecondCover(FIELDER_SPOTS.CF.x)).toBe("SS");
  });
});

describe("safe call", () => {
  it("waits while a pop fly is still in the air", () => {
    expect(safeCallReady({ mode: "inPlay" }, false)).toBe(false);
  });

  it("can call safe once the ball has bounced", () => {
    expect(safeCallReady({ mode: "inPlay" }, true)).toBe(true);
  });

  it("can call safe once the ball is caught", () => {
    expect(safeCallReady({ mode: "held" }, false)).toBe(true);
  });
});