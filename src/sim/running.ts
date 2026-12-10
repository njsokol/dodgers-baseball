import {
  BASE_SIZE,
  FIRST,
  HOME,
  LH_BATTER_BOX,
  RH_BATTER_BOX,
  SECOND,
  distXZ,
  type XZ,
} from "../world/fieldLayout";

export type RunCall = "through" | "goTwo";
export type RunStamp = "safe" | "out" | "double";

export type BatterBox = { cx: number; cz: number; hw: number; hd: number };

export type RunSample = { x: number; z: number };

export type RunGrade = {
  touchedBag: boolean;
  touchedInsideCorner: boolean;
  ranThrough: boolean;
  reachedSecond: boolean;
  banana: boolean;
  boxOk: boolean;
  contact: boolean;
  stamp: RunStamp;
  note: string;
  points: number;
};

const BAG_TOUCH = 3.1;
const CORNER_TOUCH = 2.4;
const THROUGH_PAST = 10;
const SECOND_REACH = 5.5;
const BANANA_FOUL = 3.2;

export function inBatterBox(p: XZ, box: BatterBox): boolean {
  return Math.abs(p.x - box.cx) <= box.hw && Math.abs(p.z - box.cz) <= box.hd;
}

export function inRightHandedBox(p: XZ): boolean {
  return inBatterBox(p, RH_BATTER_BOX);
}

export function inLeftHandedBox(p: XZ): boolean {
  return inBatterBox(p, LH_BATTER_BOX);
}

/** Half-diagonal of the 45°-rotated bag; corners sit on world X/Z. */
export function firstBagCornerOffset(): number {
  return (BASE_SIZE / 2) * Math.SQRT2;
}

export function firstBagCorners() {
  const h = firstBagCornerOffset();
  return {
    foul: { x: FIRST.x + h, z: FIRST.z },
    home: { x: FIRST.x, z: FIRST.z + h },
    outfield: { x: FIRST.x, z: FIRST.z - h },
    /** Infield / second-base corner — the one you hit when rounding. */
    inside: { x: FIRST.x - h, z: FIRST.z },
  };
}

export function homeToFirstDir(): XZ {
  const d = distXZ(HOME, FIRST) || 1;
  return { x: (FIRST.x - HOME.x) / d, z: (FIRST.z - HOME.z) / d };
}

export function firstToSecondDir(): XZ {
  const d = distXZ(FIRST, SECOND) || 1;
  return { x: (SECOND.x - FIRST.x) / d, z: (SECOND.z - FIRST.z) / d };
}

/** Overrun target past first, along the baseline into foul. */
export function throughFirstPoint(overrun = 16): XZ {
  const d = homeToFirstDir();
  return { x: FIRST.x + d.x * overrun, z: FIRST.z + d.z * overrun };
}

/** Signed distance to the home–first line. Positive is the 1B foul side. */
export function foulSideOfBaseline(p: XZ): number {
  const d = homeToFirstDir();
  const rx = p.x - HOME.x;
  const rz = p.z - HOME.z;
  return d.x * rz - d.z * rx;
}

export function progressToFirst(p: XZ): number {
  const d = homeToFirstDir();
  return (p.x - HOME.x) * d.x + (p.z - HOME.z) * d.z;
}

export function progressToSecond(p: XZ): number {
  const d = firstToSecondDir();
  return (p.x - FIRST.x) * d.x + (p.z - FIRST.z) * d.z;
}

export function pickRunCall(_rand = Math.random): RunCall {
  return "through";
}

export function facingPitcher(yaw: number): boolean {
  const wrapped = Math.atan2(Math.sin(yaw), Math.cos(yaw));
  return Math.abs(wrapped) < 0.7;
}

export function runGuidePolyline(call: RunCall): XZ[] {
  return call === "goTwo" ? goTwoTrack() : throughTrack();
}

/** Straight home → first. Choice happens at the bag. */
export function homeFirstTrack(): XZ[] {
  return [HOME, FIRST];
}

/** Run through first and stop in foul, past the bag. */
export function throughTrack(): XZ[] {
  return [HOME, FIRST, throughFirstPoint(12)];
}

/** Tag first, hit the inside corner, go to second. */
export function goTwoTrack(): XZ[] {
  return [HOME, FIRST, firstBagCorners().inside, SECOND];
}

export function polylineLength(poly: XZ[]): number {
  let n = 0;
  for (let i = 0; i < poly.length - 1; i++) n += distXZ(poly[i], poly[i + 1]);
  return n;
}

export function closestAlongPolyline(poly: XZ[], p: XZ): number {
  return closestOnPolyline(poly, p).along;
}

export function pointAlongPolyline(
  poly: XZ[],
  along: number,
): { point: XZ; yaw: number; along: number; total: number } {
  const total = polylineLength(poly);
  if (poly.length < 2) {
    const p = poly[0] ?? HOME;
    return { point: p, yaw: 0, along: 0, total: 0 };
  }
  let remain = Math.max(0, Math.min(along, total));
  const clamped = remain;
  for (let i = 0; i < poly.length - 1; i++) {
    const a = poly[i];
    const b = poly[i + 1];
    const seg = distXZ(a, b);
    const last = i === poly.length - 2;
    if (remain <= seg || last) {
      const t = seg > 0.001 ? Math.min(1, remain / seg) : 1;
      return {
        point: { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t },
        yaw: yawToward(a, b),
        along: clamped,
        total,
      };
    }
    remain -= seg;
  }
  const last = poly[poly.length - 1];
  const prev = poly[poly.length - 2];
  return { point: last, yaw: yawToward(prev, last), along: total, total };
}

export function wrapAngle(d: number): number {
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/** Yaw that faces from `from` toward `to` (matches FpControls: 0 looks down -Z). */
export function yawToward(from: XZ, to: XZ): number {
  return Math.atan2(to.x - from.x, -(to.z - from.z));
}

export function closestOnPolyline(poly: XZ[], p: XZ): { point: XZ; dist: number; along: number } {
  let best = poly[0] ?? p;
  let bestD = Infinity;
  let bestAlong = 0;
  let acc = 0;
  for (let i = 0; i < poly.length - 1; i++) {
    const a = poly[i];
    const b = poly[i + 1];
    const seg = distXZ(a, b) || 1e-6;
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (seg * seg)));
    const q = { x: a.x + dx * t, z: a.z + dz * t };
    const d = distXZ(p, q);
    if (d < bestD) {
      bestD = d;
      best = q;
      bestAlong = acc + t * seg;
    }
    acc += seg;
  }
  return { point: best, dist: bestD, along: bestAlong };
}

/** Where the runner should look: second when rounding first, else down the path. */
export function runLookTarget(
  call: RunCall,
  pos: XZ,
  opts: { hitFirst?: boolean } = {},
): XZ {
  if (call === "goTwo") {
    const nearFirst = distXZ(pos, FIRST) <= 14 || opts.hitFirst;
    const stillBeforeSecond = distXZ(pos, SECOND) > CHECKPOINT_RADIUS + 1;
    if (nearFirst && stillBeforeSecond) return SECOND;
  }
  return lookAheadOnPolyline(runGuidePolyline(call), pos, 16);
}

/** Point a few yards further along the guide path than the runner. */
export function lookAheadOnPolyline(poly: XZ[], p: XZ, ahead = 14): XZ {
  if (poly.length < 2) return p;
  const { along } = closestOnPolyline(poly, p);
  let remain = along + ahead;
  for (let i = 0; i < poly.length - 1; i++) {
    const a = poly[i];
    const b = poly[i + 1];
    const seg = distXZ(a, b);
    if (remain <= seg) {
      const t = seg > 0.001 ? remain / seg : 0;
      return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
    }
    remain -= seg;
  }
  return poly[poly.length - 1];
}

/** Pellets along the run path, skipping the first few yards at home. */
export function sampleGuideDots(poly: XZ[], spacing = 4.4, skip = 8): XZ[] {
  const dots: XZ[] = [];
  let acc = 0;
  let next = skip;
  for (let i = 0; i < poly.length - 1; i++) {
    const a = poly[i];
    const b = poly[i + 1];
    const seg = distXZ(a, b);
    if (seg < 0.001) continue;
    const dx = (b.x - a.x) / seg;
    const dz = (b.z - a.z) / seg;
    while (next <= acc + seg + 1e-6) {
      const along = next - acc;
      dots.push({ x: a.x + dx * along, z: a.z + dz * along });
      next += spacing;
    }
    acc += seg;
  }
  return dots;
}

export const CHECKPOINT_RADIUS = 4.4;

export function gradeRun(opts: {
  call: RunCall;
  samples: RunSample[];
  boxOk: boolean;
  contact: boolean;
  forcedOut?: "1B" | "2B" | null;
  /** What the runner chose at first. When set, grade the decision vs the coach. */
  choice?: RunCall | null;
}): RunGrade {
  const corners = firstBagCorners();
  let minBag = Infinity;
  let minCorner = Infinity;
  let maxFoulBeforeFirst = -Infinity;
  let maxThroughPast = -Infinity;
  let maxTowardSecond = -Infinity;
  let reachedSecond = false;

  for (const p of opts.samples) {
    minBag = Math.min(minBag, distXZ(p, FIRST));
    minCorner = Math.min(minCorner, distXZ(p, corners.inside));
    const along = progressToFirst(p);
    if (along < distXZ(HOME, FIRST) - 2) {
      maxFoulBeforeFirst = Math.max(maxFoulBeforeFirst, foulSideOfBaseline(p));
    }
    if (along > distXZ(HOME, FIRST) - 1) {
      maxThroughPast = Math.max(maxThroughPast, along - distXZ(HOME, FIRST));
      maxTowardSecond = Math.max(maxTowardSecond, progressToSecond(p));
    }
    if (distXZ(p, SECOND) <= SECOND_REACH) reachedSecond = true;
  }

  const touchedBag = minBag <= BAG_TOUCH;
  const touchedInsideCorner = minCorner <= CORNER_TOUCH;
  const ranThrough = maxThroughPast >= THROUGH_PAST && maxTowardSecond < 8;
  const banana = maxFoulBeforeFirst >= BANANA_FOUL;
  const turnedForSecond = maxTowardSecond >= 10;

  let points = 0;
  if (opts.boxOk) points += 1;
  if (opts.contact) points += 1;

  let stamp: RunStamp = "out";
  let note: string;

  if (opts.forcedOut) {
    stamp = "out";
    note =
      opts.forcedOut === "2B"
        ? "Out at second! Beat the throw next time."
        : "Out at first! Run hard and hit the green zone before the throw.";
  } else if (!opts.contact) {
    note = "You have to swing at the ball on the tee first.";
  } else if (opts.choice) {
    const matched = opts.choice === opts.call;
    if (opts.choice === "through" && touchedBag) {
      points += matched ? 2 : 1;
      stamp = "safe";
      note = matched
        ? "Through the bag! That's how you run out a grounder."
        : "Safe at first — but coach wanted two. Next time take the extra base.";
    } else if (opts.choice === "goTwo" && reachedSecond) {
      points += matched ? 3 : 1;
      stamp = matched ? "double" : "safe";
      note = matched
        ? "You took second. That's the extra-base read."
        : "You got to second, but coach wanted you to run through first.";
    } else if (opts.choice === "goTwo") {
      note = "You broke for second — finish the run all the way to the bag.";
    } else {
      note = "Stay on the track and hit first.";
    }
  } else if (opts.call === "through") {
    if (touchedBag && ranThrough && !turnedForSecond) {
      points += 2;
      stamp = "safe";
      note = "Through the bag! That's how you run out a grounder.";
    } else if (turnedForSecond) {
      note = "You turned for second. On a grounder, run straight through first.";
    } else if (!touchedBag) {
      note = "You missed first base. Run through the bag.";
    } else {
      note = "Keep going through first — don't stop on the bag.";
    }
  } else if (touchedInsideCorner && reachedSecond) {
    points += banana ? 3 : 2;
    stamp = "double";
    note = banana
      ? "Nice banana turn. You hit the inside corner and kept your speed."
      : "You got to second, but bow it out more so the turn stays fast.";
  } else if (ranThrough && !reachedSecond) {
    note = "Coach said two! Don't run through — round first and go.";
  } else if (!touchedInsideCorner && !touchedBag) {
    note = "Missed the bag. Hit the inside corner as you round first.";
  } else if (!touchedInsideCorner) {
    note = "You tagged first, but not the inside corner. Round it tighter.";
  } else {
    note = "Great corner — now keep running all the way to second.";
  }

  if (!opts.forcedOut && stamp === "out" && opts.contact && (touchedBag || reachedSecond)) {
    stamp = "safe";
    points += 1;
  }

  return {
    touchedBag,
    touchedInsideCorner,
    ranThrough,
    reachedSecond,
    banana,
    boxOk: opts.boxOk,
    contact: opts.contact,
    stamp,
    note,
    points,
  };
}
