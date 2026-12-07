import * as THREE from 'three';

const EPS = 1e-5;

export const BUILDING_MIN = [0, 0, 0];
export const BUILDING_MAX = [20, 15, 15];

const FACES = [
  [0, 1, 2, 3],
  [4, 5, 6, 7],
  [0, 1, 5, 4],
  [3, 2, 6, 7],
  [0, 3, 7, 4],
  [1, 2, 6, 5],
];

function q(n) {
  return Math.round(n * 1e3);
}

export function worldBoxCorners(matrix, min = BUILDING_MIN, max = BUILDING_MAX) {
  const [x0, y0, z0] = min;
  const [x1, y1, z1] = max;
  return [
    new THREE.Vector3(x0, y0, z0),
    new THREE.Vector3(x1, y0, z0),
    new THREE.Vector3(x1, y1, z0),
    new THREE.Vector3(x0, y1, z0),
    new THREE.Vector3(x0, y0, z1),
    new THREE.Vector3(x1, y0, z1),
    new THREE.Vector3(x1, y1, z1),
    new THREE.Vector3(x0, y1, z1),
  ].map((corner) => corner.applyMatrix4(matrix));
}

function axesOf(corners) {
  return [
    corners[1].clone().sub(corners[0]).normalize(),
    corners[3].clone().sub(corners[0]).normalize(),
    corners[4].clone().sub(corners[0]).normalize(),
  ];
}

export function obbIntersects(a, b) {
  const axesA = axesOf(a);
  const axesB = axesOf(b);
  const axes = [...axesA, ...axesB];
  for (const axisA of axesA) {
    for (const axisB of axesB) {
      const cross = new THREE.Vector3().crossVectors(axisA, axisB);
      if (cross.lengthSq() > 1e-8) axes.push(cross.normalize());
    }
  }
  for (const axis of axes) {
    let a0 = Infinity;
    let a1 = -Infinity;
    let b0 = Infinity;
    let b1 = -Infinity;
    for (const corner of a) {
      const d = corner.dot(axis);
      if (d < a0) a0 = d;
      if (d > a1) a1 = d;
    }
    for (const corner of b) {
      const d = corner.dot(axis);
      if (d < b0) b0 = d;
      if (d > b1) b1 = d;
    }
    if (a1 < b0 - 1e-4 || b1 < a0 - 1e-4) return false;
  }
  return true;
}

export function meshVolume(positions) {
  let volume = 0;
  for (let i = 0; i < positions.length; i += 9) {
    const ax = positions[i];
    const ay = positions[i + 1];
    const az = positions[i + 2];
    const bx = positions[i + 3];
    const by = positions[i + 4];
    const bz = positions[i + 5];
    const cx = positions[i + 6];
    const cy = positions[i + 7];
    const cz = positions[i + 8];
    volume += ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx);
  }
  return Math.abs(volume) / 6;
}

function outwardPlanes(corners) {
  const center = new THREE.Vector3();
  for (const corner of corners) center.add(corner);
  center.multiplyScalar(1 / corners.length);
  const planes = [];
  for (const face of FACES) {
    const pts = face.map((index) => corners[index]);
    const normal = new THREE.Vector3().crossVectors(
      pts[1].clone().sub(pts[0]),
      pts[2].clone().sub(pts[0]),
    );
    if (normal.lengthSq() < 1e-10) continue;
    normal.normalize();
    if (normal.dot(center.clone().sub(pts[0])) > 0) normal.negate();
    planes.push({ point: pts[0], normal, pts });
  }
  return planes;
}

function clipPolygon(poly, point, normal) {
  const out = [];
  const count = poly.length;
  for (let i = 0; i < count; i += 1) {
    const cur = poly[i];
    const prev = poly[(i + count - 1) % count];
    const dCur = cur.clone().sub(point).dot(normal);
    const dPrev = prev.clone().sub(point).dot(normal);
    const curIn = dCur <= EPS;
    const prevIn = dPrev <= EPS;
    if (curIn !== prevIn) {
      const denom = dPrev - dCur;
      const t = Math.abs(denom) < 1e-12 ? 0 : dPrev / denom;
      out.push(prev.clone().lerp(cur, t));
    }
    if (curIn) out.push(cur);
  }
  return out;
}

function clipToPlanes(pts, planes) {
  let poly = pts.map((p) => p.clone());
  for (const plane of planes) {
    poly = clipPolygon(poly, plane.point, plane.normal);
    if (poly.length < 3) return [];
  }
  return poly;
}

function cleanPolygon(poly) {
  const clean = [];
  for (const point of poly) {
    if (!clean.length || clean[clean.length - 1].distanceToSquared(point) > 1e-8) clean.push(point);
  }
  if (clean.length >= 2 && clean[0].distanceToSquared(clean[clean.length - 1]) <= 1e-8) clean.pop();
  return clean;
}

export function inwardPlanes(matrix, min = BUILDING_MIN, max = BUILDING_MAX) {
  return outwardPlanes(worldBoxCorners(matrix, min, max)).map((plane) => {
    const next = new THREE.Plane();
    next.setFromNormalAndCoplanarPoint(plane.normal.clone().negate(), plane.point);
    return next;
  });
}

export function intersectOrientedBoxes(matrixA, minA, maxA, matrixB, minB, maxB) {
  const planesA = outwardPlanes(worldBoxCorners(matrixA, minA, maxA));
  const planesB = outwardPlanes(worldBoxCorners(matrixB, minB, maxB));
  const seen = new Set();
  const edgeSeen = new Set();
  const positions = [];
  const normals = [];
  const edges = [];

  const emit = (poly, normal) => {
    const clean = cleanPolygon(poly);
    if (clean.length < 3) return;
    const outward = normal.clone().normalize();
    const center = new THREE.Vector3();
    for (const point of clean) center.add(point);
    center.multiplyScalar(1 / clean.length);
    const key = [q(outward.x), q(outward.y), q(outward.z), q(center.x), q(center.y), q(center.z)].join('|');
    if (seen.has(key)) return;
    seen.add(key);

    for (let i = 1; i < clean.length - 1; i += 1) {
      let a = clean[0];
      let b = clean[i];
      let c = clean[i + 1];
      const geometric = new THREE.Vector3().crossVectors(b.clone().sub(a), c.clone().sub(a));
      if (geometric.length() < 1e-5) continue;
      if (geometric.dot(outward) < 0) {
        const swap = b;
        b = c;
        c = swap;
      }
      for (const point of [a, b, c]) {
        positions.push(point.x, point.y, point.z);
        normals.push(outward.x, outward.y, outward.z);
      }
    }

    for (let i = 0; i < clean.length; i += 1) {
      const a = clean[i];
      const b = clean[(i + 1) % clean.length];
      const ka = `${q(a.x)},${q(a.y)},${q(a.z)}`;
      const kb = `${q(b.x)},${q(b.y)},${q(b.z)}`;
      const edgeKey = ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
      if (edgeSeen.has(edgeKey)) continue;
      edgeSeen.add(edgeKey);
      edges.push(a.x, a.y, a.z, b.x, b.y, b.z);
    }
  };

  for (const plane of planesA) emit(clipToPlanes(plane.pts, planesB), plane.normal);
  for (const plane of planesB) emit(clipToPlanes(plane.pts, planesA), plane.normal);
  if (positions.length < 9) return null;
  return { positions, normals, edges, volume: meshVolume(positions) };
}

// Intersection of the two building boxes. Positions are in world space.
export function overlapGeometry(matrixA, matrixB) {
  return intersectOrientedBoxes(matrixA, BUILDING_MIN, BUILDING_MAX, matrixB, BUILDING_MIN, BUILDING_MAX);
}

export function boundsOf(positions) {
  const box = new THREE.Box3();
  for (let i = 0; i < positions.length; i += 3) {
    box.expandByPoint(new THREE.Vector3(positions[i], positions[i + 1], positions[i + 2]));
  }
  return box;
}
