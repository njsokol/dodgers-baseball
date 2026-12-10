import { describe, expect, it } from "vitest";
import { Box3, Vector3 } from "three";
import { BALL_RADIUS } from "../world/fieldLayout";
import { makeBaseballVisual } from "./baseballMesh";

describe("procedural baseball", () => {
  it("builds a stitched ball about BALL_RADIUS across", () => {
    const ball = makeBaseballVisual();
    expect(ball.name).toBe("visual");
    expect(ball.children.length).toBeGreaterThanOrEqual(3);
    const size = new Box3().setFromObject(ball).getSize(new Vector3());
    const r = Math.max(size.x, size.y, size.z) * 0.5;
    expect(r).toBeGreaterThan(BALL_RADIUS * 0.95);
    expect(r).toBeLessThan(BALL_RADIUS * 1.2);
  });
});
