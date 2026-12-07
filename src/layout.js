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
    // Floors 2 and 3 sit opposite room 5. Match that door, x = 9..10.
    return {
      hingeX: 10, hingeZ: z, closedDirX: -1, openAngle: -Math.PI / 2,
      width: 1, outsideZ, special: false, handle: true,
    };
  }
  if (south && room.room === 1) {
    return {
      hingeX: room.x1, hingeZ: z, closedDirX: -1, openAngle: -Math.PI / 2,
      width: 1, outsideZ, special: false, handle: true,
    };
  }
  if (south && room.room === 3) {
    return {
      hingeX: room.x0, hingeZ: z, closedDirX: 1, openAngle: Math.PI / 2,
      width: 1, outsideZ, special: false, handle: true,
    };
  }
  if (!south && room.room === 7) {
    return {
      hingeX: room.x0, hingeZ: z, closedDirX: 1, openAngle: -Math.PI / 2,
      width: 1, outsideZ, special: false, handle: true,
    };
  }
  return {
    hingeX: room.x1, hingeZ: z, closedDirX: -1, openAngle: Math.PI / 2,
    width: 1, outsideZ, special: false, handle: true,
  };
}
