import { describe, expect, it } from "vitest";
import { VIEW_H, VIEW_W, stageScale } from "./view";

describe("stageScale", () => {
  it("letterboxes a 16:9 stage inside a smaller window", () => {
    expect(stageScale(1280, 720)).toBeCloseTo(0.5);
    expect(stageScale(VIEW_W, VIEW_H)).toBe(1);
  });

  it("is limited by the shorter side so the game does not stretch", () => {
    expect(stageScale(2560, 720)).toBeCloseTo(720 / VIEW_H);
    expect(stageScale(800, 1440)).toBeCloseTo(800 / VIEW_W);
  });
});
