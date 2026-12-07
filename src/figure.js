// A standing figure, feet at y = 0, crown at about 1.9 m.
export function figureParts() {
  return [
    { name: 'head', kind: 'sphere', x: 0, y: 1.785, z: 0, r: 0.115 },
    { name: 'neck', kind: 'box', x: 0, y: 1.64, z: 0, hx: 0.05, hy: 0.045, hz: 0.05 },
    { name: 'torso', kind: 'box', x: 0, y: 1.39, z: 0, hx: 0.18, hy: 0.22, hz: 0.09 },
    { name: 'pelvis', kind: 'box', x: 0, y: 1.07, z: 0, hx: 0.16, hy: 0.1, hz: 0.09 },
    { name: 'thighL', kind: 'box', x: -0.09, y: 0.76, z: 0, hx: 0.065, hy: 0.21, hz: 0.07 },
    { name: 'thighR', kind: 'box', x: 0.09, y: 0.76, z: 0, hx: 0.065, hy: 0.21, hz: 0.07 },
    { name: 'shinL', kind: 'box', x: -0.09, y: 0.33, z: 0.01, hx: 0.055, hy: 0.22, hz: 0.06 },
    { name: 'shinR', kind: 'box', x: 0.09, y: 0.33, z: 0.01, hx: 0.055, hy: 0.22, hz: 0.06 },
    { name: 'footL', kind: 'box', x: -0.09, y: 0.04, z: 0.045, hx: 0.055, hy: 0.04, hz: 0.11 },
    { name: 'footR', kind: 'box', x: 0.09, y: 0.04, z: 0.045, hx: 0.055, hy: 0.04, hz: 0.11 },
    { name: 'armL', kind: 'box', x: -0.25, y: 1.4, z: 0, hx: 0.045, hy: 0.2, hz: 0.045 },
    { name: 'armR', kind: 'box', x: 0.25, y: 1.4, z: 0, hx: 0.045, hy: 0.2, hz: 0.045 },
    { name: 'foreL', kind: 'box', x: -0.25, y: 1.02, z: 0, hx: 0.04, hy: 0.18, hz: 0.04 },
    { name: 'foreR', kind: 'box', x: 0.25, y: 1.02, z: 0, hx: 0.04, hy: 0.18, hz: 0.04 },
  ];
}

export function figureExtent(parts = figureParts()) {
  let min = Infinity;
  let max = -Infinity;
  for (const part of parts) {
    const half = part.kind === 'sphere' ? part.r : part.hy;
    min = Math.min(min, part.y - half);
    max = Math.max(max, part.y + half);
  }
  return { min, max };
}
