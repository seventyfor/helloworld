import * as THREE from 'three';

/** Jailer hut: 5×5×5 m cube, 15 m south of the main building's south face (z=0). */
export const HUT_SIZE = 5;
export const HUT_H = 5;
export const HUT_CENTER_X = 10;
export const HUT_CENTER_Z = -15;
export const HUT_DOOR_W = 1.2;
export const HUT_WALL_T = 0.14;

export function hutBounds() {
  const h = HUT_SIZE / 2;
  return {
    x0: HUT_CENTER_X - h,
    x1: HUT_CENTER_X + h,
    z0: HUT_CENTER_Z - h,
    z1: HUT_CENTER_Z + h,
  };
}

export function jailerHutSpawn() {
  const b = hutBounds();
  return {
    x: HUT_CENTER_X,
    y: 0,
    z: b.z1 + 1.1,
    yaw: 0, // face +Z toward the three-storey building
  };
}

/** Orbit camera for the hut perspective view (door facade facing north). */
export function jailerHutView() {
  return {
    pos: [HUT_CENTER_X - 6.5, 7.5, HUT_CENTER_Z + 12],
    target: [HUT_CENTER_X, 2.4, HUT_CENTER_Z],
  };
}

export function pointInJailerHut(x, z, pad = 0) {
  const b = hutBounds();
  return x >= b.x0 + pad && x <= b.x1 - pad && z >= b.z0 + pad && z <= b.z1 - pad;
}

/**
 * Collision segments for the hut walls (world XZ).
 * North wall has a door gap; when the door is closed the leaf blocks the gap.
 */
export function jailerHutWallSegments(doorOpen = false) {
  const b = hutBounds();
  const segs = [];
  const push = (ax, az, bx, bz) => {
    if (Math.hypot(bx - ax, bz - az) > 0.02) segs.push([ax, az, bx, bz]);
  };
  // South / East / West full walls.
  push(b.x0, b.z0, b.x1, b.z0);
  push(b.x1, b.z0, b.x1, b.z1);
  push(b.x0, b.z0, b.x0, b.z1);
  // North wall with door opening centered on +Z face.
  const mid = HUT_CENTER_X;
  const d0 = mid - HUT_DOOR_W / 2;
  const d1 = mid + HUT_DOOR_W / 2;
  push(b.x0, b.z1, d0, b.z1);
  push(d1, b.z1, b.x1, b.z1);
  if (!doorOpen) {
    push(d0, b.z1, d1, b.z1);
  } else {
    push(d0, b.z1, d0, b.z1 - HUT_DOOR_W);
  }
  return segs;
}

export function slideJailerHut(x, z, dx, dz, doorOpen, bodyR = 0.18) {
  const segs = jailerHutWallSegments(doorOpen);
  const hitR = bodyR + HUT_WALL_T * 0.5;
  const hits = (px, pz) => {
    for (const [ax, az, bx, bz] of segs) {
      const abx = bx - ax;
      const abz = bz - az;
      const len2 = abx * abx + abz * abz || 1;
      let t = ((px - ax) * abx + (pz - az) * abz) / len2;
      t = Math.max(0, Math.min(1, t));
      if (Math.hypot(px - (ax + abx * t), pz - (az + abz * t)) < hitR) return true;
    }
    return false;
  };
  const dist = Math.hypot(dx, dz);
  const steps = Math.max(1, Math.ceil(dist / Math.max(0.08, hitR * 0.6)));
  let cx = x;
  let cz = z;
  const sx = dx / steps;
  const sz = dz / steps;
  for (let i = 0; i < steps; i += 1) {
    const nx = cx + sx;
    const nz = cz + sz;
    if (!hits(nx, nz)) {
      cx = nx;
      cz = nz;
      continue;
    }
    if (!hits(nx, cz)) {
      cx = nx;
      continue;
    }
    if (!hits(cx, nz)) {
      cz = nz;
      continue;
    }
    break;
  }
  return { x: cx, z: cz };
}

/**
 * 中式古风 5×5×5 cube hut.
 * Floor flush with ground; empty interior; north door only.
 * Wire edges show in 透视图; solids show in 真实模式.
 */
export function createJailerHut({ markSolid, markWire, markVisual, markSurface, doorOutMat, doorInMat } = {}) {
  const group = new THREE.Group();
  group.name = 'jailer-hut';
  group.position.set(HUT_CENTER_X, 0, HUT_CENTER_Z);

  const half = HUT_SIZE / 2;
  const wood = 0x4a321c;
  const red = 0x8b1e1e;
  const plaster = 0xf3e6c8;
  const tile = 0x5a5f66;
  const stone = 0x6e6860;
  const wireColor = 0xd2b48c;

  const wireMat = new THREE.LineBasicMaterial({ color: wireColor });
  const addWire = (geo, x, y, z, rotX = 0, rotY = 0, rotZ = 0) => {
    if (!markWire) return null;
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo), wireMat);
    edges.position.set(x, y, z);
    edges.rotation.set(rotX, rotY, rotZ);
    markWire(edges);
    group.add(edges);
    return edges;
  };

  const boxPart = (w, h, d, color, x, y, z, { rotX = 0, rotY = 0, rotZ = 0, wire = true } = {}) => {
    const geo = new THREE.BoxGeometry(w, h, d);
    const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color }));
    mesh.position.set(x, y, z);
    mesh.rotation.set(rotX, rotY, rotZ);
    markSolid?.(mesh);
    group.add(mesh);
    if (wire) addWire(geo, x, y, z, rotX, rotY, rotZ);
    return mesh;
  };

  // Floor flush with ground (thin deck, top at ~0).
  boxPart(HUT_SIZE - 0.02, 0.06, HUT_SIZE - 0.02, 0x6b4a2e, 0, -0.03, 0);

  // Corner pillars (full height).
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      boxPart(0.24, HUT_H, 0.24, red,
        sx * (half - 0.18), HUT_H / 2, sz * (half - 0.18));
    }
  }

  const wallY = HUT_H / 2;
  const t = HUT_WALL_T;
  // South / East / West walls — full 5 m height.
  boxPart(HUT_SIZE - 0.36, HUT_H, t, plaster, 0, wallY, -half + t / 2);
  boxPart(t, HUT_H, HUT_SIZE - 0.36, plaster, half - t / 2, wallY, 0);
  boxPart(t, HUT_H, HUT_SIZE - 0.36, plaster, -(half - t / 2), wallY, 0);

  // North wall with door opening (door leaf height ~2.2 m, solid above).
  const doorW = HUT_DOOR_W;
  const doorH = 2.2;
  const wing = (HUT_SIZE - 0.36 - doorW) / 2;
  boxPart(wing, HUT_H, t, plaster, -(doorW / 2 + wing / 2), wallY, half - t / 2);
  boxPart(wing, HUT_H, t, plaster, doorW / 2 + wing / 2, wallY, half - t / 2);
  boxPart(doorW, HUT_H - doorH, t, plaster, 0, doorH + (HUT_H - doorH) / 2, half - t / 2);
  boxPart(doorW + 0.24, 0.2, t + 0.06, wood, 0, doorH + 0.05, half - t / 2);

  // Door leaf (hinge on west jamb of the north opening).
  // Opaque Chinese studded door texture (no translucent fill).
  const leafW = doorW - 0.06;
  const leafH = doorH - 0.08;
  const hingeLocalX = -doorW / 2 + 0.03;
  const pivot = new THREE.Group();
  pivot.position.set(hingeLocalX, leafH / 2 + 0.04, half - t / 2);
  const leafGeo = new THREE.BoxGeometry(leafW, leafH, 0.1);
  const outMat = doorOutMat
    ? doorOutMat.clone()
    : new THREE.MeshStandardMaterial({ color: 0x8b1e1e, roughness: 0.84, metalness: 0.08 });
  const inMat = doorInMat
    ? doorInMat.clone()
    : new THREE.MeshStandardMaterial({ color: 0x5c3317, roughness: 0.84, metalness: 0.05 });
  if (outMat.map) {
    outMat.map = outMat.map.clone();
    outMat.map.repeat.set(1, 2);
    outMat.map.needsUpdate = true;
  }
  if (inMat.map) {
    inMat.map = inMat.map.clone();
    inMat.map.repeat.set(1, 2);
    inMat.map.needsUpdate = true;
  }
  // ±Z: outside (+Z / north) uses doorOut, inside uses doorIn.
  const leaf = new THREE.Mesh(leafGeo, [
    outMat, outMat, outMat, outMat, outMat, inMat,
  ]);
  leaf.position.set(leafW / 2, 0, 0);
  (markSurface || markSolid)?.(leaf);
  pivot.add(leaf);
  if (markWire) {
    const leafWire = new THREE.LineSegments(new THREE.EdgesGeometry(leafGeo), wireMat);
    leafWire.position.copy(leaf.position);
    markWire(leafWire);
    pivot.add(leafWire);
  }
  // Decorative gold studs on the outside face.
  for (let r = 0; r < 4; r += 1) {
    for (let c = 0; c < 2; c += 1) {
      const stud = new THREE.Mesh(
        new THREE.SphereGeometry(0.04, 8, 6),
        new THREE.MeshStandardMaterial({ color: 0xc2a35a, roughness: 0.45, metalness: 0.55 }),
      );
      stud.position.set(0.22 + c * 0.35, -0.7 + r * 0.45, 0.06);
      leaf.add(stud);
      (markSurface || markSolid)?.(stud);
    }
  }
  // 「小屋门」label on both faces (wire + solid).
  {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = 'rgba(32, 24, 18, 0.92)';
    ctx.fillRect(8, 20, 240, 88);
    ctx.fillStyle = '#f7f2e8';
    ctx.font = '700 64px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('小屋门', 128, 66);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    for (const face of [1, -1]) {
      for (const asWire of [true, false]) {
        const plate = new THREE.Mesh(
          new THREE.PlaneGeometry(0.7, 0.28),
          new THREE.MeshBasicMaterial({
            map,
            transparent: true,
            depthWrite: false,
            side: THREE.DoubleSide,
          }),
        );
        plate.position.set(leafW / 2, 0.25, face * 0.05);
        plate.rotation.y = face > 0 ? 0 : Math.PI;
        plate.raycast = () => {};
        if (asWire) markWire?.(plate);
        else markSolid?.(plate);
        pivot.add(plate);
      }
    }
  }
  const doorPick = new THREE.Mesh(
    new THREE.BoxGeometry(leafW + 0.15, leafH + 0.1, 0.45),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  doorPick.position.set(leafW / 2, 0, 0);
  markVisual?.(doorPick);
  pivot.add(doorPick);
  group.add(pivot);

  const door = {
    id: 'jailer-hut-door',
    open: false,
    openAngle: -Math.PI / 2,
    pivot,
    leaf,
    pick: doorPick,
  };
  doorPick.userData = { type: 'jailer-hut-door', door };
  leaf.userData = { type: 'jailer-hut-door', door };

  // Lattice windows.
  for (const sx of [-1, 1]) {
    boxPart(0.05, 1.1, 1.1, wood, sx * (half - 0.02), 1.7, 0, { wire: false });
    for (let i = -1; i <= 1; i += 1) {
      boxPart(0.03, 1.0, 0.03, wood, sx * (half - 0.02), 1.7, i * 0.32, { wire: false });
      boxPart(0.03, 0.03, 1.0, wood, sx * (half - 0.02), 1.7 + i * 0.32, 0, { wire: false });
    }
  }

  // Eaves ring.
  boxPart(HUT_SIZE + 0.5, 0.16, HUT_SIZE + 0.5, wood, 0, HUT_H - 0.08, 0);

  // Grey tiled gable roof sitting on the 5 m cube.
  const roofLen = HUT_SIZE + 1.0;
  const roofW = half + 0.5;
  for (const side of [-1, 1]) {
    const geo = new THREE.BoxGeometry(roofLen, 0.1, roofW * 1.1);
    const slab = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: tile }));
    const px = 0;
    const py = HUT_H + 0.35;
    const pz = side * (roofW * 0.4);
    const rx = side * 0.46;
    slab.position.set(px, py, pz);
    slab.rotation.x = rx;
    markSolid?.(slab);
    group.add(slab);
    addWire(geo, px, py, pz, rx, 0, 0);
  }
  boxPart(roofLen + 0.12, 0.18, 0.22, 0x3f4348, 0, HUT_H + 0.85, 0);
  for (const sx of [-1, 1]) {
    boxPart(0.28, 0.32, 0.32, tile, sx * (roofLen / 2 - 0.12), HUT_H + 0.85, 0);
  }

  // Stone threshold flush with ground at the door.
  boxPart(doorW + 0.3, 0.08, 0.35, stone, 0, 0.02, half + 0.12);

  // Plaque.
  boxPart(1.05, 0.3, 0.05, 0x3a1d0f, 0, doorH + 0.55, half + 0.06);

  // Outer shell outline for clear wire-mode silhouette.
  if (markWire) {
    const shell = new THREE.BoxGeometry(HUT_SIZE, HUT_H, HUT_SIZE);
    addWire(shell, 0, HUT_H / 2, 0);
  }

  return {
    group,
    door,
    spawn: jailerHutSpawn(),
    view: jailerHutView(),
  };
}

export function setJailerHutDoorOpen(door, open) {
  if (!door) return false;
  door.open = !!open;
  door.pivot.rotation.y = door.open ? door.openAngle : 0;
  return true;
}
