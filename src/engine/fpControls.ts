import { clampToPolygon, type Point } from "../world/bounds";

const LOOK_SENS = 0.0034;
const PITCH_MIN = -0.55;
const PITCH_MAX = 0.62;

export class FpControls {
  x = 0;
  z = 0;
  yaw = 0;
  pitch = 0.08;
  stickX = 0;
  stickY = 0;
  private readonly keys = new Set<string>();
  private dragging = false;
  private lastX = 0;
  private lastY = 0;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly fence: Point[],
    private readonly canLook: () => boolean = () => true,
  ) {
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    canvas.addEventListener("pointerdown", this.onDown);
    window.addEventListener("pointermove", this.onMove);
    window.addEventListener("pointerup", this.onUp);
    window.addEventListener("pointercancel", this.onUp);
  }

  dispose() {
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    this.canvas.removeEventListener("pointerdown", this.onDown);
    window.removeEventListener("pointermove", this.onMove);
    window.removeEventListener("pointerup", this.onUp);
    window.removeEventListener("pointercancel", this.onUp);
  }

  setPose(x: number, z: number, yaw: number) {
    this.x = x;
    this.z = z;
    this.yaw = yaw;
    this.pitch = 0.22;
  }

  setStick(x: number, y: number) {
    this.stickX = x;
    this.stickY = y;
  }

  moving(): boolean {
    return this.moveVector().len > 0.12;
  }

  /** +1 is forward along the look, -1 is back. Used as rail throttle. */
  forward(): number {
    return this.moveVector().y;
  }

  looking(): boolean {
    return this.dragging;
  }

  step(dt: number, speed: number) {
    const m = this.moveVector();
    if (m.len > 0.05) {
      const fwdX = Math.sin(this.yaw);
      const fwdZ = -Math.cos(this.yaw);
      const rightX = Math.cos(this.yaw);
      const rightZ = Math.sin(this.yaw);
      this.x += (fwdX * m.y + rightX * m.x) * speed * dt;
      this.z += (fwdZ * m.y + rightZ * m.x) * speed * dt;
      const clamped = clampToPolygon({ x: this.x, z: this.z }, this.fence, 1.6);
      this.x = clamped.x;
      this.z = clamped.z;
    }
  }

  private moveVector() {
    let x = this.stickX;
    let y = this.stickY;
    if (this.keys.has("KeyW") || this.keys.has("ArrowUp")) y += 1;
    if (this.keys.has("KeyS") || this.keys.has("ArrowDown")) y -= 1;
    if (this.keys.has("KeyA") || this.keys.has("ArrowLeft")) x -= 1;
    if (this.keys.has("KeyD") || this.keys.has("ArrowRight")) x += 1;
    const len = Math.hypot(x, y);
    if (len > 1) {
      x /= len;
      y /= len;
    }
    return { x, y, len: Math.min(1, len) };
  }

  private onKeyDown = (e: KeyboardEvent) => {
    this.keys.add(e.code);
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private onDown = (e: PointerEvent) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    if (!this.canLook()) return;
    this.dragging = true;
    this.lastX = e.clientX;
    this.lastY = e.clientY;
    this.canvas.setPointerCapture(e.pointerId);
  };

  private onMove = (e: PointerEvent) => {
    if (!this.dragging) return;
    const dx = e.clientX - this.lastX;
    const dy = e.clientY - this.lastY;
    this.lastX = e.clientX;
    this.lastY = e.clientY;
    this.yaw -= dx * LOOK_SENS;
    this.pitch = Math.min(PITCH_MAX, Math.max(PITCH_MIN, this.pitch - dy * LOOK_SENS));
  };

  private onUp = (e: PointerEvent) => {
    this.dragging = false;
    if (this.canvas.hasPointerCapture(e.pointerId)) this.canvas.releasePointerCapture(e.pointerId);
  };
}
