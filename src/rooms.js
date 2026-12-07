import * as THREE from 'three';
import { CORRIDORS, ROOMS } from './layout.js';
import {
  BUILDING_MAX,
  BUILDING_MIN,
  intersectOrientedBoxes,
  obbIntersects,
  worldBoxCorners,
} from './overlap.js';

const FLOOR_H = 5;
const FLOORS = 3;
const LENGTH = 20;

function roomBox(floor, room) {
  const x0 = Math.min(LENGTH - room.x0, LENGTH - room.x1);
  const x1 = Math.max(LENGTH - room.x0, LENGTH - room.x1);
  return {
    min: [x0, floor * FLOOR_H, room.z0],
    max: [x1, (floor + 1) * FLOOR_H, room.z1],
  };
}

function boxVolume(box) {
  return (box.max[0] - box.min[0]) * (box.max[1] - box.min[1]) * (box.max[2] - box.min[2]);
}

function spaces() {
  return [
    ...ROOMS.map((room) => ({ id: room.room, x0: room.x0, x1: room.x1, z0: room.z0, z1: room.z1 })),
    ...CORRIDORS.map((part) => ({ id: part.id, x0: part.x0, x1: part.x1, z0: part.z0, z1: part.z1 })),
  ];
}

export function placeName(floor, roomId) {
  if (roomId == null) return '外部';
  return `${floor}-${roomId}`;
}

function sortOrder(roomId) {
  if (roomId == null) return 100;
  return typeof roomId === 'number' ? roomId : 20 + roomId.charCodeAt(0);
}

function room2Sides(matrix, positions) {
  const inv = matrix.clone().invert();
  const point = new THREE.Vector3();
  let west = false;
  let east = false;
  for (let i = 0; i < positions.length; i += 3) {
    point.set(positions[i], positions[i + 1], positions[i + 2]).applyMatrix4(inv);
    const layoutX = LENGTH - point.x;
    if (layoutX < 9.6) west = true;
    if (layoutX > 10.4) east = true;
  }
  return { west, east };
}

function partialSide(matrix, hit, ownerVolume) {
  if (!hit || hit.volume / ownerVolume > 0.85) return null;
  const sides = room2Sides(matrix, hit.positions);
  if (sides.west && sides.east) return '部分左右';
  if (sides.west) return '部分左';
  if (sides.east) return '部分右';
  return '部分';
}

function sideFromExtent(extent, which) {
  if (!extent) return '';
  const pattern = which
    ? new RegExp(`${which}部分(左右|左|右)`)
    : /部分(左右|左|右)/;
  const match = extent.match(pattern);
  return match ? match[1] : '';
}

// Bottom line of the walker tag. Room 2's two matches are marked 左 (west) or 右 (east).
// A match that is itself room 2 is marked the same way.
function ourRoom2Side(row, inAnchor, hereIsRoom2, otherIsRoom2) {
  if (!(hereIsRoom2 && otherIsRoom2)) return hereIsRoom2 ? sideFromExtent(row.extent) : '';
  return sideFromExtent(row.extent, inAnchor ? '锚定' : '现实');
}

function otherRoom2Side(row, inAnchor, hereIsRoom2, otherIsRoom2) {
  if (hereIsRoom2 && otherIsRoom2) return sideFromExtent(row.extent, inAnchor ? '现实' : '锚定');
  if (!hereIsRoom2 && otherIsRoom2) return sideFromExtent(row.extent);
  return '';
}

// Where a building switch should land, using the overlap table rather than the raw world point.
export function transferTarget(rows, floor, room, layoutX, inAnchor) {
  const interior = rows.filter((row) => {
    if (row.outside || row.realRoom == null || row.anchorRoom == null) return false;
    return inAnchor
      ? row.anchorFloor === floor && row.anchorRoom === room
      : row.realFloor === floor && row.realRoom === room;
  });
  if (!interior.length) return null;
  const hereIsRoom2 = room === 2;
  const standSide = layoutX < 10 ? '左' : '右';
  let chosen = interior.find((row) => row.full) || interior[0];
  if (hereIsRoom2 && interior.length >= 2) {
    const sided = interior.find((row) => {
      const otherRoom = inAnchor ? row.realRoom : row.anchorRoom;
      const side = ourRoom2Side(row, inAnchor, true, otherRoom === 2);
      return side === standSide || side === '左右' || side === '';
    });
    if (sided) chosen = sided;
  }
  const otherFloor = inAnchor ? chosen.realFloor : chosen.anchorFloor;
  const otherRoom = inAnchor ? chosen.realRoom : chosen.anchorRoom;
  const landSide = otherRoom2Side(chosen, inAnchor, hereIsRoom2, otherRoom === 2);
  return { floor: otherFloor, room: otherRoom, side: landSide === '左右' ? '' : landSide };
}

export function spotInSpace(floor, roomId, side) {
  const space = typeof roomId === 'number'
    ? ROOMS.find((item) => item.room === roomId)
    : CORRIDORS.find((item) => item.id === roomId);
  if (!space) return null;
  let x0 = space.x0;
  let x1 = space.x1;
  if (roomId === 2 && side === '左') x1 = Math.min(x1, 10);
  if (roomId === 2 && side === '右') x0 = Math.max(x0, 10);
  return {
    x: (x0 + x1) / 2,
    z: (space.z0 + space.z1) / 2,
    y: (floor - 1) * FLOOR_H,
  };
}

export function labelCounterparts(rows, floor, room, inAnchor) {
  const matches = rows.filter((row) => (
    inAnchor
      ? row.anchorFloor === floor && row.anchorRoom === room
      : row.realFloor === floor && row.realRoom === room
  ));
  const interiorCount = matches.filter((row) => !row.outside).length;
  const names = [];
  for (const row of matches) {
    if (row.outside) {
      if (!names.includes('外部')) names.push('外部');
      continue;
    }
    const otherFloor = inAnchor ? row.realFloor : row.anchorFloor;
    const otherRoom = inAnchor ? row.realRoom : row.anchorRoom;
    let name = `${otherFloor}-${otherRoom}`;
    const hereIsRoom2 = room === 2;
    const otherIsRoom2 = otherRoom === 2;
    let side = '';
    if (hereIsRoom2 && otherIsRoom2) side = sideFromExtent(row.extent, inAnchor ? '现实' : '锚定');
    else if (hereIsRoom2 && interiorCount >= 2) side = sideFromExtent(row.extent);
    else if (otherIsRoom2) side = sideFromExtent(row.extent);
    if (side) name += side;
    if (!names.includes(name)) names.push(name);
  }
  const rank = (label) => (label.endsWith('左') ? 0 : label.endsWith('右') ? 2 : 1);
  names.sort((a, b) => rank(a) - rank(b));
  return names.length ? names.join(' ') : '无';
}

export function overlappingRooms(matrixReal, matrixAnchor) {
  const rooms = [];
  for (let floor = 0; floor < FLOORS; floor += 1) {
    for (const space of spaces()) {
      const box = roomBox(floor, space);
      rooms.push({
        floor,
        room: space.id,
        box,
        volume: boxVolume(box),
      });
    }
  }
  const realCorners = rooms.map((room) => worldBoxCorners(matrixReal, room.box.min, room.box.max));
  const anchorCorners = rooms.map((room) => worldBoxCorners(matrixAnchor, room.box.min, room.box.max));
  const rows = [];
  for (let i = 0; i < rooms.length; i += 1) {
    for (let j = 0; j < rooms.length; j += 1) {
      if (!obbIntersects(realCorners[i], anchorCorners[j])) continue;
      const hit = intersectOrientedBoxes(
        matrixReal, rooms[i].box.min, rooms[i].box.max,
        matrixAnchor, rooms[j].box.min, rooms[j].box.max,
      );
      if (!hit || hit.volume < 0.08) continue;
      const frac = hit.volume / Math.min(rooms[i].volume, rooms[j].volume);
      const realSide = rooms[i].room === 2
        ? partialSide(matrixReal, hit, rooms[i].volume)
        : null;
      const anchorSide = rooms[j].room === 2
        ? partialSide(matrixAnchor, hit, rooms[j].volume)
        : null;
      let extent;
      if (realSide && anchorSide) extent = `现实${realSide} 锚定${anchorSide}`;
      else if (realSide || anchorSide) extent = realSide || anchorSide;
      else extent = frac > 0.85 ? '整间' : '部分';
      rows.push({
        realFloor: rooms[i].floor + 1,
        realRoom: rooms[i].room,
        anchorFloor: rooms[j].floor + 1,
        anchorRoom: rooms[j].room,
        full: extent === '整间',
        extent,
        volume: hit.volume,
        keyReal: `real-${rooms[i].floor}-${rooms[i].room}`,
        keyAnchor: `anchor-${rooms[j].floor}-${rooms[j].room}`,
      });
    }
  }
  const matched = keepLargestCorridorMatch(rows);
  const kept = matched.rows;
  const building = { min: BUILDING_MIN, max: BUILDING_MAX };
  for (const room of rooms) {
    const corridor = typeof room.room === 'string';
    const inAnchor = intersectOrientedBoxes(
      matrixReal, room.box.min, room.box.max,
      matrixAnchor, building.min, building.max,
    );
    if (!corridor || !matched.used.has(`real-${room.floor + 1}-${room.room}`))
    if (room.volume - (inAnchor ? inAnchor.volume : 0) > 0.5) {
      kept.push({
        realFloor: room.floor + 1,
        realRoom: room.room,
        anchorFloor: null,
        anchorRoom: null,
        full: false,
        extent: '在外',
        outside: true,
        keyReal: `real-${room.floor}-${room.room}`,
        keyAnchor: '',
      });
    }
    const inReal = intersectOrientedBoxes(
      matrixAnchor, room.box.min, room.box.max,
      matrixReal, building.min, building.max,
    );
    if (!corridor || !matched.used.has(`anchor-${room.floor + 1}-${room.room}`))
    if (room.volume - (inReal ? inReal.volume : 0) > 0.5) {
      kept.push({
        realFloor: null,
        realRoom: null,
        anchorFloor: room.floor + 1,
        anchorRoom: room.room,
        full: false,
        extent: '在外',
        outside: true,
        keyReal: '',
        keyAnchor: `anchor-${room.floor}-${room.room}`,
      });
    }
  }
  kept.sort((a, b) => (
    (a.realFloor ?? 99) - (b.realFloor ?? 99)
    || sortOrder(a.realRoom) - sortOrder(b.realRoom)
    || (a.anchorFloor ?? 99) - (b.anchorFloor ?? 99)
    || sortOrder(a.anchorRoom) - sortOrder(b.anchorRoom)
  ));
  return kept;
}

function isCorridor(roomId) {
  return typeof roomId === 'string';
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
