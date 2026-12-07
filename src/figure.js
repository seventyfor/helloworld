// Blocky person, feet at y = 0. Front is +Z. Crown is 1 m.
export function figureParts() {
  return [
    { name: 'legL', role: 'leg', x: -0.075, y: 0.19, z: 0, hx: 0.065, hy: 0.19, hz: 0.065 },
    { name: 'legR', role: 'leg', x: 0.075, y: 0.19, z: 0, hx: 0.065, hy: 0.19, hz: 0.065 },
    { name: 'body', role: 'torso', x: 0, y: 0.57, z: 0, hx: 0.10, hy: 0.19, hz: 0.05 },
    { name: 'armL', role: 'arm', x: -0.165, y: 0.57, z: 0, hx: 0.065, hy: 0.19, hz: 0.065 },
    { name: 'armR', role: 'arm', x: 0.165, y: 0.57, z: 0, hx: 0.065, hy: 0.19, hz: 0.065 },
    { name: 'head', role: 'head', x: 0, y: 0.87, z: 0, hx: 0.13, hy: 0.13, hz: 0.13 },
  ];
}

export function figureExtent(parts = figureParts()) {
  let min = Infinity;
  let max = -Infinity;
  for (const part of parts) {
    const half = part.hy;
    min = Math.min(min, part.y - half);
    max = Math.max(max, part.y + half);
  }
  return { min, max };
}
