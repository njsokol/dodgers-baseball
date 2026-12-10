import * as THREE from "three";
import { VIEW_H, VIEW_W, VIEW_ASPECT } from "./view";
import { FpControls } from "./fpControls";
import { Diamond } from "../world/Diamond";
import { Stadium } from "../world/Stadium";
import { Player } from "../entities/Player";
import { clipContactDelay, playPlayerClip } from "../entities/kidMesh";
import { hasPlayerModel } from "../world/loadModels";
import { Ball } from "../entities/Ball";
import { Tee } from "../entities/Tee";
import { RunDots } from "../entities/runDots";
import { RunningHud } from "../ui/runningHud";
import { makeGlowMesh } from "../shaders/glow";
import { makeRingMesh } from "../shaders/ring";
import {
  PLATE_START,
  FIELDER_SPOTS,
  FIRST,
  HOME,
  MOUND,
  LH_BATTER_BOX,
  RH_BATTER_BOX,
  SECOND,
  CATCH_MAX_Y,
  HIT_TRAVEL,
  BASES,
  distXZ,
  type PositionId,
} from "../world/fieldLayout";
import { holderAtBase } from "../sim/rules";
import {
  CHECKPOINT_RADIUS,
  closestAlongPolyline,
  firstBagCorners,
  gradeRun,
  inLeftHandedBox,
  pickRunCall,
  pointAlongPolyline,
  sampleGuideDots,
  throughTrack,
  wrapAngle,
  type RunCall,
  type RunSample,
} from "../sim/running";
import { getTune, subscribeTune } from "../tune/visualTune";
import { applyBallVisual, applyPlayerVisual } from "../tune/applyVisual";

const FIXED_DT = 1 / 60;
const SPRINT = 22;
const FIELDER_SPEED = 19;
const FIELDERS: PositionId[] = ["P", "1B", "2B", "SS", "LF", "CF", "RF"];

export class RunningGame {
  readonly scene = new THREE.Scene();
  private readonly renderer: THREE.WebGLRenderer;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly diamond = new Diamond();
  private readonly stadium = new Stadium();
  private readonly ball = new Ball();
  private readonly tee = new Tee();
  private readonly hud: RunningHud;
  private readonly fp: FpControls;
  private readonly bat = new THREE.Group();
  private readonly boxGlow: THREE.Mesh;
  private readonly wrongGlow: THREE.Mesh;
  private readonly cornerGlow: THREE.Mesh;
  private readonly firstPad: THREE.Mesh;
  private readonly secondPad: THREE.Mesh;
  private readonly firstRing: THREE.Mesh;
  private readonly secondRing: THREE.Mesh;
  private readonly dots = new RunDots();
  private readonly canvas: HTMLCanvasElement;
  private readonly fielders: Player[] = [];
  private readonly batter: Player;
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2();
  private readonly proj = new THREE.Vector3();
  private ptrDown: { x: number; y: number } | null = null;
  private swingArmAt = 0;
  private swingDur = 0.42;
  private contactAt = 0.18;

  private running = false;
  private paused = false;
  private acc = 0;
  private elapsed = 0;
  private muted = false;
  private hintsOn = true;
  private score = 0;
  private phase: "approach" | "ready" | "swinging" | "running" | "done" = "approach";
  private call: RunCall = "through";
  private boxOk = false;
  private contact = false;
  private swingT = 0;
  private runT = 0;
  private callSaid = false;
  private samples: RunSample[] = [];
  private audio: AudioContext | null = null;
  private readonly kids: Player[] = [];
  private readonly unsubTune: () => void;
  private hitFirst = false;
  private firstFlash = 0;
  private forcedOut: "1B" | "2B" | null = null;
  private playBag: "1B" | "2B" | null = null;
  private clock = 0;
  private pendingPickup: { player: Player; at: number } | null = null;
  private pendingThrow: { holder: Player; target: THREE.Vector3; at: number } | null = null;
  private guidePoly = throughTrack();
  private lookHeld = false;
  private steerSnap = 0;
  private along = 0;
  private endHold = 0;
  readonly usesPlayerModel = hasPlayerModel();

  constructor(
    canvas: HTMLCanvasElement,
    hudRoot: HTMLElement,
    private readonly onBackToMenu: () => void,
  ) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(VIEW_W, VIEW_H, false);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene.background = new THREE.Color(0x6eb6ea);
    this.scene.fog = new THREE.Fog(0x6eb6ea, 70, 420);

    this.camera = new THREE.PerspectiveCamera(72, VIEW_ASPECT, 0.12, 900);
    this.scene.add(this.camera);

    this.addLights();
    this.scene.add(this.diamond.group);
    this.scene.add(this.stadium.group);
    this.scene.add(this.tee.group);
    this.scene.add(this.ball.mesh, this.ball.shadow, this.ball.trail.mesh);

    for (const pos of FIELDERS) {
      const spot = FIELDER_SPOTS[pos];
      const p = new Player({
        id: pos,
        team: "home",
        label: pos,
        x: spot.x,
        z: spot.z,
        positionId: pos,
        speed: FIELDER_SPEED,
      });
      this.fielders.push(p);
      this.kids.push(p);
      this.scene.add(p.mesh);
    }
    const coach = new Player({
      id: "coach",
      team: "home",
      label: "",
      x: FIRST.x + 14,
      z: FIRST.z + 10,
    });
    coach.lookAt(HOME.x, HOME.z);
    this.kids.push(coach);
    this.scene.add(coach.mesh);

    this.batter = new Player({
      id: "batter",
      team: "away",
      label: "",
      x: PLATE_START.x,
      z: PLATE_START.z,
      isBatter: true,
    });
    this.batter.lookAt(MOUND.x, MOUND.z);
    this.kids.push(this.batter);
    this.scene.add(this.batter.mesh);

    this.boxGlow = makeGlowMesh(12, 0x7dff7a);
    this.boxGlow.position.set(RH_BATTER_BOX.cx, 0.14, RH_BATTER_BOX.cz);
    this.wrongGlow = makeGlowMesh(12, 0xef3e42);
    this.wrongGlow.position.set(LH_BATTER_BOX.cx, 0.14, LH_BATTER_BOX.cz);
    const inside = firstBagCorners().inside;
    this.cornerGlow = makeGlowMesh(8, 0xffee66);
    this.cornerGlow.position.set(inside.x, 0.16, inside.z);

    this.firstPad = makeGlowMesh(22, 0x4dff88);
    this.firstPad.position.set(FIRST.x, 0.11, FIRST.z);
    this.secondPad = makeGlowMesh(22, 0x4dff88);
    this.secondPad.position.set(SECOND.x, 0.11, SECOND.z);
    this.firstRing = makeRingMesh(11, 0x7dff7a, true);
    this.firstRing.position.set(FIRST.x, 0.06, FIRST.z);
    this.secondRing = makeRingMesh(11, 0x7dff7a, true);
    this.secondRing.position.set(SECOND.x, 0.06, SECOND.z);
    this.scene.add(
      this.boxGlow,
      this.wrongGlow,
      this.cornerGlow,
      this.firstPad,
      this.secondPad,
      this.firstRing,
      this.secondRing,
      this.dots.group,
    );

    this.buildBat();
    this.camera.add(this.bat);

    this.fp = new FpControls(
      canvas,
      this.stadium.fencePoly,
      () => this.phase === "running" || this.phase === "done",
    );
    this.hud = new RunningHud(hudRoot, {
      onSwing: () => this.trySwing(),
      onNext: () => this.resetPlay(),
      onBackToMenu: () => this.onBackToMenu(),
      onMute: (on) => {
        this.muted = on;
      },
      onHints: (on) => {
        this.hintsOn = on;
      },
      onStick: (x, y) => this.fp.setStick(x, y),
    });

    window.addEventListener("keydown", this.onKey);
    canvas.addEventListener("pointerdown", this.onPtrDown);
    canvas.addEventListener("pointerup", this.onPtrUp);
    canvas.addEventListener("pointermove", this.onPtrMove);
    this.unsubTune = subscribeTune(() => this.applyTune());
    this.resetPlay();
    this.applyTune();
  }

  private eyeY() {
    return getTune().playerHeight * 0.76;
  }

  private applyTune() {
    for (const p of this.kids) applyPlayerVisual(p.mesh);
    applyBallVisual(this.ball.mesh);
    if (this.phase === "approach" || this.phase === "ready") this.placeBallOnTee();
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.paused = false;
    let last = performance.now();
    const loop = (now: number) => {
      if (!this.running) return;
      const raw = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!this.paused) this.acc += raw;
      while (this.acc >= FIXED_DT) {
        this.step(FIXED_DT);
        this.acc -= FIXED_DT;
      }
      this.elapsed = now / 1000;
      this.syncView();
      this.renderer.render(this.scene, this.camera);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  stop() {
    this.running = false;
    this.paused = true;
  }

  dispose() {
    this.stop();
    this.unsubTune();
    this.fp.dispose();
    window.removeEventListener("keydown", this.onKey);
    this.canvas.removeEventListener("pointerdown", this.onPtrDown);
    this.canvas.removeEventListener("pointerup", this.onPtrUp);
    this.canvas.removeEventListener("pointermove", this.onPtrMove);
    this.renderer.dispose();
  }

  private onKey = (e: KeyboardEvent) => {
    if (e.code === "Space") {
      e.preventDefault();
      this.trySwing();
    }
  };

  private resetPlay() {
    this.phase = "ready";
    this.call = pickRunCall();
    this.boxOk = true;
    this.contact = false;
    this.swingT = 0;
    this.swingDur = 0.42;
    this.contactAt = 0.18;
    this.runT = 0;
    this.callSaid = false;
    this.samples = [];
    this.hitFirst = false;
    this.firstFlash = 0;
    this.forcedOut = null;
    this.playBag = null;
    this.lookHeld = false;
    this.steerSnap = 0;
    this.along = 0;
    this.endHold = 0;
    this.ptrDown = null;
    this.swingArmAt = performance.now() + 450;
    this.clock = 0;
    this.pendingPickup = null;
    this.pendingThrow = null;
    this.ball.unfreeze();
    this.resetFielders();
    this.guidePoly = throughTrack();
    this.dots.rebuild(sampleGuideDots(this.guidePoly));
    this.dots.setVisible(false);
    this.fp.setPose(PLATE_START.x, PLATE_START.z, 0);
    this.batter.mesh.position.set(PLATE_START.x, 0, PLATE_START.z);
    this.batter.lookAt(MOUND.x, MOUND.z);
    this.batter.mesh.visible = true;
    this.bat.visible = false;
    this.placeBallOnTee();
    this.hud.clearCall();
    this.hud.setNextVisible(false);
    this.hud.setSwingVisible(true);
    this.hud.setScore(this.score);
    this.hud.setCoach("Tap the ball on the tee to swing.");
    this.bat.rotation.set(1.05, 0.35, 0.55);
    this.canvas.dataset.cursor = "ball";
  }

  private resetFielders() {
    if (this.ball.holder) this.ball.release();
    for (const f of this.fielders) {
      const spot = FIELDER_SPOTS[f.positionId!];
      f.mesh.position.set(spot.x, 0, spot.z);
      f.chaseBall = false;
      f.hasBall = false;
      f.covering = undefined;
      f.target = null;
      f.lookAt(HOME.x, HOME.z);
    }
  }

  private placeBallOnTee() {
    const rest = this.tee.ballRest;
    this.ball.release();
    this.ball.mode = "idle";
    this.ball.velocity.set(0, 0, 0);
    this.ball.mesh.position.copy(rest);
    this.ball.trail.clear();
  }

  private trySwing() {
    if (this.phase !== "ready" && this.phase !== "approach") return;
    if (performance.now() < this.swingArmAt) return;
    this.boxOk = true;
    this.phase = "swinging";
    this.swingT = 0;
    this.swingDur = playPlayerClip(this.batter.mesh, "hit");
    this.contactAt = clipContactDelay("hit", this.swingDur);
    this.hud.setSwingVisible(false);
    this.canvas.dataset.cursor = "default";
    this.beep(220, 0.08);
  }

  private onPtrDown = (e: PointerEvent) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    if (this.phase !== "ready" && this.phase !== "approach") return;
    this.ptrDown = { x: e.clientX, y: e.clientY };
  };

  private onPtrUp = (e: PointerEvent) => {
    const down = this.ptrDown;
    this.ptrDown = null;
    if (!down) return;
    if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 24) return;
    if (this.phase !== "ready" && this.phase !== "approach") return;
    this.trySwing();
  };

  private onPtrMove = (e: PointerEvent) => {
    if (this.phase !== "ready" && this.phase !== "approach") {
      this.canvas.dataset.cursor = "default";
      return;
    }
    this.canvas.dataset.cursor = this.pickBall(e) ? "ball" : "default";
  };

  private pickBall(e: PointerEvent): boolean {
    const rect = this.canvas.getBoundingClientRect();
    this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    if (this.raycaster.intersectObject(this.ball.mesh, true).length) return true;
    if (this.raycaster.intersectObject(this.tee.group, true).length) return true;
    this.proj.copy(this.ball.mesh.position).project(this.camera);
    const sx = (this.proj.x * 0.5 + 0.5) * rect.width;
    const sy = (-this.proj.y * 0.5 + 0.5) * rect.height;
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    return Math.hypot(sx - px, sy - py) < 64;
  }

  private step(dt: number) {
    this.clock += dt;
    this.resolveBallActions();
    this.batter.step(dt, this.stadium.fencePoly);

    if (this.phase === "swinging") {
      this.swingT += dt;
      if (!this.contact && this.swingT >= this.contactAt) {
        this.contact = true;
        this.launchBall();
        this.dots.setVisible(true);
        this.beep(520, 0.1);
      }
      if (this.swingT >= this.swingDur + 0.18) {
        this.phase = "running";
        this.runT = 0;
        this.guidePoly = throughTrack();
        this.along = closestAlongPolyline(this.guidePoly, { x: this.fp.x, z: this.fp.z });
        this.placeOnRail();
        this.batter.mesh.visible = false;
        this.bat.visible = true;
        this.hud.setCoach("Go! Run through first.");
      }
    }

    if (this.phase === "running") {
      this.runT += dt;
      this.stepRail(dt);
      const posNow = { x: this.fp.x, z: this.fp.z };
      this.samples.push(posNow);
      const eaten = this.dots.eatAt(this.fp.x, this.fp.z);
      if (eaten > 0) this.beep(920, 0.04);
      this.updateCheckpoints(posNow);
      if (!this.callSaid && this.runT > 0.55) {
        this.callSaid = true;
        this.hud.setCoach("Through the bag! Don't stop on first.");
        this.hud.showCall("safe", "THROUGH!");
        this.beep(440, 0.12);
      }
      this.autoSteer(dt);
      const placed = pointAlongPolyline(this.guidePoly, this.along);
      if (placed.along >= placed.total - 0.45) {
        this.endHold += dt;
        if (this.endHold > 0.35) this.finishPlay();
      } else if (this.runT > 14) this.finishPlay();
    } else if (this.phase === "done" && this.contact) {
      this.autoSteer(dt);
    }

    this.firstFlash = Math.max(0, this.firstFlash - dt);

    if (this.contact && this.phase !== "approach" && this.phase !== "ready") {
      this.updateDefense(dt);
    }

    this.ball.step(dt, this.stadium.fencePoly);
    const ballXZ = this.ball.xz;
    const ballY = this.ball.mesh.position.y;
    for (const f of this.fielders) f.step(dt, this.stadium.fencePoly, ballXZ, ballY);
    this.diamond.tick(this.elapsed);
    this.dots.tick(this.elapsed);
  }

  private autoSteer(dt: number) {
    const looking = this.fp.looking();
    if (looking) {
      this.lookHeld = true;
      return;
    }
    if (this.lookHeld) {
      this.lookHeld = false;
      this.steerSnap = 0.5;
    }
    this.steerSnap = Math.max(0, this.steerSnap - dt);

    const rail = pointAlongPolyline(this.guidePoly, this.along);
    const d = wrapAngle(rail.yaw - this.fp.yaw);
    const k = this.steerSnap > 0 ? 0.34 : this.runT < 0.85 ? 0.24 : 0.12;
    this.fp.yaw += d * Math.min(1, k * dt * 60);
    const wantPitch = 0.08;
    const pitchK = this.steerSnap > 0 ? 8 : 1.6;
    this.fp.pitch += (wantPitch - this.fp.pitch) * Math.min(1, pitchK * dt);
  }

  private placeOnRail() {
    const placed = pointAlongPolyline(this.guidePoly, this.along);
    this.fp.x = placed.point.x;
    this.fp.z = placed.point.z;
  }

  private stepRail(dt: number) {
    const fwd = this.fp.forward();
    let throttle = 1;
    if (fwd > 0.12) throttle = 1 + fwd * 0.28;
    if (fwd < -0.12) throttle = Math.max(0.2, 1 + fwd * 0.8);
    const placed = pointAlongPolyline(this.guidePoly, this.along);
    if (placed.along >= placed.total - 0.35) return;
    this.along += SPRINT * throttle * dt;
    this.placeOnRail();
  }

  private updateCheckpoints(pos: { x: number; z: number }) {
    if (!this.hitFirst && distXZ(pos, FIRST) <= CHECKPOINT_RADIUS) {
      this.hitFirst = true;
      this.firstFlash = 0.55;
      this.beep(780, 0.1);
    }
  }

  private fielderByPos(pos: PositionId): Player | undefined {
    return this.fielders.find((f) => f.positionId === pos);
  }

  private updateDefense(_dt: number) {
    this.updateChase();
    this.tryPickup();
    this.tryCompleteThrow();
    this.tryForceOut();
  }

  private updateChase() {
    if (this.pendingPickup || this.pendingThrow) return;
    if (this.ball.mode !== "inPlay") return;
    if (distXZ(this.ball.xz, HOME) < 8) return;
    let best: Player | null = null;
    let bestD = Infinity;
    for (const f of this.fielders) {
      if (f.hasBall) continue;
      const d = f.distTo(this.ball.xz);
      if (f.covering && d > 16) continue;
      if (d < bestD) {
        bestD = d;
        best = f;
      }
    }
    for (const f of this.fielders) {
      const chase = f === best;
      f.chaseBall = chase;
      if (chase) f.covering = undefined;
    }
    const bag = "1B";
    this.ensureCover(bag, best);
  }

  private ensureCover(bagId: "1B" | "2B", except: Player | null) {
    const bag = BASES[bagId];
    const preferred =
      bagId === "1B"
        ? (this.fielderByPos("1B") !== except ? this.fielderByPos("1B") : this.fielderByPos("P"))
        : (this.fielderByPos("2B") !== except ? this.fielderByPos("2B") : this.fielderByPos("SS"));
    const cover =
      preferred && preferred !== except && !preferred.hasBall
        ? preferred
        : this.fielders.find((f) => f !== except && !f.chaseBall && !f.hasBall);
    if (!cover) return;
    cover.covering = bagId;
    cover.chaseBall = false;
    if (cover.distTo(bag) > 2.2) cover.target = new THREE.Vector3(bag.x, 0, bag.z);
  }

  private resolveBallActions() {
    const pickup = this.pendingPickup;
    if (pickup && this.clock >= pickup.at) {
      this.pendingPickup = null;
      this.ball.hold(pickup.player);
      this.beep(520, 0.07);
      this.throwToPlay(pickup.player);
    }
    const thr = this.pendingThrow;
    if (thr && this.clock >= thr.at) {
      this.pendingThrow = null;
      if (thr.holder.hasBall) this.ball.throwTo(thr.target, 54);
    }
  }

  private tryPickup() {
    if (this.pendingPickup || this.pendingThrow) return;
    if (this.ball.mode !== "inPlay") return;
    if (distXZ(this.ball.xz, HOME) < HIT_TRAVEL) return;
    const y = this.ball.mesh.position.y;
    for (const f of this.fielders) {
      if (f.distTo(this.ball.xz) > getTune().catchRadius) continue;
      if (y > CATCH_MAX_Y) continue;
      this.ball.freeze();
      f.lookAt(this.ball.xz.x, this.ball.xz.z);
      const dur = playPlayerClip(f.mesh, "scoop");
      f.chaseBall = false;
      f.target = null;
      this.pendingPickup = { player: f, at: this.clock + clipContactDelay("scoop", dur) };
      return;
    }
  }

  private throwToPlay(holder: Player) {
    const bagId: "1B" | "2B" = "1B";
    const bag = BASES[bagId];
    this.playBag = bagId;
    holder.lookAt(bag.x, bag.z);
    if (holder.distTo(bag) < 12) {
      holder.covering = bagId;
      holder.target = new THREE.Vector3(bag.x, 0, bag.z);
      return;
    }
    this.ensureCover(bagId, holder);
    if (this.pendingThrow) return;
    const dur = playPlayerClip(holder.mesh, "pitch");
    this.pendingThrow = {
      holder,
      target: new THREE.Vector3(bag.x, 3.2, bag.z),
      at: this.clock + clipContactDelay("pitch", dur),
    };
  }

  private tryCompleteThrow() {
    if (this.ball.mode !== "throw" || !this.playBag) return;
    const bag = BASES[this.playBag];
    if (Math.hypot(this.ball.mesh.position.x - bag.x, this.ball.mesh.position.z - bag.z) > 8) return;
    const cover =
      this.fielders.find((f) => f.covering === this.playBag && f.distTo(bag) < 12) ??
      this.fielders.find((f) => f.distTo(bag) < 8);
    if (cover) {
      this.ball.hold(cover);
      cover.chaseBall = false;
      this.beep(700, 0.08);
    }
  }

  private tryForceOut() {
    if (this.phase !== "running" || this.forcedOut) return;
    if (!this.hitFirst && holderAtBase(this.ball, "1B", 6.5)) {
      this.forcedOut = "1B";
      this.finishPlay();
      return;
    }
  }

  private finishPlay() {
    if (this.phase === "done") return;
    this.phase = "done";
    const grade = gradeRun({
      call: this.call,
      samples: this.samples,
      boxOk: this.boxOk,
      contact: this.contact,
      forcedOut: this.forcedOut,
    });
    this.score += grade.points;
    this.hud.setScore(this.score);
    this.hud.setCoach(grade.note);
    this.hud.setNextVisible(true);
    this.hud.setSwingVisible(false);
    this.hud.showCall(grade.stamp, grade.stamp === "double" ? "DOUBLE!" : grade.stamp === "out" ? "OUT!" : "SAFE!");
  }

  private launchBall() {
    const rest = this.tee.ballRest;
    this.ball.mesh.position.copy(rest);
    this.ball.release();
    this.ball.mode = "inPlay";
    this.ball.velocity.set(-18, 8, -42);
    const first = this.fielderByPos("1B");
    if (first) {
      first.covering = "1B";
      first.target = new THREE.Vector3(FIRST.x, 0, FIRST.z);
    }
  }

  private syncView() {
    const running = this.phase === "running" || this.phase === "done";
    if (running) {
      const eye = this.eyeY();
      this.camera.position.set(this.fp.x, eye, this.fp.z);
      const look = new THREE.Vector3(
        this.fp.x + Math.sin(this.fp.yaw),
        eye - Math.tan(this.fp.pitch),
        this.fp.z - Math.cos(this.fp.yaw),
      );
      this.camera.up.set(0, 1, 0);
      this.camera.lookAt(look);
    } else {
      this.framePlate();
    }
    const t = this.elapsed;
    const glowMats = [
      this.boxGlow,
      this.wrongGlow,
      this.cornerGlow,
      this.firstPad,
      this.secondPad,
      this.firstRing,
      this.secondRing,
    ];
    for (const mesh of glowMats) {
      const mat = mesh.material as THREE.ShaderMaterial;
      if (mat.uniforms.uTime) mat.uniforms.uTime.value = t;
    }
    const showBox = this.hintsOn && (this.phase === "approach" || this.phase === "ready");
    (this.boxGlow.material as THREE.ShaderMaterial).uniforms.uIntensity.value = showBox ? 0.9 : 0;
    const showWrong = showBox && inLeftHandedBox({ x: this.fp.x, z: this.fp.z });
    (this.wrongGlow.material as THREE.ShaderMaterial).uniforms.uIntensity.value = showWrong ? 0.7 : 0;
    (this.cornerGlow.material as THREE.ShaderMaterial).uniforms.uIntensity.value = 0;

    const firstOn = running ? 0.72 + this.firstFlash * 1.4 : 0;
    const secondOn = 0;
    (this.firstPad.material as THREE.ShaderMaterial).uniforms.uIntensity.value = firstOn;
    (this.secondPad.material as THREE.ShaderMaterial).uniforms.uIntensity.value = secondOn;
    (this.firstRing.material as THREE.ShaderMaterial).uniforms.uOpacity.value = firstOn > 0 ? 0.85 : 0;
    (this.secondRing.material as THREE.ShaderMaterial).uniforms.uOpacity.value = secondOn > 0 ? 0.85 : 0;
    this.firstRing.visible = firstOn > 0;
    this.secondRing.visible = secondOn > 0;
    this.diamond.setGlow("1B", firstOn > 0 ? 1.1 + this.firstFlash : 0, 0x4dff88);
    this.diamond.setGlow("2B", 0, 0x4dff88);
    this.dots.setVisible(this.contact && this.phase !== "approach" && this.phase !== "ready");
  }

  private framePlate() {
    const rest = this.tee.ballRest;
    this.camera.position.set(PLATE_START.x - 10.5, 9.2, PLATE_START.z + 9.5);
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(rest.x - 0.6, rest.y + 0.8, rest.z);
  }

  private buildBat() {
    const wood = new THREE.MeshLambertMaterial({ color: 0x8b5a2b });
    const barrelMat = new THREE.MeshLambertMaterial({ color: 0xd4a05a });
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.034, 0.48, 8), wood);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.034, 0.42, 8), barrelMat);
    barrel.position.y = 0.42;
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 8), wood);
    knob.position.y = -0.26;
    this.bat.add(handle, barrel, knob);
    this.bat.position.set(0.62, -0.58, -0.95);
    this.bat.rotation.set(1.05, 0.35, 0.55);
  }

  private addLights() {
    const hemi = new THREE.HemisphereLight(0xb8e0ff, 0x7a5a32, 0.9);
    const sun = new THREE.DirectionalLight(0xfff1c9, 1.15);
    sun.position.set(80, 140, 40);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -220;
    sun.shadow.camera.right = 220;
    sun.shadow.camera.top = 220;
    sun.shadow.camera.bottom = -220;
    const fill = new THREE.DirectionalLight(0x9fd7ff, 0.4);
    fill.position.set(-40, 40, -80);
    this.scene.add(hemi, sun, fill);
  }

  private beep(freq: number, dur: number) {
    if (this.muted) return;
    try {
      this.audio ??= new AudioContext();
      const osc = this.audio.createOscillator();
      const gain = this.audio.createGain();
      osc.frequency.value = freq;
      osc.type = "square";
      gain.gain.value = 0.05;
      osc.connect(gain);
      gain.connect(this.audio.destination);
      osc.start();
      osc.stop(this.audio.currentTime + dur);
    } catch {
      /* ignore */
    }
  }
}
