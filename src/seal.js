import { CORRIDORS } from './layout.js';

/**
 * Seal mark lifecycle (building and tower share this; tower only adds pad alignment):
 * 1. Green brand → start recording reality into that mark's timeline.
 * 2. Red brand alone does nothing (any time); only trigger opens prep-in / later phases.
 * 3. Trigger: red → new green; old green vanishes; live world keeps replaying reality
 *    (including events after the trigger) until 锚出. New green starts next* recording.
 * 4. Erasing green voids its recording (and any leftover live world).
 * 5. Live world replays everything recorded since that brand began, until destroyed.
 * 6–7. Anchor-world state is immutable / non-interactive.
 * 8. At most one green and one red; brand order between them does not matter.
 */

const LENGTH = 20;
const corridorII = CORRIDORS.find((part) => part.id === 'II');

// Walker space mirrors layout x. Corridor II's floor center is the green circle.
export const SEAL_CIRCLE = {
  x: LENGTH - (corridorII.x0 + corridorII.x1) / 2,
  z: (corridorII.z0 + corridorII.z1) / 2,
  radius: 0.5,
};

export const CLOCK_START = 8 * 3600;
export const CLOCK_SKIPS = [1, 5, 10, 30, 60];

export function clockSeconds(hour, minute, second = 0) {
  const wrap = (value, max) => {
    const n = Math.floor(Number(value));
    if (!Number.isFinite(n)) return 0;
    return Math.min(max, Math.max(0, n));
  };
  const hh = wrap(hour, 23);
  const mm = wrap(minute, 59);
  const ss = wrap(second, 59);
  return hh * 3600 + mm * 60 + ss;
}

export function formatClock(totalSeconds) {
  const whole = Math.max(0, Math.floor(totalSeconds));
  const hh = Math.floor(whole / 3600) % 24;
  const mm = Math.floor((whole % 3600) / 60);
  const ss = whole % 60;
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(hh)}:${pad(mm)}:${pad(ss)}`;
}

// Anchor clock lags the real clock by the gap between the brand and the trigger.
export function anchorMoment(realSeconds, brandAt, triggerAt) {
  return realSeconds - (triggerAt - brandAt);
}

// Events are seconds after the brand. The doll replays the activity at the lagged
// anchor clock, so at the trigger it is still at the branded moment, not on the player.
export function replayLocalT(realSeconds, brandAt, triggerAt) {
  return anchorMoment(realSeconds, brandAt, triggerAt) - brandAt;
}

export function inGreenCircle(x, z, y, circle = SEAL_CIRCLE) {
  if (y < -0.05 || y > 4.2) return false;
  const dx = x - circle.x;
  const dz = z - circle.z;
  return dx * dx + dz * dz <= circle.radius * circle.radius + 1e-8;
}

// insideNormal points from the arrow toward the person standing inside the door.
export function facingArrow(eye, look, arrow, insideNormal, maxDist = 3.6, minDot = 0.72) {
  const to = [arrow[0] - eye[0], arrow[1] - eye[1], arrow[2] - eye[2]];
  const dist = Math.hypot(to[0], to[1], to[2]);
  if (dist < 0.2 || dist > maxDist) return false;
  const inv = 1 / dist;
  const dotLook = (look[0] * to[0] + look[1] * to[1] + look[2] * to[2]) * inv;
  if (dotLook < minDot) return false;
  const side = (eye[0] - arrow[0]) * insideNormal[0]
    + (eye[1] - arrow[1]) * insideNormal[1]
    + (eye[2] - arrow[2]) * insideNormal[2];
  return side > 0.05;
}

// events must be in time order. localT is seconds after the brand.
function towerDoorKey(door) {
  return `${door.floor}|${door.ring || (door.isHatch ? 'roof' : '')}|${door.isHatch ? 1 : 0}`;
}

export function reduceSealState(snapshot, events, localT) {
  const doors = new Map(snapshot.doors.map((door) => [door.id, { ...door }]));
  const towerDoorMap = new Map(
    (snapshot.towerDoors || []).map((door) => [towerDoorKey(door), { ...door }]),
  );
  let walker = snapshot.walker ? { visible: true, ...snapshot.walker } : null;
  const items = {};
  if (snapshot.items) {
    for (const [id, pose] of Object.entries(snapshot.items)) items[id] = { ...pose };
  }
  let shell = snapshot.shell ? { ...snapshot.shell } : null;
  const barriers = (snapshot.barriers || []).map((item) => ({ ...item }));
  const pods = (snapshot.pods || []).map((item) => ({ ...item }));
  for (const event of events) {
    if (event.t > localT + 1e-4) break;
    if (event.type === 'door') {
      const door = doors.get(event.id);
      if (door) door.open = event.open;
    } else if (event.type === 'arrow') {
      const door = doors.get(event.id);
      if (door) door.arrowEast = event.east;
    } else if (event.type === 'seal') {
      const door = doors.get(event.id);
      if (door) door.seal = event.seal;
    } else if (event.type === 'hatch') {
      const door = doors.get(event.id);
      if (door) door.hatchOpen = !!event.open;
    } else if (event.type === 'tower-door') {
      const key = towerDoorKey(event);
      const door = towerDoorMap.get(key) || {
        floor: event.floor,
        ring: event.ring || (event.isHatch ? 'roof' : ''),
        isHatch: !!event.isHatch,
        open: false,
      };
      door.open = !!event.open;
      towerDoorMap.set(key, door);
    } else if (event.type === 'walker') {
      walker = {
        x: event.x, y: event.y, z: event.z, yaw: event.yaw, pitch: event.pitch, visible: true,
      };
    } else if (event.type === 'presence') {
      if (event.visible) {
        walker = {
          x: event.x, y: event.y, z: event.z, yaw: event.yaw, pitch: event.pitch, visible: true,
        };
      } else {
        walker = walker ? { ...walker, visible: false } : { visible: false };
      }
    } else if (event.type === 'item' && event.id) {
      items[event.id] = {
        x: event.x, y: event.y, z: event.z, carried: !!event.carried,
      };
    } else if (event.type === 'shell') {
      shell = { x: event.x, y: event.y, z: event.z, split: !!event.split };
    } else if (event.type === 'barrier') {
      const pose = {
        i: event.i, x: event.x, y: event.y, z: event.z,
        form: event.form, carried: !!event.carried, host: event.host ?? null, trapped: !!event.trapped,
      };
      const found = barriers.find((item) => item.i === event.i);
      if (found) Object.assign(found, pose);
      else barriers.push(pose);
    } else if (event.type === 'pod') {
      const pose = { i: event.i, open: !!event.open };
      const found = pods.find((item) => item.i === event.i);
      if (found) Object.assign(found, pose);
      else pods.push(pose);
    }
  }
  return {
    doors: [...doors.values()],
    towerDoors: [...towerDoorMap.values()],
    walker,
    items,
    shell,
    barriers,
    pods,
  };
}

/**
 * Replay bodies are ghost images in prep-in (still in reality).
 * Once inside the anchor world (锚入期 / 锚出准备期) they are rigid solids
 * that shove the player; the player cannot block their paths.
 */
export function replayBodiesSolid(phase, inAnchor) {
  return !!inAnchor && (phase === 'in' || phase === 'prep-out');
}

export function nextSealPhase(id) {
  if (id === 'prep-in') return 'in';
  if (id === 'in') return 'prep-out';
  if (id === 'prep-out') return 'reality';
  return null;
}

export function sealPhaseLabel(id) {
  if (id === 'prep-in') return '锚入准备期';
  if (id === 'in') return '锚入期';
  if (id === 'prep-out') return '锚出准备期';
  return '';
}

export function sealPhaseAction(id) {
  if (id === 'prep-in') return '进入锚入期';
  if (id === 'in') return '进入锚出准备期';
  if (id === 'prep-out') return '回到现实';
  return '';
}

/**
 * Which timeline(s) receive a new reality event.
 * - events: green brand before any live world
 * - live: active replay world (keeps receiving until 锚出, even past trigger)
 * - next: new green created at trigger (next return's recording)
 */
export function sealRecordLanes(state) {
  const lanes = [];
  if (state?.live) lanes.push('live');
  if (state?.nextBrandAt) lanes.push('next');
  else if (state?.branded && !state?.live) lanes.push('events');
  return lanes;
}
