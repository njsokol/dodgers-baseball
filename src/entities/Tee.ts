import * as THREE from "three";
import { HOME } from "../world/fieldLayout";
import { DEFAULT_TUNE, getTune } from "../tune/visualTune";

export class Tee {
  readonly group = new THREE.Group();

  constructor() {
    const cupY = Math.max(0.5, DEFAULT_TUNE.teeBallY - 0.7);
    const stemH = Math.max(0.4, cupY - 0.1);
    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.28, stemH, 10),
      new THREE.MeshLambertMaterial({ color: 0x22262c }),
    );
    stem.position.y = stemH / 2;
    stem.castShadow = true;
    const cup = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.32, 0.28, 12),
      new THREE.MeshLambertMaterial({ color: 0xef3e42 }),
    );
    cup.position.y = cupY;
    cup.castShadow = true;
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(1.1, 1.3, 0.22, 12),
      new THREE.MeshLambertMaterial({ color: 0x1a1a1a }),
    );
    base.position.y = 0.12;
    base.receiveShadow = true;
    this.group.add(base, stem, cup);
    this.group.position.set(HOME.x, 0, HOME.z - 0.35);
  }

  get ballRest(): THREE.Vector3 {
    return new THREE.Vector3(this.group.position.x, getTune().teeBallY, this.group.position.z);
  }
}
