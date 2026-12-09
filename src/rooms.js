import * as THREE from 'three';
import { CORRIDORS, cells } from './layout.js';
import { BUILDING_MAX, BUILDING_MIN } from './overlap.js';

const FLOOR_H = 5;
const FLOORS = 3;
const LENGTH = 20;

function cellBox(floor, cell) {
  const x0 = Math.min(LENGTH - cell.x0, LENGTH - cell.x1);
  const x1 = Math.max(LENGTH - cell.x0, LENGTH - cell.x1);
  return {
    min: [x0, floor * FLOOR_H, cell.z0],
    max: [x1, (floor + 1) * FLOOR_H, cell.z1],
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

export function placeName(floor, roomId) {
  if (roomId == null) return '外部';
  return `${floor}-${roomId}`;
}

const corridorOrder = new Map(CORRIDORS.map((part, index) => [part.id, index]));

function sortOrder(roomId) {
  if (roomId == null) return 100;
  if (typeof roomId === 'number') return roomId;
  const text = String(roomId);
  if (corridorOrder.has(text)) return 80 + corridorOrder.get(text);
  return 20 + text.charCodeAt(0);
}

function centersMatch(matrixA, boxA, matrixB, boxB) {
  const centerA = boxCenter(boxA).applyMatrix4(matrixA);
  const centerB = boxCenter(boxB).applyMatrix4(matrixB);
  const localA = centerB.clone().applyMatrix4(matrixA.clone().invert());
  const localB = centerA.clone().applyMatrix4(matrixB.clone().invert());
  return containsBox(boxA, localA) && containsBox(boxB, localB);
}

function outsideBuilding(matrixFrom, box, matrixOther) {
  const center = boxCenter(box).applyMatrix4(matrixFrom);
  const local = center.applyMatrix4(matrixOther.clone().invert());
  return !containsBox({ min: BUILDING_MIN, max: BUILDING_MAX }, local);
}

function sameRoom(a, b) {
  return a === b || (a != null && b != null && String(a) === String(b));
}

// Where a building switch should land: the single table row for this cell.
export function transferTarget(rows, floor, room, inAnchor) {
  const chosen = rows.find((row) => {
    if (row.outside || row.realRoom == null || row.anchorRoom == null) return false;
    return inAnchor
      ? row.anchorFloor === floor && sameRoom(row.anchorRoom, room)
      : row.realFloor === floor && sameRoom(row.realRoom, room);
  });
  if (!chosen) return null;
  return {
    floor: inAnchor ? chosen.realFloor : chosen.anchorFloor,
    room: inAnchor ? chosen.realRoom : chosen.anchorRoom,
  };
}

export function spotInSpace(floor, roomId) {
  const cell = cells().find((item) => sameRoom(item.id, roomId));
  if (!cell) return null;
  return {
    x: (cell.x0 + cell.x1) / 2,
    z: (cell.z0 + cell.z1) / 2,
    y: (floor - 1) * FLOOR_H,
  };
}

// Keep the relative spot inside the paired cell. Only callers nudge if it lands in a wall.
export function mapPairedPosition(layoutX, worldZ, fromRoomId, toRoomId, toFloor) {
  const fromCell = cells().find((item) => sameRoom(item.id, fromRoomId));
  const toCell = cells().find((item) => sameRoom(item.id, toRoomId));
  if (!fromCell || !toCell) return null;
  const fromSpanX = Math.max(1e-6, fromCell.x1 - fromCell.x0);
  const fromSpanZ = Math.max(1e-6, fromCell.z1 - fromCell.z0);
  const u = (layoutX - fromCell.x0) / fromSpanX;
  const v = (worldZ - fromCell.z0) / fromSpanZ;
  return {
    x: toCell.x0 + u * (toCell.x1 - toCell.x0),
    z: toCell.z0 + v * (toCell.z1 - toCell.z0),
    y: (toFloor - 1) * FLOOR_H,
  };
}

export function labelCounterparts(rows, floor, room, inAnchor) {
  const matches = rows.filter((row) => (
    inAnchor
      ? row.anchorFloor === floor && row.anchorRoom === room
      : row.realFloor === floor && row.realRoom === room
  ));
  const names = [];
  for (const row of matches) {
    const name = row.outside
      ? '外部'
      : placeName(
        inAnchor ? row.realFloor : row.anchorFloor,
        inAnchor ? row.realRoom : row.anchorRoom,
      );
    if (!names.includes(name)) names.push(name);
  }
  return names.length ? names.join(' ') : '无';
}

export function overlappingRooms(matrixReal, matrixAnchor) {
  const items = [];
  for (let floor = 0; floor < FLOORS; floor += 1) {
    for (const cell of cells()) {
      items.push({
        floor,
        room: cell.id,
        box: cellBox(floor, cell),
      });
    }
  }
  const rows = [];
  for (let i = 0; i < items.length; i += 1) {
    for (let j = 0; j < items.length; j += 1) {
      if (!centersMatch(matrixReal, items[i].box, matrixAnchor, items[j].box)) continue;
      rows.push({
        realFloor: items[i].floor + 1,
        realRoom: items[i].room,
        anchorFloor: items[j].floor + 1,
        anchorRoom: items[j].room,
        full: true,
        extent: '对应',
        keyReal: `real-${items[i].floor}-${items[i].room}`,
        keyAnchor: `anchor-${items[j].floor}-${items[j].room}`,
      });
    }
  }
  for (const item of items) {
    if (outsideBuilding(matrixReal, item.box, matrixAnchor)) {
      rows.push({
        realFloor: item.floor + 1,
        realRoom: item.room,
        anchorFloor: null,
        anchorRoom: null,
        full: false,
        extent: '在外',
        outside: true,
        keyReal: `real-${item.floor}-${item.room}`,
        keyAnchor: '',
      });
    }
    if (outsideBuilding(matrixAnchor, item.box, matrixReal)) {
      rows.push({
        realFloor: null,
        realRoom: null,
        anchorFloor: item.floor + 1,
        anchorRoom: item.room,
        full: false,
        extent: '在外',
        outside: true,
        keyReal: '',
        keyAnchor: `anchor-${item.floor}-${item.room}`,
      });
    }
  }
  rows.sort((a, b) => (
    (a.realFloor ?? 99) - (b.realFloor ?? 99)
    || sortOrder(a.realRoom) - sortOrder(b.realRoom)
    || (a.anchorFloor ?? 99) - (b.anchorFloor ?? 99)
    || sortOrder(a.anchorRoom) - sortOrder(b.anchorRoom)
  ));
  return rows;
}

function isCorridor(roomId) {
  return corridorOrder.has(roomId);
}

// Each corridor keeps only its largest overlap. A room or corridor already
// used by one corridor cannot be paired with a second corridor.
export function keepLargestCorridorMatch(rows) {
  const plain = [];
  const involved = [];
  for (const row of rows) {
    if (isCorridor(row.realRoom) || isCorridor(row.anchorRoom)) involved.push(row);
    else plain.push(row);
  }
  involved.sort((a, b) => (b.volume || 0) - (a.volume || 0));
  const used = new Set();
  const kept = [];
  for (const row of involved) {
    const keys = [];
    if (row.realRoom != null) {
      keys.push(`${isCorridor(row.realRoom) ? 'real' : 'real-room'}-${row.realFloor}-${row.realRoom}`);
    }
    if (row.anchorRoom != null) {
      keys.push(`${isCorridor(row.anchorRoom) ? 'anchor' : 'anchor-room'}-${row.anchorFloor}-${row.anchorRoom}`);
    }
    if (keys.some((key) => used.has(key))) continue;
    keys.forEach((key) => used.add(key));
    kept.push(row);
  }
  return { rows: plain.concat(kept), used };
}
