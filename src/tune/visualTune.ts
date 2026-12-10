import { BALL_RADIUS, CATCH_RADIUS, PLAYER_RADIUS } from "../world/fieldLayout";

export const TUNE_KIND = "neighborhood-diamond-tune";
export const TUNE_VERSION = 1;

const STORAGE_TUNE = "nd-visual-tune";
const STORAGE_ADMIN = "nd-admin-panel";

export type VisualTune = {
  playerHeight: number;
  kidScale: number;
  playerRadius: number;
  ballRadius: number;
  heldBallX: number;
  heldBallY: number;
  heldBallZ: number;
  throwReleaseY: number;
  teeBallY: number;
  catchRadius: number;
  animPitch: number;
  animHit: number;
  animScoop: number;
  animRun: number;
  animIdle: number;
  runnerSpeed: number;
  ballSpeed: number;
  throwReleaseAt: number;
  pickupGrabAt: number;
};

export type TuneField = {
  key: keyof VisualTune;
  group: string;
  label: string;
  min: number;
  max: number;
  step: number;
};

export const DEFAULT_TUNE: VisualTune = {
  playerHeight: 13.3,
  kidScale: 3.6,
  playerRadius: PLAYER_RADIUS,
  ballRadius: BALL_RADIUS,
  heldBallX: -1.8,
  heldBallY: 7.75,
  heldBallZ: 2.2,
  throwReleaseY: 10.1,
  teeBallY: 3.3,
  catchRadius: CATCH_RADIUS,
  animPitch: 3.3,
  animHit: 4.85,
  animScoop: 1.95,
  animRun: 1.2,
  animIdle: 1.0,
  runnerSpeed: 0.5,
  ballSpeed: 0.55,
  throwReleaseAt: 0.25,
  pickupGrabAt: 0.26,
};

export const TUNE_FIELDS: TuneField[] = [
  { key: "playerHeight", group: "Players", label: "Mixamo player height", min: 3, max: 18, step: 0.1 },
  { key: "kidScale", group: "Players", label: "Fallback kid scale", min: 1, max: 8, step: 0.05 },
  { key: "playerRadius", group: "Players", label: "Collision radius", min: 0.3, max: 5, step: 0.05 },
  { key: "ballRadius", group: "Ball", label: "Ball radius", min: 0.15, max: 4, step: 0.05 },
  { key: "heldBallX", group: "Ball", label: "Held offset X", min: -5, max: 5, step: 0.05 },
  { key: "heldBallY", group: "Ball", label: "Held height", min: 0.5, max: 14, step: 0.05 },
  { key: "heldBallZ", group: "Ball", label: "Held offset Z", min: -5, max: 5, step: 0.05 },
  { key: "throwReleaseY", group: "Ball", label: "Throw release height", min: 0.5, max: 14, step: 0.05 },
  { key: "teeBallY", group: "Ball", label: "Tee ball height", min: 0.5, max: 12, step: 0.05 },
  { key: "catchRadius", group: "Play", label: "Catch / pickup radius", min: 1, max: 18, step: 0.1 },
  { key: "animPitch", group: "Animation", label: "Pitch / throw speed", min: 0.25, max: 8, step: 0.05 },
  { key: "animHit", group: "Animation", label: "Swing speed", min: 0.25, max: 8, step: 0.05 },
  { key: "animScoop", group: "Animation", label: "Scoop / field speed", min: 0.25, max: 8, step: 0.05 },
  { key: "animRun", group: "Animation", label: "Run speed", min: 0.25, max: 8, step: 0.05 },
  { key: "animIdle", group: "Animation", label: "Idle speed", min: 0.25, max: 8, step: 0.05 },
  { key: "runnerSpeed", group: "Speed", label: "Runner speed", min: 0.25, max: 2, step: 0.05 },
  { key: "ballSpeed", group: "Speed", label: "Ball speed", min: 0.25, max: 2, step: 0.05 },
  {
    key: "throwReleaseAt",
    group: "Timing",
    label: "Throw: ball leaves (into clip)",
    min: 0,
    max: 1,
    step: 0.01,
  },
  {
    key: "pickupGrabAt",
    group: "Timing",
    label: "Pickup: ball grabbed (into clip)",
    min: 0,
    max: 1,
    step: 0.01,
  },
];

const FIELD_BY_KEY = Object.fromEntries(TUNE_FIELDS.map((f) => [f.key, f])) as Record<
  keyof VisualTune,
  TuneField
>;

type Listener = () => void;
const listeners = new Set<Listener>();

let current: VisualTune = { ...DEFAULT_TUNE };
let loaded = false;
let adminEnabled = false;
let adminLoaded = false;

function clamp(key: keyof VisualTune, value: number): number {
  const field = FIELD_BY_KEY[key];
  if (!Number.isFinite(value)) return DEFAULT_TUNE[key];
  return Math.min(field.max, Math.max(field.min, value));
}

function sanitize(raw: Partial<VisualTune>): VisualTune {
  const next = { ...DEFAULT_TUNE };
  for (const key of Object.keys(DEFAULT_TUNE) as (keyof VisualTune)[]) {
    const value = raw[key];
    if (typeof value === "number") next[key] = clamp(key, value);
  }
  return next;
}

function storage(): Storage | null {
  try {
    if (typeof localStorage === "undefined") return null;
    return localStorage;
  } catch {
    return null;
  }
}

function persistTune() {
  storage()?.setItem(STORAGE_TUNE, JSON.stringify(current));
}

function persistAdmin() {
  storage()?.setItem(STORAGE_ADMIN, adminEnabled ? "1" : "0");
}

function loadTune() {
  if (loaded) return;
  loaded = true;
  const raw = storage()?.getItem(STORAGE_TUNE);
  if (!raw) return;
  try {
    current = parseTuneJson(raw);
  } catch {
    current = { ...DEFAULT_TUNE };
  }
}

function loadAdmin() {
  if (adminLoaded) return;
  adminLoaded = true;
  adminEnabled = storage()?.getItem(STORAGE_ADMIN) === "1";
}

function notify() {
  persistTune();
  for (const fn of listeners) fn();
}

export function getTune(): VisualTune {
  loadTune();
  return current;
}

export function subscribeTune(fn: Listener): () => void {
  loadTune();
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function patchTune(partial: Partial<VisualTune>) {
  loadTune();
  current = sanitize({ ...current, ...partial });
  notify();
}

export function replaceTune(next: VisualTune) {
  loadTune();
  current = sanitize(next);
  notify();
}

export function resetTune() {
  current = { ...DEFAULT_TUNE };
  loaded = true;
  notify();
}

export function changedKeys(values: VisualTune = getTune()): (keyof VisualTune)[] {
  return (Object.keys(DEFAULT_TUNE) as (keyof VisualTune)[]).filter(
    (key) => values[key] !== DEFAULT_TUNE[key],
  );
}

export function exportTuneDocument() {
  const values = { ...getTune() };
  return {
    kind: TUNE_KIND,
    version: TUNE_VERSION,
    exportedAt: new Date().toISOString(),
    notes:
      "Live sizes for Neighborhood Diamond. playerHeight is Mixamo fit-to-height. kidScale is the procedural fallback wrap scale. ballRadius is visual + physics. animPitch/Hit/Scoop/Run/Idle are Mixamo clip timeScales (higher is faster). runnerSpeed and ballSpeed are independent playback multipliers. throwReleaseAt / pickupGrabAt are 0–1 fractions of the throw/scoop clip before the ball leaves or is grabbed. Paste this JSON to bake the numbers into code.",
    values,
    defaults: { ...DEFAULT_TUNE },
    changed: changedKeys(values),
  };
}

export function parseTuneJson(text: string): VisualTune {
  const data = JSON.parse(text) as { values?: Partial<VisualTune> } & Partial<VisualTune>;
  const raw = data?.values && typeof data.values === "object" ? data.values : data;
  return sanitize(raw ?? {});
}

export function isAdminEnabled(): boolean {
  loadAdmin();
  return adminEnabled;
}

export function setAdminEnabled(on: boolean) {
  loadAdmin();
  if (adminEnabled === on) return;
  adminEnabled = on;
  persistAdmin();
  for (const fn of adminListeners) fn(on);
}

const adminListeners = new Set<(on: boolean) => void>();

export function subscribeAdmin(fn: (on: boolean) => void): () => void {
  loadAdmin();
  adminListeners.add(fn);
  return () => adminListeners.delete(fn);
}
