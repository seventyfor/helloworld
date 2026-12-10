export const BODY_R = 0.18;
const BUILD_L = 20;
const BUILD_W = 15;
/** Ground-floor east/west gate opening (matches main.js GATE_*). */
export const SIDE_GATE_Z = 7.5;
export const SIDE_GATE_W = 2.5;

function distToSeg(px, pz, ax, az, bx, bz) {
  const abx = bx - ax;
  const abz = bz - az;
  const len2 = abx * abx + abz * abz || 1;
  let t = ((px - ax) * abx + (pz - az) * abz) / len2;
  t = Math.max(0, Math.min(1, t));
  const qx = ax + abx * t;
  const qz = az + abz * t;
  return Math.hypot(px - qx, pz - qz);
}

export function circleHits(x, z, segments, radius = BODY_R) {
  for (const [ax, az, bx, bz] of segments) {
    if (distToSeg(x, z, ax, az, bx, bz) < radius) return true;
  }
  return false;
}

function pushSeg(out, ax, az, bx, bz) {
  if (Math.hypot(bx - ax, bz - az) < 0.02) return;
  out.push([ax, az, bx, bz]);
}

function subtractIntervals(span0, span1, holes) {
  const cuts = [span0, span1];
  for (const [a, b] of holes) {
    cuts.push(Math.max(span0, Math.min(span1, a)));
    cuts.push(Math.max(span0, Math.min(span1, b)));
  }
  cuts.sort((p, q) => p - q);
  const segs = [];
  for (let i = 0; i < cuts.length - 1; i += 1) {
    const a = cuts[i];
    const b = cuts[i + 1];
    if (b - a < 0.02) continue;
    const mid = (a + b) / 2;
    const inside = holes.some(([h0, h1]) => mid > h0 + 1e-4 && mid < h1 - 1e-4);
    if (!inside) segs.push([a, b]);
  }
  return segs;
}

function doorSpan(door) {
  const end = door.hingeX + door.closedDirX * door.leafW;
  return [Math.min(door.hingeX, end), Math.max(door.hingeX, end)];
}

function leafSegment(door) {
  const theta = door.open ? door.openAngle : 0;
  const x1 = door.hingeX + door.closedDirX * door.leafW * Math.cos(theta);
  const z1 = door.hingeZ - door.closedDirX * door.leafW * Math.sin(theta);
  // Keep the swung leaf off the doorway itself, so a sideways door still leaves the opening passable.
  const inset = Math.min(0.2, door.leafW * 0.25);
  const dx = x1 - door.hingeX;
  const dz = z1 - door.hingeZ;
  const len = Math.hypot(dx, dz) || 1;
  return [door.hingeX + dx / len * inset, door.hingeZ + dz / len * inset, x1, z1];
}

function pushSideWall(segs, x, floor, gateOpen) {
  if (floor !== 0) {
    pushSeg(segs, x, 0, x, BUILD_W);
    return;
  }
  const g0 = SIDE_GATE_Z - SIDE_GATE_W / 2;
  const g1 = SIDE_GATE_Z + SIDE_GATE_W / 2;
  pushSeg(segs, x, 0, x, g0);
  pushSeg(segs, x, g1, x, BUILD_W);
  if (!gateOpen) pushSeg(segs, x, g0, x, g1);
}

export function blockersForFloor(floor, doors, options = {}) {
  const mine = doors.filter((door) => door.floor === floor);
  const minOpening = options.minOpening ?? 0;
  const wide = (door) => (door.width ?? door.leafW) + 1e-4 >= minOpening;
  const sideGates = options.sideGates || {};
  const segs = [];
  pushSeg(segs, 0, 0, 20, 0);
  pushSeg(segs, 0, 15, 20, 15);
  // World X: 0 = east, BUILD_L = west (mirrored building). Jailer can unlock these.
  pushSideWall(segs, 0, floor, !!sideGates.east);
  pushSideWall(segs, BUILD_L, floor, !!sideGates.west);

  for (const z of [5, 10]) {
    const holes = mine.filter((door) => Math.abs(door.hingeZ - z) < 0.2 && wide(door)).map(doorSpan);
    for (const [a, b] of subtractIntervals(0, 20, holes)) pushSeg(segs, a, z, b, z);
    for (const door of mine) {
      if (Math.abs(door.hingeZ - z) > 0.2 || !wide(door)) continue;
      if (!door.open) {
        const [a, b] = doorSpan(door);
        pushSeg(segs, a, z, b, z);
      } else {
        const leaf = leafSegment(door);
        pushSeg(segs, leaf[0], leaf[1], leaf[2], leaf[3]);
      }
    }
  }

  pushSeg(segs, 5, 0, 5, 5);
  if (floor === 0) {
    // Opening between rooms 1 and 2: 0.5 m jambs, open to the ceiling.
    pushSeg(segs, 15, 0, 15, 0.5);
    pushSeg(segs, 15, 4.5, 15, 5);
  } else {
    pushSeg(segs, 15, 0, 15, 5);
  }
  for (const x of [15, 10, 5]) pushSeg(segs, x, 10, x, 15);
  return segs;
}

const FLOOR_LEVELS = [0, 5, 10, 15];

export function dropTowardFloor(y, inside, dt, gravity = 12) {
  const fall = y - gravity * dt;
  // Outside the building: keep falling (do not snap negative Y up to 0).
  if (!inside) return Math.max(-30, fall);
  let support = null;
  for (const level of FLOOR_LEVELS) {
    if (level <= y + 0.05 && (support === null || level > support)) support = level;
  }
  if (support === null) return Math.max(-30, fall);
  if (y <= support + 0.02) return support;
  return Math.max(support, fall);
}

/** Snap / fall onto one of the given absolute floor elevations (e.g. tower decks). */
export function dropTowardLevels(y, levels, dt, gravity = 12, minY = -80) {
  const fall = y - gravity * dt;
  let support = null;
  for (const level of levels) {
    if (level <= y + 0.08 && (support === null || level > support)) support = level;
  }
  if (support == null) return Math.max(minY, fall);
  if (y <= support + 0.04) return support;
  return Math.max(support, fall);
}

// If the feet land in a wall, walk them toward the center of that same region only.
// Prefer a spot with room to take a step, not one that is only just clear of the wall.
export function stepIntoRegion(x, z, floor, doors, bounds) {
  const cx = (bounds.x0 + bounds.x1) / 2;
  const cz = (bounds.z0 + bounds.z1) / 2;
  const segs = blockersForFloor(floor, doors);
  const inside = (px, pz) => (
    px >= Math.min(bounds.x0, bounds.x1) - 1e-4
    && px <= Math.max(bounds.x0, bounds.x1) + 1e-4
    && pz >= bounds.z0 - 1e-4
    && pz <= bounds.z1 + 1e-4
  );
  const clear = (px, pz, pad) => inside(px, pz) && !circleHits(px, pz, segs, BODY_R + pad);
  for (const pad of [0.3, 0]) {
    if (clear(x, z, pad)) return { x, z, moved: false };
    for (let t = 0.08; t <= 1.001; t += 0.08) {
      const nx = x + (cx - x) * t;
      const nz = z + (cz - z) * t;
      if (clear(nx, nz, pad)) return { x: nx, z: nz, moved: true };
    }
  }
  return { x: cx, z: cz, moved: true };
}

// Keep the given facing when a real step that way succeeds. Otherwise turn toward the room.
export function yawWithClearance(x, z, yaw, floor, doors, center) {
  const free = (angle) => {
    const dirx = -Math.sin(angle);
    const dirz = Math.cos(angle);
    const moved = slide(x, z, dirx * 0.35, dirz * 0.35, floor, doors);
    return Math.hypot(moved.x - x, moved.z - z) > 0.2;
  };
  if (free(yaw)) return yaw;
  const dx = center.x - x;
  const dz = center.z - z;
  const toward = Math.hypot(dx, dz) > 1e-4 ? Math.atan2(-dx, dz) : yaw;
  if (free(toward)) return toward;
  for (let i = 1; i <= 8; i += 1) {
    const step = (i * Math.PI) / 8;
    if (free(toward + step)) return toward + step;
    if (free(toward - step)) return toward - step;
  }
  return toward;
}

function slideAgainst(x, z, dx, dz, segs, radius, options = {}) {
  let nx = x + dx;
  let nz = z + dz;
  if (circleHits(nx, z, segs, radius)) nx = x;
  if (circleHits(x, nz, segs, radius)) nz = z;
  if ((nx !== x || nz !== z) && circleHits(nx, nz, segs, radius)) {
    nx = x;
    nz = z;
  }
  if (options.noClamp) return { x: nx, z: nz };
  const margin = radius + 0.04;
  let outX = Math.min(BUILD_L - margin, Math.max(margin, nx));
  let outZ = Math.min(BUILD_W - margin, Math.max(margin, nz));
  // Open E/W ground-floor gates: allow X past the building AABB in the gate band.
  if (options.allowSideExit && options.sideGates) {
    const g0 = SIDE_GATE_Z - SIDE_GATE_W / 2 + margin;
    const g1 = SIDE_GATE_Z + SIDE_GATE_W / 2 - margin;
    const inBand = (outZ >= g0 && outZ <= g1) || (z >= g0 && z <= g1);
    if (inBand && options.sideGates.east && nx < margin) outX = nx;
    if (inBand && options.sideGates.west && nx > BUILD_L - margin) outX = nx;
  }
  return { x: outX, z: outZ };
}

export function slide(x, z, dx, dz, floor, doors, options = {}) {
  return slideAgainst(
    x, z, dx, dz,
    blockersForFloor(floor, doors, options),
    BODY_R,
    options,
  );
}

/** Segment-only slide (no building AABB clamp) — used for outdoor ↔ side-gate transit. */
export function slideSegments(x, z, dx, dz, segs, radius = BODY_R) {
  return slideAgainst(x, z, dx, dz, segs, radius, { noClamp: true });
}

// Move the doll out of a kinematic circle. The circle's center stays put.
export function shoveFromCircle(x, z, cx, cz, minDist) {
  const dx = x - cx;
  const dz = z - cz;
  const dist = Math.hypot(dx, dz);
  const gap = minDist + 1e-3;
  if (dist >= minDist - 1e-6) return { x, z, pushed: false };
  if (dist < 1e-5) return { x: cx + gap, z: cz, pushed: true };
  const scale = gap / dist;
  return { x: cx + dx * scale, z: cz + dz * scale, pushed: true };
}

function closestOnSeg(px, pz, ax, az, bx, bz) {
  const abx = bx - ax;
  const abz = bz - az;
  const len2 = abx * abx + abz * abz || 1;
  let t = ((px - ax) * abx + (pz - az) * abz) / len2;
  t = Math.max(0, Math.min(1, t));
  return { x: ax + abx * t, z: az + abz * t };
}

// Move the doll out of kinematic walls and doors. The segments stay put.
export function shoveFromSegments(x, z, segments, radius) {
  let px = x;
  let pz = z;
  let pushed = false;
  for (let pass = 0; pass < 4; pass += 1) {
    let moved = false;
    for (const [ax, az, bx, bz] of segments) {
      const q = closestOnSeg(px, pz, ax, az, bx, bz);
      const dx = px - q.x;
      const dz = pz - q.z;
      const dist = Math.hypot(dx, dz);
      if (dist >= radius) continue;
      moved = true;
      pushed = true;
      const gap = radius + 1e-3;
      if (dist < 1e-5) {
        const len = Math.hypot(bx - ax, bz - az) || 1;
        px += (-(bz - az) / len) * gap;
        pz += ((bx - ax) / len) * gap;
      } else {
        const scale = gap / dist;
        px = q.x + dx * scale;
        pz = q.z + dz * scale;
      }
    }
    if (!moved) break;
  }
  return { x: px, z: pz, pushed };
}

export function slideRadius(x, z, dx, dz, floor, doors, radius, minOpening) {
  return slideAgainst(
    x, z, dx, dz,
    blockersForFloor(floor, doors, { minOpening }),
    radius,
  );
}

// Where a world-to-building transfer would put the feet.
// The horizontal spot stays exact so the same room lines up. Only a missing floor refuses the move.
export function resolveLanding(x, z, y) {
  const overSlab = x >= 0 && x <= BUILD_L && z >= 0 && z <= BUILD_W;
  if (!overSlab) return { ok: false, reason: 'outside' };
  let support = null;
  for (const level of FLOOR_LEVELS) {
    if (level <= y + 0.05 && (support === null || level > support)) support = level;
  }
  if (support === null) return { ok: false, reason: 'outside' };
  return { ok: true, x, z, y: support };
}
