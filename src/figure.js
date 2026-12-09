// Blocky person, feet at y = 0. Front is +Z. Crown is 1 m.
export function figureParts() {
  return [
    { name: 'legL', role: 'leg', x: -0.075, y: 0.19, z: 0, hx: 0.065, hy: 0.19, hz: 0.065 },
    { name: 'legR', role: 'leg', x: 0.075, y: 0.19, z: 0, hx: 0.065, hy: 0.19, hz: 0.065 },
    { name: 'body', role: 'torso', x: 0, y: 0.57, z: 0, hx: 0.10, hy: 0.19, hz: 0.05 },
    { name: 'armL', role: 'arm', x: -0.165, y: 0.57, z: 0, hx: 0.065, hy: 0.19, hz: 0.065 },
    { name: 'armR', role: 'arm', x: 0.165, y: 0.57, z: 0, hx: 0.065, hy: 0.19, hz: 0.065 },
    { name: 'head', role: 'head', x: 0, y: 0.90, z: 0, hx: 0.10, hy: 0.10, hz: 0.10 },
  ];
}

// Drawn skull is inset so hair can wrap the back without z-fighting.
export function skullPart() {
  return { name: 'skull', role: 'skull', x: 0, y: 0.88, z: 0.01, hx: 0.085, hy: 0.075, hz: 0.085 };
}

// Hair sits outside the skull. Short covers the nape; long also covers the upper rear.
export function hairParts() {
  return [
    { name: 'crown', style: 'both', x: 0, y: 1.005, z: -0.02, hx: 0.11, hy: 0.05, hz: 0.12 },
    // Overlap the rear skull face so the back of the head is not bare in god view.
    { name: 'nape', style: 'short', x: 0, y: 0.875, z: -0.105, hx: 0.095, hy: 0.1, hz: 0.04 },
    { name: 'longBack', style: 'long', x: 0, y: 0.55, z: -0.11, hx: 0.095, hy: 0.42, hz: 0.04 },
    { name: 'lockL', style: 'long', x: -0.12, y: 0.57, z: -0.07, hx: 0.0225, hy: 0.32, hz: 0.0225 },
    { name: 'lockR', style: 'long', x: 0.12, y: 0.57, z: -0.07, hx: 0.0225, hy: 0.32, hz: 0.0225 },
  ];
}

function boxCoversPoint(box, px, py, pz, pad = 0.01) {
  return Math.abs(px - box.x) <= box.hx + pad
    && Math.abs(py - box.y) <= box.hy + pad
    && Math.abs(pz - box.z) <= box.hz + pad;
}

export function hairCoversRearSkull(style, parts = hairParts(), head = skullPart()) {
  const worn = parts.filter((part) => part.style === 'both' || part.style === style);
  const samples = [];
  for (const t of [0.15, 0.5, 0.85]) {
    samples.push({
      x: head.x,
      y: head.y - head.hy + 2 * head.hy * t,
      z: head.z - head.hz,
    });
  }
  return samples.every((point) => worn.some((box) => boxCoversPoint(box, point.x, point.y, point.z)));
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
