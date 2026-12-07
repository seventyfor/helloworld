// West x = 0, east x = 20, south z = 0, north z = 15.
// Corridor, west to east, each 5 m. Labels are floor-letter, for example 1-a.
export const CORRIDORS = [
  { id: 'a', x0: 0, x1: 5, z0: 5, z1: 10 },
  { id: 'b', x0: 5, x1: 10, z0: 5, z1: 10 },
  { id: 'c', x0: 10, x1: 15, z0: 5, z1: 10 },
  { id: 'd', x0: 15, x1: 20, z0: 5, z1: 10 },
];

export const ROOMS = [
  { room: 1, x0: 0, x1: 5, z0: 0, z1: 5, side: 'south' },
  { room: 2, x0: 5, x1: 15, z0: 0, z1: 5, side: 'south' },
  { room: 3, x0: 15, x1: 20, z0: 0, z1: 5, side: 'south' },
  { room: 4, x0: 0, x1: 5, z0: 10, z1: 15, side: 'north' },
  { room: 5, x0: 5, x1: 10, z0: 10, z1: 15, side: 'north' },
  { room: 6, x0: 10, x1: 15, z0: 10, z1: 15, side: 'north' },
  { room: 7, x0: 15, x1: 20, z0: 10, z1: 15, side: 'north' },
];

// Layout coordinates: west x = 0. y is the foot height, so 0, 5 and 10 are floors 1–3.
export function areaLabel(x, z, y) {
  if (x < -1e-4 || x > 20 + 1e-4 || z < -1e-4 || z > 15 + 1e-4) return '楼外';
  const floor = Math.max(0, Math.min(2, Math.floor((y + 0.001) / 5))) + 1;
  const hit = (part) => x >= part.x0 - 1e-4 && x <= part.x1 + 1e-4 && z >= part.z0 - 1e-4 && z <= part.z1 + 1e-4;
  const strict = (part) => x > part.x0 + 1e-4 && x < part.x1 - 1e-4 && z > part.z0 + 1e-4 && z < part.z1 - 1e-4;
  const rooms = ROOMS.filter(hit);
  const corridors = CORRIDORS.filter(hit);
  const room = rooms.find(strict);
  const corridor = corridors.find(strict);
  if (room) return `${floor}-${room.room}`;
  if (corridor) return `${floor}-${corridor.id}`;
  if (corridors.length) return `${floor}-${corridors[0].id}`;
  if (rooms.length) return `${floor}-${rooms[rooms.length - 1].room}`;
  return '楼外';
}

// The room or corridor that contains this layout point. Shared edges prefer the corridor.
export function regionAt(x, z) {
  if (x < -1e-4 || x > 20 + 1e-4 || z < -1e-4 || z > 15 + 1e-4) return null;
  const hit = (part) => x >= part.x0 - 1e-4 && x <= part.x1 + 1e-4 && z >= part.z0 - 1e-4 && z <= part.z1 + 1e-4;
  const strict = (part) => x > part.x0 + 1e-4 && x < part.x1 - 1e-4 && z > part.z0 + 1e-4 && z < part.z1 - 1e-4;
  const room = ROOMS.find(strict);
  if (room) return { id: String(room.room), x0: room.x0, x1: room.x1, z0: room.z0, z1: room.z1 };
  const corridor = CORRIDORS.find(strict);
  if (corridor) return { id: corridor.id, x0: corridor.x0, x1: corridor.x1, z0: corridor.z0, z1: corridor.z1 };
  const edgeHall = CORRIDORS.find(hit);
  if (edgeHall) return { id: edgeHall.id, x0: edgeHall.x0, x1: edgeHall.x1, z0: edgeHall.z0, z1: edgeHall.z1 };
  const rooms = ROOMS.filter(hit);
  if (!rooms.length) return null;
  const last = rooms[rooms.length - 1];
  return { id: String(last.room), x0: last.x0, x1: last.x1, z0: last.z0, z1: last.z1 };
}

export function placeSpots() {
  const spots = [];
  for (let floor = 1; floor <= 3; floor += 1) {
    for (const room of ROOMS) {
      spots.push({
        value: `${floor}-${room.room}`,
        floor,
        x: (room.x0 + room.x1) / 2,
        z: (room.z0 + room.z1) / 2,
        yaw: room.side === 'south' ? 0 : Math.PI,
      });
    }
    for (const part of CORRIDORS) {
      spots.push({
        value: `${floor}-${part.id}`,
        floor,
        x: (part.x0 + part.x1) / 2,
        z: (part.z0 + part.z1) / 2,
        yaw: Math.PI / 2,
      });
    }
  }
  return spots;
}

// Keep the wall number off the doorway. Prefer the room midpoint, otherwise the wider solid side.
export function wallMarkX(room, doorSpan) {
  const mid = (room.x0 + room.x1) / 2;
  const half = 0.24;
  const [d0, d1] = doorSpan;
  if (mid + half <= d0 + 1e-4 || mid - half >= d1 - 1e-4) return mid;
  const west = d0 - room.x0;
  const east = room.x1 - d1;
  if (east >= west) return d1 + east / 2;
  return room.x0 + west / 2;
}

export function openingSpan(spec) {
  const latch = spec.hingeX + spec.closedDirX * spec.width;
  return [Math.min(spec.hingeX, latch), Math.max(spec.hingeX, latch)];
}

const DOOR_W = 1.1;

export function doorPlacement(floor, room) {
  const south = room.side === 'south';
  const z = south ? 5 : 10;
  const outsideZ = south ? 1 : -1;
  if (room.room === 2 && floor === 0) {
    return {
      hingeX: 10, hingeZ: z, closedDirX: -1, openAngle: -Math.PI / 2,
      width: 5, outsideZ, special: true, handle: false,
    };
  }
  if (room.room === 2) {
    // Floors 2 and 3 sit opposite room 5. Match that door.
    return {
      hingeX: 10, hingeZ: z, closedDirX: -1, openAngle: -Math.PI / 2,
      width: DOOR_W, outsideZ, special: false, handle: true,
    };
  }
  if (south && room.room === 1) {
    return {
      hingeX: room.x1, hingeZ: z, closedDirX: -1, openAngle: -Math.PI / 2,
      width: DOOR_W, outsideZ, special: false, handle: true,
    };
  }
  if (south && room.room === 3) {
    return {
      hingeX: room.x0, hingeZ: z, closedDirX: 1, openAngle: Math.PI / 2,
      width: DOOR_W, outsideZ, special: false, handle: true,
    };
  }
  if (!south && room.room === 7) {
    return {
      hingeX: room.x0, hingeZ: z, closedDirX: 1, openAngle: -Math.PI / 2,
      width: DOOR_W, outsideZ, special: false, handle: true,
    };
  }
  return {
    hingeX: room.x1, hingeZ: z, closedDirX: -1, openAngle: Math.PI / 2,
    width: DOOR_W, outsideZ, special: false, handle: true,
  };
}
