import { areaLabel } from './layout.js';
import { pointInTower } from './tower.js';
import { strongRadiation } from './worldprops.js';

export const WEAK_LETHAL_SEC = 600 * 60;
export const STRONG_LETHAL_SEC = 60 * 60;
export const NUKE_RAD_BLAST_SEC = 60;
export const POD_HEAL_SEC = 8 * 3600;
export const POD_KG = 500;

// Layout X is mirrored against the 20 m building length (same as main.js mx).
const LAYOUT_MIRROR = 20;

// Continuous health drain: weak empties a full bar across the same 600 minutes.
export const WEAK_HEALTH_PER_SEC = 1 / WEAK_LETHAL_SEC;
export const STRONG_HEALTH_PER_SEC = WEAK_HEALTH_PER_SEC * 10;

export function radiationZone(layoutX, layoutZ, y, radiating) {
  if (!radiating) return null;
  // Tower volume is radiation-free (layout X → world X via the building mirror).
  const worldX = LAYOUT_MIRROR - layoutX;
  if (pointInTower(worldX, layoutZ, y)) return null;
  if (strongRadiation(layoutX, layoutZ, y)) return 'strong';
  const label = areaLabel(layoutX, layoutZ, y);
  if (!label) return 'weak';
  return 'weak';
}

export function freshVitals() {
  return {
    health: 1,
    weakSec: 0,
    strongSec: 0,
    dying: false,
    healSec: 0,
    incapacitated: false,
  };
}

// dtSec is world-clock delta. sealed = closed pod / shield blocks all exposure.
export function tickRadiationExposure(vitals, zone, dtSec, sealed) {
  const next = { ...vitals };
  if (!Number.isFinite(dtSec) || dtSec <= 0) return next;
  if (sealed || !zone) {
    if (next.dying && next.healSec > 0) {
      // heal handled separately while in own pod
    }
    return next;
  }
  if (zone === 'strong') {
    next.strongSec += dtSec;
    next.weakSec += dtSec * 10;
    next.health = Math.max(0, next.health - STRONG_HEALTH_PER_SEC * dtSec);
  } else if (zone === 'weak') {
    // Strong exposure pauses while only in weak radiation.
    next.weakSec += dtSec;
    next.health = Math.max(0, next.health - WEAK_HEALTH_PER_SEC * dtSec);
  }
  if (
    next.health <= 1e-9
    || next.weakSec + 1e-9 >= WEAK_LETHAL_SEC
    || next.strongSec + 1e-9 >= STRONG_LETHAL_SEC
  ) {
    next.health = 0;
    next.dying = true;
  }
  return next;
}

export function tickPodHeal(vitals, dtSec, inOwnPod) {
  const next = { ...vitals };
  if (!inOwnPod || !Number.isFinite(dtSec) || dtSec <= 0) return next;
  next.healSec += dtSec;
  if (next.healSec + 1e-9 >= POD_HEAL_SEC) {
    next.health = 1;
    next.weakSec = 0;
    next.strongSec = 0;
    next.dying = false;
    next.incapacitated = false;
    next.healSec = 0;
  }
  return next;
}

export function canAct(vitals) {
  return !!(vitals && !vitals.dying && !vitals.incapacitated);
}

export function nukeRadTick(armed, inRadiation, seconds, dtSec) {
  if (!armed || !inRadiation) return { seconds: 0, blast: false };
  const next = seconds + Math.max(0, dtSec);
  return { seconds: next, blast: next + 1e-9 >= NUKE_RAD_BLAST_SEC };
}
