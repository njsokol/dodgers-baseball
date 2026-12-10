import * as THREE from "three";
import { bobKid, makeKidMesh, setHeldBatVisible, setKidHovered, setKidSelected } from "./kidMesh";
import { clampToPolygon, type Point } from "../world/bounds";
import { BASES, CATCH_MAX_Y, type BaseId, type PositionId } from "../world/fieldLayout";
import { getTune } from "../tune/visualTune";

export class Player {
  readonly id: string;
  readonly mesh: THREE.Group;
  readonly team: "home" | "away";
  positionId?: PositionId;
  isRunner = false;
  isBatter = false;
  hasBall = false;
  chaseBall = false;
  /** Stay on the fly-ball landing mark until the catch or a new order. */
  campLanding = false;
  covering?: BaseId;
  /** Base this runner legally occupies (undefined while the batter is still running). */
  onBase?: BaseId;
  runnerDest?: BaseId;
  speed: number;
  target: THREE.Vector3 | null = null;
  reachedBase = false;
  called = false;
  scored = false;

  constructor(opts: {
    id: string;
    team: "home" | "away";
    label: string;
    x: number;
    z: number;
    positionId?: PositionId;
    isRunner?: boolean;
    isBatter?: boolean;
    speed?: number;
  }) {
    this.id = opts.id;
    this.team = opts.team;
    this.positionId = opts.positionId;
    this.isRunner = opts.isRunner ?? false;
    this.isBatter = opts.isBatter ?? false;
    this.speed = opts.speed ?? (this.isRunner ? 16 : 24);
    this.mesh = makeKidMesh({
      label: opts.label,
      team: opts.team,
      catchRing: !this.isRunner,
      isBatter: this.isBatter,
      isRunner: this.isRunner,
    });
    this.mesh.position.set(opts.x, 0, opts.z);
    this.mesh.userData.playerId = opts.id;
    this.mesh.userData.kind = this.isRunner ? "runner" : "fielder";
    this.lookAt(0, 0);
  }

  get xz(): Point {
    return { x: this.mesh.position.x, z: this.mesh.position.z };
  }

  setSelected(on: boolean) {
    setKidSelected(this.mesh, on);
  }

  setHovered(on: boolean) {
    setKidHovered(this.mesh, on);
  }

  setHoldingBat(on: boolean) {
    setHeldBatVisible(this.mesh, on);
  }

  lookAt(x: number, z: number) {
    const dx = x - this.mesh.position.x;
    const dz = z - this.mesh.position.z;
    if (dx * dx + dz * dz > 0.02) {
      this.mesh.rotation.y = Math.atan2(dx, dz);
    }
  }

  faceBase(base: BaseId | null | undefined) {
    if (!base) return;
    const bag = BASES[base];
    this.lookAt(bag.x, bag.z);
  }

  step(dt: number, fence: Point[], ballXZ?: Point, ballY?: number) {
    let goal = this.target;
    const ballIsLow = ballY === undefined || ballY <= CATCH_MAX_Y;
    if (this.chaseBall && ballXZ && ballIsLow) {
      goal = new THREE.Vector3(ballXZ.x, 0, ballXZ.z);
    }
    let moving = false;
    if (goal) {
      const dx = goal.x - this.mesh.position.x;
      const dz = goal.z - this.mesh.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.6) {
        this.target = this.chaseBall ? this.target : null;
        if (!this.chaseBall) this.target = null;
      } else {
        moving = true;
        const step = Math.min(dist, this.speed * dt);
        this.mesh.position.x += (dx / dist) * step;
        this.mesh.position.z += (dz / dist) * step;
        this.lookAt(goal.x, goal.z);
      }
    }
    if (!moving && this.isRunner && this.runnerDest && this.onBase) {
      this.faceBase(this.runnerDest);
    }
    const clamped = clampToPolygon(this.xz, fence, getTune().playerRadius + 0.4);
    this.mesh.position.x = clamped.x;
    this.mesh.position.z = clamped.z;
    bobKid(this.mesh, moving, dt);
  }

  distTo(p: Point): number {
    return Math.hypot(this.mesh.position.x - p.x, this.mesh.position.z - p.z);
  }
}
