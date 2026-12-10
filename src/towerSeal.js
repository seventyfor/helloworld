import {
  INNER_RING_R, NORTH, SOUTH, TOWER_BASE_Y, TOWER_CENTER_X, TOWER_CENTER_Z,
  TOWER_FLOOR_H, TOWER_FLOORS, pointOn,
} from './tower.js';

/** Five brandable slots on each inner-ring deck. */
export const TOWER_SEAL_SLOTS = ['center', 'north', 'east', 'south', 'west'];

/** Arrow tip facing (plan). */
export const TOWER_SEAL_DIRS = ['north', 'east', 'south', 'west'];

const DIR_ANGLE = {
  east: 0,
  north: NORTH,
  west: Math.PI,
  south: SOUTH,
};

/** Inset from the inner wall so the tiny white brand spot hugs the Ø3 m ring. */
export const TOWER_SEAL_EDGE_INSET = 0.04;

/** Visible radius of the unbranded white floor spot. */
export const TOWER_SEAL_SPOT_R = 0.028;

export function towerSealDirAngle(dir) {
  return DIR_ANGLE[dir] ?? NORTH;
}

/** lookLocal yaw whose forward matches a plan direction (x=cos a, z=sin a). */
export function towerSealYawForDir(dir) {
  const a = towerSealDirAngle(dir);
  // lookLocal forward = (-sin yaw, cos yaw) → match (cos a, sin a)
  return Math.atan2(-Math.cos(a), Math.sin(a));
}

export function nextTowerSealDir(dir) {
  const i = TOWER_SEAL_DIRS.indexOf(dir);
  return TOWER_SEAL_DIRS[(i + 1) % TOWER_SEAL_DIRS.length];
}

/**
 * World pose of a pad on the inner-ring floor.
 * Edge slots sit against the inside of the inner wall; center is the ring center.
 */
export function towerSealPadPose(floorNo, slot) {
  const f = Math.max(1, Math.min(TOWER_FLOORS, Math.floor(floorNo) || 1));
  const y = TOWER_BASE_Y + (f - 1) * TOWER_FLOOR_H + 0.035;
  if (slot === 'center') {
    return {
      x: TOWER_CENTER_X,
      y,
      z: TOWER_CENTER_Z,
      floor: f,
      slot,
      dir: 'north',
    };
  }
  const ang = DIR_ANGLE[slot];
  if (ang == null) {
    return towerSealPadPose(f, 'center');
  }
  const r = Math.max(0.2, INNER_RING_R - TOWER_SEAL_EDGE_INSET);
  const p = pointOn(TOWER_CENTER_X, TOWER_CENTER_Z, r, ang);
  return {
    x: p.x,
    y,
    z: p.z,
    floor: f,
    slot,
    dir: slot,
  };
}

/** All pad descriptors for floors 1..9 (poses only — no meshes). */
export function listTowerSealPads() {
  const pads = [];
  for (let f = 1; f <= TOWER_FLOORS; f += 1) {
    for (const slot of TOWER_SEAL_SLOTS) {
      const pose = towerSealPadPose(f, slot);
      pads.push({
        id: `tower-seal-${f}-${slot}`,
        floor: f,
        slot,
        dir: pose.dir,
        x: pose.x,
        y: pose.y,
        z: pose.z,
        seal: 'gray',
      });
    }
  }
  return pads;
}
