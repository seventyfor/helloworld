import * as THREE from 'three';
import {
  INNER_RING_R, NORTH, OUTER_RING_R, SOUTH, TOWER_BASE_Y, TOWER_CENTER_X, TOWER_CENTER_Z,
  TOWER_FLOOR_H, TOWER_FLOORS, TOWER_RADIUS, TOWER_TOP_Y, angleOf, isLandingAngle,
  landingCenterPoint, outerDoorInsidePoint, pointOn, radiusOf, stairYawAt,
  towerAnnulusRadii, towerFloorNoAt,
} from './tower.js';

/** Zone ids used in flash / overlap / head tags. */
export const TOWER_ZONES = ['inner', 'outer', 'corridor', 'platform'];

export const TOWER_ZONE_LABEL = {
  inner: '内圈',
  outer: '外圈',
  corridor: '楼道',
  platform: '平台',
};

const ZONE_BY_LABEL = Object.fromEntries(
  Object.entries(TOWER_ZONE_LABEL).map(([zone, label]) => [label, zone]),
);

export function towerZoneName(zone) {
  return TOWER_ZONE_LABEL[zone] || String(zone || '');
}

export function towerRegionLabel(floor, zone) {
  const f = Math.max(1, Math.min(TOWER_FLOORS, Math.floor(floor) || 1));
  return `${f}-${towerZoneName(zone)}`;
}

export function parseTowerRegionLabel(label) {
  if (!label || typeof label !== 'string') return null;
  const dash = label.indexOf('-');
  if (dash < 0) return null;
  const floor = Number(label.slice(0, dash));
  const name = label.slice(dash + 1);
  const zone = ZONE_BY_LABEL[name];
  if (!Number.isFinite(floor) || !zone) return null;
  return { floor, zone, label: towerRegionLabel(floor, zone) };
}

/**
 * Classify a world XZ/Y point into an inner / outer / corridor / platform region.
 * Returns null when outside the tower cylinder.
 */
export function towerRegionAt(x, z, y = TOWER_BASE_Y + 1) {
  const r = radiusOf(x, z);
  if (r > TOWER_RADIUS + 0.08) return null;
  const floor = towerFloorNoAt(y);
  const ang = angleOf(x, z);
  let zone = 'outer';
  if (r <= INNER_RING_R + 0.04) zone = 'inner';
  else if (r <= OUTER_RING_R + 0.04) zone = 'outer';
  else if (isLandingAngle(ang)) zone = 'platform';
  else zone = 'corridor';
  return {
    floor,
    zone,
    label: towerRegionLabel(floor, zone),
    r,
    ang,
  };
}

/** Flash / spawn pose for a tower region. */
export function towerRegionSpot(floor, zone) {
  const f = Math.max(1, Math.min(TOWER_FLOORS, Math.floor(floor) || 1));
  const y0 = TOWER_BASE_Y + (f - 1) * TOWER_FLOOR_H;
  if (zone === 'inner') {
    return {
      floor: f,
      zone,
      label: towerRegionLabel(f, zone),
      x: TOWER_CENTER_X,
      y: y0,
      z: TOWER_CENTER_Z,
      yaw: Math.PI, // face south
    };
  }
  if (zone === 'outer') {
    const p = outerDoorInsidePoint(f);
    return {
      floor: f,
      zone,
      label: towerRegionLabel(f, zone),
      x: p.x,
      y: p.y,
      z: p.z,
      yaw: p.yaw,
    };
  }
  if (zone === 'platform') {
    const p = landingCenterPoint(f);
    return {
      floor: f,
      zone,
      label: towerRegionLabel(f, zone),
      x: p.x,
      y: p.y,
      z: p.z,
      yaw: p.yawUp,
    };
  }
  // corridor: north side of the stair annulus, mid-ramp for this storey.
  const { rMid } = towerAnnulusRadii();
  const p = pointOn(TOWER_CENTER_X, TOWER_CENTER_Z, rMid, NORTH);
  const y1 = f >= TOWER_FLOORS ? TOWER_TOP_Y : y0 + TOWER_FLOOR_H;
  return {
    floor: f,
    zone: 'corridor',
    label: towerRegionLabel(f, 'corridor'),
    x: p.x,
    y: (y0 + y1) * 0.5,
    z: p.z,
    yaw: stairYawAt(NORTH, true),
  };
}

/** All region descriptors (poses only). */
export function listTowerRegions() {
  const out = [];
  for (let f = 1; f <= TOWER_FLOORS; f += 1) {
    for (const zone of TOWER_ZONES) out.push(towerRegionSpot(f, zone));
  }
  return out;
}

function regionHalfSize(zone) {
  if (zone === 'inner') return INNER_RING_R;
  if (zone === 'outer') return Math.max(0.7, (OUTER_RING_R - INNER_RING_R) * 0.45);
  if (zone === 'platform') return 1.15;
  return 1.05;
}

/**
 * Axis-aligned kernel box around a region's characteristic center.
 * Corridor / room (inner|outer) stay distinguishable because their kernels do not share a center.
 */
export function towerRegionBox(floor, zone) {
  const spot = towerRegionSpot(floor, zone);
  const y0 = TOWER_BASE_Y + (spot.floor - 1) * TOWER_FLOOR_H - 0.05;
  const y1 = y0 + TOWER_FLOOR_H + 0.1;
  if (zone === 'inner') {
    const hs = INNER_RING_R;
    return {
      min: [TOWER_CENTER_X - hs, y0, TOWER_CENTER_Z - hs],
      max: [TOWER_CENTER_X + hs, y1, TOWER_CENTER_Z + hs],
    };
  }
  const hs = regionHalfSize(zone);
  // Outer-room kernel sits in the south outer ring so it does not swallow the inner center.
  if (zone === 'outer') {
    const midR = (INNER_RING_R + OUTER_RING_R) * 0.5;
    const c = pointOn(TOWER_CENTER_X, TOWER_CENTER_Z, midR, SOUTH);
    return {
      min: [c.x - hs, y0, c.z - hs],
      max: [c.x + hs, y1, c.z + hs],
    };
  }
  return {
    min: [spot.x - hs, y0, spot.z - hs],
    max: [spot.x + hs, y1, spot.z + hs],
  };
}

function boxCenter(box) {
  return new THREE.Vector3(
    (box.min[0] + box.max[0]) / 2,
    (box.min[1] + box.max[1]) / 2,
    (box.min[2] + box.max[2]) / 2,
  );
}

function containsBox(box, point) {
  return point.x >= box.min[0] - 1e-4 && point.x <= box.max[0] + 1e-4
    && point.y >= box.min[1] - 1e-4 && point.y <= box.max[1] + 1e-4
    && point.z >= box.min[2] - 1e-4 && point.z <= box.max[2] + 1e-4;
}

function centersMatch(matrixA, boxA, matrixB, boxB) {
  const centerA = boxCenter(boxA).applyMatrix4(matrixA);
  const centerB = boxCenter(boxB).applyMatrix4(matrixB);
  const localA = centerB.clone().applyMatrix4(matrixA.clone().invert());
  const localB = centerA.clone().applyMatrix4(matrixB.clone().invert());
  return containsBox(boxA, localA) && containsBox(boxB, localB);
}

function sortZone(zone) {
  return TOWER_ZONES.indexOf(zone);
}

/**
 * Map a pose from one tower mount's local space into the other's.
 * Used for 锚入/锚出: same world point under the current relative alignment,
 * not a discrete overlap-table cell (tower regions are unequal).
 */
export function mapTowerPointBetweenMounts(x, y, z, matrixFrom, matrixTo) {
  if (!matrixFrom || !matrixTo) return null;
  const world = new THREE.Vector3(x, y, z).applyMatrix4(matrixFrom);
  const invTo = matrixTo.clone().invert();
  const local = world.applyMatrix4(invTo);
  return { x: local.x, y: local.y, z: local.z };
}

/** Rotate a lookLocal yaw through the same mount relative transform. */
export function mapTowerYawBetweenMounts(yaw, matrixFrom, matrixTo) {
  if (!matrixFrom || !matrixTo) return yaw;
  const forward = new THREE.Vector3(-Math.sin(yaw), 0, Math.cos(yaw));
  forward.transformDirection(matrixFrom);
  forward.transformDirection(matrixTo.clone().invert());
  forward.y = 0;
  if (forward.lengthSq() < 1e-8) return yaw;
  return Math.atan2(-forward.x, forward.z);
}

/**
 * Overlap table for HUD only (unequal regions → approximate zone pairs).
 * Actual 锚入/锚出 coordinates use mapTowerPointBetweenMounts.
 */
export function overlappingTowerRegions(matrixReal, matrixAnchor) {
  const items = [];
  for (let floor = 1; floor <= TOWER_FLOORS; floor += 1) {
    for (const zone of TOWER_ZONES) {
      items.push({
        floor,
        room: towerZoneName(zone),
        zone,
        box: towerRegionBox(floor, zone),
      });
    }
  }
  const rows = [];
  for (let i = 0; i < items.length; i += 1) {
    for (let j = 0; j < items.length; j += 1) {
      if (!centersMatch(matrixReal, items[i].box, matrixAnchor, items[j].box)) continue;
      rows.push({
        realFloor: items[i].floor,
        realRoom: items[i].room,
        anchorFloor: items[j].floor,
        anchorRoom: items[j].room,
        realZone: items[i].zone,
        anchorZone: items[j].zone,
        full: true,
        extent: '对应',
        keyReal: `tower-real-${items[i].floor}-${items[i].zone}`,
        keyAnchor: `tower-anchor-${items[j].floor}-${items[j].zone}`,
        tower: true,
      });
    }
  }
  rows.sort((a, b) => (
    a.realFloor - b.realFloor
    || sortZone(a.realZone) - sortZone(b.realZone)
    || a.anchorFloor - b.anchorFloor
    || sortZone(a.anchorZone) - sortZone(b.anchorZone)
  ));
  return rows;
}
