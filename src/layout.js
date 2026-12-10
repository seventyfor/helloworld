// West x = 0, east x = 20, south z = 0, north z = 15.
// Corridor, west to east, each 5 m. Labels are floor and Roman numeral, for example 1-I.
export const CORRIDORS = [
  { id: 'I', x0: 0, x1: 5, z0: 5, z1: 10 },
  { id: 'II', x0: 5, x1: 10, z0: 5, z1: 10 },
  { id: 'III', x0: 10, x1: 15, z0: 5, z1: 10 },
  { id: 'IV', x0: 15, x1: 20, z0: 5, z1: 10 },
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

// Every label is one 5×5×5 cell. Room 2 is split into west (左) and east (右).
export function cells() {
  const list = [];
  for (const room of ROOMS) {
    const yaw = room.side === 'south' ? 0 : Math.PI;
    if (room.room === 2) {
      list.push({ id: '2左', x0: 5, x1: 10, z0: room.z0, z1: room.z1, yaw });
      list.push({ id: '2右', x0: 10, x1: 15, z0: room.z0, z1: room.z1, yaw });
    } else {
      list.push({ id: room.room, x0: room.x0, x1: room.x1, z0: room.z0, z1: room.z1, yaw });
    }
  }
  for (const part of CORRIDORS) {
    list.push({ id: part.id, x0: part.x0, x1: part.x1, z0: part.z0, z1: part.z1, yaw: Math.PI / 2 });
  }
  return list;
}

function containsCell(cell, x, z) {
  const xIn = x >= cell.x0 - 1e-4 && (x < cell.x1 - 1e-4 || (cell.x1 >= 20 && x <= cell.x1 + 1e-4));
  const zIn = z >= cell.z0 - 1e-4 && (z < cell.z1 - 1e-4 || (cell.z1 >= 15 && z <= cell.z1 + 1e-4));
  return xIn && zIn;
}

export function cellAt(x, z) {
  if (x < -1e-4 || x > 20 + 1e-4 || z < -1e-4 || z > 15 + 1e-4) return null;
  return cells().find((cell) => containsCell(cell, x, z)) || null;
}

// Layout coordinates: west x = 0. y is the point height, so 0–5, 5–10 and 10–15 are floors 1–3.
export function areaLabel(x, z, y) {
  if (y < -1e-4 || y > 15 + 1e-4) return '楼外';
  const cell = cellAt(x, z);
  if (!cell) return '楼外';
  const floor = Math.floor((y + 0.001) / 5) + 1;
  if (floor < 1 || floor > 3) return '楼外';
  return `${floor}-${cell.id}`;
}

export function regionAt(x, z) {
  const cell = cellAt(x, z);
  if (!cell) return null;
  return { id: String(cell.id), x0: cell.x0, x1: cell.x1, z0: cell.z0, z1: cell.z1 };
}

export function placeSpots() {
  const spots = [];
  for (let floor = 1; floor <= 3; floor += 1) {
    for (const cell of cells()) {
      spots.push({
        value: `${floor}-${cell.id}`,
        floor,
        x: (cell.x0 + cell.x1) / 2,
        z: (cell.z0 + cell.z1) / 2,
        yaw: cell.yaw,
      });
    }
  }
  return spots;
}

// Keep the wall number off the doorway. Prefer the room midpoint, otherwise the wider solid side.
// Room 2 stays on the corridor wall, pinned west of the door (left = west).
export function wallMarkX(room, doorSpan) {
  const mid = (room.x0 + room.x1) / 2;
  const half = 0.24;
  const [d0, d1] = doorSpan;
  if (mid + half <= d0 + 1e-4 || mid - half >= d1 - 1e-4) return mid;
  const west = d0 - room.x0;
  const east = room.x1 - d1;
  if (room.room === 2) {
    if (west >= half * 2) return room.x0 + west / 2;
    if (east >= half * 2) return d1 + east / 2;
    return mid;
  }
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
  if (!south && room.room === 6 && floor === 0) {
    return {
      hingeX: room.x1, hingeZ: z, closedDirX: -1, openAngle: Math.PI / 2,
      width: 1.3, outsideZ, special: false, handle: true,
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
