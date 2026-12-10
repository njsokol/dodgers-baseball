import * as THREE from "three";
import { COLORS } from "../world/fieldLayout";
import { clonePlayerVisual } from "../world/loadModels";
import { makeRingMesh } from "../shaders/ring";
import { makeSelectSwirlMesh } from "../shaders/swirl";
import { applyPlayerVisual, CATCH_RING_OUTER } from "../tune/applyVisual";
import { BAT_CROSSES_PLATE_FRAC } from "../sim/swingTiming";
import { DEFAULT_TUNE, getTune } from "../tune/visualTune";

const CATCH_RING_SIZE =
  (DEFAULT_TUNE.catchRadius * 2) / (DEFAULT_TUNE.kidScale * CATCH_RING_OUTER);

function lambert(color: number) {
  return new THREE.MeshLambertMaterial({ color });
}

function faceted(radius: number, detail = 1) {
  return new THREE.IcosahedronGeometry(radius, detail);
}

function kidColors(team: "home" | "away") {
  const home = team === "home";
  return {
    home,
    jersey: lambert(home ? 0x1e6fd9 : 0xef3e42),
    pants: lambert(COLORS.white),
    cap: lambert(home ? 0x1a4e9c : 0xef3e42),
    brim: lambert(home ? 0xf4f4f4 : 0x9e1111),
    skin: lambert(0xffc89a),
    hair: lambert(0x5a3a28),
    shoe: lambert(0x1c1c1c),
    trim: lambert(0xffffff),
  };
}

function makeFace(head: THREE.Group) {
  const eyeMat = lambert(0x1a1a1a);
  const eye = (x: number) => {
    const m = new THREE.Mesh(faceted(0.11, 1), eyeMat);
    m.position.set(x, 0.08, 0.58);
    m.castShadow = true;
    return m;
  };
  const blushMat = lambert(0xf4a0a0);
  const blush = (x: number) => {
    const m = new THREE.Mesh(new THREE.CircleGeometry(0.12, 8), blushMat);
    m.position.set(x, -0.12, 0.62);
    return m;
  };
  const smile = new THREE.Mesh(
    new THREE.TorusGeometry(0.16, 0.035, 6, 10, Math.PI),
    lambert(0x8a3a3a),
  );
  smile.position.set(0, -0.22, 0.6);
  smile.rotation.set(0.15, 0, Math.PI);
  head.add(eye(-0.22), eye(0.22), blush(-0.38), blush(0.38), smile);
}

function buildKidHead(team: "home" | "away") {
  const { home, cap, brim, skin, hair } = kidColors(team);
  const head = new THREE.Group();
  head.name = "kidHead";
  const skull = new THREE.Mesh(faceted(0.72, 2), skin);
  skull.scale.set(1, 0.95, 1.02);
  skull.castShadow = true;
  const hairMesh = new THREE.Mesh(faceted(0.74, 1), hair);
  hairMesh.position.set(0, 0.02, -0.12);
  hairMesh.scale.set(1, 0.7, 0.85);
  const capMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(home ? 0.74 : 0.8, home ? 0.82 : 0.9, home ? 0.46 : 0.54, home ? 8 : 12),
    cap,
  );
  capMesh.position.y = home ? 0.48 : 0.52;
  capMesh.castShadow = true;
  const brimMesh = new THREE.Mesh(
    new THREE.BoxGeometry(home ? 0.78 : 0.9, home ? 0.08 : 0.12, home ? 0.72 : 0.78),
    brim,
  );
  brimMesh.position.set(0, home ? 0.32 : 0.28, home ? 0.5 : 0.55);
  const extras: THREE.Object3D[] = [];
  if (!home) {
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.16, 0.18), lambert(0xb11414));
    guard.position.set(0, 0.18, 0.74);
    guard.castShadow = true;
    const cheekL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.18, 0.42), lambert(0x8a1212));
    cheekL.position.set(-0.42, 0.12, 0.58);
    cheekL.rotation.z = 0.35;
    const cheekR = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.18, 0.42), lambert(0x8a1212));
    cheekR.position.set(0.42, 0.12, 0.58);
    cheekR.rotation.z = -0.35;
    extras.push(guard, cheekL, cheekR);
  }
  makeFace(head);
  head.add(hairMesh, skull, capMesh, brimMesh, ...extras);
  return head;
}

function findBone(root: THREE.Object3D, suffix: string): THREE.Bone | undefined {
  const re = new RegExp(`${suffix}$`, "i");
  let found: THREE.Bone | undefined;
  root.traverse((obj) => {
    if (!(obj as THREE.Bone).isBone) return;
    if (re.test(obj.name)) found = obj as THREE.Bone;
  });
  return found;
}

function hideMixamoSkin(root: THREE.Object3D) {
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    obj.visible = false;
    obj.castShadow = false;
    obj.raycast = () => {};
  });
}

function addLimb(
  from: THREE.Object3D,
  to: THREE.Object3D,
  radiusWorld: number,
  mat: THREE.Material,
) {
  from.updateWorldMatrix(true, false);
  to.updateWorldMatrix(true, false);
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  from.getWorldPosition(a);
  to.getWorldPosition(b);
  const len = a.distanceTo(b);
  const mesh = new THREE.Mesh(
    new THREE.CapsuleGeometry(radiusWorld, Math.max(0.01, len * 0.82), 3, 6),
    mat,
  );
  mesh.castShadow = true;
  mesh.position.copy(a).lerp(b, 0.5);
  const dir = b.clone().sub(a);
  if (dir.lengthSq() > 1e-8) {
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  }
  from.attach(mesh);
}

function addBall(parent: THREE.Object3D, radiusWorld: number, mat: THREE.Material, alongYWorld = 0) {
  parent.updateWorldMatrix(true, false);
  const mesh = new THREE.Mesh(faceted(radiusWorld, 1), mat);
  mesh.castShadow = true;
  const origin = new THREE.Vector3();
  parent.getWorldPosition(origin);
  const up = new THREE.Vector3(0, 1, 0).transformDirection(parent.matrixWorld).normalize();
  mesh.position.copy(origin).addScaledVector(up, alongYWorld);
  parent.attach(mesh);
  return mesh;
}

/** Hide the Mixamo body mesh and hang the cartoon kid on the same skeleton. */
export function dressMixamoWithKid(model: THREE.Object3D, opts: { team: "home" | "away" }) {
  hideMixamoSkin(model);
  model.updateMatrixWorld(true);
  const { jersey, pants, skin, shoe, trim } = kidColors(opts.team);
  const hips = findBone(model, "Hips");
  const spine = findBone(model, "Spine");
  const spine2 = findBone(model, "Spine2") ?? findBone(model, "Spine1") ?? spine;
  const neck = findBone(model, "Neck");
  const headBone = findBone(model, "Head");
  if (hips && spine) addLimb(hips, spine, 1.45, jersey);
  if (spine && (spine2 ?? neck)) addLimb(spine, (spine2 ?? neck)!, 1.55, jersey);
  if (spine2 && neck) addLimb(spine2, neck, 1.25, jersey);
  if (neck && headBone) {
    addLimb(neck, headBone, 0.55, trim);
  }
  if (headBone) {
    headBone.updateWorldMatrix(true, false);
    const head = buildKidHead(opts.team);
    head.scale.setScalar(2.15 / 0.72);
    const origin = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    headBone.getWorldPosition(origin);
    headBone.getWorldQuaternion(quat);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(quat);
    const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(quat);
    head.position.copy(origin).addScaledVector(up, 0.9).addScaledVector(forward, 0.12);
    head.quaternion.copy(quat);
    head.rotateX(-0.18);
    headBone.attach(head);
  }
  const pairs: Array<[string, string, number, THREE.Material]> = [
    ["LeftArm", "LeftForeArm", 0.58, jersey],
    ["LeftForeArm", "LeftHand", 0.46, jersey],
    ["RightArm", "RightForeArm", 0.58, jersey],
    ["RightForeArm", "RightHand", 0.46, jersey],
    ["LeftUpLeg", "LeftLeg", 0.78, pants],
    ["LeftLeg", "LeftFoot", 0.58, pants],
    ["RightUpLeg", "RightLeg", 0.78, pants],
    ["RightLeg", "RightFoot", 0.58, pants],
  ];
  for (const [a, b, r, mat] of pairs) {
    const from = findBone(model, a);
    const to = findBone(model, b);
    if (from && to) addLimb(from, to, r, mat);
  }
  const leftHand = findBone(model, "LeftHand");
  const rightHand = findBone(model, "RightHand");
  if (leftHand) addBall(leftHand, 0.42, skin, 0.2);
  if (rightHand) addBall(rightHand, 0.42, skin, 0.2);
  for (const name of ["LeftFoot", "RightFoot"] as const) {
    const foot = findBone(model, name);
    if (!foot) continue;
    foot.updateWorldMatrix(true, false);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.32, 1.2), shoe);
    mesh.castShadow = true;
    const origin = new THREE.Vector3();
    foot.getWorldPosition(origin);
    const quat = new THREE.Quaternion();
    foot.getWorldQuaternion(quat);
    const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(quat);
    mesh.position.copy(origin).addScaledVector(forward, 0.28);
    mesh.position.y = 0.16;
    mesh.quaternion.copy(quat);
    foot.attach(mesh);
  }
}

export function makeKidMesh(opts: {
  label: string;
  team: "home" | "away";
  catchRing?: boolean;
  isBatter?: boolean;
  isRunner?: boolean;
}): THREE.Group {
  const model = clonePlayerVisual({ team: opts.team });
  if (model) return wrapPlayerModel(model, opts);

  const { jersey, pants, skin, shoe, trim } = kidColors(opts.team);

  const g = new THREE.Group();
  const body = new THREE.Group();
  body.name = "body";

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.62, 0.85, 3, 8), jersey);
  torso.position.y = 1.55;
  torso.castShadow = true;

  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.07, 6, 12), trim);
  collar.position.y = 2.12;
  collar.rotation.x = Math.PI / 2;

  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.9, 0.08), jersey);
  stripe.position.set(0.58, 0.85, 0);

  const leg = (x: number) => {
    const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 0.55, 3, 6), pants);
    m.position.set(x, 0.62, 0);
    m.castShadow = true;
    return m;
  };
  const foot = (x: number) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.22, 0.62), shoe);
    m.position.set(x, 0.14, 0.08);
    m.castShadow = true;
    return m;
  };

  const arm = (x: number, name: string) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, 1.95, 0);
    pivot.name = name;
    const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.7, 3, 6), jersey);
    m.position.set(0, -0.45, 0);
    m.castShadow = true;
    const hand = new THREE.Mesh(faceted(0.18, 1), skin);
    hand.position.set(0, -0.9, 0);
    pivot.add(m, hand);
    return pivot;
  };

  const head = buildKidHead(opts.team);
  head.position.y = 2.72;
  head.rotation.x = -0.42;

  const leftArm = arm(-0.78, "leftArm");
  const rightArm = arm(0.78, "rightArm");

  body.add(
    torso,
    collar,
    stripe,
    leg(-0.28),
    leg(0.28),
    foot(-0.28),
    foot(0.28),
    leftArm,
    rightArm,
    head,
  );

  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.85, 16),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28 }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.04;
  shadow.raycast = () => {};

  const catchRing = makeRingMesh(CATCH_RING_SIZE, 0xffe14a);
  catchRing.name = "catchRing";
  catchRing.raycast = () => {};
  catchRing.visible = false;
  const catchMat = catchRing.material as THREE.ShaderMaterial;
  catchMat.uniforms.uOpacity.value = 0.95;
  catchMat.uniforms.uInner.value = 0.78;
  catchMat.uniforms.uOuter.value = CATCH_RING_OUTER;

  const swirl = makeSelectSwirlMesh(2.2);
  swirl.name = "selectSwirl";

  const pick = new THREE.Mesh(
    new THREE.SphereGeometry(2.4, 8, 8),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }),
  );
  pick.position.y = 1.3;
  pick.name = "pick";

  g.add(shadow, body, catchRing, swirl, pick);
  g.userData.bob = 0;
  applyPlayerVisual(g);
  return g;
}

function wrapPlayerModel(
  model: THREE.Object3D,
  opts: { label: string; team: "home" | "away"; catchRing?: boolean; isBatter?: boolean; isRunner?: boolean },
): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Group();
  body.name = "body";
  model.name = "playerModel";
  body.add(model);
  const leftArm = new THREE.Group();
  leftArm.name = "leftArm";
  const rightArm = new THREE.Group();
  rightArm.name = "rightArm";
  body.add(leftArm, rightArm);

  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.85, 16),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28 }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.04;
  shadow.raycast = () => {};

  const catchRing = makeRingMesh((DEFAULT_TUNE.catchRadius * 2) / CATCH_RING_OUTER, 0xffe14a);
  catchRing.name = "catchRing";
  catchRing.raycast = () => {};
  catchRing.visible = false;
  const catchMat = catchRing.material as THREE.ShaderMaterial;
  catchMat.uniforms.uOpacity.value = 0.95;
  catchMat.uniforms.uInner.value = 0.78;
  catchMat.uniforms.uOuter.value = CATCH_RING_OUTER;

  const swirl = makeSelectSwirlMesh(7.4);
  swirl.name = "selectSwirl";

  const pick = new THREE.Mesh(
    new THREE.SphereGeometry(4.2, 8, 8),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }),
  );
  pick.position.y = 7.2;
  pick.name = "pick";

  g.add(shadow, body, catchRing, swirl, pick);
  g.userData.bob = 0;
  g.userData.gltfPlayer = true;
  applyPlayerVisual(g);
  g.userData.swing = 0;
  dressMixamoWithKid(model, { team: opts.team });
  hideBakedBats(model);
  attachHeldBat(model);
  setHeldBatVisible(g, !!opts.isBatter);
  bindClips(g, model);
  bindMixamo(g, model);
  return g;
}

function isBatName(name: string) {
  return /bat/i.test(name) && !/batch|combat|wombat/i.test(name);
}

/** Mixamo Ch36 has no bat mesh; other skins sometimes weld one to the hand. */
function hideBakedBats(root: THREE.Object3D) {
  root.traverse((obj) => {
    if (obj.name === "heldBat") return;
    if (isBatName(obj.name)) obj.visible = false;
  });
}

/**
 * Local +Y is along the bat. The high camera foreshortens a bat held down at the side,
 * so girth is scaled more than length. Length stays short of the ground.
 */
const HELD_BAT_LENGTH = 1.55;
const HELD_BAT_GIRTH = 5;

function makeHeldBat() {
  const wood = new THREE.MeshLambertMaterial({ color: 0x8b5a2b });
  const barrelMat = new THREE.MeshLambertMaterial({ color: 0xd4a05a });
  const bat = new THREE.Group();
  bat.name = "heldBat";
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.25, 22, 8), wood);
  handle.position.y = 12;
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 1.25, 48, 8), barrelMat);
  barrel.position.y = 46;
  const knob = new THREE.Mesh(new THREE.SphereGeometry(1.6, 8, 8), wood);
  knob.position.y = 0;
  handle.castShadow = barrel.castShadow = knob.castShadow = true;
  handle.raycast = barrel.raycast = knob.raycast = () => {};
  bat.add(handle, barrel, knob);
  bat.scale.set(HELD_BAT_GIRTH, HELD_BAT_LENGTH, HELD_BAT_GIRTH);
  return bat;
}

function attachHeldBat(model: THREE.Object3D) {
  if (model.getObjectByName("heldBat")) return;
  let hand: THREE.Object3D | undefined;
  model.traverse((obj) => {
    if (!(obj as THREE.Bone).isBone) return;
    if (/RightHand$/i.test(obj.name)) hand = obj;
  });
  if (!hand) return;
  const bat = makeHeldBat();
  hand.updateWorldMatrix(true, false);
  const localDown = new THREE.Vector3(0, -1, 0).transformDirection(
    new THREE.Matrix4().copy(hand.matrixWorld).invert(),
  );
  if (localDown.lengthSq() > 0.0001) {
    bat.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), localDown.normalize());
  }
  bat.position.set(0, 5, 0);
  hand.add(bat);
}

export function setHeldBatVisible(group: THREE.Group, visible: boolean) {
  const bat = group.getObjectByName("heldBat");
  if (bat) bat.visible = visible;
}

function boneKey(name: string): string {
  return name.replace(/^mixamorig[:_]?/i, "").replace(/\s+/g, "");
}

function bindMixamo(group: THREE.Group, model: THREE.Object3D) {
  const bones: Record<string, THREE.Object3D> = {};
  const rest: Record<string, { x: number; y: number; z: number; py: number }> = {};
  model.traverse((obj) => {
    if (!(obj as THREE.Bone).isBone) return;
    const key = boneKey(obj.name);
    if (!key) return;
    bones[key] = obj;
    rest[key] = { x: obj.rotation.x, y: obj.rotation.y, z: obj.rotation.z, py: obj.position.y };
  });
  if (!bones.Hips && !bones.LeftArm) return;
  group.userData.mixamo = bones;
  group.userData.mixamoRest = rest;
}

function pickClip(clips: THREE.AnimationClip[], keys: string[]): THREE.AnimationClip | undefined {
  const lower = clips.map((c) => ({ c, n: c.name.toLowerCase() }));
  for (const key of keys) {
    const hit = lower.find((x) => x.n.includes(key));
    if (hit) return hit.c;
  }
  return undefined;
}

export type PlayerClip = "pitch" | "hit" | "scoop";

function clipSpeed(kind: PlayerClip): number {
  const t = getTune();
  if (kind === "pitch") return t.animPitch;
  if (kind === "hit") return t.animHit;
  return t.animScoop;
}

const CLIP_FALLBACK: Record<PlayerClip, number> = {
  pitch: 1.15,
  hit: 0.42,
  scoop: 0.45,
};

export function clipContactDelay(kind: PlayerClip, clipDuration: number): number {
  const dur = Number.isFinite(clipDuration) ? clipDuration : CLIP_FALLBACK[kind];
  const t = getTune();
  const at = kind === "scoop" ? t.pickupGrabAt : kind === "pitch" ? t.throwReleaseAt : BAT_CROSSES_PLATE_FRAC;
  return Math.max(0, dur * at);
}

/** How long the clip takes to play at the current tune speed, without starting it. */
export function clipPlaybackSeconds(group: THREE.Group, kind: PlayerClip): number {
  const actions = group.userData.actions as Partial<Record<PlayerClip, THREE.AnimationAction>> | undefined;
  const action = actions?.[kind];
  const speed = clipSpeed(kind);
  const dur = action?.getClip().duration;
  if (!action || dur === undefined || !Number.isFinite(dur) || !(speed > 0)) return CLIP_FALLBACK[kind];
  return dur / speed;
}

/** Keep the last frame of these until the next clip (or until the player starts moving). */
const HOLD_END: Record<PlayerClip, boolean> = {
  pitch: false,
  hit: false,
  scoop: true,
};

function bindClips(group: THREE.Group, model: THREE.Object3D) {
  const clips = (model.userData.clips as THREE.AnimationClip[] | undefined) ?? [];
  if (!clips.length) return;
  const mixer = new THREE.AnimationMixer(model);
  const actions: Partial<Record<PlayerClip, THREE.AnimationAction>> = {};
  const pitch = pickClip(clips, ["pitch"]);
  const hit = pickClip(clips, ["hit", "swing", "bat"]);
  const scoop = pickClip(clips, ["scoop", "dive", "save"]);
  const runClip = pickClip(clips, ["run", "walk", "jog"]);
  if (pitch) actions.pitch = mixer.clipAction(pitch);
  if (hit) actions.hit = mixer.clipAction(hit);
  if (scoop) actions.scoop = mixer.clipAction(scoop);
  mixer.addEventListener("finished", (ev) => {
    const action = ev.action;
    if (group.userData.clipAction !== action) return;
    const kind = group.userData.clipKind as PlayerClip | undefined;
    group.userData.clipPlaying = kind && HOLD_END[kind] ? "held" : false;
    if (kind === "hit") setHeldBatVisible(group, false);
  });
  group.userData.mixer = mixer;
  group.userData.actions = actions;
  const idleClip = pickClip(clips, ["idle", "stand", "wait"]) ?? pickClip(clips, ["ready"]);
  const idle = idleClip ? mixer.clipAction(idleClip) : undefined;
  if (idle) {
    idle.setLoop(THREE.LoopRepeat, Infinity);
    idle.time = Math.random() * idle.getClip().duration;
    idle.play();
  }
  const run = runClip ? mixer.clipAction(runClip) : undefined;
  if (run) run.timeScale = getTune().animRun;
  if (idle) idle.timeScale = getTune().animIdle;
  group.userData.idleAction = idle;
  group.userData.runAction = run;
  group.userData.swingAction = actions.hit ?? null;
  group.userData.locomotion = idle ? "idle" : "rest";
  group.userData.clipPlaying = false;
}

export function playPlayerClip(group: THREE.Group, kind: PlayerClip): number {
  const mixer = group.userData.mixer as THREE.AnimationMixer | undefined;
  const actions = group.userData.actions as Partial<Record<PlayerClip, THREE.AnimationAction>> | undefined;
  const action = actions?.[kind];
  if (!mixer || !action) {
    if (kind === "hit") group.userData.swing = 0.42;
    return CLIP_FALLBACK[kind];
  }
  const idle = group.userData.idleAction as THREE.AnimationAction | undefined;
  const run = group.userData.runAction as THREE.AnimationAction | undefined;
  idle?.fadeOut(0.1);
  run?.fadeOut(0.1);
  for (const other of Object.values(actions)) {
    if (other && other !== action) other.fadeOut(0.08);
  }
  group.userData.locomotion = "clip";
  const speed = clipSpeed(kind);
  action.reset();
  action.setEffectiveWeight(1);
  action.timeScale = speed;
  action.setLoop(THREE.LoopOnce, 1);
  action.clampWhenFinished = true;
  action.play();
  group.userData.clipPlaying = true;
  group.userData.clipAction = action;
  group.userData.clipKind = kind;
  return action.getClip().duration / speed;
}

export function setKidSelected(group: THREE.Group, selected: boolean) {
  const swirl = group.getObjectByName("selectSwirl") as THREE.Mesh | undefined;
  if (swirl) swirl.visible = selected;
  const ring = group.getObjectByName("catchRing") as THREE.Mesh | undefined;
  if (ring) ring.visible = selected;
}

export function resetKidFx(group: THREE.Group) {
  setKidSelected(group, false);
  setKidHovered(group, false);
}

export function setKidHovered(group: THREE.Group, hovered: boolean) {
  const ring = group.getObjectByName("catchRing") as THREE.Mesh | undefined;
  const mat = ring?.material as THREE.ShaderMaterial | undefined;
  if (mat?.uniforms.uHover) mat.uniforms.uHover.value = hovered ? 1 : 0;
}

export function triggerBatSwing(group: THREE.Group) {
  playPlayerClip(group, "hit");
}

function setBone(
  bones: Record<string, THREE.Object3D>,
  rest: Record<string, { x: number; y: number; z: number; py: number }>,
  name: string,
  dx: number,
  dy = 0,
  dz = 0,
) {
  const b = bones[name];
  const r = rest[name];
  if (!b || !r) return;
  b.rotation.set(r.x + dx, r.y + dy, r.z + dz);
}

function animateMixamo(group: THREE.Group, moving: boolean, dt: number) {
  const bones = group.userData.mixamo as Record<string, THREE.Object3D> | undefined;
  const rest = group.userData.mixamoRest as
    | Record<string, { x: number; y: number; z: number; py: number }>
    | undefined;
  if (!bones || !rest) return false;
  group.userData.bob = (group.userData.bob as number) + dt * (moving ? 10 : 2.2);
  const t = group.userData.bob as number;
  let swing = (group.userData.swing as number) ?? 0;
  if (swing > 0) {
    swing = Math.max(0, swing - dt);
    group.userData.swing = swing;
  }
  const s = swing > 0 ? Math.sin((1 - swing / 0.42) * Math.PI) : 0;
  const a = Math.sin(t);
  if (moving) {
    setBone(bones, rest, "LeftUpLeg", a * 0.75);
    setBone(bones, rest, "RightUpLeg", -a * 0.75);
    setBone(bones, rest, "LeftLeg", Math.max(0, -a) * 0.85);
    setBone(bones, rest, "RightLeg", Math.max(0, a) * 0.85);
    setBone(bones, rest, "LeftArm", -a * 0.6, 0, 0.12);
    setBone(bones, rest, "RightArm", a * 0.6, 0, -0.12);
    setBone(bones, rest, "Spine", 0, a * 0.08, 0);
    if (bones.Hips && rest.Hips) bones.Hips.position.y = rest.Hips.py + Math.abs(a) * 0.018;
  } else {
    setBone(bones, rest, "LeftUpLeg", 0);
    setBone(bones, rest, "RightUpLeg", 0);
    setBone(bones, rest, "LeftLeg", 0.12);
    setBone(bones, rest, "RightLeg", 0.12);
    setBone(bones, rest, "LeftArm", Math.sin(t) * 0.05, 0, 0.18);
    setBone(bones, rest, "RightArm", -Math.sin(t) * 0.05, 0, -0.18);
    setBone(bones, rest, "Spine", 0.04 * Math.sin(t * 0.5), 0, 0);
    if (bones.Hips && rest.Hips) bones.Hips.position.y = rest.Hips.py;
  }
  if (s) {
    setBone(bones, rest, "RightArm", -s * 1.5, 0, -s * 0.35);
    setBone(bones, rest, "RightForeArm", -s * 0.6);
    setBone(bones, rest, "Spine", 0, s * 0.7, 0);
  }
  return true;
}

function animateGltfPlayer(group: THREE.Group, moving: boolean, dt: number) {
  if (animateMixamo(group, moving, dt)) return;
  const body = group.getObjectByName("body");
  if (!body) return;
  group.userData.bob = (group.userData.bob as number) + dt * (moving ? 11 : 2.4);
  const t = group.userData.bob as number;
  let swing = (group.userData.swing as number) ?? 0;
  if (swing > 0) {
    swing = Math.max(0, swing - dt);
    group.userData.swing = swing;
  }
  const swingAmt = swing > 0 ? Math.sin((1 - swing / 0.42) * Math.PI) : 0;
  if (moving) {
    const hop = Math.abs(Math.sin(t));
    body.position.y = hop * 0.42;
    body.rotation.x = -0.16;
    body.rotation.z = Math.sin(t) * 0.14;
    body.scale.set(1, 1 + Math.sin(t * 2) * 0.07, 1);
  } else {
    body.position.y = Math.sin(t) * 0.05;
    body.rotation.x = 0.03 * Math.sin(t * 0.5);
    body.rotation.z = 0.04 * Math.sin(t * 0.7);
    body.scale.set(1, 1 + Math.sin(t) * 0.02, 1);
  }
  body.rotation.y = swingAmt * 1.15;
}

function fadeLocomotion(group: THREE.Group, moving: boolean) {
  if (group.userData.clipPlaying === "held" && moving) group.userData.clipPlaying = false;
  if (group.userData.clipPlaying) return;
  const idle = group.userData.idleAction as THREE.AnimationAction | undefined;
  const run = group.userData.runAction as THREE.AnimationAction | undefined;
  const actions = group.userData.actions as Partial<Record<PlayerClip, THREE.AnimationAction>> | undefined;
  if (!idle && !run) return;
  const next = moving && run ? "run" : idle ? "idle" : "rest";
  if (group.userData.locomotion === next) return;
  group.userData.locomotion = next;
  for (const other of Object.values(actions ?? {})) other?.fadeOut(0.12);
  if (next === "run" && run) {
    run.reset();
    run.setLoop(THREE.LoopRepeat, Infinity);
    run.setEffectiveWeight(1);
    run.timeScale = getTune().animRun;
    run.play();
    idle?.crossFadeTo(run, 0.16, false);
  } else if (next === "idle" && idle) {
    idle.reset();
    idle.setLoop(THREE.LoopRepeat, Infinity);
    idle.setEffectiveWeight(1);
    idle.timeScale = getTune().animIdle;
    idle.play();
    run?.crossFadeTo(idle, 0.16, false);
  } else {
    run?.fadeOut(0.16);
    idle?.fadeOut(0.16);
  }
}

function applyLiveClipSpeeds(group: THREE.Group) {
  const t = getTune();
  const idle = group.userData.idleAction as THREE.AnimationAction | undefined;
  const run = group.userData.runAction as THREE.AnimationAction | undefined;
  if (idle) idle.timeScale = t.animIdle;
  if (run) run.timeScale = t.animRun;
  const kind = group.userData.clipKind as PlayerClip | undefined;
  const action = group.userData.clipAction as THREE.AnimationAction | undefined;
  if (kind && action && group.userData.clipPlaying) action.timeScale = clipSpeed(kind);
}

export function bobKid(group: THREE.Group, moving: boolean, dt: number) {
  const mixer = group.userData.mixer as THREE.AnimationMixer | undefined;
  if (mixer) {
    applyLiveClipSpeeds(group);
    fadeLocomotion(group, moving);
    mixer.update(dt);
    if (group.userData.clipPlaying) return;
    if (moving && group.userData.runAction) return;
    if (!moving && group.userData.idleAction) return;
  }
  if (group.userData.gltfPlayer || group.userData.mixamo) {
    animateGltfPlayer(group, moving, dt);
    return;
  }
  const speed = moving ? 14 : 0;
  group.userData.bob = (group.userData.bob as number) + dt * speed;
  const t = group.userData.bob as number;
  const bounce = moving ? Math.abs(Math.sin(t)) * 0.08 : 0;
  const body = group.getObjectByName("body");
  if (body) body.position.y = bounce;
  const left = group.getObjectByName("leftArm");
  const right = group.getObjectByName("rightArm");
  const swing = moving ? Math.sin(t) * 0.18 : 0;
  if (left) left.rotation.x = swing;
  if (right) right.rotation.x = -swing;
}

