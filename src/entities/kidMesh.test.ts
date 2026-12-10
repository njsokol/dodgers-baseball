import { describe, expect, it } from "vitest";
import { Player } from "./Player";
import { Bone, Group, Mesh, SphereGeometry, BoxGeometry, MeshBasicMaterial } from "three";
import {
  bobKid,
  clipContactDelay,
  dressMixamoWithKid,
  makeKidMesh,
  playPlayerClip,
  setHeldBatVisible,
} from "./kidMesh";
import { patchTune, resetTune } from "../tune/visualTune";
import { BASES, CATCH_MAX_Y } from "../world/fieldLayout";
import { buildFencePolygon } from "../world/bounds";

describe("batter animation", () => {
  it("keeps the batter clean while still animating the arm motion", () => {
    const group = makeKidMesh({ label: "R", team: "away", isBatter: true } as any);
    const rightArm = group.getObjectByName("rightArm");

    expect(rightArm).toBeTruthy();
    const before = (rightArm as any).rotation.x;
    bobKid(group, true, 0.25);
    expect((rightArm as any).rotation.x).not.toBe(before);
    expect((group as any).children.some((child: any) => child.name === "bat")).toBe(false);
  });

  it("hides the Mixamo skin and hangs a cartoon head on the skeleton", () => {
    const root = new Group();
    const skin = new Mesh(new BoxGeometry(1, 2, 1), new MeshBasicMaterial());
    skin.name = "Ch36";
    const hips = new Bone();
    hips.name = "mixamorig1Hips";
    const spine = new Bone();
    spine.name = "mixamorig1Spine";
    spine.position.y = 1;
    const neck = new Bone();
    neck.name = "mixamorig1Neck";
    neck.position.y = 1;
    const head = new Bone();
    head.name = "mixamorig1Head";
    head.position.y = 0.5;
    hips.add(spine);
    spine.add(neck);
    neck.add(head);
    root.add(skin, hips);
    root.updateMatrixWorld(true);

    dressMixamoWithKid(root, { team: "home" });

    expect(skin.visible).toBe(false);
    expect(root.getObjectByName("kidHead")).toBeTruthy();
  });

  it("toggles a held bat without putting one on the fallback kid", () => {
    const group = makeKidMesh({ label: "R", team: "away", isBatter: true });
    expect(group.getObjectByName("heldBat")).toBeUndefined();
    const bat = new Mesh(new SphereGeometry(1), new MeshBasicMaterial());
    bat.name = "heldBat";
    group.add(bat);
    setHeldBatVisible(group, false);
    expect(bat.visible).toBe(false);
    setHeldBatVisible(group, true);
    expect(bat.visible).toBe(true);
    const dummy = new Group();
    expect(() => setHeldBatVisible(dummy as any, false)).not.toThrow();
  });

  it("returns a short fallback duration when Mixamo clips are missing", () => {
    const group = makeKidMesh({ label: "SS", team: "home" });
    expect(group.getObjectByName("badge")).toBeUndefined();
    expect(playPlayerClip(group, "hit")).toBeLessThan(1);
    expect(playPlayerClip(group, "scoop")).toBeLessThan(1);
    expect(playPlayerClip(group, "pitch")).toBeLessThan(2);
  });

  it("delays the ball until partway through scoop and throw clips", () => {
    const group = makeKidMesh({ label: "SS", team: "home" });
    const scoop = playPlayerClip(group, "scoop");
    const pitch = playPlayerClip(group, "pitch");
    expect(clipContactDelay("scoop", scoop)).toBeGreaterThan(0);
    expect(clipContactDelay("scoop", scoop)).toBeLessThan(scoop);
    expect(clipContactDelay("pitch", pitch)).toBeGreaterThan(0);
    expect(clipContactDelay("pitch", pitch)).toBeLessThan(pitch);
  });

  it("uses admin timing fractions for pickup and throw", () => {
    patchTune({ pickupGrabAt: 0.2, throwReleaseAt: 0.8 });
    expect(clipContactDelay("scoop", 1)).toBeCloseTo(0.2);
    expect(clipContactDelay("pitch", 1)).toBeCloseTo(0.8);
    resetTune();
  });

  it("faces the next base while a runner is standing on a bag", () => {
    const player = new Player({
      id: "runner",
      team: "away",
      label: "R",
      x: BASES["1B"].x,
      z: BASES["1B"].z,
      isRunner: true,
    });
    player.onBase = "1B";
    player.runnerDest = "2B";
    player.step(0.016, buildFencePolygon());

    const target = BASES["2B"];
    const expected = Math.atan2(target.x - player.mesh.position.x, target.z - player.mesh.position.z);
    expect(player.mesh.rotation.y).toBeCloseTo(expected, 4);
  });

  it("does not track a popup until the ball drops into catch height", () => {
    const player = new Player({
      id: "cf",
      team: "home",
      label: "CF",
      x: 0,
      z: -40,
    });
    player.chaseBall = true;
    player.target = null;
    const fence = buildFencePolygon();
    const overhead = { x: 30, z: -70 };

    player.step(0.5, fence, overhead, CATCH_MAX_Y + 4);
    expect(player.mesh.position.x).toBeCloseTo(0, 4);
    expect(player.mesh.position.z).toBeCloseTo(-40, 4);

    player.step(0.5, fence, overhead, CATCH_MAX_Y);
    expect(player.mesh.position.x).toBeGreaterThan(0);
    expect(player.mesh.position.z).toBeLessThan(-40);
  });
});
