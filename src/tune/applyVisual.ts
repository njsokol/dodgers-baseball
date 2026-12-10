import type { Object3D } from "three";
import { DEFAULT_TUNE, getTune } from "./visualTune";

/** Catch ring shader uses this as the outer UV radius. */
export const CATCH_RING_OUTER = 0.95;

export function applyPlayerVisual(group: Object3D) {
  const t = getTune();
  const wrapScale = group.userData.gltfPlayer
    ? t.playerHeight / DEFAULT_TUNE.playerHeight
    : t.kidScale;
  group.scale.setScalar(wrapScale);
  const ring = group.getObjectByName("catchRing");
  if (!ring) return;
  const desiredWorld = (t.catchRadius * 2) / CATCH_RING_OUTER;
  const builtWorld = (DEFAULT_TUNE.catchRadius * 2) / CATCH_RING_OUTER;
  const builtLocal = group.userData.gltfPlayer ? builtWorld : builtWorld / DEFAULT_TUNE.kidScale;
  const denom = wrapScale * builtLocal;
  ring.scale.setScalar(denom > 0 ? desiredWorld / denom : 1);
}

export function applyBallVisual(mesh: Object3D) {
  const vis = mesh.getObjectByName("visual");
  if (!vis) return;
  vis.scale.setScalar(getTune().ballRadius / DEFAULT_TUNE.ballRadius);
}
