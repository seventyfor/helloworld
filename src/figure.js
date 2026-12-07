// Blocky person, feet at y = 0. Front is +Z. Crown is about 1.86 m.
export function figureParts() {
  return [
    { name: 'legL', role: 'leg', x: -0.14, y: 0.36, z: 0, hx: 0.12, hy: 0.36, hz: 0.12 },
    { name: 'legR', role: 'leg', x: 0.14, y: 0.36, z: 0, hx: 0.12, hy: 0.36, hz: 0.12 },
    { name: 'body', role: 'torso', x: 0, y: 1.08, z: 0, hx: 0.25, hy: 0.36, hz: 0.12 },
    { name: 'armL', role: 'arm', x: -0.39, y: 1.08, z: 0, hx: 0.12, hy: 0.36, hz: 0.12 },
    { name: 'armR', role: 'arm', x: 0.39, y: 1.08, z: 0, hx: 0.12, hy: 0.36, hz: 0.12 },
    { name: 'head', role: 'head', x: 0, y: 1.62, z: 0, hx: 0.24, hy: 0.24, hz: 0.24 },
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
