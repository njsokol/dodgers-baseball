import { afterEach, describe, expect, it } from "vitest";
import { Group, Mesh, PlaneGeometry, MeshBasicMaterial } from "three";
import { applyBallVisual, applyPlayerVisual, CATCH_RING_OUTER } from "./applyVisual";
import { DEFAULT_TUNE, patchTune, resetTune } from "./visualTune";

afterEach(() => {
  resetTune();
});

describe("apply visual tune", () => {
  it("scales Mixamo players by height and keeps the catch ring world size", () => {
    const group = new Group();
    group.userData.gltfPlayer = true;
    const ring = new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial());
    ring.name = "catchRing";
    const built = (DEFAULT_TUNE.catchRadius * 2) / CATCH_RING_OUTER;
    ring.geometry = new PlaneGeometry(built, built);
    group.add(ring);

    const nextHeight = DEFAULT_TUNE.playerHeight + 2;
    patchTune({ playerHeight: nextHeight, catchRadius: DEFAULT_TUNE.catchRadius });
    applyPlayerVisual(group);
    expect(group.scale.x).toBeCloseTo(nextHeight / DEFAULT_TUNE.playerHeight);
    expect(ring.scale.x * group.scale.x).toBeCloseTo(1);
  });

  it("scales the baseball visual with ballRadius", () => {
    const mesh = new Group();
    const vis = new Group();
    vis.name = "visual";
    mesh.add(vis);
    patchTune({ ballRadius: DEFAULT_TUNE.ballRadius * 0.5 });
    applyBallVisual(mesh);
    expect(vis.scale.x).toBeCloseTo(0.5);
  });
});
