import { areaLabel } from './layout.js';

export const METEOR_MESH = { x: 12.5, z: 2.5, floorY: 10 };
export const DECIPHER_RADIUS = 1.25;
export const DECIPHER_SECONDS = 4 * 3600;
const MORNING = 8 * 3600;
const DAY = 86400;

// How many 08:00 marks have been passed after the meteor was placed at full size.
export function meteorShrinkCount(seconds) {
  if (seconds < MORNING) return 0;
  return Math.floor((seconds - MORNING) / DAY);
}

export function meteorScale(seconds) {
  return 0.9 ** meteorShrinkCount(seconds);
}

export function inDecipherCircle(meshX, meshZ, feetY, meteor = METEOR_MESH) {
  if (feetY < meteor.floorY - 0.4 || feetY > meteor.floorY + 4.6) return false;
  const dx = meshX - meteor.x;
  const dz = meshZ - meteor.z;
  return dx * dx + dz * dz <= DECIPHER_RADIUS * DECIPHER_RADIUS + 1e-8;
}

// Progress advances only while standing in the circle, and time skips count.
export function decipherProgress(progress, inside, now, last, duration = DECIPHER_SECONDS) {
  if (!inside) return { progress, last: null, done: progress >= duration };
  const add = last == null ? 0 : Math.max(0, now - last);
  const next = Math.min(duration, progress + add);
  return { progress: next, last: now, done: next >= duration };
}

export function strongRadiation(layoutX, layoutZ, y) {
  const label = areaLabel(layoutX, layoutZ, y);
  if (!label || label === '楼外') return false;
  const dash = label.indexOf('-');
  const floor = Number(label.slice(0, dash));
  const room = label.slice(dash + 1);
  if (floor === 3) return true;
  return room === 'I' || room === 'II' || room === 'III' || room === 'IV';
}

export const HOVER_POINTS = {
  '1-1': { x: 17.5, z: 2.5, y: 1.55 },
  '1-4': { x: 17.5, z: 12.5, y: 1.55 },
  '1-5': { x: 12.5, z: 12.5, y: 1.55 },
};

// Outer edge of the white circle drawn on each hover pad.
export const HOVER_RADIUS = 1.05;

export function hoverPoint(label) {
  return HOVER_POINTS[label] || null;
}

export function hoverPadAt(x, z, y, radius = HOVER_RADIUS) {
  if (y < -0.2 || y >= 5) return null;
  for (const [label, spot] of Object.entries(HOVER_POINTS)) {
    const dx = x - spot.x;
    const dz = z - spot.z;
    if (dx * dx + dz * dz <= radius * radius + 1e-8) return { label, ...spot };
  }
  return null;
}

// The 20 cm core is the only solid metal. The 1.2 m shell is a hollow cage.
export const NUKE_CORE_R = 0.1;
export const NUKE_SHELL_R = 0.6;
export const NUKE_MIN_OPENING = 1.2;
const SHELL_SKIN = 0.04;

// Same metal as the 30 cm, 1 kg pot, applied only to the solid core. The hollow shell adds none.
export const NUKE_KG = 0.3;

export function nukeContact(dist, bodyR = 0.18, shellR = NUKE_SHELL_R, coreR = NUKE_CORE_R) {
  if (dist < coreR + bodyR - 1e-8) return 'core';
  const outer = shellR + bodyR;
  const inner = shellR - SHELL_SKIN;
  if (dist >= inner - 1e-8 && dist < outer - 1e-8) return 'shell';
  return null;
}

// A shell that cannot move does not stop the body. The solid core does.
export function bodyStoppedByNuke(contact, moved, need) {
  if (contact !== 'core') return false;
  return moved + 1e-4 < need;
}

export const BODY_KG = 90;
export const ITEM_KG = { seal: 0.1, key: 0.2, pot: 1, nuke: NUKE_KG };

// Annihilation is only a real object cut by an anchor-world object.
// Objects brought in together never carve each other and never become one solid.
export function annihilationAllowed(targetFrom, cutterFrom) {
  return targetFrom === 'real' && cutterFrom === 'anchor';
}

export function canCarry(carried, id) {
  const weight = ITEM_KG[id];
  if (weight == null) return false;
  const total = carried.reduce((sum, key) => sum + (ITEM_KG[key] || 0), 0);
  return total + weight <= BODY_KG + 1e-9;
}
