import * as THREE from 'three';
import { areaLabel } from './layout.js';

export const METEOR_MESH = { x: 12.5, z: 2.5, floorY: 10 };
export const DECIPHER_SECONDS = 4 * 3600;
export const DOLL_HEIGHT = 1.05;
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

// Wider at the base, narrower at the top, a little taller than the doll.
export function meteorStoneGeometry() {
  const geom = new THREE.IcosahedronGeometry(1, 2);
  const pos = geom.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const ny = Math.max(-1, Math.min(1, y));
    const bottom = (1 - ny) * 0.5;
    const flare = 0.16 + bottom * 0.24;
    const jag = 1 + 0.18 * Math.sin(x * 6.2 + 1.1) * Math.cos(z * 4.4 + y * 2.6);
    const height = (ny + 1) * 0.5 * 1.22;
    pos.setXYZ(
      i,
      x * flare * jag,
      height,
      z * flare * jag * (0.9 + 0.1 * Math.sin(z * 3.1 + x * 2)),
    );
  }
  geom.computeVertexNormals();
  geom.computeBoundingBox();
  geom.translate(0, -geom.boundingBox.min.y, 0);
  geom.computeBoundingBox();
  return geom;
}

export function lookingAtPoint(eye, look, point, minDot = 0.42, maxDist = 16) {
  const dx = point[0] - eye[0];
  const dy = point[1] - eye[1];
  const dz = point[2] - eye[2];
  const dist = Math.hypot(dx, dy, dz);
  if (dist < 0.15 || dist > maxDist) return false;
  const inv = 1 / dist;
  return (look[0] * dx + look[1] * dy + look[2] * dz) * inv >= minDot;
}

// Time accumulates only while the skill is running and the meteor stays in view.
export function decipherTick(progress, watching, now, last) {
  if (!watching) return { progress, last: null };
  const add = last == null ? 0 : Math.max(0, now - last);
  return { progress: progress + add, last: now };
}

export function decipherReady(seconds, need = DECIPHER_SECONDS) {
  return seconds + 1e-9 >= need;
}

export function formatDuration(seconds) {
  const whole = Math.max(0, Math.floor(seconds));
  const hh = Math.floor(whole / 3600);
  const mm = Math.floor((whole % 3600) / 60);
  const ss = whole % 60;
  const pad = (n) => String(n).padStart(2, '0');
  return `${hh}小时${pad(mm)}分${pad(ss)}秒`;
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

// Hover height sits below the doll head (~0.9) so floating metal stays under eye level.
export const HOVER_POINTS = {
  '1-1': { x: 17.5, z: 2.5, y: 0.72 },
  '1-4': { x: 17.5, z: 12.5, y: 0.72 },
  '1-5': { x: 12.5, z: 12.5, y: 0.72 },
};

// Half-extent of the white square hover pad (full side = 2.1 m).
export const HOVER_RADIUS = 1.05;

export function hoverPoint(label) {
  return HOVER_POINTS[label] || null;
}

export function hoverPadAt(x, z, y, half = HOVER_RADIUS) {
  if (y < -0.2 || y >= 5) return null;
  for (const [label, spot] of Object.entries(HOVER_POINTS)) {
    const dx = Math.abs(x - spot.x);
    const dz = Math.abs(z - spot.z);
    if (dx <= half + 1e-8 && dz <= half + 1e-8) return { label, ...spot };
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
export const ITEM_KG = {
  seal: 0.1,
  key: 0.2,
  pot: 1,
  lamp: 1,
  nuke: NUKE_KG,
  shell: 18,
  barrier: 0.5,
  doc: 0.05,
};

// Annihilation is only a real object cut by an anchor-world object.
// Objects brought in together never carve each other and never become one solid.
export function annihilationAllowed(targetFrom, cutterFrom) {
  return targetFrom === 'real' && cutterFrom === 'anchor';
}

export function canCarry(carried, id, bodyKg = BODY_KG) {
  const weight = ITEM_KG[id];
  if (weight == null) return false;
  const total = carried.reduce((sum, key) => sum + (ITEM_KG[key] || 0), 0);
  return total + weight <= bodyKg + 1e-9;
}
