import * as THREE from "three";
import { FBXLoader } from "three/addons/loaders/FBXLoader.js";
import { clone as cloneSkinned } from "three/addons/utils/SkeletonUtils.js";
import { asset } from "../assets/url";
import { DEFAULT_TUNE } from "../tune/visualTune";

let playerSource: THREE.Object3D | null = null;
let playerClips: THREE.AnimationClip[] = [];
let loadPromise: Promise<void> | null = null;

function lambertKeepMaps(mat: THREE.Material): THREE.MeshLambertMaterial {
  const src = mat as THREE.MeshStandardMaterial;
  const next = new THREE.MeshLambertMaterial({
    color: src.color?.clone() ?? new THREE.Color(0xffffff),
    map: src.map ?? null,
    transparent: src.transparent,
    opacity: src.opacity,
    side: THREE.DoubleSide,
  });
  next.name = src.name ?? mat.name ?? "";
  return next;
}

function convertMaterials(root: THREE.Object3D) {
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    obj.castShadow = true;
    obj.receiveShadow = true;
    if (Array.isArray(obj.material)) {
      obj.material = obj.material.map(lambertKeepMaps);
    } else {
      obj.material = lambertKeepMaps(obj.material);
    }
  });
}

function visibleBox(root: THREE.Object3D): THREE.Box3 {
  const box = new THREE.Box3();
  root.updateMatrixWorld(true);
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || !obj.visible) return;
    box.expandByObject(obj);
  });
  return box;
}

function fitToHeight(root: THREE.Object3D, targetHeight: number) {
  const box = visibleBox(root);
  const size = box.getSize(new THREE.Vector3());
  const h = size.y || 1;
  const s = targetHeight / h;
  root.scale.multiplyScalar(s);
  const fitted = visibleBox(root);
  root.position.x -= (fitted.min.x + fitted.max.x) / 2;
  root.position.z -= (fitted.min.z + fitted.max.z) / 2;
  root.position.y -= fitted.min.y;
}

function cloneMaterials(root: THREE.Object3D) {
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (Array.isArray(obj.material)) {
      obj.material = obj.material.map((m) => m.clone());
    } else {
      obj.material = obj.material.clone();
    }
  });
}

function tintTeam(root: THREE.Object3D, team: "home" | "away") {
  const tint = new THREE.Color(team === "home" ? 0xc8dcff : 0xffc8c8);
  const jersey = /body|shirt|jersey|suit|top|cloth/i;
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const mat = obj.material as THREE.MeshLambertMaterial;
    const label = `${mat.name} ${obj.name}`;
    if (!jersey.test(label)) return;
    mat.color.lerp(tint, 0.35);
  });
}

export function hasPlayerModel(): boolean {
  return playerSource !== null;
}

function modelUrl(file: string) {
  return encodeURI(asset(`models/${file}`));
}

function clipUrl(file: string) {
  return encodeURI(asset(`models/animations/${file}`));
}

function makeInPlace(clip: THREE.AnimationClip) {
  clip.tracks = clip.tracks.filter((t) => !/hips\.position$/i.test(t.name.replace(/:/g, "")));
}

function boneLookup(root: THREE.Object3D) {
  const map = new Map<string, string>();
  root.traverse((obj) => {
    if (!(obj as THREE.Bone).isBone) return;
    const name = obj.name;
    map.set(name.toLowerCase(), name);
    map.set(name.replace(/^mixamorig[:_]?/i, "").toLowerCase(), name);
  });
  return map;
}

function remapMixamoClip(clip: THREE.AnimationClip, root: THREE.Object3D) {
  const bones = boneLookup(root);
  if (bones.size === 0) return clip;
  const tracks: THREE.KeyframeTrack[] = [];
  for (const track of clip.tracks) {
    const dot = track.name.lastIndexOf(".");
    if (dot < 0) continue;
    const node = track.name.slice(0, dot);
    const prop = track.name.slice(dot + 1);
    const actual =
      bones.get(node.toLowerCase()) ??
      bones.get(node.replace(/^mixamorig[:_]?/i, "").toLowerCase());
    if (!actual) continue;
    track.name = `${actual}.${prop}`;
    tracks.push(track);
  }
  clip.tracks = tracks;
  return clip;
}

function disposeTree(root: THREE.Object3D) {
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    obj.geometry.dispose();
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const m of mats) {
      const mat = m as THREE.MeshLambertMaterial;
      mat.map?.dispose();
      mat.dispose();
    }
  });
}

async function loadClip(
  fbx: FBXLoader,
  file: string,
  name: string,
  target: THREE.Object3D,
): Promise<THREE.AnimationClip | null> {
  const obj = await fbx.loadAsync(clipUrl(file));
  const clip = (obj.animations ?? []).find((c) => c.duration > 0.1) ?? null;
  disposeTree(obj);
  if (!clip) return null;
  clip.name = name;
  remapMixamoClip(clip, target);
  makeInPlace(clip);
  return clip;
}

export function clonePlayerVisual(opts: { team: "home" | "away" }): THREE.Object3D | null {
  if (!playerSource) return null;
  const clone = cloneSkinned(playerSource);
  cloneMaterials(clone);
  tintTeam(clone, opts.team);
  fitToHeight(clone, DEFAULT_TUNE.playerHeight);
  clone.userData.clips = playerClips;
  return clone;
}

function stripFbxExtras(root: THREE.Object3D) {
  const drop: THREE.Object3D[] = [];
  root.traverse((obj) => {
    if (obj instanceof THREE.Camera || obj instanceof THREE.Light) drop.push(obj);
    const n = obj.name.toLowerCase();
    if (/(^|_)(grid|ground|plane|floor|camera|light)($|_)/i.test(n)) drop.push(obj);
  });
  for (const obj of drop) obj.parent?.remove(obj);
}

export async function preloadGameModels(): Promise<void> {
  if (playerSource) return;
  if (loadPromise) return loadPromise;
  loadPromise = (async () => {
    const fbx = new FBXLoader();
    try {
      const player = await fbx.loadAsync(modelUrl("Ch36_nonPBR.fbx"));
      stripFbxExtras(player);
      convertMaterials(player);
      playerSource = player;
    } catch (err) {
      console.warn("Could not load Mixamo player", err);
    }
    if (!playerSource) return;
    const clips: Array<[string, string]> = [
      ["Baseball Pitching.fbx", "pitch"],
      ["Baseball Hit.fbx", "hit"],
      ["Running.fbx", "run"],
      ["Idle.fbx", "idle"],
      ["Goalkeeper Idle.fbx", "ready"],
      ["Goalkeeper Scoop.fbx", "scoop"],
    ];
    const loaded = await Promise.all(
      clips.map(async ([file, name]) => {
        try {
          return await loadClip(fbx, file, name, playerSource!);
        } catch (err) {
          console.warn(`Could not load clip ${file}`, err);
          return null;
        }
      }),
    );
    for (const clip of loaded) if (clip) playerClips.push(clip);
  })();
  try {
    await loadPromise;
  } finally {
    if (!playerSource) loadPromise = null;
  }
}
