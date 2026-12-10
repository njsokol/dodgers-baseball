import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { BALL_RADIUS } from "../world/fieldLayout";

/** Figure-8 baseball seam on a sphere (Thompson / Cassini approximation). */
function seamPoint(t: number, radius: number): THREE.Vector3 {
  const a = 0.44;
  const x = Math.sin(t) - a * Math.sin(3 * t);
  const y = Math.cos(t) + a * Math.cos(3 * t);
  const z = Math.sqrt(1 - a * a) * Math.sin(2 * t);
  return new THREE.Vector3(x, y, z).normalize().multiplyScalar(radius);
}

function seamFrame(t: number, radius: number) {
  const p = seamPoint(t, radius);
  const q = seamPoint(t + 0.01, radius);
  const tangent = q.sub(p).normalize();
  const normal = p.clone().normalize();
  const binormal = new THREE.Vector3().crossVectors(normal, tangent).normalize();
  return { p, tangent, normal, binormal };
}

export function makeBaseballVisual(): THREE.Group {
  const g = new THREE.Group();
  g.name = "visual";
  const r = BALL_RADIUS;

  const leather = new THREE.Mesh(
    new THREE.SphereGeometry(r, 28, 20),
    new THREE.MeshLambertMaterial({ color: 0xf4eee2 }),
  );
  leather.castShadow = true;
  g.add(leather);

  const segs = 128;
  const path: THREE.Vector3[] = [];
  for (let i = 0; i <= segs; i++) path.push(seamPoint((i / segs) * Math.PI * 2, r * 1.012));
  const seam = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(path, true), segs, r * 0.028, 5, true),
    new THREE.MeshLambertMaterial({ color: 0xddd4c6 }),
  );
  seam.castShadow = true;
  g.add(seam);

  const stitchMat = new THREE.MeshLambertMaterial({ color: 0xc41e26 });
  const bar = new THREE.CylinderGeometry(r * 0.018, r * 0.018, r * 0.16, 5);
  const geos: THREE.BufferGeometry[] = [];
  const pairs = 36;
  const yUp = new THREE.Vector3(0, 1, 0);
  const quat = new THREE.Quaternion();
  const mat = new THREE.Matrix4();
  const scale = new THREE.Vector3(1, 1, 1);
  for (let i = 0; i < pairs; i++) {
    const { p, tangent, binormal } = seamFrame((i / pairs) * Math.PI * 2, r * 1.038);
    for (const side of [-1, 1] as const) {
      const dir = binormal
        .clone()
        .multiplyScalar(side)
        .addScaledVector(tangent, 0.42)
        .normalize();
      quat.setFromUnitVectors(yUp, dir);
      mat.compose(p, quat, scale);
      const geo = bar.clone();
      geo.applyMatrix4(mat);
      geos.push(geo);
    }
  }
  const stitches = new THREE.Mesh(mergeGeometries(geos, false)!, stitchMat);
  stitches.castShadow = true;
  g.add(stitches);
  bar.dispose();
  for (const geo of geos) geo.dispose();

  return g;
}
