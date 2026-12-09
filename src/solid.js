import * as THREE from 'three';
import { Brush, Evaluator, ADDITION, SUBTRACTION, computeMeshVolume } from 'three-bvh-csg';

const evaluator = new Evaluator();
evaluator.attributes = ['position', 'normal'];
evaluator.useGroups = false;

function asBrush(geometry, matrix) {
  const brush = new Brush(geometry.clone());
  brush.matrixAutoUpdate = false;
  brush.matrix.copy(matrix);
  brush.matrix.decompose(brush.position, brush.quaternion, brush.scale);
  brush.matrixWorld.copy(matrix);
  brush.matrixWorldNeedsUpdate = false;
  return brush;
}

export function geometryVolume(geometry) {
  const position = geometry?.attributes?.position;
  if (!position || position.count < 3) return 0;
  return Math.abs(computeMeshVolume(geometry));
}

// Result is in the target geometry's local space. Only the overlapping solid is removed.
export function subtractGeometry(targetGeometry, targetMatrix, cutterGeometry, cutterMatrix) {
  const result = evaluator.evaluate(
    asBrush(targetGeometry, targetMatrix),
    asBrush(cutterGeometry, cutterMatrix),
    SUBTRACTION,
  );
  const geometry = result.geometry.clone();
  geometry.applyMatrix4(targetMatrix.clone().invert());
  // Group indexes point at materials the original mesh does not have, so the
  // piece renders white and looks fused with whatever it overlapped.
  geometry.clearGroups();
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

export function unionParts(parts) {
  let acc = null;
  for (const part of parts) {
    const baked = part.geometry.clone();
    baked.applyMatrix4(part.matrix);
    const brush = asBrush(baked, new THREE.Matrix4());
    acc = acc ? evaluator.evaluate(acc, brush, ADDITION) : brush;
    acc.matrix.identity();
    acc.matrixWorld.identity();
    acc.matrixAutoUpdate = false;
    acc.matrixWorldNeedsUpdate = false;
  }
  const geometry = acc.geometry.clone();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

let keyBlank = null;

export function keySolidGeometry() {
  if (keyBlank) return keyBlank;
  const bow = new THREE.TorusGeometry(0.035, 0.008, 8, 16);
  const bowMatrix = new THREE.Matrix4().makeRotationY(Math.PI / 2);
  const shaft = new THREE.BoxGeometry(0.11, 0.012, 0.018);
  const shaftMatrix = new THREE.Matrix4().makeTranslation(0.07, 0, 0);
  const tooth = new THREE.BoxGeometry(0.02, 0.028, 0.012);
  const toothMatrix = new THREE.Matrix4().makeTranslation(0.11, -0.016, 0);
  keyBlank = unionParts([
    { geometry: bow, matrix: bowMatrix },
    { geometry: shaft, matrix: shaftMatrix },
    { geometry: tooth, matrix: toothMatrix },
  ]);
  return keyBlank;
}

export function packGeometry(geometry) {
  const position = geometry.attributes.position;
  const normal = geometry.attributes.normal;
  return {
    position: Array.from(position.array),
    normal: normal ? Array.from(normal.array) : null,
  };
}

export function unpackGeometry(packed) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(packed.position, 3));
  if (packed.normal) geometry.setAttribute('normal', new THREE.Float32BufferAttribute(packed.normal, 3));
  else geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

// Identical copies start on top of each other. That full overlap is not an intentional carve.
export function samePlace(distance, limit = 0.03) {
  return distance < limit;
}
