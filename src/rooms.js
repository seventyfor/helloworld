import { ROOMS } from './layout.js';
import {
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

export function overlappingRooms(matrixReal, matrixAnchor) {
  const rooms = [];
  for (let floor = 0; floor < FLOORS; floor += 1) {
    for (const room of ROOMS) {
      const box = roomBox(floor, room);
      rooms.push({
        floor,
        room: room.room,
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
      rows.push({
        realFloor: rooms[i].floor + 1,
        realRoom: rooms[i].room,
        anchorFloor: rooms[j].floor + 1,
        anchorRoom: rooms[j].room,
        full: frac > 0.85,
        keyReal: `real-${rooms[i].floor}-${rooms[i].room}`,
        keyAnchor: `anchor-${rooms[j].floor}-${rooms[j].room}`,
      });
    }
  }
  rows.sort((a, b) => (
    a.realFloor - b.realFloor
    || a.realRoom - b.realRoom
    || a.anchorFloor - b.anchorFloor
    || a.anchorRoom - b.anchorRoom
  ));
  return rows;
}
