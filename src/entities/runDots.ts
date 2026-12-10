import * as THREE from "three";
import type { XZ } from "../world/fieldLayout";

const EAT_RADIUS = 3.5;

const gold = new THREE.MeshLambertMaterial({
  color: 0xffd65c,
  emissive: 0xb8860b,
  emissiveIntensity: 0.45,
});
const rim = new THREE.MeshLambertMaterial({
  color: 0xd4a017,
  emissive: 0x8a5a00,
  emissiveIntensity: 0.25,
});
const stamp = new THREE.MeshLambertMaterial({
  color: 0xc47a12,
  emissive: 0x6a3e00,
  emissiveIntensity: 0.2,
});

function starShape(outer = 0.38, inner = 0.16, points = 5): THREE.Shape {
  const s = new THREE.Shape();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = -Math.PI / 2 + (i * Math.PI) / points;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) s.moveTo(x, y);
    else s.lineTo(x, y);
  }
  s.closePath();
  return s;
}

function makeCoin(): THREE.Group {
  const g = new THREE.Group();
  g.name = "coin";

  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.78, 0.16, 22), gold);
  body.rotation.z = Math.PI / 2;
  body.castShadow = true;
  body.raycast = () => {};

  const edge = new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.07, 8, 22), rim);
  edge.rotation.y = Math.PI / 2;
  edge.castShadow = true;
  edge.raycast = () => {};

  const starGeo = new THREE.ShapeGeometry(starShape());
  const faceA = new THREE.Mesh(starGeo, stamp);
  faceA.position.x = 0.09;
  faceA.rotation.y = Math.PI / 2;
  faceA.raycast = () => {};
  const faceB = new THREE.Mesh(starGeo, stamp);
  faceB.position.x = -0.09;
  faceB.rotation.y = -Math.PI / 2;
  faceB.raycast = () => {};

  g.add(body, edge, faceA, faceB);
  return g;
}

export class RunDots {
  readonly group = new THREE.Group();
  private pellets: { mesh: THREE.Object3D; x: number; z: number; eaten: boolean }[] = [];

  rebuild(points: XZ[]) {
    for (const p of this.pellets) this.group.remove(p.mesh);
    this.pellets = [];
    for (const pt of points) {
      const mesh = makeCoin();
      mesh.position.set(pt.x, 0.95, pt.z);
      this.group.add(mesh);
      this.pellets.push({ mesh, x: pt.x, z: pt.z, eaten: false });
    }
  }

  eatAt(x: number, z: number): number {
    let n = 0;
    for (const p of this.pellets) {
      if (p.eaten) continue;
      if (Math.hypot(p.x - x, p.z - z) > EAT_RADIUS) continue;
      p.eaten = true;
      p.mesh.visible = false;
      n++;
    }
    return n;
  }

  tick(time: number) {
    for (let i = 0; i < this.pellets.length; i++) {
      const p = this.pellets[i];
      if (p.eaten) continue;
      p.mesh.position.y = 0.95 + Math.sin(time * 5.2 + i * 0.85) * 0.16;
      p.mesh.rotation.y = time * 2.4 + i * 0.4;
    }
  }

  setVisible(on: boolean) {
    this.group.visible = on;
  }

  get remaining() {
    return this.pellets.filter((p) => !p.eaten).length;
  }
}
