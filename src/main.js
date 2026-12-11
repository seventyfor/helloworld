import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { CORRIDORS, ROOMS, areaLabel, cells, doorPlacement, openingSpan, placeSpots, regionAt, wallMarkX } from './layout.js';
import { applyVisualVisibility } from './visibility.js';
import {
  TOWER_BASE_Y, TOWER_CENTER_X, TOWER_CENTER_Z, TOWER_FLOOR_H, TOWER_FLOORS,
  TOWER_TOP_Y, TOWER_RADIUS, WELL_RADIUS, INNER_RING_R,   OUTER_RING_R,
  approachYaw, createTowerComplex, dropTowardTower, hatchCorridorPoint, isOnRoofDeck,
  clampOutsideTowerShell, landingCenterPoint, nearTowerRoofHatch, outerDoorInsidePoint,
  pointInLandingBrand, pointInsideTowerShell, pointInTower,
  radiusOf, roofTerracePoint, setTowerDoorOpen, shoveFromTowerDoors, slideTower, stairYawAt, stairYawAtPoint,
  stepAlongStair, stepOnLanding, towerAnnulusRadii, towerFloorNoAt, towerStairState,
  towerSupportY, yawFromStep,
} from './tower.js';
import {
  listTowerSealPads, towerSealDirAngle, towerSealPadPose,
  TOWER_SEAL_DIRS, TOWER_SEAL_SPOT_R,
} from './towerSeal.js';
import {
  mapTowerPointBetweenMounts, mapTowerYawBetweenMounts, overlappingTowerRegions,
  parseTowerRegionLabel, towerRegionAt, towerRegionSpot,
  TOWER_ZONES, towerZoneName,
} from './towerRegions.js';
import { BUILDING_MAX, BUILDING_MIN, inwardPlanes, overlapGeometry } from './overlap.js';
import { figureParts, hairParts, skullPart } from './figure.js';
import { labelCounterparts, mapPairedPosition, overlappingRooms, placeName, spotInSpace, transferTarget } from './rooms.js';
import { TEX_SIZE, texturePixels } from './textures.js';
import {
  BODY_R, blockersForFloor, dropTowardFloor, resolveLanding, shoveFromCircle, shoveFromSegments,
  slide, slideRadius, slideSegments, stepIntoRegion, yawWithClearance,
} from './collide.js';
import {
  CLOCK_START, anchorMoment, clockSeconds, formatClock, formatWorldDateTime,
  nextSealPhase, reduceSealState, replayBodiesSolid, replayLocalT,
  sealPhaseAction, sealPhaseLabel, sealRecordLanes, worldDateTime, worldSecondsAtTimeOfDay,
} from './seal.js';
import { createWeatherSystem } from './weather.js';
import {
  BODY_KG,   DECIPHER_SECONDS, ITEM_KG, METEOR_MESH, NUKE_CORE_R, NUKE_MIN_OPENING,
  NUKE_SHELL_R, bodyStoppedByNuke, canCarry, decipherReady, decipherTick, formatDuration,
  hoverPoint, HOVER_RADIUS, annihilationAllowed, hoverPadAt, lookingAtPoint, meteorScale,
  meteorStoneGeometry, nukeContact,
} from './worldprops.js';
import {
  buildMatchDeck, ensureHourCodes, flipMatchCard, matchLevelById,
  phraseSilencesMeteor, resolveMatchPair,
} from './match.js';
import {
  geometryVolume, keySolidGeometry, packGeometry, samePlace, subtractGeometry, unpackGeometry,
} from './solid.js';
import {
  DEFAULT_OPEN, DOOR_HOLD, DOLLS, OUTDOOR_DOLLS, TOWER_DOLLS,
  canToggleDoor, canToggleHatch, canToggleSideGate,
  dollById, dollsForCast,
  isTowerDoll, isOutdoorDoll, dollRooms,
  forcedOpen, segmentHitsSphere,
} from './rules.js';
import {
  createOutdoorEnvironment, clampToOutdoor, outdoorGroundHeight,
  pointInWell, slideInWell, WELL_WEST_X,
} from './grounds.js';
import {
  TOWER_WEST_GATE_CODE, climbRopeLadder, codesMatch, createDrawbridge, createRopeLadder,
  drawbridgeStandNearGate, drawbridgeWalkBounds, nearRopeLadder, outerDoorCodeForFloor,
  pointOnDrawbridge, ropeLadderPath,
} from './outdoors.js';
import {
  createJailerHut, jailerHutSpawn, jailerHutView, setJailerHutDoorOpen, slideJailerHut,
} from './jailerHut.js';
import {
  POD_KG, canAct, freshVitals, nukeRadTick, radiationZone, tickPodHeal, tickRadiationExposure,
} from './radiation.js';

const THEME_COLORS = {
  night: { real: '#6EAFD4', anchor: '#E2A15A' },
  day: { real: '#1A5278', anchor: '#B85A28' },
};
const ORBIT_FOV = 45;
const EYE_FOV = 60;
const EYE_HEIGHT = 0.84;

// West x=0 → East x=20, South z=0 → North z=15, up +Y.
// Left = west, right = east. Top-down: up = north.
const BUILD_L = 20;
const BUILD_W = 15;
const FLOOR_H = 5;
const FLOORS = 3;
const LAMP_LIGHT_INTENSITY = 5.2;
const LAMP_LIGHT_DISTANCE = 28;
const sightMeshes = [];
const throwMeshes = [];
const DOOR_H = 2.1;
const SPECIAL_DOOR_H = 5;
const DOOR_T = 0.004;
const HATCH_W = 0.3;
const HATCH_H = 0.22;
const HATCH_Y = 0.92;
const HANDLE_R = 0.05;
const LEAF_GAP = 0.02;
const GATE_W = 2.5;
const GATE_H = 3.2;
const GATE_T = 0.16;

const COLOR = {
  wall: 0xd5e6f2,
  door: 0x49a6ff,
  special: 0xff6a2c,
  gate: 0xe6b34a,
  handle: 0xffe3a3,
  wheel: 0xf4f7fb,
  arrow: 0xff3355,
};

const viewport = document.getElementById('viewport');
const statusEl = document.getElementById('status');
const roseEl = document.getElementById('rose');

const scene = new THREE.Scene();
// Geometry is authored with x = 0 at the west, then mirrored so x = 0 is east
// and x = 20 is west. Facing north, +X then sits on the left, which is west.
function mx(x) { return BUILD_L - x; }

const camera = new THREE.PerspectiveCamera(ORBIT_FOV, 1, 0.08, 600);
scene.add(camera);
camera.position.set(-8, 17, -12);

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setClearColor(0x000000, 0);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.autoClear = false;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.domElement.tabIndex = -1;
viewport.appendChild(renderer.domElement);

const labelRenderer = new CSS2DRenderer();
labelRenderer.domElement.style.position = 'absolute';
labelRenderer.domElement.style.inset = '0';
labelRenderer.domElement.style.overflow = 'hidden';
labelRenderer.domElement.style.pointerEvents = 'none';
labelRenderer.domElement.style.zIndex = '1';
viewport.appendChild(labelRenderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(10, 6, 7.5);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.minDistance = 4;
controls.maxDistance = 220;
controls.minPolarAngle = 0.02;
controls.maxPolarAngle = Math.PI - 0.02;
controls.zoomToCursor = true;
controls.mouseButtons = {
  LEFT: THREE.MOUSE.ROTATE,
  MIDDLE: THREE.MOUSE.DOLLY,
  RIGHT: THREE.MOUSE.PAN,
};
controls.update();

const hemi = new THREE.HemisphereLight(0xdde7f0, 0x2a3542, 1.15);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffffff, 1.35);
sun.position.set(12, 28, 6);
sun.castShadow = false;
scene.add(sun);
sun.target.position.set(10, 0, 7.5);
scene.add(sun.target);

const weatherSystem = createWeatherSystem({
  scene,
  hemiLight: hemi,
  sunLight: sun,
  center: { x: 40, y: 0, z: 7.5 },
});

const exploreLightState = {
  corridorOn: false,
  corridorOnAt: null,
};

const lineMaterials = [];
function makeLineMat(color, dashed, width) {
  const mat = new LineMaterial({
    color,
    linewidth: width,
    dashed,
    dashSize: 0.24,
    gapSize: 0.16,
    depthTest: true,
    depthWrite: false,
    worldUnits: false,
  });
  if (dashed) mat.depthFunc = THREE.GreaterEqualDepth;
  lineMaterials.push(mat);
  return mat;
}

const doorSolidMat = makeLineMat(COLOR.door, false, 2.4);
const doorDashMat = makeLineMat(COLOR.door, true, 2);
const specialSolidMat = makeLineMat(COLOR.special, false, 2.6);
const specialDashMat = makeLineMat(COLOR.special, true, 2.1);
const gateSolidMat = makeLineMat(COLOR.gate, false, 2.4);
const gateDashMat = makeLineMat(COLOR.gate, true, 2);
const wheelSolidMat = makeLineMat(COLOR.wheel, false, 1.8);
const wheelDashMat = makeLineMat(COLOR.wheel, true, 1.5);
const arrowSolidMat = makeLineMat(COLOR.arrow, false, 2.4);
const arrowDashMat = makeLineMat(COLOR.arrow, true, 2);

const occMat = new THREE.MeshBasicMaterial({
  side: THREE.DoubleSide,
  colorWrite: false,
  depthWrite: true,
  polygonOffset: true,
  polygonOffsetFactor: 2,
  polygonOffsetUnits: 2,
});

const pickMat = new THREE.MeshBasicMaterial({
  transparent: true,
  opacity: 0,
  depthWrite: false,
  colorWrite: false,
  side: THREE.DoubleSide,
});

const buildings = [];
let active = null;
let reality = null;
let anchor = null;
// 'copy' = sidebar duplicate; 'seal' = return-mark world. Only copy shows the walk HUD tools.
let anchorSource = null;
// Declared early: tower boot calls isTowerCastActive → must not hit TDZ on walker.
let walker = null;

function beginBuilding(kind, color) {
  ensurePacks();
  const wallWidth = kind === 'anchor' ? 3.1 : 2;
  const dashWidth = kind === 'anchor' ? 2.5 : 1.6;
  active = {
    kind,
    color,
    root: new THREE.Group(),
    floorGroups: [],
    edges: new Map(),
    slabRecords: [],
    doors: [],
    gates: [],
    labels: [],
    wallSolidLine: null,
    wallDashLine: null,
    wallSolidMat: makeLineMat(color, false, wallWidth),
    wallDashMat: makeLineMat(color, true, dashWidth),
  };
  active.root.name = kind;
  active.packs = kind === 'anchor' ? anchorPacks : realPacks;
  if (kind === 'anchor') {
    active.wallSolidMat.polygonOffset = true;
    active.wallSolidMat.polygonOffsetFactor = 4;
    active.wallSolidMat.polygonOffsetUnits = 4;
    active.wallDashMat.polygonOffset = true;
    active.wallDashMat.polygonOffsetFactor = 4;
    active.wallDashMat.polygonOffsetUnits = 4;
  }
  scene.add(active.root);
  for (let i = 0; i < FLOORS; i += 1) {
    const g = new THREE.Group();
    g.name = `${kind}-floor-${i + 1}`;
    active.root.add(g);
    active.floorGroups.push(g);
  }
  buildings.push(active);
  resize();
  return active;
}

function qn(n) { return Math.round(n * 1000) / 1000; }
function edgeKey(a, b) {
  const ka = `${qn(a[0])},${qn(a[1])},${qn(a[2])}`;
  const kb = `${qn(b[0])},${qn(b[1])},${qn(b[2])}`;
  return ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
}
function addEdge(floor, a, b) {
  if (Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 1e-4) return;
  const key = edgeKey(a, b);
  let rec = active.edges.get(key);
  if (!rec) {
    rec = { a, b, floors: new Set() };
    active.edges.set(key, rec);
  }
  rec.floors.add(floor);
}

function addRectEdges(floor, u0, u1, v0, v1, holes, toPoint) {
  const corners = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
  for (let i = 0; i < 4; i += 1) {
    const p = corners[i];
    const n = corners[(i + 1) % 4];
    addEdge(floor, toPoint(p[0], p[1]), toPoint(n[0], n[1]));
  }
  for (const h of holes) {
    const hc = [[h.u0, h.v0], [h.u1, h.v0], [h.u1, h.v1], [h.u0, h.v1]];
    for (let i = 0; i < 4; i += 1) {
      const p = hc[i];
      const n = hc[(i + 1) % 4];
      addEdge(floor, toPoint(p[0], p[1]), toPoint(n[0], n[1]));
    }
  }
}

function quadsMinusBottomHoles(u0, u1, v0, v1, holes) {
  const cuts = new Set([u0, u1]);
  for (const h of holes) {
    cuts.add(Math.min(u1, Math.max(u0, h.u0)));
    cuts.add(Math.min(u1, Math.max(u0, h.u1)));
  }
  const xs = [...cuts].sort((a, b) => a - b);
  const quads = [];
  for (let i = 0; i < xs.length - 1; i += 1) {
    const a = xs[i];
    const b = xs[i + 1];
    if (b - a < 1e-4) continue;
    const mid = (a + b) / 2;
    let top = v0;
    for (const h of holes) {
      if (mid > h.u0 + 1e-5 && mid < h.u1 - 1e-5) top = Math.max(top, h.v1);
    }
    if (top < v1 - 1e-4) quads.push([a, top, b, v1]);
  }
  return quads;
}

function pushQuad(buf, p00, p10, p11, p01) {
  buf.push(...p00, ...p10, ...p11, ...p00, ...p11, ...p01);
}

function addWall(floor, normal, constant, u0, u1, v0, v1, holes, positions) {
  let U0 = u0;
  let U1 = u1;
  let holesM = holes;
  let xConst = constant;
  if (normal === 'z') {
    U0 = mx(u1);
    U1 = mx(u0);
    holesM = holes.map((h) => ({ u0: mx(h.u1), u1: mx(h.u0), v0: h.v0, v1: h.v1 }));
  } else {
    xConst = mx(constant);
  }
  const toPoint = (u, v) => (
    normal === 'z' ? [u, v, constant] : [xConst, v, u]
  );
  addRectEdges(floor, U0, U1, v0, v1, holesM, toPoint);
  const quads = quadsMinusBottomHoles(U0, U1, v0, v1, holesM);
  for (const [a, bottom, b, top] of quads) {
    if (normal === 'z') {
      pushQuad(
        positions,
        [a, bottom, constant],
        [b, bottom, constant],
        [b, top, constant],
        [a, top, constant],
      );
    } else {
      pushQuad(
        positions,
        [xConst, bottom, a],
        [xConst, bottom, b],
        [xConst, top, b],
        [xConst, top, a],
      );
    }
  }
}

function holeFromDoor(spec, y0) {
  const latch = spec.hingeX + spec.closedDirX * spec.width;
  return {
    u0: Math.min(spec.hingeX, latch),
    u1: Math.max(spec.hingeX, latch),
    v0: y0,
    v1: y0 + (spec.special ? SPECIAL_DOOR_H : DOOR_H),
  };
}

function buildShell() {
  for (let floor = 0; floor < FLOORS; floor += 1) {
    const y0 = floor * FLOOR_H;
    const y1 = y0 + FLOOR_H;
    const positions = [];
    const southHoles = [];
    const northHoles = [];
    for (const room of ROOMS) {
      const spec = doorPlacement(floor, room);
      const hole = holeFromDoor(spec, y0);
      if (room.side === 'south') southHoles.push(hole);
      else northHoles.push(hole);
    }
    const gateHole = floor === 0
      ? [{ u0: 7.5 - GATE_W / 2, u1: 7.5 + GATE_W / 2, v0: 0, v1: GATE_H }]
      : [];

    addWall(floor, 'z', 0, 0, BUILD_L, y0, y1, [], positions);
    addWall(floor, 'z', BUILD_W, 0, BUILD_L, y0, y1, [], positions);
    addWall(floor, 'z', 5, 0, BUILD_L, y0, y1, southHoles, positions);
    addWall(floor, 'z', 10, 0, BUILD_L, y0, y1, northHoles, positions);
    addWall(floor, 'x', 0, 0, BUILD_W, y0, y1, gateHole, positions);
    addWall(floor, 'x', BUILD_L, 0, BUILD_W, y0, y1, gateHole, positions);

    if (floor === 0) addRoom12Opening(floor, positions, null, null);
    else addWall(floor, 'x', 5, 0, 5, y0, y1, [], positions);
    addWall(floor, 'x', 15, 0, 5, y0, y1, [], positions);
    addWall(floor, 'x', 5, 10, 15, y0, y1, [], positions);
    addWall(floor, 'x', 10, 10, 15, y0, y1, [], positions);
    addWall(floor, 'x', 15, 10, 15, y0, y1, [], positions);

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    const mesh = new THREE.Mesh(geo, occMat);
    markOcc(mesh);
    active.floorGroups[floor].add(mesh);
    addSolidStorey(floor, southHoles, northHoles);
  }

function addSolidStorey(floor, southHoles, northHoles) {
  const group = active.floorGroups[floor];
  const pack = active.packs[floor];
  const y0 = floor * FLOOR_H;
  const y1 = y0 + FLOOR_H;
  const holesZ = (holes) => holes.map((h) => ({ u0: mx(h.u1), u1: mx(h.u0), v0: h.v0, v1: h.v1 }));
  const zQuads = (holes) => quadsMinusBottomHoles(0, BUILD_L, y0, y1, holesZ(holes));
  const gate = floor === 0
    ? [{ u0: 7.5 - GATE_W / 2, u1: 7.5 + GATE_W / 2, v0: y0, v1: y0 + GATE_H }]
    : [];
  const xQuads = (holes) => quadsMinusBottomHoles(0, BUILD_W, y0, y1, holes);
  addVertical(group, zQuads([]), 'z', 0, pack.wall, pack.wall);
  addVertical(group, zQuads(southHoles), 'z', 5, pack.corridorWall, pack.wall);
  addVertical(group, zQuads(northHoles), 'z', 10, pack.wall, pack.corridorWall);
  addVertical(group, zQuads([]), 'z', BUILD_W, pack.wall, pack.wall);
  addVertical(group, xQuads(gate), 'x', 0, pack.wall, pack.wall);
  addVertical(group, xQuads(gate), 'x', BUILD_L, pack.wall, pack.wall);
  if (floor === 0) addRoom12Opening(floor, null, group, pack.wall);
  else addVertical(group, [[0, y0, 5, y1]], 'x', mx(5), pack.wall, pack.wall);
  addVertical(group, [[0, y0, 5, y1]], 'x', mx(15), pack.wall, pack.wall);
  for (const x of [5, 10, 15]) addVertical(group, [[10, y0, 15, y1]], 'x', mx(x), pack.wall, pack.wall);
  addHorizontal(group, 0, BUILD_L, 0, 5, y0, true, pack.floor);
  addHorizontal(group, 0, BUILD_L, 10, BUILD_W, y0, true, pack.floor);
  addHorizontal(group, 0, BUILD_L, 5, 10, y0, true, pack.corridorFloor);
  addHorizontal(group, 0, BUILD_L, 0, 5, y1, false, pack.ceiling);
  addHorizontal(group, 0, BUILD_L, 10, BUILD_W, y1, false, pack.ceiling);
  addHorizontal(group, 0, BUILD_L, 5, 10, y1, false, pack.corridorCeiling);
  addStoreyMarks(group, floor, y0);
}

function addStoreyMarks(group, floor, y0) {
  for (const room of ROOMS) {
    const text = `${floor + 1}-${room.room}`;
    const y = y0 + 1.42;
    const spec = doorPlacement(floor, room);
    const lx = mx(wallMarkX(room, openingSpan(spec)));
    const south = room.side === 'south';
    const zWall = south ? 5 : 10;
    const towardCorridor = south ? 1 : -1;
    // Room 2 stays on the corridor wall; wallMarkX puts it west of the door.
    // Both corridor face and room face get a stamp.
    const corridor = makeStamp(text, 0.62, 0.26);
    corridor.position.set(lx, y, zWall + towardCorridor * 0.03);
    placeFacing(corridor, towardCorridor);
    const inner = makeStamp(text, 0.62, 0.26);
    inner.position.set(lx, y, zWall - towardCorridor * 0.03);
    placeFacing(inner, -towardCorridor);
    group.add(corridor, inner);
  }
  for (const part of CORRIDORS) {
    const plate = makeStamp(part.id, 0.64, 0.32);
    plate.position.set(
      (mx(part.x0) + mx(part.x1)) / 2,
      y0 + 0.04,
      (part.z0 + part.z1) / 2,
    );
    // Lay flat, face up. Texture up is north, so the numeral reads with north at the top.
    plate.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(
      new THREE.Vector3(-1, 0, 0),
      new THREE.Vector3(0, 0, 1),
      new THREE.Vector3(0, 1, 0),
    ));
    group.add(plate);
  }
}

  for (let i = 0; i <= FLOORS; i += 1) {
    const y = i * FLOOR_H;
    const positions = [];
    pushQuad(positions, [0, y, 0], [BUILD_L, y, 0], [BUILD_L, y, BUILD_W], [0, y, BUILD_W]);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    const mesh = new THREE.Mesh(geo, occMat);
    markOcc(mesh);
    active.root.add(mesh);
    const floors = new Set();
    if (i < FLOORS) floors.add(i);
    if (i > 0) floors.add(i - 1);
    active.slabRecords.push({ mesh, floors });
  }
}

const visibleFloors = new Set([0, 1, 2]);

function markVisual(obj) {
  obj.userData.visual = true;
}

function markWire(obj) {
  obj.userData.visual = true;
  obj.userData.kind = 'wire';
}

function markSolid(obj) {
  obj.userData.visual = true;
  obj.userData.kind = 'solid';
  obj.visible = false;
  // Opaque room surfaces cast/receive shadows so the night lamp is blocked by walls and doors.
  obj.castShadow = true;
  obj.receiveShadow = true;
}

/** Opaque textured surface visible in both 透视图 and 真实模式 (gates / hut door). */
function markSurface(obj) {
  obj.userData.visual = true;
  obj.userData.kind = 'surface';
  obj.visible = true;
  obj.castShadow = true;
  obj.receiveShadow = true;
}

/** Outdoor grounds / ladder / bridge: shown only in real mode. */
function markOutdoor(obj) {
  obj.userData.visual = true;
  obj.userData.kind = 'outdoor';
  obj.visible = false;
  obj.castShadow = true;
  obj.receiveShadow = true;
}

const STYLE_NAMES = ['medieval', 'japanese', 'chinese'];
const SURFACE_KEYS = ['wall', 'corridorWall', 'floor', 'corridorFloor', 'ceiling', 'corridorCeiling', 'doorOut', 'doorIn'];
const overlapUniforms = {
  realInv: { value: new THREE.Matrix4() },
  anchorInv: { value: new THREE.Matrix4() },
  hasAnchor: { value: 0 },
  homeFloor: { value: -1 },
};
const textureCache = new Map();
let realPacks = null;
let anchorPacks = null;
let realMode = false;
const seal = {
  clockOn: false,
  clockStartMs: 0,
  clockOffset: 0,
  branded: false,
  brandAt: 0,
  returnMarked: false,
  triggerAt: 0,
  phase: null,
  snapshot: null,
  events: [],
  lastSample: null,
  echo: null,
  carried: false,
  menuOpen: false,
  token: null,
  live: null,
  nextSnapshot: null,
  nextBrandAt: 0,
  nextEvents: [],
  returnBind: null,
};
let applyingReplay = false;
const SEAL_COLOR = { gray: 0x9aa3ab, green: 0x2f9e4f, red: 0xd64545 };

function getTexture(style, part) {
  const key = `${style}:${part}`;
  const cached = textureCache.get(key);
  if (cached) return cached;
  const pixels = texturePixels(style, part);
  const canvas = document.createElement('canvas');
  canvas.width = TEX_SIZE;
  canvas.height = TEX_SIZE;
  canvas.getContext('2d').putImageData(new ImageData(pixels, TEX_SIZE, TEX_SIZE), 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  textureCache.set(key, tex);
  return tex;
}

function styleMaterial(map, sciMap, anchorOffset, part, homeMaps) {
  const mat = new THREE.MeshStandardMaterial({
    map,
    roughness: 0.84,
    metalness: 0.05,
    side: THREE.DoubleSide,
  });
  if (anchorOffset) {
    mat.polygonOffset = true;
    mat.polygonOffsetFactor = 1;
    mat.polygonOffsetUnits = 1;
  }
  if (part === 'ceiling' || part === 'corridorCeiling') {
    mat.emissive = new THREE.Color(0xfff3e0);
    mat.emissiveIntensity = 0.28;
  }
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.realInv = overlapUniforms.realInv;
    shader.uniforms.anchorInv = overlapUniforms.anchorInv;
    shader.uniforms.hasAnchor = overlapUniforms.hasAnchor;
    shader.uniforms.homeFloor = overlapUniforms.homeFloor;
    shader.uniforms.sciMap = { value: sciMap };
    shader.uniforms.home0 = { value: homeMaps[0] };
    shader.uniforms.home1 = { value: homeMaps[1] };
    shader.uniforms.home2 = { value: homeMaps[2] };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRealWorld;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvRealWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRealWorld;\nuniform mat4 realInv;\nuniform mat4 anchorInv;\nuniform float hasAnchor;\nuniform float homeFloor;\nuniform sampler2D sciMap;\nuniform sampler2D home0;\nuniform sampler2D home1;\nuniform sampler2D home2;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        {
          vec3 lr = (realInv * vec4(vRealWorld, 1.0)).xyz;
          bool inR = lr.x >= -0.08 && lr.x <= 20.08 && lr.y >= -0.08 && lr.y <= 15.08 && lr.z >= -0.08 && lr.z <= 15.08;
          bool inA = false;
          if (hasAnchor > 0.5) {
            vec3 la = (anchorInv * vec4(vRealWorld, 1.0)).xyz;
            inA = la.x >= -0.08 && la.x <= 20.08 && la.y >= -0.08 && la.y <= 15.08 && la.z >= -0.08 && la.z <= 15.08;
          }
          if (inR && inA) {
            if (homeFloor > 1.5) diffuseColor.rgb = texture2D(home2, vMapUv).rgb;
            else if (homeFloor > 0.5) diffuseColor.rgb = texture2D(home1, vMapUv).rgb;
            else if (homeFloor > -0.5) diffuseColor.rgb = texture2D(home0, vMapUv).rgb;
            else diffuseColor.rgb = texture2D(sciMap, vMapUv).rgb;
          }
        }`);
  };
  mat.customProgramCacheKey = () => `solid-${part}`;
  return mat;
}

function makePack(anchorOffset) {
  const homeMaps = {};
  for (const part of SURFACE_KEYS) {
    homeMaps[part] = STYLE_NAMES.map((style) => getTexture(style, part));
  }
  return STYLE_NAMES.map((style, index) => {
    const pack = {};
    for (const part of SURFACE_KEYS) {
      pack[part] = styleMaterial(
        homeMaps[part][index],
        getTexture('scifi', part),
        anchorOffset,
        part,
        homeMaps[part],
      );
    }
    return pack;
  });
}

function ensurePacks() {
  if (realPacks) return;
  realPacks = makePack(false);
  anchorPacks = makePack(true);
}

function pushFace(pos, nor, uv, a, b, c, d, normal, ua, ub, uc, ud) {
  pos.push(...a, ...b, ...c, ...a, ...c, ...d);
  nor.push(...normal, ...normal, ...normal, ...normal, ...normal, ...normal);
  uv.push(...ua, ...ub, ...uc, ...ua, ...uc, ...ud);
}

function solidMesh(pos, nor, uv, material) {
  if (pos.length < 9) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  const mesh = new THREE.Mesh(geo, material);
  markSolid(mesh);
  mesh.userData.blocksSight = true;
  sightMeshes.push(mesh);
  return mesh;
}

// Ground-floor opening between rooms 1 and 2: full height, 0.5 m jambs, no lintel.
function addRoom12Opening(floor, occPositions, group, material) {
  const x = mx(5);
  const y0 = 0;
  const y1 = FLOOR_H;
  const pier = 0.5;
  const strips = [[0, pier], [5 - pier, 5]];
  if (occPositions) {
    for (const [z0, z1] of strips) {
      pushQuad(
        occPositions,
        [x, y0, z0],
        [x, y0, z1],
        [x, y1, z1],
        [x, y1, z0],
      );
      addEdge(floor, [x, y0, z0], [x, y1, z0]);
      addEdge(floor, [x, y0, z1], [x, y1, z1]);
      addEdge(floor, [x, y1, z0], [x, y1, z1]);
      addEdge(floor, [x, y0, z0], [x, y0, z1]);
    }
  }
  if (group && material) {
    for (const side of [1, -1]) {
      const pos = [];
      const nor = [];
      const uv = [];
      const xPlane = x + side * 0.015;
      for (const [z0, z1] of strips) {
        const span = (z1 - z0) / 1.7;
        const rise = (y1 - y0) / 1.7;
        pushFace(pos, nor, uv,
          [xPlane, y0, z0],
          [xPlane, y0, z1],
          [xPlane, y1, z1],
          [xPlane, y1, z0],
          [side, 0, 0],
          [0, 0], [span, 0], [span, rise], [0, rise]);
      }
      const mesh = solidMesh(pos, nor, uv, material);
      if (mesh) group.add(mesh);
    }
  }
}

function addVertical(group, quads, axis, constant, plusMat, minusMat) {
  const plus = { pos: [], nor: [], uv: [] };
  const minus = { pos: [], nor: [], uv: [] };
  for (const [a, bottom, b, top] of quads) {
    const span = Math.abs(b - a) / 1.7;
    const rise = (top - bottom) / 1.7;
    const ua = [0, 0];
    const ub = [span, 0];
    const uc = [span, rise];
    const ud = [0, rise];
    if (axis === 'z') {
      const zP = constant + 0.015;
      const zM = constant - 0.015;
      pushFace(plus.pos, plus.nor, plus.uv,
        [a, bottom, zP], [b, bottom, zP], [b, top, zP], [a, top, zP],
        [0, 0, 1], ua, ub, uc, ud);
      pushFace(minus.pos, minus.nor, minus.uv,
        [a, bottom, zM], [a, top, zM], [b, top, zM], [b, bottom, zM],
        [0, 0, -1], ua, ud, uc, ub);
    } else {
      const xP = constant + 0.015;
      const xM = constant - 0.015;
      pushFace(plus.pos, plus.nor, plus.uv,
        [xP, bottom, a], [xP, top, a], [xP, top, b], [xP, bottom, b],
        [1, 0, 0], ua, ud, uc, ub);
      pushFace(minus.pos, minus.nor, minus.uv,
        [xM, bottom, a], [xM, bottom, b], [xM, top, b], [xM, top, a],
        [-1, 0, 0], ua, ub, uc, ud);
    }
  }
  const front = solidMesh(plus.pos, plus.nor, plus.uv, plusMat);
  const back = solidMesh(minus.pos, minus.nor, minus.uv, minusMat);
  if (front) group.add(front);
  if (back) group.add(back);
}

function addHorizontal(group, x0, x1, z0, z1, y, up, material) {
  const pos = [];
  const nor = [];
  const uv = [];
  const yy = y + (up ? 0.012 : -0.012);
  const spanU = Math.abs(x1 - x0) / 1.7;
  const spanV = Math.abs(z1 - z0) / 1.7;
  const ua = [0, 0];
  const ub = [spanU, 0];
  const uc = [spanU, spanV];
  const ud = [0, spanV];
  if (up) {
    // Winding faces +Y, so the floor is seen from above.
    pushFace(pos, nor, uv,
      [x0, yy, z0], [x0, yy, z1], [x1, yy, z1], [x1, yy, z0],
      [0, 1, 0], ua, ud, uc, ub);
  } else {
    // Winding faces -Y, so the ceiling is seen from inside the room.
    pushFace(pos, nor, uv,
      [x0, yy, z0], [x1, yy, z0], [x1, yy, z1], [x0, yy, z1],
      [0, -1, 0], ua, ub, uc, ud);
  }
  const mesh = solidMesh(pos, nor, uv, material);
  if (mesh) group.add(mesh);
}

function markOcc(mesh) {
  mesh.userData.occ = true;
  mesh.frustumCulled = false;
  mesh.layers.set(1);
  mesh.raycast = () => {};
}

function rebuildWallLines(b = active) {
  const positions = [];
  for (const rec of b.edges.values()) {
    let show = false;
    for (const f of rec.floors) if (visibleFloors.has(f)) show = true;
    if (!show) continue;
    positions.push(rec.a[0], rec.a[1], rec.a[2], rec.b[0], rec.b[1], rec.b[2]);
  }
  if (b.wallSolidLine) {
    b.root.remove(b.wallSolidLine, b.wallDashLine);
    b.wallSolidLine.geometry.dispose();
    b.wallDashLine.geometry.dispose();
    b.wallSolidLine = null;
    b.wallDashLine = null;
  }
  if (positions.length < 6) return;
  const make = (mat) => {
    const geo = new LineSegmentsGeometry();
    geo.setPositions(positions);
    const line = new LineSegments2(geo, mat);
    line.computeLineDistances();
    line.frustumCulled = false;
    line.raycast = () => {};
    line.visible = !realMode;
    b.root.add(line);
    return line;
  };
  b.wallSolidLine = make(b.wallSolidMat);
  b.wallDashLine = make(b.wallDashMat);
}

function makeEdgeLines(geometry, solidMat, dashMat) {
  const solidGeo = new LineSegmentsGeometry();
  const dashGeo = new LineSegmentsGeometry();
  const src = geometry.getAttribute('position');
  const arr = Array.from(src.array);
  solidGeo.setPositions(arr);
  dashGeo.setPositions(arr);
  const solid = new LineSegments2(solidGeo, solidMat);
  const dash = new LineSegments2(dashGeo, dashMat);
  solid.computeLineDistances();
  dash.computeLineDistances();
  solid.frustumCulled = false;
  dash.frustumCulled = false;
  solid.raycast = () => {};
  dash.raycast = () => {};
  return [solid, dash];
}

function makeCirclePositions(radius, segments) {
  const out = [];
  for (let i = 0; i < segments; i += 1) {
    const a0 = (i / segments) * Math.PI * 2;
    const a1 = ((i + 1) / segments) * Math.PI * 2;
    out.push(Math.cos(a0) * radius, Math.sin(a0) * radius, 0);
    out.push(Math.cos(a1) * radius, Math.sin(a1) * radius, 0);
  }
  return out;
}

const pickList = [];
const stampTextures = new Map();

function stampTexture(text) {
  const cached = stampTextures.get(text);
  if (cached) return cached;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 256, 128);
  ctx.fillStyle = 'rgba(32, 24, 18, 0.9)';
  ctx.fillRect(10, 22, 236, 84);
  ctx.fillStyle = '#f7f2e8';
  ctx.font = '700 72px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 128, 66);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  stampTextures.set(text, tex);
  return tex;
}

function makeStamp(text, width, height) {
  // Lambert so unlit corridor / 2-5 stay blank; hall light can reveal plates again.
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(width, height),
    new THREE.MeshLambertMaterial({
      map: stampTexture(text),
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    }),
  );
  markSolid(mesh);
  mesh.raycast = () => {};
  return mesh;
}

/** Stamp visible in 透视图 (wire) and 真实模式 (solid). */
function makeDualStamp(text, width, height) {
  const map = stampTexture(text);
  const mk = (asWire) => {
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(width, height),
      new THREE.MeshBasicMaterial({
        map,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4,
      }),
    );
    mesh.raycast = () => {};
    if (asWire) markWire(mesh);
    else markSolid(mesh);
    return mesh;
  };
  return { wire: mk(true), solid: mk(false) };
}


function placeFacing(mesh, faceZ) {
  mesh.rotation.y = faceZ > 0 ? 0 : Math.PI;
}

function doorLeafGeometry(leafW, leafH, closedDirX) {
  const x0 = Math.min(0, closedDirX * leafW);
  const x1 = Math.max(0, closedDirX * leafW);
  const shape = new THREE.Shape();
  shape.moveTo(x0, 0);
  shape.lineTo(x1, 0);
  shape.lineTo(x1, leafH);
  shape.lineTo(x0, leafH);
  shape.closePath();
  const hx = closedDirX * leafW / 2;
  const hole = new THREE.Path();
  hole.moveTo(hx - HATCH_W / 2, HATCH_Y - HATCH_H / 2);
  hole.lineTo(hx - HATCH_W / 2, HATCH_Y + HATCH_H / 2);
  hole.lineTo(hx + HATCH_W / 2, HATCH_Y + HATCH_H / 2);
  hole.lineTo(hx + HATCH_W / 2, HATCH_Y - HATCH_H / 2);
  hole.closePath();
  shape.holes.push(hole);
  const geom = new THREE.ExtrudeGeometry(shape, { depth: DOOR_T, bevelEnabled: false });
  geom.translate(0, 0, -DOOR_T / 2);
  geom.computeBoundingSphere();
  return geom;
}

function setHatchOpen(door, open, { force = false } = {}) {
  if (!force && anchorReplayLocked(door)) {
    setStatus('锚定建筑正在重演过去，不能改变');
    return false;
  }
  const changed = door.hatchOpen !== open;
  door.hatchOpen = open;
  if (door.hatch) door.hatch.position.x = door.hatchBaseX + (open ? door.hatchSlide : 0);
  if (changed && door.building?.kind === 'real' && !applyingReplay && !force) {
    recordSeal({ type: 'hatch', id: door.id, open });
  }
  refreshMasterDoorRow(door);
  return true;
}

function tryPlayerHatch(door) {
  if (sealBlocksWorldInteraction(door?.building?.kind === 'anchor')) {
    setStatus(inSealAnchorPresence()
      ? '人偶仍在锚定世界里，不能交互'
      : '锚定世界是影像，不能改变');
    return false;
  }
  if (anchorReplayLocked(door)) {
    setStatus('锚定建筑正在重演过去，不能改变');
    return false;
  }
  if (walker && (walker.building?.kind === 'anchor' || door.building?.kind === 'anchor')) {
    setStatus('在锚定建筑里不能改变门和小窗');
    return false;
  }
  const decision = canToggleHatch(door.id, doorContext(door));
  if (!decision.ok) {
    setStatus(decision.message || `${door.id} 小窗不能开关`);
    return false;
  }
  if (!setHatchOpen(door, !door.hatchOpen)) return false;
  setStatus(decision.message || (door.hatchOpen ? `${door.id} 小窗已拉开` : `${door.id} 小窗已关上`));
  return true;
}

function makeHatchWireMesh(width, height) {
  const positions = [];
  const step = 0.028;
  for (let x = -width / 2; x <= width / 2 + 1e-6; x += step) {
    positions.push(x, -height / 2, 0, x, height / 2, 0);
  }
  for (let y = -height / 2; y <= height / 2 + 1e-6; y += step) {
    positions.push(-width / 2, y, 0, width / 2, y, 0);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  const mat = new THREE.LineBasicMaterial({
    color: 0x6a737a,
    transparent: true,
    opacity: 0.85,
  });
  const lines = new THREE.LineSegments(geo, mat);
  lines.raycast = () => {};
  markVisual(lines);
  return lines;
}

function attachDoorArrow(record, leaf, {
  x, y, z, fixed = false, visible = true, pickType = 'arrow',
  scale = 1, showRing = true,
}) {
  const wheel = new THREE.Group();
  wheel.position.set(x, y, z);
  wheel.visible = visible;

  if (showRing) {
    const ringGeo = new THREE.BufferGeometry();
    const ringPos = [
      ...makeCirclePositions(0.5, 48),
      ...makeCirclePositions(0.38, 40),
      ...makeCirclePositions(0.07, 16),
    ];
    ringGeo.setAttribute('position', new THREE.Float32BufferAttribute(ringPos, 3));
    const [ringSolid, ringDash] = makeEdgeLines(ringGeo, wheelSolidMat, wheelDashMat);
    markVisual(ringSolid);
    markVisual(ringDash);
    wheel.add(ringSolid, ringDash);
  }

  const arrow = new THREE.Group();
  const arrowPos = [
    0, 0.34, 0, -0.13, 0.16, 0,
    0, 0.34, 0, 0.13, 0.16, 0,
    -0.13, 0.16, 0, 0.13, 0.16, 0,
    -0.04, 0.16, 0, -0.04, -0.02, 0,
    0.04, 0.16, 0, 0.04, -0.02, 0,
    -0.04, -0.02, 0, 0.04, -0.02, 0,
  ];
  const arrowGeo = new THREE.BufferGeometry();
  arrowGeo.setAttribute('position', new THREE.Float32BufferAttribute(arrowPos, 3));
  const arrowLine = arrowSolidMat.clone();
  const arrowDash = arrowDashMat.clone();
  arrowLine.color.set(0x9aa3ab);
  arrowDash.color.set(0x9aa3ab);
  lineMaterials.push(arrowLine, arrowDash);
  if (renderer.domElement.width) {
    arrowLine.resolution.set(renderer.domElement.width, renderer.domElement.height);
    arrowDash.resolution.set(renderer.domElement.width, renderer.domElement.height);
  }
  const [arrowWire, arrowWireDash] = makeEdgeLines(arrowGeo, arrowLine, arrowDash);
  markWire(arrowWire);
  markWire(arrowWireDash);
  arrow.add(arrowWire, arrowWireDash);
  const arrowShape = new THREE.Shape();
  arrowShape.moveTo(0, 0.4);
  arrowShape.lineTo(0.16, 0.16);
  arrowShape.lineTo(0.06, 0.16);
  arrowShape.lineTo(0.06, -0.06);
  arrowShape.lineTo(-0.06, -0.06);
  arrowShape.lineTo(-0.06, 0.16);
  arrowShape.lineTo(-0.16, 0.16);
  arrowShape.closePath();
  const arrowMat = new THREE.MeshBasicMaterial({
    color: 0x9aa3ab,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });
  const arrowMesh = new THREE.Mesh(new THREE.ShapeGeometry(arrowShape), arrowMat);
  arrowMesh.position.z = -0.012;
  arrowMesh.renderOrder = 3;
  arrowMesh.raycast = () => {};
  markSolid(arrowMesh);
  const pickR = showRing ? 0.22 : 0.14;
  const arrowPick = new THREE.Mesh(new THREE.CircleGeometry(pickR, 20), pickMat);
  arrowPick.position.z = -0.02;
  arrowPick.userData = { type: pickType, door: record };
  markVisual(arrowPick);
  arrow.add(arrowPick);
  pickList.push(arrowPick);
  if (showRing) {
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xb7c0c8,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    });
    const ringMesh = new THREE.Mesh(new THREE.RingGeometry(0.36, 0.5, 40), ringMat);
    ringMesh.position.z = -0.008;
    ringMesh.renderOrder = 2;
    ringMesh.raycast = () => {};
    markSolid(ringMesh);
    arrow.add(ringMesh);
  }
  arrow.add(arrowMesh);
  if (scale !== 1) arrow.scale.setScalar(scale);
  wheel.add(arrow);

  const wheelPickR = showRing ? 0.52 : Math.max(0.16, 0.22 * scale);
  const wheelPick = new THREE.Mesh(new THREE.CircleGeometry(wheelPickR, 28), pickMat);
  wheelPick.userData = { type: 'wheel', door: record };
  markVisual(wheelPick);
  wheel.add(wheelPick);
  pickList.push(wheelPick);
  leaf.add(wheel);

  record.arrow = arrow;
  record.wheel = wheel;
  record.wheelPick = wheelPick;
  record.arrowEast = false;
  record.arrowFixed = !!fixed;
  record.seal = record.seal || 'gray';
  record.arrowMat = arrowMat;
  record.arrowLine = arrowLine;
  record.arrowDash = arrowDash;
  return wheel;
}

function createDoor(floor, room, spec) {
  const y0 = floor * FLOOR_H;
  const leafW = spec.width - (spec.special ? 0 : LEAF_GAP);
  const leafH = spec.special ? SPECIAL_DOOR_H : DOOR_H - LEAF_GAP;
  const hingeX = mx(spec.hingeX);
  const closedDirX = -spec.closedDirX;
  const openAngle = -spec.openAngle;
  const pivot = new THREE.Group();
  pivot.position.set(hingeX, y0, spec.hingeZ);
  active.floorGroups[floor].add(pivot);

  const box = doorLeafGeometry(leafW, leafH, closedDirX);
  const edgesGeo = new THREE.EdgesGeometry(box);
  const solidMat = spec.special ? specialSolidMat : doorSolidMat;
  const dashMat = spec.special ? specialDashMat : doorDashMat;
  const [solid, dash] = makeEdgeLines(edgesGeo, solidMat, dashMat);
  markWire(solid);
  markWire(dash);
  const leaf = new THREE.Group();
  pivot.add(leaf);
  leaf.add(solid, dash);
  const pack = active.packs[floor];
  const doorSolid = new THREE.Mesh(box, pack.doorOut);
  markSolid(doorSolid);
  doorSolid.userData.blocksSight = true;
  doorSolid.castShadow = true;
  doorSolid.receiveShadow = true;
  sightMeshes.push(doorSolid);
  leaf.add(doorSolid);

  const occ = new THREE.Mesh(box, occMat);
  markOcc(occ);
  leaf.add(occ);

  const pick = new THREE.Mesh(new THREE.BoxGeometry(leafW, leafH, DOOR_T).translate(closedDirX * leafW / 2, leafH / 2, 0), pickMat);
  const id = `${floor + 1}-${room.room}`;
  const startOpen = DEFAULT_OPEN.has(id);
  if (startOpen) pivot.rotation.y = openAngle;
  const record = {
    id,
    floor,
    room: room.room,
    pivot,
    leaf,
    openAngle,
    open: startOpen,
    special: spec.special,
    closedDirX,
    leafW,
    width: spec.width,
    hingeX,
    hingeZ: spec.hingeZ,
    outsideZ: spec.outsideZ,
    arrow: null,
    wheelPick: null,
    building: active,
  };
  pick.userData = { type: 'door', door: record };
  markVisual(pick);
  leaf.add(pick);
  pickList.push(pick);
  doorSolid.userData.type = 'door';
  doorSolid.userData.door = record;
  pickList.push(doorSolid);
  const hatch = new THREE.Group();
  const pane = new THREE.Mesh(
    new THREE.BoxGeometry(HATCH_W, HATCH_H, DOOR_T + 0.006),
    new THREE.MeshLambertMaterial({ color: 0xd5e4ee, transparent: true, opacity: 0.45 }),
  );
  pane.userData.blocksSight = true;
  // Glass is translucent: it occludes sight but does not cast lamp shadows.
  pane.castShadow = false;
  pane.receiveShadow = false;
  sightMeshes.push(pane);
  const hatchPick = new THREE.Mesh(new THREE.BoxGeometry(HATCH_W, HATCH_H, 0.05), pickMat);
  hatchPick.userData = { type: 'hatch', door: record };
  markVisual(hatchPick);
  hatch.add(pane, hatchPick);
  hatch.position.set(closedDirX * leafW / 2, HATCH_Y, 0);
  leaf.add(hatch);
  pickList.push(hatchPick);
  record.hatch = hatch;
  record.hatchOpen = false;
  record.hatchBaseX = closedDirX * leafW / 2;
  record.hatchSlide = closedDirX >= 0 ? HATCH_W + 0.03 : -(HATCH_W + 0.03);
  const mark = `${floor + 1}-${room.room}`;
  const markX = closedDirX * leafW / 2;
  const markY = Math.min(1.4, leafH - 0.35);
  const faces = [];
  const addFace = (mesh, normalZ) => {
    mesh.userData.normalZ = normalZ;
    mesh.raycast = () => {};
    leaf.add(mesh);
    faces.push(mesh);
  };
  const outMark = makeStamp(mark, 0.4, 0.16);
  outMark.position.set(markX, markY, Math.sign(spec.outsideZ) * 0.012);
  placeFacing(outMark, spec.outsideZ);
  addFace(outMark, Math.sign(spec.outsideZ));
  const inMark = makeStamp(mark, 0.4, 0.16);
  inMark.position.set(markX, markY, -Math.sign(spec.outsideZ) * 0.012);
  placeFacing(inMark, -spec.outsideZ);
  addFace(inMark, -Math.sign(spec.outsideZ));
  record.faces = faces;

  if (spec.handle) {
    const corridorZ = Math.sign(spec.outsideZ);
    const sticker = new THREE.Mesh(
      new THREE.CircleGeometry(0.08, 28),
      new THREE.MeshBasicMaterial({ color: COLOR.handle, side: THREE.FrontSide }),
    );
    sticker.position.set(closedDirX * leafW * 0.86, leafH * 0.48, corridorZ * 0.012);
    placeFacing(sticker, corridorZ);
    addFace(sticker, corridorZ);
  }

  if (spec.special) {
    attachDoorArrow(record, leaf, {
      x: closedDirX * leafW / 2,
      y: leafH / 2,
      z: -spec.outsideZ * (DOOR_T / 2 + 0.025),
      fixed: false,
      visible: true,
    });
  } else if (id === '2-5') {
    // Compact arrow above the hatch and below the door stamp; no white ring.
    attachDoorArrow(record, leaf, {
      x: closedDirX * leafW / 2,
      y: HATCH_Y + HATCH_H / 2 + 0.16,
      z: -spec.outsideZ * (DOOR_T / 2 + 0.025),
      fixed: true,
      visible: false,
      scale: 0.42,
      showRing: false,
    });
  }

  if (dollRooms().has(id)) {
    const grill = makeHatchWireMesh(HATCH_W * 0.96, HATCH_H * 0.96);
    grill.position.set(closedDirX * leafW / 2, HATCH_Y, 0);
    leaf.add(grill);
    const throwPlane = new THREE.Mesh(
      new THREE.BoxGeometry(HATCH_W, HATCH_H, DOOR_T + 0.02),
      new THREE.MeshBasicMaterial({
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    throwPlane.position.set(closedDirX * leafW / 2, HATCH_Y, 0);
    throwPlane.userData = { type: 'hatch-mesh', door: record, blocksThrow: true };
    markVisual(throwPlane);
    leaf.add(throwPlane);
    throwMeshes.push(throwPlane);
    record.hatchMesh = grill;
    record.hatchThrow = throwPlane;
  }

  pivot.userData.openAngle = openAngle;
  active.doors.push(record);
  refreshDoorFaces(record);
  return record;
}

function refreshDoorFaces(door) {
  if (door.leaf) {
    door.leaf.scale.set(1, 1, 1);
    const intoRoom = Math.sign(Math.sin(door.openAngle) * door.closedDirX) || 1;
    door.leaf.position.z = door.open ? intoRoom * 0.012 : 0;
  }
  for (const mesh of door.faces || []) {
    if (!door.open) {
      mesh.visible = true;
      continue;
    }
    const worldX = mesh.userData.normalZ * Math.sin(door.openAngle);
    const facesNeighbor = worldX * -door.closedDirX > 0.02;
    mesh.visible = !facesNeighbor;
  }
}

function specialDoor(b) {
  return b?.doors.find((d) => d.special) || null;
}

function isFloor2Explore() {
  return currentDoll === 'andre';
}

// Door used for reality/anchor arrow alignment and seal branding.
function alignDoor(b) {
  if (!b) return null;
  if (isFloor2Explore()) return b.doors.find((d) => d.id === '2-5') || null;
  return specialDoor(b);
}

function syncExploreArrows() {
  const explore = isFloor2Explore();
  for (const building of buildings) {
    for (const door of building.doors) {
      if (!door.wheel) continue;
      if (door.id === '2-5' && door.arrowFixed) door.wheel.visible = explore;
      if (door.special) door.wheel.visible = !explore;
    }
  }
}

/** Only on explore enter/leave — do not re-close if André already opened 2-5 mid-explore. */
let lastExploreDoor25 = null;
function syncDoor25ForExploreMode(explore) {
  if (lastExploreDoor25 === explore) return;
  lastExploreDoor25 = explore;
  // Enter explore → default closed. Leave explore → restore normally-open.
  for (const building of buildings) {
    const door = building.doors?.find((d) => d.id === '2-5');
    if (!door) continue;
    if (explore && door.open) setDoorOpen(door, false);
    if (!explore && !door.open) setDoorOpen(door, true);
  }
}

function applyExploreMode() {
  const explore = isFloor2Explore();
  if (explore) {
    visibleFloors.clear();
    visibleFloors.add(1);
  } else {
    visibleFloors.clear();
    visibleFloors.add(0).add(1).add(2);
    if (exploreLightState.corridorOn) setCorridorLight(false, { silent: true });
  }
  syncDoor25ForExploreMode(explore);
  document.querySelectorAll('[data-floor]').forEach((btn) => {
    const floor = btn.dataset.floor;
    const active = explore ? floor === '1' : floor === 'all';
    btn.classList.toggle('active', active);
    btn.disabled = explore && floor !== '1';
  });
  const labels = explore
    ? { out: '关', inn: '开', outTitle: '2-5 门关闭', inTitle: '2-5 门打开' }
    : { out: '外', inn: '内', outTitle: '现实门关闭', inTitle: '现实门开启' };
  for (const prefix of ['real', 'anchor']) {
    const outBtn = document.getElementById(`${prefix}Out`);
    const inBtn = document.getElementById(`${prefix}In`);
    const upBtn = document.getElementById(`${prefix}Up`);
    const lockBtn = document.getElementById(`${prefix}Lock`);
    if (outBtn) {
      outBtn.textContent = labels.out;
      outBtn.title = prefix === 'real' ? labels.outTitle : labels.outTitle.replace('现实', '锚定');
    }
    if (inBtn) {
      inBtn.textContent = labels.inn;
      inBtn.title = prefix === 'real' ? labels.inTitle : labels.inTitle.replace('现实', '锚定');
    }
    if (upBtn) upBtn.hidden = explore;
    if (lockBtn) lockBtn.hidden = explore;
  }
  const corridorBtn = document.getElementById('corridorLightBtn');
  if (corridorBtn) corridorBtn.hidden = !explore;
  syncExploreArrows();
  moveSealToHome();
  const walkPlaceEl = document.getElementById('walkPlace');
  if (walkPlaceEl) {
    if (explore) walkPlaceEl.value = '2-1';
    else if (walkPlaceEl.value === '2-1') walkPlaceEl.value = '1-II';
  }
  applyFloorVisibility();
  refreshStateButtons();
  syncExploreLighting();
}

function sceneHemiIntensity() {
  // Explore: zero ambient so unlit corridor / 2-5 stay pitch black.
  if (isFloor2Explore()) return 0;
  return realMode ? 1.55 : 1.15;
}

function sceneSunIntensity() {
  if (isFloor2Explore()) return 0;
  return realMode ? 1.85 : 1.35;
}

const CORRIDOR_LIGHT_ON = 2.55;
const CORRIDOR_LIGHT_DISTANCE = 13;

function addExploreRoomFill(group, roomFills, xLayout, z, floorY) {
  // No shadow maps: many point-light shadows blow past MAX_TEXTURE_IMAGE_UNITS(16)
  // with the multi-sample wall shader. Short range keeps the hall / 2-5 dark instead.
  const light = new THREE.PointLight(0xe4eef8, 2.2, 4.4, 2.05);
  light.position.set(mx(xLayout), floorY + 2.3, z);
  light.castShadow = false;
  group.add(light);
  roomFills.push(light);
}

function createExploreRig(building) {
  const floorY = FLOOR_H;
  const group = new THREE.Group();
  group.name = `${building.kind}-explore-lights`;
  const roomFills = [];
  // Soft fill for every floor-2 room except 2-5 (stays dark until hall light spills in).
  for (const room of ROOMS) {
    if (room.room === 5) continue;
    // Bias fills toward the outer wall so they light the room without flooding the hall.
    const z = room.side === 'south' ? room.z0 + 1.55 : room.z1 - 1.55;
    if (room.room === 2) {
      addExploreRoomFill(group, roomFills, 7.5, z, floorY);
      addExploreRoomFill(group, roomFills, 12.5, z, floorY);
      continue;
    }
    addExploreRoomFill(group, roomFills, (room.x0 + room.x1) / 2, z, floorY);
  }
  const corridor = [];
  for (const part of CORRIDORS) {
    const light = new THREE.PointLight(0xfff2d0, 0, CORRIDOR_LIGHT_DISTANCE, 1.35);
    light.position.set(
      (mx(part.x0) + mx(part.x1)) / 2,
      floorY + 2.55,
      (part.z0 + part.z1) / 2,
    );
    // No shadow maps here either — hall light still reaches rooms by range when on.
    light.castShadow = false;
    group.add(light);
    corridor.push(light);
  }
  const bulb = new THREE.Group();
  const shell = new THREE.Mesh(
    new THREE.SphereGeometry(0.09, 16, 12),
    new THREE.MeshLambertMaterial({
      color: 0xf0e6c8,
      emissive: 0x221800,
      emissiveIntensity: 0.2,
    }),
  );
  shell.raycast = () => {};
  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(0.03, 0.04, 0.06, 10),
    new THREE.MeshLambertMaterial({ color: 0x555555 }),
  );
  base.position.y = 0.08;
  base.raycast = () => {};
  bulb.add(shell, base);
  // Corridor II/III junction, ceiling switch for the whole hall.
  bulb.position.set(10, floorY + 4.55, 7.5);
  const pick = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 10), pickMat);
  pick.userData = { type: 'corridor-bulb', building };
  markVisual(pick);
  bulb.add(pick);
  if (building.kind === 'real') pickList.push(pick);
  group.add(bulb);
  building.floorGroups[1].add(group);
  building.exploreRig = { group, roomFills, corridor, bulb, bulbShell: shell, pick };
  return building.exploreRig;
}

function ensureExploreLightRigs() {
  for (const building of buildings) {
    if (!building.exploreRig) createExploreRig(building);
  }
}

function paintCorridorBulb(on) {
  for (const building of buildings) {
    const shell = building.exploreRig?.bulbShell;
    if (!shell?.material) continue;
    shell.material.emissive.setHex(on ? 0xffcc66 : 0x221800);
    shell.material.emissiveIntensity = on ? 1.4 : 0.2;
    shell.material.color.setHex(on ? 0xfff4c8 : 0xf0e6c8);
  }
  const btn = document.getElementById('corridorLightBtn');
  if (btn) {
    btn.classList.toggle('active', !!on);
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    const label = btn.querySelector('.hud-label');
    if (label) label.textContent = on ? '廊灯开' : '廊灯';
  }
}

function syncExploreCeilingEmissive(explore = isFloor2Explore()) {
  for (const building of buildings) {
    const pack = building.packs?.[1];
    if (!pack) continue;
    const hallOn = explore && exploreLightState.corridorOn;
    if (pack.ceiling?.emissiveIntensity != null) {
      // Shared with 2-5, so keep off in explore; room fills provide the night light instead.
      pack.ceiling.emissiveIntensity = explore ? 0 : 0.28;
    }
    if (pack.corridorCeiling?.emissiveIntensity != null) {
      pack.corridorCeiling.emissiveIntensity = explore ? (hallOn ? 0.16 : 0) : 0.28;
    }
  }
}

function setCorridorLight(on, { silent = false } = {}) {
  exploreLightState.corridorOn = !!on;
  exploreLightState.corridorOnAt = on ? sealNowSeconds() : null;
  ensureExploreLightRigs();
  for (const building of buildings) {
    for (const light of building.exploreRig?.corridor || []) {
      light.intensity = on ? CORRIDOR_LIGHT_ON : 0;
      light.distance = CORRIDOR_LIGHT_DISTANCE;
    }
  }
  paintCorridorBulb(on);
  syncExploreCeilingEmissive(isFloor2Explore());
  if (!silent) {
    setStatus(on
      ? '走廊灯已打开，十分钟后自动关闭；灯光可从门洞照进房间'
      : '走廊灯已关闭，走廊与 2-5 回到全黑');
  }
}

function toggleCorridorLight() {
  if (!isFloor2Explore()) {
    setStatus('走廊灯只在 André 二层探索模式可用');
    return;
  }
  setCorridorLight(!exploreLightState.corridorOn);
}

function tickCorridorLight() {
  if (!isFloor2Explore() || !exploreLightState.corridorOn) return;
  const start = exploreLightState.corridorOnAt;
  if (start == null) return;
  if (sealNowSeconds() - start >= DOOR_HOLD) {
    setCorridorLight(false, { silent: true });
    setStatus('走廊灯已到十分钟，自动关闭');
  }
}

function syncExploreLighting() {
  const explore = isFloor2Explore();
  hemi.intensity = sceneHemiIntensity();
  sun.intensity = sceneSunIntensity();
  ensureExploreLightRigs();
  for (const building of buildings) {
    const rig = building.exploreRig;
    if (!rig) continue;
    rig.group.visible = explore;
    for (const light of rig.roomFills) {
      light.visible = explore;
      light.castShadow = false;
    }
    for (const light of rig.corridor) {
      light.visible = explore;
      light.castShadow = false;
      light.intensity = explore && exploreLightState.corridorOn ? CORRIDOR_LIGHT_ON : 0;
      light.distance = CORRIDOR_LIGHT_DISTANCE;
    }
    if (rig.bulb) rig.bulb.visible = explore;
  }
  syncExploreCeilingEmissive(explore);
  paintCorridorBulb(explore && exploreLightState.corridorOn);
  tickCorridorLight();
}

function basisFrom(pos, dir, normal) {
  const y = dir.clone().normalize();
  const z = normal.clone().normalize();
  const x = new THREE.Vector3().crossVectors(y, z);
  if (x.lengthSq() < 1e-8) x.crossVectors(y, new THREE.Vector3(1, 0, 0));
  x.normalize();
  z.crossVectors(x, y).normalize();
  const m = new THREE.Matrix4().makeBasis(x, y, z);
  m.setPosition(pos);
  return m;
}

function arrowLocalBasis(root, door) {
  root.updateWorldMatrix(true, true);
  const rel = new THREE.Matrix4().copy(root.matrixWorld).invert().multiply(door.arrow.matrixWorld);
  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const scl = new THREE.Vector3();
  rel.decompose(pos, quat, scl);
  return {
    pos,
    dir: new THREE.Vector3(0, 1, 0).applyQuaternion(quat),
    normal: new THREE.Vector3(0, 0, -1).applyQuaternion(quat),
  };
}

function arrowWorldBasis(door) {
  door.arrow.updateWorldMatrix(true, false);
  const quat = new THREE.Quaternion();
  door.arrow.getWorldQuaternion(quat);
  return {
    pos: door.arrow.getWorldPosition(new THREE.Vector3()),
    dir: new THREE.Vector3(0, 1, 0).applyQuaternion(quat),
    normal: new THREE.Vector3(0, 0, -1).applyQuaternion(quat),
  };
}

let aligning = false;
function alignReality() {
  if (aligning || !anchor || !reality) return;
  const realArrow = alignDoor(reality);
  const anchorArrow = alignDoor(anchor);
  if (!realArrow?.arrow || !anchorArrow?.arrow) return;
  const local = arrowLocalBasis(reality.root, realArrow);
  const world = arrowWorldBasis(anchorArrow);
  const next = basisFrom(world.pos, world.dir, world.normal)
    .multiply(basisFrom(local.pos, local.dir, local.normal).invert());
  next.decompose(reality.root.position, reality.root.quaternion, reality.root.scale);
  reality.root.scale.set(1, 1, 1);
  reality.root.updateMatrixWorld(true);
}

function setBuildingColor(b, hex) {
  if (!b) return;
  b.color = hex;
  b.wallSolidMat.color.set(hex);
  b.wallDashMat.color.set(hex);
}

function dropBuildingPicks(b) {
  const drop = new Set();
  b.root.traverse((obj) => {
    if (obj.userData && (obj.userData.type === 'door' || obj.userData.type === 'wheel' || obj.userData.type === 'arrow' || obj.userData.type === 'marker')) {
      drop.add(obj);
    }
  });
  for (let i = pickList.length - 1; i >= 0; i -= 1) {
    if (drop.has(pickList[i])) pickList.splice(i, 1);
  }
  for (const key of [...markers.keys()]) {
    if (key.startsWith(`${b.kind}-`)) markers.delete(key);
  }
}

function dropTerminalPicks(building) {
  const drop = new Set(
    terminalRecords.filter((term) => term.building === building).map((term) => term.pick),
  );
  for (let i = pickList.length - 1; i >= 0; i -= 1) {
    if (drop.has(pickList[i])) pickList.splice(i, 1);
  }
  for (let i = terminalRecords.length - 1; i >= 0; i -= 1) {
    if (terminalRecords[i].building === building) terminalRecords.splice(i, 1);
  }
}

function removeAnchor() {
  if (!anchor) return;
  if (seal.phase) {
    setStatus('要结束锚定，请用印章回到现实');
    return;
  }
  const doomed = anchor;
  dropTerminalPicks(doomed);
  dropBuildingPicks(doomed);
  for (let i = pickList.length - 1; i >= 0; i -= 1) {
    let node = pickList[i];
    while (node) {
      if (node === doomed.root) {
        pickList.splice(i, 1);
        break;
      }
      node = node.parent;
    }
  }
  for (const item of doomed.labels) item.obj.element.remove();
  scene.remove(doomed.root);
  const idx = buildings.indexOf(doomed);
  if (idx >= 0) buildings.splice(idx, 1);
  anchor = null;
  anchorSource = null;
  if (walker?.building?.kind === 'anchor') exitWalker(true);
  reality.root.position.set(0, 0, 0);
  reality.root.quaternion.identity();
  reality.root.scale.set(1, 1, 1);
  reality.root.updateMatrixWorld(true);
  const btn = document.getElementById('removeAnchor');
  if (btn) btn.disabled = true;
  meteor.stones = meteor.stones.filter((entry) => entry.building !== doomed);
  for (let i = sightMeshes.length - 1; i >= 0; i -= 1) {
    let node = sightMeshes[i];
    while (node) {
      if (node === doomed.root) {
        sightMeshes.splice(i, 1);
        break;
      }
      node = node.parent;
    }
  }
  for (let i = throwMeshes.length - 1; i >= 0; i -= 1) {
    let node = throwMeshes[i];
    while (node) {
      if (node === doomed.root) {
        throwMeshes.splice(i, 1);
        break;
      }
      node = node.parent;
    }
  }
  seal.echo = null;
  seal.echoPods = null;
  seal.echoBarriers = null;
  echoItems.seal = null;
  echoItems.key = null;
  echoItems.pot = null;
  echoItems.nuke = null;
  echoItems.lamp = null;
  refreshStateButtons();
  applyShownBuildings();
  syncAnchorHudTools();
  refreshMasterConsole();
  setStatus('已移除锚定建筑，现实建筑回到原位');
}

function makeAnchor(source = 'copy') {
  if (seal.phase) {
    setStatus('回归印记的时期还没结束，不能另行复制');
    return;
  }
  if (anchor) removeAnchor();
  const saved = active;
  beginBuilding('anchor', document.getElementById('anchorColor').value);
  buildShell();
  rebuildWallLines();
  buildDoorsAndLabels();
  anchor = active;
  active = saved;
  anchorSource = source === 'seal' ? 'seal' : 'copy';
  aligning = true;
  for (const src of reality.doors) {
    const dst = anchor.doors.find((d) => d.id === src.id);
    if (!dst) continue;
    setDoorOpen(dst, src.open);
    setHatchOpen(dst, !!src.hatchOpen);
    if (src.arrow && dst.arrow) {
      if (!dst.arrowFixed) {
        dst.arrowEast = !!src.arrowEast;
        dst.arrow.rotation.z = dst.arrowEast ? Math.PI / 2 : 0;
      }
      // Anchor image must not show green/red ground brands.
      paintArrow(dst, 'gray');
    }
  }
  aligning = false;
  placeMeteor(anchor);
  placeTerminals(anchor);
  anchor.root.position.copy(reality.root.position);
  anchor.root.quaternion.copy(reality.root.quaternion);
  anchor.root.updateMatrixWorld(true);
  alignReality();
  syncExploreArrows();
  applyFloorVisibility();
  applyShownBuildings();
  syncAnchorLampEcho();
  document.getElementById('removeAnchor').disabled = false;
  refreshStateButtons();
  refreshMasterConsole();
  syncAnchorHudTools();
  syncExploreLighting();
  setStatus(anchorSource === 'seal'
    ? '回归印记已生成锚定世界'
    : '已复制锚定建筑，每扇门的开关都与现实建筑一致。锚定建筑固定不动，现实建筑会转到两边 1-2 箭头完全贴合的位置');
}

function anchorReplayLocked(door) {
  return !applyingReplay && !!seal.phase && door?.building?.kind === 'anchor';
}

/** Doll is present inside the seal-anchor world (锚入期 / 锚出准备期). */
function inSealAnchorPresence() {
  return !!walker
    && walker.building?.kind === 'anchor'
    && (seal.phase === 'in' || seal.phase === 'prep-out');
}

/**
 * prep-in: still in reality — reality OK, anchor images not interactive.
 * in / prep-out: inside anchor world — no interactions at all (even if reality is visible).
 */
function sealBlocksWorldInteraction(targetIsAnchor = false) {
  if (!seal.phase) return false;
  if (inSealAnchorPresence()) return true;
  return !!targetIsAnchor;
}

function setDoorOpen(door, open, { force = false } = {}) {
  if (!force && anchorReplayLocked(door)) {
    setStatus('锚定建筑正在重演过去，不能改变');
    refreshStateButtons();
    return false;
  }
  const changed = door.open !== open;
  door.open = open;
  door.pivot.rotation.y = open ? door.openAngle : 0;
  refreshDoorFaces(door);
  const btn = door.button;
  if (btn) {
    btn.textContent = `${door.id} ${open ? '开' : '关'}`;
    btn.classList.toggle('open', open);
  }
  if (changed && door.building?.kind === 'real' && !applyingReplay && !force) {
    recordSeal({ type: 'door', id: door.id, open });
  }
  if (door.special || (door.arrow && door === alignDoor(door.building))) {
    alignReality();
    refreshStateButtons();
  }
  refreshMasterDoorRow(door);
  return true;
}

function lockDoor16ForDoll(doll = doorState.open16Doll || currentDoll) {
  if (doll) doorState.used16Dolls.add(doll);
  doorState.open16At = null;
  doorState.open16Doll = null;
  doorState.used16 = doorState.used16Dolls.size > 0;
}

function doorContext(door) {
  const seconds = sealNowSeconds();
  return {
    seconds,
    doll: currentDoll,
    exploreFloor2: isFloor2Explore(),
    side: walker && walkerCellLabel() === door.id ? 'in' : 'out',
    metalOn15: metalNearPad('1-5'),
    keyGone: doorState.keyGone,
    holdingKey: !!keyItem.carried && !doorState.keyGone,
    used16: doorState.used16Dolls.has(currentDoll),
    dollUsed16: doorState.used16Dolls.has(currentDoll),
    open: door.open,
    open16At: doorState.open16At,
    open32At: doorState.open32At,
    locked32: !!doorState.locked32,
    near32: door?.id === '3-2' ? nearDoor32() : false,
    viaKeyUse: false,
    dollInRoom: !!(walker && walkerCellLabel() === door.id),
  };
}

function metalNearPad(label) {
  const pad = hoverPoint(label);
  if (!pad) return false;
  const near = (mesh, skip) => {
    if (!mesh || skip || mesh.visible === false) return false;
    const dx = Math.abs(mesh.position.x - pad.x);
    const dz = Math.abs(mesh.position.z - pad.z);
    return dx <= HOVER_RADIUS + 1e-8 && dz <= HOVER_RADIUS + 1e-8 && mesh.position.y < 5;
  };
  if (near(seal.token, seal.carried)) return true;
  if (near(keyItem.mesh, keyItem.carried || doorState.keyGone)) return true;
  if (near(potItem.mesh, potItem.carried)) return true;
  if (near(nuke.core, nuke.carried || nuke.seated)) return true;
  if (near(nuke.group, false)) return true;
  return barriers.some((barrier) => barrier.form === 'ball' && near(barrier.mesh, barrier.carried || barrier.trapped));
}

function consumeKey() {
  doorState.keyGone = true;
  const slot = findPackSlot('key');
  if (slot >= 0) removeFromBackpack(slot);
  else keyItem.carried = false;
  if (keyItem.mesh) {
    keyItem.mesh.visible = false;
    keyItem.mesh.position.set(0, -20, 0);
  }
  if (keyItem.hand) keyItem.hand.visible = false;
  if (keyItem.held) keyItem.held.visible = false;
  syncBackpackUi();
}

function nearDoor32() {
  if (!walker || walker.building !== reality) return false;
  const door = reality.doors?.find((item) => item.id === '3-2');
  if (!door?.pivot) return false;
  const dx = walker.pos.x - door.pivot.position.x;
  const dz = walker.pos.z - door.pivot.position.z;
  const dy = (walker.pos.y + 0.9) - (door.pivot.position.y + 1.0);
  return Math.hypot(dx, dz) <= 1.65 && Math.abs(dy) <= 2.2;
}

function tryUseKeyOn32() {
  if (doorState.keyGone) {
    setStatus('这把钥匙已经用掉，彻底消失了');
    return false;
  }
  if (!keyItem.carried && findPackSlot('key') < 0) {
    setStatus('背包里没有钥匙');
    return false;
  }
  const door = reality?.doors?.find((item) => item.id === '3-2');
  if (!door) {
    setStatus('找不到 3-2 房门');
    return false;
  }
  if (door.open) {
    setStatus('3-2 已经开着');
    return false;
  }
  if (doorState.locked32) {
    setStatus('3-2 已锁死，钥匙用过后不会再开');
    return false;
  }
  if (!nearDoor32()) {
    setStatus('要走到 3-2 房门附近，再在背包里使用钥匙');
    return false;
  }
  const ctx = { ...doorContext(door), viaKeyUse: true, near32: true, holdingKey: true };
  const decision = canToggleDoor('3-2', true, ctx);
  if (!decision.ok) {
    setStatus(decision.message);
    return false;
  }
  consumeKey();
  doorState.open32At = sealNowSeconds();
  setDoorOpen(door, true);
  setPackOpen(false);
  setStatus(decision.message);
  return true;
}

function tryPlayerDoor(door) {
  if (sealBlocksWorldInteraction(door?.building?.kind === 'anchor')) {
    setStatus(inSealAnchorPresence()
      ? '人偶仍在锚定世界里，不能交互（锚出准备期看得到现实，但仍不可操作）'
      : '锚定世界是影像，不能改变');
    return;
  }
  if (!door || door.building?.kind !== 'real') {
    setStatus('在锚定建筑里不能改变门');
    return;
  }
  const decision = canToggleDoor(door.id, !door.open, doorContext(door));
  if (!decision.ok) {
    setStatus(decision.message);
    return;
  }
  if (decision.consumeKey) consumeKey();
  if (decision.use16) {
    doorState.open16At = sealNowSeconds();
    doorState.open16Doll = currentDoll;
  }
  if (door.id === '3-2' && decision.consumeKey) doorState.open32At = sealNowSeconds();
  const closing16 = door.id === '1-6' && door.open && !!decision.lock16;
  setDoorOpen(door, !door.open);
  if (closing16) lockDoor16ForDoll(doorState.open16Doll || currentDoll);
  setStatus(decision.message || `${door.id} 房门已${door.open ? '打开' : '关闭'}`);
}

function applyDoorPolicy() {
  if (!reality) return;
  if (masterOverrideOn()) return;
  const seconds = sealNowSeconds();
  doorState.forcing = true;
  for (const door of reality.doors) {
    if (seal.phase && door.building?.kind === 'anchor') continue;
    const ctx = doorContext(door);
    const forced = forcedOpen(door.id, ctx);
    if (forced == null || forced === door.open) continue;
    const closing16 = door.id === '1-6' && door.open && forced === false;
    const closing32 = door.id === '3-2' && door.open && forced === false;
    setDoorOpen(door, forced);
    if (closing16) lockDoor16ForDoll(doorState.open16Doll || currentDoll);
    if (closing32) {
      doorState.locked32 = true;
      doorState.open32At = doorState.open32At ?? seconds;
    }
  }
  if (anchor && !seal.phase) {
    for (const door of reality.doors) {
      const copy = anchor.doors.find((item) => item.id === door.id);
      if (copy && copy.open !== door.open && !copy.special) setDoorOpen(copy, door.open);
    }
  }
  doorState.forcing = false;
}

function setArrowEast(door, east) {
  if (anchorReplayLocked(door)) {
    setStatus('锚定建筑正在重演过去，不能改变');
    refreshStateButtons();
    return false;
  }
  if (!door?.arrow) return false;
  if (door.arrowFixed) {
    setStatus(`${door.id} 箭头固定向上，不能旋转`);
    refreshStateButtons();
    return false;
  }
  const changed = door.arrowEast !== east;
  door.arrowEast = east;
  door.arrow.rotation.z = east ? Math.PI / 2 : 0;
  if (changed && door.building?.kind === 'real') recordSeal({ type: 'arrow', id: door.id, east });
  alignReality();
  refreshStateButtons();
  return true;
}

function paintArrow(door, name) {
  if (!door) return;
  // Anchor world / image never shows ground brands — stay visually gray.
  const paint = door.building?.kind === 'anchor' ? 'gray' : name;
  door.seal = paint;
  const color = SEAL_COLOR[paint] || SEAL_COLOR.gray;
  if (door.arrowMat) door.arrowMat.color.set(color);
  if (door.arrowLine) door.arrowLine.color.set(color);
  if (door.arrowDash) door.arrowDash.color.set(color);
}

function paintChip(id, on, disabled) {
  const btn = document.getElementById(id);
  if (!btn) return;
  btn.disabled = !!disabled;
  btn.classList.toggle('is-on', !!on);
  btn.setAttribute('aria-pressed', on ? 'true' : 'false');
}

function isBuildingCastDoll(id = currentDoll) {
  return DOLLS.some((d) => d.id === id);
}

/** Feet inside the three-storey plan (reality/anchor local XZ). */
function pointInBuildingFootprint(x, z) {
  return x >= 0 && x <= BUILD_L && z >= 0 && z <= BUILD_W;
}

/**
 * Feet inside the three-storey → building rooms / dock / seal matching.
 * Includes 1–9 and 新狱卒 who walked in from outside.
 */
function inBuildingGameplay() {
  if (!walker) return false;
  const { x, y, z } = walker.pos;
  if (!pointInBuildingFootprint(x, z)) return false;
  // Ground floor through roof slab; exclude well freefall under the yard.
  return y >= -0.2 && y < FLOORS * FLOOR_H + 1.5;
}

/** Physically in tower shell, on drawbridge, in well, or on rope ladder. */
function inTowerYardPlaySpace() {
  if (!walker) return false;
  return poseInTowerPlaySpace(walker.pos.x, walker.pos.y, walker.pos.z, {
    ladder: !!walker.ladderLock,
  });
}

/**
 * Tower stairs / doors / hatch / O·P / rope ladder — 1–9, 新狱卒, and
 * building dolls while they are in tower/well/bridge play space.
 */
function canUseTowerControls() {
  if (!walker) return false;
  if (isTowerDoll(currentDoll) || isOutdoorDoll(currentDoll)) return true;
  if (inBuildingGameplay()) return false;
  return inTowerYardPlaySpace();
}

/** Same body scale as tower 1–9 / 新狱卒. */
const TOWER_DOLL_SCALE = 0.58;

/** True when a pose sits in tower / well / bridge play space (reality or anchor). */
function poseInTowerPlaySpace(x, y, z, { ladder = false } = {}) {
  if (ladder) return true;
  if (pointOnDrawbridge(x, z, BODY_R, y)) return true;
  if (pointInsideTowerShell(x, z, y) || pointInTower(x, z, y)) return true;
  if (pointInWell(x, z, BODY_R) && !(x >= 0 && x <= BUILD_L && z >= 0 && z <= BUILD_W)) return true;
  return false;
}

/** Shrink to 1–9 scale inside tower play space (building dolls included, reality or anchor). */
function wantsTowerBodyScale() {
  if (isTowerDoll(currentDoll) || isOutdoorDoll(currentDoll)) return true;
  if (!walker) return false;
  if (inBuildingGameplay()) return false;
  return poseInTowerPlaySpace(walker.pos.x, walker.pos.y, walker.pos.z, {
    ladder: !!walker.ladderLock,
  });
}

function syncWalkerTowerScale() {
  if (!walker?.group) return;
  const want = wantsTowerBodyScale() ? TOWER_DOLL_SCALE : 1;
  if (Math.abs((walker.group.scale?.x || 1) - want) > 1e-4) {
    walker.group.scale.setScalar(want);
  }
}

/** Seal echo / replay doll: tower poses use 1–9 scale even for the six building dolls. */
function syncEchoTowerScale(body) {
  if (!seal.echo) return;
  const look = echoDollLook();
  let want = 1;
  if (isTowerDoll(look.id) || isOutdoorDoll(look.id)) want = TOWER_DOLL_SCALE;
  else if (body && poseInTowerPlaySpace(body.x, body.y || 0, body.z)) want = TOWER_DOLL_SCALE;
  if (Math.abs((seal.echo.scale?.x || 1) - want) > 1e-4) {
    seal.echo.scale.setScalar(want);
  }
}

/**
 * 现实/锚定 外内锁开：平视且脚在三层楼占地内时显示（含 1–9 / 新狱卒）。
 * 高塔内 / 楼外 / 小屋院子一律隐藏。
 */
function isBuildingStateDockVisible() {
  if (!walker) return false;
  if (!isBuildingCastDoll() && !isTowerDoll(currentDoll) && !isOutdoorDoll(currentDoll)) {
    return false;
  }
  return inBuildingGameplay();
}

function syncStateDockVisibility() {
  const show = isBuildingStateDockVisible();
  document.querySelectorAll('#stateDock .dock-cluster').forEach((el) => {
    el.hidden = !show;
    el.classList.toggle('is-hidden', !show);
  });
}

function refreshStateButtons() {
  syncStateDockVisibility();
  const realDoor = alignDoor(reality);
  const anchorDoor = alignDoor(anchor);
  const explore = isFloor2Explore();
  const anchorBlocked = !anchorDoor || !!seal.phase;
  paintChip('realOut', !!realDoor && !realDoor.open, false);
  paintChip('realIn', !!realDoor && realDoor.open, false);
  paintChip('realUp', !!realDoor && !realDoor.arrowEast && !explore, explore);
  paintChip('realLock', !!realDoor && !!realDoor.arrowEast && !explore, explore);
  paintChip('anchorOut', !!anchorDoor && !anchorDoor.open, anchorBlocked);
  paintChip('anchorIn', !!anchorDoor && anchorDoor.open, anchorBlocked);
  paintChip('anchorUp', !!anchorDoor && !anchorDoor.arrowEast && !explore, anchorBlocked || explore);
  paintChip('anchorLock', !!anchorDoor && !!anchorDoor.arrowEast && !explore, anchorBlocked || explore);
}

function buildingName(b) {
  return b?.kind === 'anchor' ? '锚定' : '现实';
}

function masterOverrideOn() {
  return !!document.getElementById('masterOverride')?.checked;
}

function refreshMasterDoorRow(door) {
  if (!door) return;
  if (door.masterDoorBtn) {
    door.masterDoorBtn.textContent = door.open ? '门开' : '门关';
    door.masterDoorBtn.classList.toggle('is-on', !!door.open);
  }
  if (door.masterHatchBtn) {
    door.masterHatchBtn.textContent = door.hatchOpen ? '窗开' : '窗关';
    door.masterHatchBtn.classList.toggle('is-on', !!door.hatchOpen);
  }
}

function masterSetDoor(door, open) {
  if (!door) return false;
  const ok = setDoorOpen(door, open, { force: true });
  if (ok) {
    setStatus(`主宰者：${buildingName(door.building)} ${door.id} 门已${open ? '打开' : '关闭'}`);
  }
  return ok;
}

function masterSetHatch(door, open) {
  if (!door) return false;
  const ok = setHatchOpen(door, open, { force: true });
  if (ok) {
    setStatus(`主宰者：${buildingName(door.building)} ${door.id} 窗已${open ? '拉开' : '关上'}`);
  }
  return ok;
}

function masterSetAll(building, { doors = null, hatches = null } = {}) {
  if (!building) {
    setStatus('还没有对应建筑');
    return;
  }
  for (const door of building.doors) {
    if (doors != null) setDoorOpen(door, doors, { force: true });
    if (hatches != null) setHatchOpen(door, hatches, { force: true });
  }
  const who = buildingName(building);
  if (doors != null && hatches != null) {
    setStatus(`主宰者：${who} 全部门已${doors ? '打开' : '关闭'}，全部窗已${hatches ? '拉开' : '关上'}`);
  } else if (doors != null) {
    setStatus(`主宰者：${who} 全部门已${doors ? '打开' : '关闭'}`);
  } else if (hatches != null) {
    setStatus(`主宰者：${who} 全部窗已${hatches ? '拉开' : '关上'}`);
  }
}

function mountMasterConsoleList(building, list, kindLabel) {
  if (!list) return;
  list.replaceChildren();
  if (!building) {
    const empty = document.createElement('p');
    empty.className = 'hint';
    empty.textContent = kindLabel === 'anchor' ? '尚未复制锚定建筑' : '现实建筑未就绪';
    list.appendChild(empty);
    return;
  }
  const head = document.createElement('span');
  head.className = 'fl';
  head.textContent = building.kind === 'anchor' ? '锚定逐扇' : '现实逐扇';
  list.appendChild(head);
  for (let floor = 0; floor < FLOORS; floor += 1) {
    const doors = building.doors.filter((door) => door.floor === floor);
    if (!doors.length) continue;
    const block = document.createElement('div');
    block.className = 'floor-block';
    const title = document.createElement('span');
    title.className = 'fl';
    title.textContent = `${floor + 1} 层`;
    block.appendChild(title);
    for (const door of doors) {
      const row = document.createElement('div');
      row.className = 'master-row';
      const id = document.createElement('span');
      id.className = 'master-id';
      id.textContent = door.id;
      const doorBtn = document.createElement('button');
      doorBtn.type = 'button';
      doorBtn.textContent = door.open ? '门开' : '门关';
      doorBtn.classList.toggle('is-on', !!door.open);
      doorBtn.addEventListener('click', () => masterSetDoor(door, !door.open));
      const hatchBtn = document.createElement('button');
      hatchBtn.type = 'button';
      hatchBtn.textContent = door.hatchOpen ? '窗开' : '窗关';
      hatchBtn.classList.toggle('is-on', !!door.hatchOpen);
      hatchBtn.addEventListener('click', () => masterSetHatch(door, !door.hatchOpen));
      door.masterDoorBtn = doorBtn;
      door.masterHatchBtn = hatchBtn;
      row.append(id, doorBtn, hatchBtn);
      block.appendChild(row);
    }
    list.appendChild(block);
  }
}

function refreshMasterConsole() {
  mountMasterConsoleList(reality, document.getElementById('masterRealList'), 'real');
  mountMasterConsoleList(anchor, document.getElementById('masterAnchorList'), 'anchor');
  const hasAnchor = !!anchor;
  for (const id of [
    'masterAnchorDoorsOpen', 'masterAnchorDoorsClose',
    'masterAnchorHatchesOpen', 'masterAnchorHatchesClose',
  ]) {
    const btn = document.getElementById(id);
    if (btn) btn.disabled = !hasAnchor;
  }
}

function buildDoorsAndLabels() {
  for (let floor = 0; floor < FLOORS; floor += 1) {
    for (const room of ROOMS) {
      const spec = doorPlacement(floor, room);
      const door = createDoor(floor, room, spec);

      const rx0 = Math.min(mx(room.x0), mx(room.x1));
      const rx1 = Math.max(mx(room.x0), mx(room.x1));
      const center = new THREE.Vector3(
        (rx0 + rx1) / 2,
        floor * FLOOR_H + FLOOR_H / 2,
        (room.z0 + room.z1) / 2,
      );
      const el = document.createElement('div');
      el.className = `room-label label-${floor + 1}${active.kind === 'anchor' ? ' anchor-label' : ''}`;
      el.textContent = door.id;
      const obj = new CSS2DObject(el);
      obj.position.copy(center);
      markVisual(obj);
      active.floorGroups[floor].add(obj);
      active.labels.push({
        obj,
        building: active,
        floor,
        room: room.room,
        center,
        x0: rx0,
        x1: rx1,
        z0: room.z0,
        z1: room.z1,
        yLift: active.kind === 'anchor' ? -0.35 : 0.95,
      });
    }
  }

  for (let floor = 0; floor < FLOORS; floor += 1) {
    for (const part of CORRIDORS) {
      const rx0 = Math.min(mx(part.x0), mx(part.x1));
      const rx1 = Math.max(mx(part.x0), mx(part.x1));
      const center = new THREE.Vector3(
        (rx0 + rx1) / 2,
        floor * FLOOR_H + FLOOR_H / 2,
        (part.z0 + part.z1) / 2,
      );
      const el = document.createElement('div');
      el.className = `room-label corridor-label label-${floor + 1}${active.kind === 'anchor' ? ' anchor-label' : ''}`;
      el.textContent = `${floor + 1}-${part.id}`;
      const obj = new CSS2DObject(el);
      obj.position.copy(center);
      markVisual(obj);
      active.floorGroups[floor].add(obj);
      active.labels.push({
        obj,
        building: active,
        floor,
        room: part.id,
        center,
        x0: rx0,
        x1: rx1,
        z0: part.z0,
        z1: part.z1,
        yLift: active.kind === 'anchor' ? -0.35 : 0.95,
      });
    }
  }

  addGate(mx(0), 0);
  addGate(mx(BUILD_L), 0);
}

function addGate(x, floor) {
  const y0 = floor * FLOOR_H;
  const leafW = GATE_W - 0.04;
  const leafH = GATE_H - 0.04;
  // World X after mx(): 0 = east, BUILD_L = west.
  const side = x < BUILD_L / 2 ? 'east' : 'west';
  const id = side === 'west' ? 'gate-west' : 'gate-east';
  const label = side === 'west' ? '西大门' : '东大门';
  // Swing inward: west wall (+X outside) → −X; east wall (−X outside) → +X.
  const openAngle = side === 'west' ? -Math.PI / 2 : Math.PI / 2;
  // Hinge on the south jamb; leaf fills +Z along the wall when closed.
  const hingeZ = 7.5 - leafW / 2;
  const pivot = new THREE.Group();
  pivot.position.set(x, y0, hingeZ);
  const leaf = new THREE.Group();
  leaf.position.set(0, leafH / 2, leafW / 2);
  pivot.add(leaf);

  const box = new THREE.BoxGeometry(GATE_T, leafH, leafW);
  // Stretch door stud texture along the tall leaf.
  const pack = active.packs[floor] || active.packs[0];
  const outsidePositive = x > BUILD_L / 2;
  const outMat = pack.doorOut.clone();
  const inMat = pack.doorIn.clone();
  if (outMat.map) {
    outMat.map = outMat.map.clone();
    outMat.map.repeat.set(1.2, 2.4);
    outMat.map.needsUpdate = true;
  }
  if (inMat.map) {
    inMat.map = inMat.map.clone();
    inMat.map.repeat.set(1.2, 2.4);
    inMat.map.needsUpdate = true;
  }
  // ±X are the visible faces of the side gate (thin door in YZ).
  const gateMesh = new THREE.Mesh(box, [
    outsidePositive ? outMat : inMat,
    outsidePositive ? inMat : outMat,
    outMat, outMat, outMat, outMat,
  ]);
  markSurface(gateMesh);
  gateMesh.userData.blocksSight = true;
  sightMeshes.push(gateMesh);
  leaf.add(gateMesh);

  const edgesGeo = new THREE.EdgesGeometry(box);
  const [solid, dash] = makeEdgeLines(edgesGeo, gateSolidMat, gateDashMat);
  markWire(solid);
  markWire(dash);
  leaf.add(solid, dash);

  const rail = new LineSegmentsGeometry();
  rail.setPositions([
    0, 0, -leafW / 2, 0, 0, leafW / 2,
    0, -leafH * 0.15, 0, 0, leafH * 0.35, 0,
  ]);
  const railSolid = new LineSegments2(rail, gateSolidMat);
  railSolid.frustumCulled = false;
  markWire(railSolid);
  const railDashGeo = new LineSegmentsGeometry();
  railDashGeo.setPositions([
    0, 0, -leafW / 2, 0, 0, leafW / 2,
    0, -leafH * 0.15, 0, 0, leafH * 0.35, 0,
  ]);
  const railDash = new LineSegments2(railDashGeo, gateDashMat);
  railDash.frustumCulled = false;
  markWire(railDash);
  railSolid.computeLineDistances();
  railDash.computeLineDistances();
  railSolid.raycast = () => {};
  railDash.raycast = () => {};
  leaf.add(railSolid, railDash);

  const occ = new THREE.Mesh(box, occMat);
  markOcc(occ);
  leaf.add(occ);

  // Labels on both faces (透视 + 真实).
  const outSign = outsidePositive ? 1 : -1;
  for (const face of [outSign, -outSign]) {
    const dual = makeDualStamp(label, 1.1, 0.36);
    for (const plate of [dual.wire, dual.solid]) {
      plate.position.set(face * (GATE_T / 2 + 0.02), 0.15, 0);
      plate.rotation.y = face > 0 ? Math.PI / 2 : -Math.PI / 2;
      leaf.add(plate);
    }
  }

  const pick = new THREE.Mesh(
    new THREE.BoxGeometry(Math.max(0.45, GATE_T + 0.25), leafH + 0.1, leafW + 0.1),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  markVisual(pick);
  leaf.add(pick);

  const record = {
    id,
    side,
    floor,
    open: false,
    openAngle,
    pivot,
    leaf,
    pick,
    gateMesh,
    leafW,
    hingeX: x,
    hingeZ,
    building: active,
  };
  pick.userData = { type: 'building-gate', door: record, gate: record };
  gateMesh.userData = { type: 'building-gate', door: record, gate: record };
  pickList.push(pick);
  pickList.push(gateMesh);
  active.gates.push(record);
  active.floorGroups[floor].add(pivot);
}

function sideGateOpenState(building = reality) {
  const gates = building?.gates || [];
  return {
    west: !!gates.find((g) => g.side === 'west')?.open,
    east: !!gates.find((g) => g.side === 'east')?.open,
  };
}

function setSideGateOpen(gate, open) {
  if (!gate) return false;
  gate.open = !!open;
  gate.pivot.rotation.y = gate.open ? gate.openAngle : 0;
  return true;
}

function trySideGate(gate) {
  if (!gate) return false;
  if (sealBlocksWorldInteraction(gate.building?.kind === 'anchor')) {
    setStatus('锚定世界是影像，不能改变大门');
    return true;
  }
  if (gate.building?.kind !== 'real') {
    setStatus('在锚定建筑里不能改变大门');
    return true;
  }
  if (!walker || !canToggleSideGate(currentDoll)) {
    setStatus('只有新狱卒可以开关三层建筑的东西大门');
    return true;
  }
  setSideGateOpen(gate, !gate.open);
  const which = gate.side === 'west' ? '西侧' : '东侧';
  setStatus(gate.open ? `三层建筑${which}大门已打开` : `三层建筑${which}大门已关闭`);
  return true;
}

const figureGeos = new Map();
function figureGeometry(part) {
  const cached = figureGeos.get(part.name);
  if (cached) return cached;
  const geo = part.kind === 'sphere'
    ? new THREE.SphereGeometry(part.r, 18, 14)
    : new THREE.BoxGeometry(part.hx * 2, part.hy * 2, part.hz * 2);
  figureGeos.set(part.name, geo);
  return geo;
}

const markers = new Map();
let markMode = 'off';
let markColor = '#ff3b30';

function markerKey(building, floor, room) { return `${building.kind}-${floor}-${room}`; }

function removeMarker(building, floor, room, silent) {
  const key = markerKey(building, floor, room);
  const group = markers.get(key);
  if (!group) return false;
  const material = group.children[0]?.material;
  group.parent.remove(group);
  material?.dispose();
  markers.delete(key);
  for (let i = pickList.length - 1; i >= 0; i -= 1) {
    if (pickList[i].userData.key === key) pickList.splice(i, 1);
  }
  if (!silent) setStatus(`已擦除${buildingName(building)} ${floor + 1}-${room} 的人偶`);
  return true;
}

function setMarker(building, floor, room, color) {
  removeMarker(building, floor, room, true);
  const def = ROOMS.find((r) => r.room === room);
  const group = new THREE.Group();
  group.position.set(
    mx((def.x0 + def.x1) / 2),
    floor * FLOOR_H,
    (def.z0 + def.z1) / 2,
  );
  group.rotation.y = def.side === 'south' ? 0 : Math.PI;
  const material = new THREE.MeshStandardMaterial({
    color,
    roughness: 0.55,
    metalness: 0.04,
  });
  const key = markerKey(building, floor, room);
  const info = { type: 'marker', floor, room, key, building };
  for (const part of figureParts()) {
    const mesh = new THREE.Mesh(figureGeometry(part), material);
    mesh.position.set(part.x, part.y, part.z);
    mesh.userData = info;
    group.add(mesh);
    pickList.push(mesh);
  }
  markVisual(group);
  group.visible = visibleFloors.has(floor);
  building.floorGroups[floor].add(group);
  markers.set(key, group);
  setStatus(`已在${buildingName(building)} ${floor + 1}-${room} 地板上放了一位 1 米的人偶`);
}

function clearMarkers() {
  for (const key of [...markers.keys()]) {
    const [kind, f, r] = key.split('-');
    const building = buildings.find((b) => b.kind === kind);
    if (building) removeMarker(building, Number(f), Number(r), true);
  }
  setStatus('已擦除全部人偶');
}

const grid = new THREE.GridHelper(120, 120, 0x2c4154, 0x1b2a38);
grid.position.set(30, -0.04, 7.5);
grid.raycast = () => {};
grid.frustumCulled = false;
scene.add(grid);

function makeSprite(text, accent) {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 128, 128);
  ctx.fillStyle = accent ? '#f0d78c' : '#9fb2c4';
  ctx.font = '700 64px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 64, 64);
  const mat = new THREE.SpriteMaterial({
    map: new THREE.CanvasTexture(canvas),
    transparent: true,
    depthTest: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(1.8, 1.8, 1);
  sprite.renderOrder = 20;
  return sprite;
}
const north = makeSprite('北', true);
north.position.set(10, 0.5, 18.4);
const south = makeSprite('南', false);
south.position.set(10, 0.5, -3.4);
const east = makeSprite('东', false);
east.position.set(-3.2, 0.5, 7.5);
const west = makeSprite('西', false);
west.position.set(23.2, 0.5, 7.5);
scene.add(north, south, east, west);

beginBuilding('real', THEME_COLORS.night.real);
buildShell();
rebuildWallLines();
buildDoorsAndLabels();
reality = active;

let towerComplex = null;
let towerRealityMount = null;
let towerAnchorComplex = null;
let towerAnchorMount = null;
const towerLabels = [];
const towerDoors = [];
/** Inner-ring floor seals (tower view). */
const towerSeal = {
  pads: [],
  focus: null,
  greenId: null,
  redId: null,
  greenDir: 'north',
  redDir: 'north',
  /** Direction chosen in the stamp menu before branding a pad. */
  brandDir: 'north',
};
// Declared early so buildTowerComplex → syncTowerSealPadVisibility can read them.
let orbitView = 'persp';
let currentDoll = 'bolchi';
let showReal = true;
let showAnchor = true;
let outdoorExplore = false;

/** Shared medieval tower materials (reality + seal-anchor copies). */
function makeTowerSurfaceMaterials() {
  const towerTex = (style, part, rx, ry) => {
    const tex = getTexture(style, part).clone();
    tex.needsUpdate = true;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(rx, ry);
    return tex;
  };
  const wallMap = towerTex('medieval', 'wall', 6, 14);
  const floorMap = towerTex('medieval', 'corridorFloor', 4, 4);
  const doorMap = towerTex('medieval', 'doorOut', 1, 1);
  const trimMap = towerTex('medieval', 'corridorWall', 8, 1);
  // Painted step stripes on a flat helix (no real risers).
  const stairStripe = document.createElement('canvas');
  stairStripe.width = 64;
  stairStripe.height = 256;
  {
    const ctx = stairStripe.getContext('2d');
    for (let y = 0; y < 256; y += 1) {
      const band = Math.floor(y / 16) % 2;
      ctx.fillStyle = band === 0 ? '#d2c2a6' : '#b59d7c';
      ctx.fillRect(0, y, 64, 1);
      if (y % 16 === 0) {
        ctx.fillStyle = '#5c4a34';
        ctx.fillRect(0, y, 64, 2);
      }
    }
  }
  const stairMap = new THREE.CanvasTexture(stairStripe);
  stairMap.colorSpace = THREE.SRGBColorSpace;
  stairMap.wrapS = THREE.RepeatWrapping;
  stairMap.wrapT = THREE.RepeatWrapping;
  stairMap.repeat.set(1, 1);
  return {
    wallMat: new THREE.MeshStandardMaterial({
      map: wallMap,
      color: 0xf0e6d6,
      roughness: 0.9,
      metalness: 0.04,
      side: THREE.DoubleSide,
    }),
    floorMat: new THREE.MeshStandardMaterial({
      map: floorMap,
      color: 0xe8dfd0,
      roughness: 0.92,
      metalness: 0.03,
      side: THREE.DoubleSide,
    }),
    wellMat: new THREE.MeshStandardMaterial({
      color: 0x4a453c,
      roughness: 0.97,
      metalness: 0.02,
      side: THREE.DoubleSide,
    }),
    ringMat: new THREE.MeshStandardMaterial({
      map: wallMap,
      color: 0xe4d8c4,
      roughness: 0.88,
      metalness: 0.05,
      side: THREE.DoubleSide,
    }),
    stairMat: new THREE.MeshStandardMaterial({
      map: stairMap,
      color: 0xffffff,
      roughness: 0.9,
      metalness: 0.04,
      side: THREE.DoubleSide,
    }),
    doorMat: new THREE.MeshStandardMaterial({
      map: doorMap,
      color: 0xc4a06a,
      roughness: 0.78,
      metalness: 0.08,
      side: THREE.DoubleSide,
    }),
    trimMat: new THREE.MeshStandardMaterial({
      map: trimMap,
      color: 0xd7c7a8,
      roughness: 0.86,
      metalness: 0.06,
      side: THREE.DoubleSide,
    }),
  };
}

function buildTowerComplex() {
  const solidLineMat = makeLineMat(0xc4d2e0, false, 2.2);
  const dashLineMat = makeLineMat(0xc4d2e0, true, 1.7);
  const mats = makeTowerSurfaceMaterials();
  towerComplex = createTowerComplex({
    solidLineMat,
    dashLineMat,
    ...mats,
    markWire,
    markSolid,
  });
  if (!towerRealityMount) {
    towerRealityMount = new THREE.Group();
    towerRealityMount.name = 'tower-reality-mount';
    scene.add(towerRealityMount);
  }
  while (towerRealityMount.children.length) towerRealityMount.remove(towerRealityMount.children[0]);
  towerRealityMount.add(towerComplex.root);
  towerDoors.length = 0;
  for (const door of towerComplex.doors || []) {
    towerDoors.push(door);
    tagTowerDoorPicks(door, true);
    if (door.pick) {
      if (door.pick.isGroup) {
        for (const child of door.pick.children) pickList.push(child);
      } else {
        pickList.push(door.pick);
      }
    }
    if (door.leaf) pickList.push(door.leaf);
  }
  for (const spec of towerComplex.labelSpecs) {
    const el = document.createElement('div');
    el.className = 'room-label tower-label';
    el.textContent = spec.text;
    const obj = new CSS2DObject(el);
    obj.position.copy(spec.position);
    markVisual(obj);
    towerComplex.root.add(obj);
    towerLabels.push(obj);
  }
  buildTowerSealPads(towerComplex, { reality: true });
  syncTowerVisual();
}

function syncTowerVisual() {
  if (towerComplex) applyVisualVisibility(towerComplex.root, true, realMode);
  if (towerAnchorComplex) applyVisualVisibility(towerAnchorComplex.root, true, realMode);
  for (const obj of towerLabels) obj.visible = !realMode;
  syncTowerSealPadVisibility();
}

/** Tiny white brand spot on the inner-ring floor (unbranded marker). */
function makeTowerSealSpotMesh() {
  const mat = new THREE.MeshBasicMaterial({
    color: 0xf4f7fb,
    side: THREE.DoubleSide,
    depthWrite: true,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const mesh = new THREE.Mesh(new THREE.CircleGeometry(TOWER_SEAL_SPOT_R, 20), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.01;
  mesh.renderOrder = 3;
  return { mesh, mat };
}

/** Tiny floor arrow drawn after a pad is branded (always flat on the deck). */
function makeTowerSealArrowMesh(colorHex) {
  const arrowShape = new THREE.Shape();
  // Tip +Y in shape space. Child only pitches flat onto the floor (tip → +Z);
  // parent group yaws so Euler gimbal lock never stands the arrow upright.
  arrowShape.moveTo(0, 0.07);
  arrowShape.lineTo(0.024, 0.018);
  arrowShape.lineTo(0.01, 0.018);
  arrowShape.lineTo(0.01, -0.036);
  arrowShape.lineTo(-0.01, -0.036);
  arrowShape.lineTo(-0.01, 0.018);
  arrowShape.lineTo(-0.024, 0.018);
  arrowShape.closePath();
  const mat = new THREE.MeshBasicMaterial({
    color: colorHex,
    side: THREE.DoubleSide,
    depthWrite: true,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  });
  const mesh = new THREE.Mesh(new THREE.ShapeGeometry(arrowShape), mat);
  // +π/2: (0, tip, 0) → (0, 0, tip) so default tip is +Z before parent yaw.
  mesh.rotation.x = Math.PI / 2;
  mesh.renderOrder = 4;
  mesh.raycast = () => {};
  const group = new THREE.Group();
  group.add(mesh);
  group.position.y = 0.014;
  group.visible = false;
  group.userData.arrowMesh = mesh;
  return { mesh: group, mat };
}

function setTowerArrowDir(arrow, dir) {
  if (!arrow) return;
  // Parent yaw only (child stays pitched flat). Tip +Z → plan (cos a, sin a).
  arrow.rotation.y = Math.PI / 2 - towerSealDirAngle(dir);
}

function padBrandKinds(padId) {
  const kinds = [];
  if (towerSeal.greenId === padId) kinds.push('green');
  if (towerSeal.redId === padId) kinds.push('red');
  return kinds;
}

function syncTowerPadVisual(pad) {
  if (!pad) return;
  // Anchor tower pads exist only for mount alignment math — never show brands there.
  if (!pad.reality) {
    pad.seal = 'gray';
    if (pad.greenArrow) pad.greenArrow.visible = false;
    if (pad.redArrow) pad.redArrow.visible = false;
    if (pad.spot) pad.spot.visible = false;
    if (pad.group) pad.group.visible = false;
    return;
  }
  const kinds = padBrandKinds(pad.id);
  pad.seal = kinds.length === 0 ? 'gray' : (kinds.length === 2 ? 'both' : kinds[0]);
  if (pad.spot) pad.spot.visible = true;
  if (pad.greenArrow) {
    const on = towerSeal.greenId === pad.id;
    pad.greenArrow.visible = on;
    if (on) setTowerArrowDir(pad.greenArrow, towerSeal.greenDir || 'north');
  }
  if (pad.redArrow) {
    const on = towerSeal.redId === pad.id;
    pad.redArrow.visible = on;
    if (on) {
      setTowerArrowDir(pad.redArrow, towerSeal.redDir || 'north');
      // Slight lift when both marks share one pad so they do not z-fight.
      pad.redArrow.position.y = towerSeal.greenId === pad.id ? 0.017 : 0.014;
    }
  }
}

function refreshAllTowerPadVisuals() {
  for (const pad of towerSeal.pads || []) syncTowerPadVisual(pad);
  for (const pad of towerSeal.anchorPads || []) syncTowerPadVisual(pad);
}

function findTowerPad(id, complex = towerComplex) {
  const list = complex === towerAnchorComplex ? towerSeal.anchorPads : towerSeal.pads;
  return (list || []).find((p) => p.id === id) || null;
}

function clearTowerPadPicks(pads) {
  const drop = new Set();
  for (const pad of pads || []) {
    if (pad.sealPick) drop.add(pad.sealPick);
  }
  for (let i = pickList.length - 1; i >= 0; i -= 1) {
    if (drop.has(pickList[i])) pickList.splice(i, 1);
  }
}

function buildTowerSealPads(complex, { reality = false } = {}) {
  if (!complex?.root) return [];
  const pads = [];
  const pickMat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    depthWrite: false,
    colorWrite: false,
  });
  for (const spec of listTowerSealPads()) {
    const group = new THREE.Group();
    group.position.set(spec.x, spec.y, spec.z);
    group.name = spec.id;
    const { mesh: spot } = makeTowerSealSpotMesh();
    if (!reality) spot.visible = false;
    group.add(spot);
    const { mesh: greenArrow, mat: greenMat } = makeTowerSealArrowMesh(SEAL_COLOR.green);
    const { mesh: redArrow, mat: redMat } = makeTowerSealArrowMesh(SEAL_COLOR.red);
    group.add(greenArrow, redArrow);
    const sealPick = new THREE.Mesh(
      new THREE.CircleGeometry(Math.max(0.05, TOWER_SEAL_SPOT_R * 1.7), 16),
      pickMat.clone(),
    );
    sealPick.rotation.x = -Math.PI / 2;
    sealPick.position.y = 0.018;
    sealPick.userData = { type: 'tower-seal', padId: spec.id, reality: !!reality };
    markVisual(sealPick);
    group.add(sealPick);
    // Only reality pads are pickable; anchor pads stay off pickList (no brands / no branding).
    if (reality) pickList.push(sealPick);
    const pad = {
      id: spec.id,
      floor: spec.floor,
      slot: spec.slot,
      dir: spec.dir,
      x: spec.x,
      y: spec.y,
      z: spec.z,
      seal: 'gray',
      group,
      spot,
      greenArrow,
      redArrow,
      greenMat,
      redMat,
      sealPick,
      reality: !!reality,
    };
    syncTowerPadVisual(pad);
    group.visible = false;
    complex.root.add(group);
    pads.push(pad);
  }
  if (reality) {
    clearTowerPadPicks(towerSeal.pads);
    towerSeal.pads = pads;
    towerSeal.focus = null;
    if (towerSeal.greenId && !pads.some((p) => p.id === towerSeal.greenId)) towerSeal.greenId = null;
    if (towerSeal.redId && !pads.some((p) => p.id === towerSeal.redId)) towerSeal.redId = null;
    refreshAllTowerPadVisuals();
  } else {
    clearTowerPadPicks(towerSeal.anchorPads);
    towerSeal.anchorPads = pads;
    refreshAllTowerPadVisuals();
  }
  return pads;
}

function syncTowerSealPadVisibility() {
  const show = isTowerCastActive();
  for (const pad of towerSeal.pads || []) {
    if (pad.group) pad.group.visible = show;
  }
  // Prep-in image / anchor tower: no white spots, no green/red brands, no branding UI.
  for (const pad of towerSeal.anchorPads || []) {
    if (pad.group) pad.group.visible = false;
  }
  // Leaving tower cast must drop pad focus so backpack烙印不会误打到已隐藏的高塔白点。
  if (!show && towerSeal.focus) towerSeal.focus = null;
}

/** Re-sync pad visibility when feet enter/leave tower (building dolls walk in without view change). */
let lastTowerSealCastActive = null;
function refreshTowerSealCastIfNeeded() {
  const active = isTowerCastActive();
  if (active === lastTowerSealCastActive) return;
  lastTowerSealCastActive = active;
  syncTowerSealPadVisibility();
}

function clearTowerPadBrand(kind) {
  const id = kind === 'green' ? towerSeal.greenId : towerSeal.redId;
  if (!id) return;
  if (kind === 'green') towerSeal.greenId = null;
  else towerSeal.redId = null;
  refreshAllTowerPadVisuals();
}

function brandTowerPad(pad, color, dir) {
  if (!pad?.reality) return false;
  const face = TOWER_SEAL_DIRS.includes(dir) ? dir : (towerSeal.brandDir || 'north');
  if (color === 'green') {
    if (towerSeal.greenId && towerSeal.greenId !== pad.id) {
      // Old green mark disappears; pad itself stays as a white spot.
      clearTowerPadBrand('green');
    }
    const door = alignDoor(reality);
    if (door && door.seal === 'green') paintArrow(door, 'gray');
    towerSeal.greenId = pad.id;
    towerSeal.greenDir = face;
    pad.dir = face;
    refreshAllTowerPadVisuals();
    return true;
  }
  if (color === 'red') {
    const door = alignDoor(reality);
    if (door && door.seal === 'red') paintArrow(door, 'gray');
    towerSeal.redId = pad.id;
    towerSeal.redDir = face;
    pad.dir = face;
    refreshAllTowerPadVisuals();
    return true;
  }
  if (color === 'gray') {
    if (towerSeal.greenId === pad.id) clearTowerPadBrand('green');
    if (towerSeal.redId === pad.id) clearTowerPadBrand('red');
    else refreshAllTowerPadVisuals();
    return true;
  }
  return false;
}

function towerPadWorldBasis(mount, pad, dirName) {
  mount.updateWorldMatrix(true, true);
  const local = new THREE.Vector3(pad.x, pad.y, pad.z);
  const pos = local.clone().applyMatrix4(mount.matrixWorld);
  const plan = towerSealDirAngle(dirName || pad.dir || 'north');
  // Tip direction in tower-local XZ, then through mount.
  const tipLocal = new THREE.Vector3(Math.cos(plan), 0, Math.sin(plan));
  const dir = tipLocal.clone().transformDirection(mount.matrixWorld).normalize();
  const normal = new THREE.Vector3(0, 1, 0).transformDirection(mount.matrixWorld).normalize();
  return { pos, dir, normal };
}

/** Align reality tower so its red pad coincides with the anchor tower's green pad. */
function alignTowerBySeals() {
  if (!towerRealityMount || !towerAnchorMount) return false;
  const green = findTowerPad(towerSeal.greenId, towerAnchorComplex);
  const red = findTowerPad(towerSeal.redId, towerComplex);
  if (!green || !red) return false;
  // Express red pad in reality-mount local space (pads baked in absolute coords = mount-local when mount at origin).
  const redLocalPos = new THREE.Vector3(red.x, red.y, red.z);
  const redPlan = towerSealDirAngle(towerSeal.redDir || red.dir || 'north');
  const redLocalDir = new THREE.Vector3(Math.cos(redPlan), 0, Math.sin(redPlan));
  const redLocalN = new THREE.Vector3(0, 1, 0);
  const world = towerPadWorldBasis(towerAnchorMount, green, towerSeal.greenDir || green.dir);
  const next = basisFrom(world.pos, world.dir, world.normal)
    .multiply(basisFrom(redLocalPos, redLocalDir, redLocalN).invert());
  next.decompose(towerRealityMount.position, towerRealityMount.quaternion, towerRealityMount.scale);
  towerRealityMount.scale.set(1, 1, 1);
  towerRealityMount.updateMatrixWorld(true);
  return true;
}

/** Park the reality tower back at the unaligned origin (after seal overlap). */
function resetTowerRealityMount() {
  if (!towerRealityMount) return;
  towerRealityMount.position.set(0, 0, 0);
  towerRealityMount.quaternion.identity();
  towerRealityMount.scale.set(1, 1, 1);
  towerRealityMount.updateMatrixWorld(true);
}

function removeTowerAnchor() {
  clearTowerPadPicks(towerSeal.anchorPads);
  towerSeal.anchorPads = [];
  // Drop any ray picks that still hang under the doomed mount (doors / leaves).
  const doomedRoot = towerAnchorMount || towerAnchorComplex?.root;
  if (doomedRoot) {
    for (let i = pickList.length - 1; i >= 0; i -= 1) {
      let node = pickList[i];
      while (node) {
        if (node === doomedRoot) {
          pickList.splice(i, 1);
          break;
        }
        node = node.parent;
      }
    }
  }
  if (towerAnchorMount) {
    scene.remove(towerAnchorMount);
    towerAnchorMount = null;
  }
  towerAnchorComplex = null;
  // Same as removing the building anchor: reality tower returns to its own pose.
  resetTowerRealityMount();
  syncTowerVisual();
}

/**
 * Tear down the live seal-created anchor world (building + tower).
 * Same lifecycle as the three-storey building: 锚出 / erase always deletes the world.
 * Tower-only extra: reality/anchor towers were overlapped by green+red pads.
 */
function destroySealLiveWorld() {
  seal.phase = null;
  seal.live = null;
  seal.triggerAt = 0;
  seal.echo = null;
  seal.echoPods = null;
  seal.echoBarriers = null;
  echoItems.seal = null;
  echoItems.key = null;
  echoItems.pot = null;
  echoItems.nuke = null;
  echoItems.lamp = null;
  if (walker?.building?.kind === 'anchor' && reality) {
    walker.building = reality;
  }
  // removeAnchor refuses while phase is set — phase already cleared above.
  if (anchor) removeAnchor();
  removeTowerAnchor();
  showReal = true;
  showAnchor = false;
  applyShownBuildings();
  updatePairs();
  refreshEnterButton();
  refreshStateButtons();
}

function makeTowerAnchor() {
  removeTowerAnchor();
  if (!towerComplex) return null;
  // Rebuild a full tower+well copy with the same textured medieval style.
  const solidLineMat = makeLineMat(0xc4d2e0, false, 2.2);
  const dashLineMat = makeLineMat(0xc4d2e0, true, 1.7);
  const mats = makeTowerSurfaceMaterials();
  towerAnchorComplex = createTowerComplex({
    solidLineMat,
    dashLineMat,
    ...mats,
    markWire,
    markSolid,
  });
  // Seed door states from the sealed snapshot when available, else current reality.
  const snapDoors = seal.live?.snapshot?.towerDoors;
  if (snapDoors?.length) {
    for (const src of snapDoors) {
      const dst = findTowerDoorRecord(towerAnchorComplex.doors, src);
      if (dst) setTowerDoorOpen(dst, !!src.open);
    }
  } else {
    for (const src of towerDoors) {
      const dst = findTowerDoorRecord(towerAnchorComplex.doors, src);
      if (dst) setTowerDoorOpen(dst, !!src.open);
    }
  }
  buildTowerSealPads(towerAnchorComplex, { reality: false });
  refreshAllTowerPadVisuals();
  // Image-only: tag + disable raycast so prep-in overlap never steals reality door clicks.
  for (const door of towerAnchorComplex.doors || []) tagTowerDoorPicks(door, false);
  setAnchorTowerDoorRaycast(false);
  towerAnchorMount = new THREE.Group();
  towerAnchorMount.name = 'tower-anchor-mount';
  towerAnchorMount.add(towerAnchorComplex.root);
  scene.add(towerAnchorMount);
  syncTowerVisual();
  return towerAnchorComplex;
}

buildTowerComplex();

let outdoorRoot = null;
let ropeLadder = null;
let drawbridge = null;
let jailerHut = null;
let pendingGateAuth = null;

function syncOutdoorVisual() {
  if (outdoorRoot) applyVisualVisibility(outdoorRoot, true, realMode);
}

function buildOutdoorEnvironment() {
  if (outdoorRoot) {
    scene.remove(outdoorRoot);
    outdoorRoot = null;
  }
  // markOutdoor: hidden until real-mode sync (wire mode keeps yard invisible).
  const env = createOutdoorEnvironment({ markSolid: markOutdoor });
  outdoorRoot = env.root;
  scene.add(outdoorRoot);
  ropeLadder = createRopeLadder({ markSolid: markOutdoor, markVisual });
  outdoorRoot.add(ropeLadder.group);
  if (ropeLadder.pick) pickList.push(ropeLadder.pick);
  drawbridge = createDrawbridge({ markSolid: markOutdoor, markVisual });
  outdoorRoot.add(drawbridge.group);
  if (drawbridge.pick) pickList.push(drawbridge.pick);
  if (drawbridge.gate) pickList.push(drawbridge.gate);
  // Hut door uses Chinese studded door textures (opaque, both view modes).
  ensurePacks();
  const hutDoorOut = realPacks?.[2]?.doorOut; // chinese
  const hutDoorIn = realPacks?.[2]?.doorIn;
  jailerHut = createJailerHut({
    markSolid, markWire, markVisual, markSurface,
    doorOutMat: hutDoorOut,
    doorInMat: hutDoorIn,
  });
  outdoorRoot.add(jailerHut.group);
  if (jailerHut.door?.pick) pickList.push(jailerHut.door.pick);
  if (jailerHut.door?.leaf) pickList.push(jailerHut.door.leaf);
  syncOutdoorVisual();
}

function tryJailerHutDoor(door = jailerHut?.door) {
  if (!door) return false;
  // Only the outdoor jailer (新狱卒) may toggle this door.
  if (!walker || !isOutdoorDoll(currentDoll)) {
    setStatus('只有新狱卒可以开关这座小屋的门');
    return true;
  }
  setJailerHutDoorOpen(door, !door.open);
  setStatus(door.open ? '小屋门已打开' : '小屋门已关闭');
  return true;
}

buildOutdoorEnvironment();

function isOutdoorExploreActive() {
  return !!outdoorExplore && !!walker && isOutdoorDoll(currentDoll);
}

function setOutdoorExplore(on, { syncView = true } = {}) {
  outdoorExplore = !!on;
  const btn = document.getElementById('outdoorExploreBtn');
  if (btn) {
    btn.classList.toggle('active', outdoorExplore);
    btn.setAttribute('aria-pressed', outdoorExplore ? 'true' : 'false');
  }
  const hint = document.getElementById('outdoorHint');
  if (hint) hint.hidden = !outdoorExplore;
  if (outdoorExplore) {
    currentDoll = 'jailer';
    if (syncView && orbitView !== 'hut') setView('hut');
    setStatus('已进入小屋视角：平视将使用「新狱卒」，出生在狱卒小屋门外');
  } else if (isOutdoorDoll(currentDoll)) {
    currentDoll = 'bolchi';
    if (syncView && orbitView === 'hut') setView('persp');
  }
  refreshCharMenu();
}

function closeGatePad() {
  pendingGateAuth = null;
  const pad = document.getElementById('gatePad');
  if (pad) pad.hidden = true;
  const entry = document.getElementById('gatePadEntry');
  if (entry) entry.value = '';
}

function openGatePad({ title, note, expected, maxLen = 36, onOk }) {
  pendingGateAuth = { expected, onOk };
  const pad = document.getElementById('gatePad');
  const titleEl = document.getElementById('gatePadTitle');
  const noteEl = document.getElementById('gatePadNote');
  const entry = document.getElementById('gatePadEntry');
  if (titleEl) titleEl.textContent = title || '输入大门密钥';
  if (noteEl) noteEl.textContent = note || '请输入数字密钥。';
  if (entry) {
    entry.value = '';
    entry.maxLength = maxLen;
  }
  if (pad) pad.hidden = false;
  entry?.focus?.();
}

function submitGatePad() {
  if (!pendingGateAuth) return;
  const entry = document.getElementById('gatePadEntry');
  const value = entry?.value || '';
  if (!codesMatch(value, pendingGateAuth.expected)) {
    setStatus('密钥不对，请重试');
    const note = document.getElementById('gatePadNote');
    if (note) note.textContent = '密钥不对，请重试。';
    return;
  }
  const { onOk } = pendingGateAuth;
  closeGatePad();
  onOk?.();
}

function requestTowerOuterDoorToggle(door) {
  if (!door || door.isHatch) return;
  if (door.ring !== 'outer') {
    applyTowerDoorOpen(door, !door.open);
    const where = door.ring === 'inner' ? '内圈' : '外圈';
    setStatus(`高塔 ${door.floor} 层${where}门已${door.open ? '打开' : '关闭'}`);
    return;
  }
  if (door.open) {
    applyTowerDoorOpen(door, false);
    setStatus(`高塔 ${door.floor} 层外圈门已关闭`);
    return;
  }
  const code = outerDoorCodeForFloor(door.floor);
  openGatePad({
    title: `高塔 ${door.floor} 层外门 · 4 位密钥`,
    note: '打开外门（里外）需要本层 4 位数字密钥；关闭不需要密码。',
    expected: code,
    maxLen: 4,
    onOk: () => {
      applyTowerDoorOpen(door, true);
      setStatus(`密钥正确，高塔 ${door.floor} 层外圈门已打开`);
    },
  });
}

function teleportJailerToFloor6Platform() {
  if (!walker) return;
  const spot = landingCenterPoint(6);
  walker.pos.set(spot.x, spot.y, spot.z);
  walker.stairLock = true;
  walker.stairMode = null;
  walker._wasOnLanding = true;
  walker.landingFloorAnnounced = 6;
  applyTowerCorridorFacing(true);
  showHeadWarning('已到6层', { kind: 'info', ms: 2200 });
  syncWalkerCamera();
}

function tryOpenTowerWestGateFromBridge() {
  if (!walker) return;
  if (sealBlocksWorldInteraction(false) || inSealAnchorPresence()) {
    setStatus('人偶仍在锚定世界里，不能交互');
    return;
  }
  if (!pointOnDrawbridge(walker.pos.x, walker.pos.z, BODY_R, walker.pos.y)) {
    setStatus('请站在吊桥上，再点击六层高塔大门');
    return;
  }
  // Opening the exterior gate from the bridge immediately lands on the floor-6 platform.
  if (drawbridge?.gate) drawbridge.gate.userData.open = true;
  teleportJailerToFloor6Platform();
  setStatus('六层高塔大门已开，已传到 6 层外门平台。在平台按 O 可输入 36 位密钥走出大门');
}

function tryExitTowerWestGateWithCode() {
  if (!walker) return false;
  const floorNo = towerFloorNoAt(walker.pos.y);
  const hatch = towerHatchOpen();
  const state = towerStairState(walker.pos.x, walker.pos.z, walker.pos.y, hatch);
  if (!(floorNo === 6 && state.onLanding)) {
    setStatus('请站在 6 层外门平台上，再按 O 输入大门密钥');
    return false;
  }
  openGatePad({
    title: '六层高塔大门 · 36 位密钥',
    note: '输入九层外门 4 位密钥拼接而成的 36 位数字，正确后传到吊桥。',
    expected: TOWER_WEST_GATE_CODE,
    maxLen: 36,
    onOk: () => {
      const spot = drawbridgeStandNearGate();
      clearTowerStairLock();
      walker.pos.set(spot.x, spot.y, spot.z);
      walker.yaw = spot.yaw;
      walker.pitch = -0.08;
      if (drawbridge?.gate) drawbridge.gate.userData.open = false;
      syncWalkerCamera();
      setStatus('密钥正确，已传到西侧吊桥');
    },
  });
  return true;
}

let floorOcclusion = true;
let occlusionOn = true;
function applyFloorVisibility() {
  for (const b of buildings) {
    for (let i = 0; i < FLOORS; i += 1) {
      // Keep the floor group itself visible. Hidden floors still occlude,
      // otherwise a moved reality building reveals doors that should stay hidden.
      applyVisualVisibility(b.floorGroups[i], visibleFloors.has(i), realMode);
    }
    for (const slab of b.slabRecords) {
      let show = false;
      if (occlusionOn && floorOcclusion) {
        for (const f of slab.floors) if (visibleFloors.has(f)) show = true;
      }
      slab.mesh.visible = show;
    }
    rebuildWallLines(b);
  }
}

const VIEWS = {
  persp: { pos: [-6, 16, -14], target: [10, 6, 7.5] },
  tower: { pos: [TOWER_CENTER_X + 42, 28, TOWER_CENTER_Z + 28], target: [TOWER_CENTER_X, 0, TOWER_CENTER_Z] },
  hut: jailerHutView(),
};

function viewCameraOf(name) {
  if (name === 'hut') return jailerHutView();
  return VIEWS[name] || VIEWS.persp;
}

function isTowerViewMode() {
  return orbitView === 'tower';
}

function isTowerCastActive() {
  // Orbit tower view, or cast/location eligible to use tower floor brands.
  // Avoid calling heavy helpers during module boot before outdoorExplore settles:
  // building-doll-in-tower is checked only when walker already exists (post-boot).
  if (isTowerViewMode()) return true;
  if (isOutdoorDoll(currentDoll) && outdoorExplore) return true;
  if (isTowerDoll(currentDoll) && !isOutdoorDoll(currentDoll) && !outdoorExplore) return true;
  // 三层六人偶站在高塔内时也可烙塔内地面印记（walker 已提前声明，无 TDZ）。
  if (walker && isBuildingCastDoll(currentDoll) && !inBuildingGameplay() && inTowerYardPlaySpace()) {
    return true;
  }
  return false;
}

function towerFloorY(floorNo) {
  const n = Math.max(1, Math.min(TOWER_FLOORS, floorNo | 0));
  return TOWER_BASE_Y + (n - 1) * TOWER_FLOOR_H;
}

function towerInnerSpawn(floorNo) {
  // Stand inside the Ø3 m inner ring, facing the south outer door.
  const inset = INNER_RING_R * 0.35;
  return {
    x: TOWER_CENTER_X,
    y: towerFloorY(floorNo),
    z: TOWER_CENTER_Z - inset,
    yaw: Math.PI, // lookLocal: yaw π faces -Z (south)
  };
}

/** Default flat-view spawns when entering each scene. */
function hutDefaultSpawn() {
  return jailerHutSpawn();
}

function towerDefaultSpawn() {
  return towerInnerSpawn(1);
}

function buildingDefaultSpawn() {
  // Scene entry default: Bolchi / 2-4.
  return buildingDollSpawn(dollById('bolchi'));
}

/** Spawn beside the sleep pod in this building doll's own room. */
function buildingDollSpawn(look) {
  const room = look?.room || '2-4';
  const def = POD_DEFS.find((item) => item.room === room) || POD_DEFS.find((item) => item.room === '2-4') || POD_DEFS[0];
  const side = room === '2-2' || room === '2-1' ? 0.62 : -0.62;
  return {
    x: def.x + Math.sin(def.yaw) * side,
    y: FLOOR_H,
    z: def.z + Math.cos(def.yaw) * side,
    yaw: def.yaw,
    room: def.room,
  };
}

function syncWalkPlaceToRoom(room) {
  const el = document.getElementById('walkPlace');
  if (el && room) el.value = room;
}

function applyDefaultSpawn(spawn) {
  if (!walker || !spawn) return;
  walker.pos.set(spawn.x, spawn.y, spawn.z);
  walker.yaw = spawn.yaw;
  walker.orbitYaw = spawn.yaw;
  walker.pitch = 0.12;
  walker.pose = 'stand';
  walker.eye = EYE_HEIGHT;
  walker.podIndex = -1;
  walker.wakeUntil = performance.now() + 900;
  clearTowerStairLock();
}

function syncWalkPlaceForScene(viewName) {
  const el = document.getElementById('walkPlace');
  if (!el) return;
  if (viewName === 'persp' || (viewName !== 'hut' && viewName !== 'tower')) {
    if (!isFloor2Explore()) el.value = '2-4';
  }
}

function currentBodyKg() {
  const look = dollById(currentDoll);
  return look.bodyKg ?? BODY_KG;
}

function defaultDollForView(name) {
  if (name === 'hut') return 'jailer';
  if (name === 'tower') return 'tower1';
  return 'bolchi';
}

function dollFitsView(dollId, name) {
  // Require an explicit id — dollById(undefined) falls back to André.
  if (!dollId) return false;
  const known = DOLLS.concat(TOWER_DOLLS, OUTDOOR_DOLLS).some((d) => d.id === dollId);
  if (!known) return false;
  const look = dollById(dollId);
  if (!look) return false;
  if (name === 'hut') return isOutdoorDoll(dollId);
  if (name === 'tower') return look.cast === 'tower';
  return look.cast !== 'tower' && !isOutdoorDoll(dollId);
}

function viewForDoll(look) {
  if (!look) return 'persp';
  if (isOutdoorDoll(look.id)) return 'hut';
  if (look.cast === 'tower') return 'tower';
  return 'persp';
}

function dollSceneReady(look) {
  const next = viewForDoll(look);
  if (next === 'hut') return orbitView === 'hut' && outdoorExplore;
  if (next === 'tower') return orbitView === 'tower' && !outdoorExplore;
  return orbitView !== 'hut' && orbitView !== 'tower' && !outdoorExplore;
}

function setView(name, { doll, quiet = false } = {}) {
  const next = VIEWS[name] ? name : 'persp';
  const wasTower = isTowerViewMode();
  orbitView = next;
  const v = viewCameraOf(next);
  camera.position.set(v.pos[0], v.pos[1], v.pos[2]);
  controls.target.set(v.target[0], v.target[1], v.target[2]);
  controls.update();
  document.querySelectorAll('[data-view]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.view === next);
  });

  // View → doll: 三层建筑 Bolchi / 高塔 1号 / 小屋 新狱卒
  // Only keep an explicit doll override when it belongs to this scene.
  const chosen = dollFitsView(doll, next) ? doll : defaultDollForView(next);

  if (next === 'hut') {
    setOutdoorExplore(true, { syncView: false });
    currentDoll = chosen;
    applyWalkerOutfit();
    refreshCharMenu();
    syncTowerSealPadVisibility();
    if (walker) applyDefaultSpawn(hutDefaultSpawn());
    if (!quiet) setStatus('小屋视角：平视出生在小屋门外，默认「新狱卒」');
    return;
  }

  if (next === 'tower') {
    if (outdoorExplore) setOutdoorExplore(false, { syncView: false });
    currentDoll = chosen;
    applyWalkerOutfit();
    refreshCharMenu();
    syncTowerSealPadVisibility();
    moveSealToTowerFloor1();
    if (walker) applyDefaultSpawn(towerDefaultSpawn());
    if (!quiet) {
      setStatus(chosen === 'tower1'
        ? '高塔视角：平视出生在 1 层内圈，默认「1号」'
        : `高塔视角：已切换到「${dollById(chosen).name}」，平视出生在 1 层内圈`);
    }
    return;
  }

  // 三层建筑：默认 Bolchi（在 2-4）
  if (outdoorExplore) setOutdoorExplore(false, { syncView: false });
  // Scene buttons (no doll override) always land on Bolchi.
  currentDoll = dollFitsView(doll, next) ? doll : 'bolchi';
  applyWalkerOutfit();
  refreshCharMenu();
  syncTowerSealPadVisibility();
  syncWalkPlaceForScene(next);
  if (wasTower && !walker) moveSealToHome();
  if (walker) applyDefaultSpawn(buildingDefaultSpawn());
  if (!quiet && (next === 'persp' || currentDoll === 'bolchi')) {
    setStatus(currentDoll === 'bolchi'
      ? '三层建筑视角：人偶「Bolchi」，平视出生在 2-4'
      : `三层建筑视角：已切换到「${dollById(currentDoll).name}」，平视出生在 2-4`);
  }
}

function setStatus(text) { statusEl.textContent = text; }

function resize() {
  const w = viewport.clientWidth;
  const h = viewport.clientHeight;
  if (w < 2 || h < 2) return;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h, false);
  labelRenderer.setSize(w, h);
  const rw = renderer.domElement.width;
  const rh = renderer.domElement.height;
  for (const mat of lineMaterials) mat.resolution.set(rw, rh);
}
resize();
const resizeObserver = new ResizeObserver(resize);
resizeObserver.observe(viewport);

let overlapOnly = false;
let overlapRoomKeys = null;

function roomLabelShown(building, item) {
  if (!overlapOnly || !anchor) return true;
  if (!overlapRoomKeys) return false;
  return overlapRoomKeys.has(`${building.kind}-${item.floor}-${item.room}`);
}

function updateLabels() {
  for (const b of buildings) {
    for (const item of b.labels) {
      const shown = !realMode && visibleFloors.has(item.floor) && roomLabelShown(b, item);
      item.obj.visible = shown;
      if (!shown) continue;
      item.obj.position.set(item.center.x, item.center.y + item.yLift, item.center.z);
    }
  }
}

function updateCompass() {
  camera.updateMatrixWorld();
  const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
  const up = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
  const northDir = new THREE.Vector3(0, 0, 1);
  const ang = Math.atan2(northDir.dot(right), northDir.dot(up));
  roseEl.style.transform = `rotate(${ang}rad)`;
}

function isShown(obj) {
  let cur = obj;
  while (cur) {
    if (!cur.visible) return false;
    cur = cur.parent;
  }
  return true;
}

const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();

const _rayLocalOrigin = new THREE.Vector3();
const _rayLocalEnd = new THREE.Vector3();
function roomAlongRay(ray) {
  let best = null;
  for (const b of buildings) {
    if (!b.root.visible) continue;
    b.root.updateWorldMatrix(true, false);
    _rayLocalOrigin.copy(ray.origin);
    b.root.worldToLocal(_rayLocalOrigin);
    _rayLocalEnd.copy(ray.origin).add(ray.direction);
    b.root.worldToLocal(_rayLocalEnd);
    const origin = _rayLocalOrigin;
    const dir = _rayLocalEnd.sub(_rayLocalOrigin).normalize();
    for (let floor = 0; floor < FLOORS; floor += 1) {
      if (!visibleFloors.has(floor)) continue;
      const y0 = floor * FLOOR_H;
      const y1 = y0 + FLOOR_H;
      for (const room of ROOMS) {
        const hit = rayBox(
          origin, dir,
          Math.min(mx(room.x0), mx(room.x1)),
          Math.max(mx(room.x0), mx(room.x1)),
          y0, y1, room.z0, room.z1,
        );
        if (!hit) continue;
        if (!best || hit.enter < best.enter - 1e-4 || (Math.abs(hit.enter - best.enter) <= 1e-4 && hit.exit > best.exit)) {
          best = { building: b, floor, room: room.room, enter: hit.enter, exit: hit.exit };
        }
      }
    }
  }
  return best;
}

function rayBox(origin, dir, x0, x1, y0, y1, z0, z1) {
  let tmin = 0;
  let tmax = Infinity;
  const bounds = [[origin.x, dir.x, x0, x1], [origin.y, dir.y, y0, y1], [origin.z, dir.z, z0, z1]];
  for (const [o, d, min, max] of bounds) {
    if (Math.abs(d) < 1e-8) {
      if (o < min || o > max) return null;
    } else {
      let t1 = (min - o) / d;
      let t2 = (max - o) / d;
      if (t1 > t2) { const s = t1; t1 = t2; t2 = s; }
      tmin = Math.max(tmin, t1);
      tmax = Math.min(tmax, t2);
      if (tmin > tmax) return null;
    }
  }
  if (tmax < 0) return null;
  return { enter: Math.max(tmin, 0), exit: tmax };
}

const _markerPoint = new THREE.Vector3();
function markerUnderCursor(event) {
  if (markMode === 'off') return null;
  const rect = renderer.domElement.getBoundingClientRect();
  let best = null;
  for (const group of markers.values()) {
    if (!isShown(group)) continue;
    group.updateWorldMatrix(true, false);
    _markerPoint.set(0, 1.05, 0);
    group.localToWorld(_markerPoint);
    _markerPoint.project(camera);
    if (_markerPoint.z < -1 || _markerPoint.z > 1) continue;
    const sx = (_markerPoint.x * 0.5 + 0.5) * rect.width + rect.left;
    const sy = (-_markerPoint.y * 0.5 + 0.5) * rect.height + rect.top;
    const dist = Math.hypot(event.clientX - sx, event.clientY - sy);
    if (dist <= 18 && (!best || dist < best.dist)) {
      best = { dist, object: group.children[group.children.length - 1] };
    }
  }
  return best;
}

/** Tag tower door pick/leaf meshes with which world they belong to. */
function tagTowerDoorPicks(door, reality) {
  if (!door) return;
  const mark = (obj) => {
    if (!obj) return;
    if (obj.isGroup) {
      obj.children.forEach(mark);
      return;
    }
    obj.userData.type = 'tower-door';
    obj.userData.door = door;
    obj.userData.reality = !!reality;
  };
  mark(door.pick);
  mark(door.leaf);
}

function applyDoorMeshRaycast(door, enabled) {
  if (!door) return;
  const apply = (obj) => {
    if (!obj) return;
    if (obj.isGroup) {
      obj.children.forEach(apply);
      return;
    }
    // Only pick volumes + leaf — never walk the whole pivot (stamps keep raycast = noop).
    if (obj.isMesh || obj.isLine || obj.isLine2 || obj.isLineSegments2) {
      obj.raycast = enabled ? THREE.Mesh.prototype.raycast : () => {};
    }
  };
  apply(door.pick);
  apply(door.leaf);
}

/** Anchor-tower doors are image-only: never participate in ray picks. */
function setAnchorTowerDoorRaycast(enabled) {
  if (!towerAnchorComplex?.doors?.length) return;
  for (const door of towerAnchorComplex.doors) applyDoorMeshRaycast(door, enabled);
}

/**
 * While the doll stands in the reality inner disk during prep-in, outer-door
 * pick meshes must not receive rays — pad align often parks an outer image
 * just behind the inner leaf, and any leak becomes the outer password pad.
 */
function setRealityOuterDoorRaycast(enabled) {
  for (const door of towerDoors) {
    if (!door || door.isHatch || door.ring !== 'outer') continue;
    applyDoorMeshRaycast(door, enabled);
  }
}

function standingInRealityInnerDisk() {
  if (!walker) return false;
  const r = realityTowerLocalRadius(walker.pos.x, walker.pos.y, walker.pos.z);
  return r <= (INNER_RING_R + OUTER_RING_R) * 0.5;
}

const _towerDoorLocal = new THREE.Vector3();
const _towerDoorInv = new THREE.Matrix4();

/** Doll plan-radius in the reality tower mount's local space (pad align–safe). */
function realityTowerLocalRadius(x, y, z) {
  if (!towerRealityMount) return radiusOf(x, z);
  towerRealityMount.updateWorldMatrix(true, false);
  _towerDoorInv.copy(towerRealityMount.matrixWorld).invert();
  _towerDoorLocal.set(x, y, z).applyMatrix4(_towerDoorInv);
  return Math.hypot(_towerDoorLocal.x - TOWER_CENTER_X, _towerDoorLocal.z - TOWER_CENTER_Z);
}

/** True when a pick mesh belongs to the seal/copy anchor image (building or tower). */
function objectInAnchorWorld(obj) {
  if (!obj) return false;
  const ud = obj.userData || {};
  // Explicit tower-door world tag (set when the complex is built).
  if (ud.type === 'tower-door' && ud.reality === false) return true;
  if (ud.type === 'tower-door' && ud.reality === true) return false;
  let node = obj;
  while (node) {
    if (anchor?.root && node === anchor.root) return true;
    if (towerAnchorMount && node === towerAnchorMount) return true;
    if (towerRealityMount && node === towerRealityMount) return false;
    node = node.parent;
  }
  if (ud.door?.building?.kind === 'anchor') return true;
  if (ud.building?.kind === 'anchor') return true;
  if (ud.type === 'tower-door' && isAnchorTowerDoor(ud.door)) return true;
  if (ud.type === 'tower-seal' && ud.reality === false) return true;
  return false;
}

/**
 * prep-in: still in reality with both worlds visible — never let overlapping
 * anchor-image meshes steal the click from the reality door underneath.
 */
function preferRealityPicks() {
  return !!seal.phase && !inSealAnchorPresence();
}

/**
 * Stacked tower-door hits during pad-aligned prep-in.
 * Standing in the reality inner disk: if any reality inner door is on the ray,
 * always prefer it over a farther outer (the overlapping image is often an
 * anchor outer leaf parked just behind the inner door — click-through must not
 * open the outer-door password pad).
 */
function preferTowerDoorAmongHits(hits) {
  const doorHits = hits.filter((h) => {
    if (h.object?.userData?.type !== 'tower-door') return false;
    if (preferRealityPicks()) {
      if (h.object.userData.reality === false) return false;
      if (objectInAnchorWorld(h.object)) return false;
    }
    return true;
  });
  if (!doorHits.length) return null;
  doorHits.sort((a, b) => a.distance - b.distance);
  const nearest = doorHits[0];
  if (!walker) return nearest;
  const r = realityTowerLocalRadius(walker.pos.x, walker.pos.y, walker.pos.z);
  const inInnerDisk = r <= (INNER_RING_R + OUTER_RING_R) * 0.5;
  if (inInnerDisk || preferRealityPicks()) {
    const innerHit = doorHits.find((h) => {
      const d = h.object.userData.door;
      return d && !d.isHatch && d.ring === 'inner';
    });
    // Prefer the nearest inner hit when one exists on this ray.
    if (innerHit) return innerHit;
  }
  if (doorHits.length === 1) return nearest;
  // Near-ties only: break with doll ring in reality-mount local space.
  const near = doorHits.filter((h) => h.distance <= nearest.distance + 0.1);
  if (near.length < 2) return nearest;
  const wantRing = inInnerDisk ? 'inner' : 'outer';
  return near.find((h) => h.object.userData.door?.ring === wantRing) || nearest;
}

const _innerDoorRayO = new THREE.Vector3();
const _innerDoorRayD = new THREE.Vector3();
const _innerDoorRayEnd = new THREE.Vector3();

/**
 * Analytic hit against closed reality inner doors (mount-local). Used when the
 * feed-hole gap lets the mesh ray miss the inner leaf and fall through onto an
 * outer door (or its remapped password pad) parked just behind in prep-in.
 */
function realityInnerDoorAlongRay(ray, maxDist) {
  if (!ray || !towerDoors?.length) return null;
  if (towerRealityMount) {
    towerRealityMount.updateWorldMatrix(true, false);
    _towerDoorInv.copy(towerRealityMount.matrixWorld).invert();
    _innerDoorRayO.copy(ray.origin).applyMatrix4(_towerDoorInv);
    _innerDoorRayEnd.copy(ray.origin).add(ray.direction).applyMatrix4(_towerDoorInv);
  } else {
    _innerDoorRayO.copy(ray.origin);
    _innerDoorRayEnd.copy(ray.origin).add(ray.direction);
  }
  _innerDoorRayD.copy(_innerDoorRayEnd).sub(_innerDoorRayO);
  const len = _innerDoorRayD.length();
  if (len < 1e-6) return null;
  _innerDoorRayD.multiplyScalar(1 / len);

  let best = null;
  let bestT = Infinity;
  for (const door of towerDoors) {
    if (!door || door.isHatch || door.ring !== 'inner' || door.open) continue;
    const radius = door.radius || INNER_RING_R;
    const mid = door.doorCenter;
    const nx = -Math.cos(mid);
    const nz = -Math.sin(mid);
    const px = TOWER_CENTER_X + Math.cos(mid) * radius;
    const pz = TOWER_CENTER_Z + Math.sin(mid) * radius;
    const denom = _innerDoorRayD.x * nx + _innerDoorRayD.z * nz;
    if (Math.abs(denom) < 1e-6) continue;
    const t = ((px - _innerDoorRayO.x) * nx + (pz - _innerDoorRayO.z) * nz) / denom;
    if (t < 0.02 || t > maxDist || t >= bestT) continue;
    const hy = _innerDoorRayO.y + _innerDoorRayD.y * t;
    if (hy < (door.y0 ?? 0) - 0.08 || hy > (door.y1 ?? 0) + 0.08) continue;
    const hx = _innerDoorRayO.x + _innerDoorRayD.x * t;
    const hz = _innerDoorRayO.z + _innerDoorRayD.z * t;
    let da = Math.atan2(hz - TOWER_CENTER_Z, hx - TOWER_CENTER_X) - mid;
    while (da > Math.PI) da -= Math.PI * 2;
    while (da < -Math.PI) da += Math.PI * 2;
    if (Math.abs(da) > (door.halfAngle || 0.2) + 0.08) continue;
    bestT = t;
    best = door;
  }
  if (!best) return null;
  const pickObj = best.pick?.isGroup
    ? (best.pick.children.find((c) => c.userData?.feedClickCatcher) || best.pick.children[0])
    : (best.pick || best.leaf);
  if (!pickObj) return null;
  return { object: pickObj, distance: bestT, door: best };
}

function pickPointer(event) {
  const markerHit = markerUnderCursor(event);
  if (markerHit) {
    return { chosen: { object: markerHit.object, distance: 0, point: _markerPoint }, roomHit: null };
  }
  const rect = renderer.domElement.getBoundingClientRect();
  ndc.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  ndc.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(ndc, camera);
  // Prep-in overlap: re-assert tags / raycast gates every pick (do not trust stale flags).
  const blockOuter = !!(preferRealityPicks() && standingInRealityInnerDisk());
  if (preferRealityPicks()) {
    for (const door of towerDoors) tagTowerDoorPicks(door, true);
    if (towerAnchorComplex?.doors?.length) {
      for (const door of towerAnchorComplex.doors) tagTowerDoorPicks(door, false);
      setAnchorTowerDoorRaycast(false);
    }
  }
  if (blockOuter) setRealityOuterDoorRaycast(false);
  let hits;
  try {
    hits = raycaster.intersectObjects(pickList, false).filter((h) => {
      if (!isShown(h.object)) return false;
      if (markMode === 'off' && h.object.userData.type === 'marker') return false;
      return true;
    });
  } finally {
    if (blockOuter) setRealityOuterDoorRaycast(true);
  }
  // Overlapping reality + image: always drop anchor picks in prep-in (never fall back to them).
  if (preferRealityPicks()) {
    hits = hits.filter((h) => {
      if (objectInAnchorWorld(h.object)) return false;
      if (h.object?.userData?.type !== 'tower-door') return true;
      // Prefer explicit reality tag; also accept untagged meshes under the reality mount.
      if (h.object.userData.reality === false) return false;
      if (h.object.userData.reality === true) return true;
      return !objectInAnchorWorld(h.object);
    });
  }
  // Standing in the inner disk: never keep an outer-door hit (password pad steal).
  if (blockOuter) {
    hits = hits.filter((h) => {
      const d = h.object?.userData?.door;
      if (h.object?.userData?.type !== 'tower-door' || !d) return true;
      return d.isHatch || d.ring !== 'outer';
    });
  }
  const roomHit = roomAlongRay(raycaster.ray);
  const floorHit = floorAlongRay(raycaster.ray);
  let chosen = null;
  if (roomHit) {
    chosen = hits.find((h) => h.distance <= roomHit.exit + 0.15) || null;
  } else if (hits.length) {
    chosen = hits[0];
  }
  // Tower door disambiguation after pad-aligned overlap.
  const towerPick = preferTowerDoorAmongHits(hits);
  if (towerPick && (!chosen || chosen.object.userData.type === 'tower-door')) {
    chosen = towerPick;
  }
  // Feed-hole / image click-through: standing in the inner disk aiming at an inner
  // door must not fall through onto an outer door password pad behind the leaf.
  if (walker && preferRealityPicks()) {
    const localR = realityTowerLocalRadius(walker.pos.x, walker.pos.y, walker.pos.z);
    if (localR <= (INNER_RING_R + OUTER_RING_R) * 0.5) {
      const chosenDoor = chosen?.object?.userData?.type === 'tower-door'
        ? chosen.object.userData.door
        : null;
      const stoleByOuter = chosenDoor && !chosenDoor.isHatch && chosenDoor.ring === 'outer';
      const maxDist = stoleByOuter ? chosen.distance + 0.02 : 6;
      const innerAlong = realityInnerDoorAlongRay(raycaster.ray, maxDist);
      if (innerAlong && (stoleByOuter || !chosen || chosen.object.userData.type === 'tower-door')) {
        if (!chosenDoor || chosenDoor.ring !== 'inner' || (stoleByOuter && innerAlong.distance <= chosen.distance + 0.02)) {
          chosen = {
            object: innerAlong.object,
            distance: innerAlong.distance,
            point: raycaster.ray.at(innerAlong.distance, new THREE.Vector3()),
          };
        }
      }
    }
  }
  // Held barrier sits on the camera; prefer it over distant room clutter.
  const heldBarrierHit = hits.find((h) => h.object.userData.type === 'held-barrier' && h.distance <= 0.8);
  if (heldBarrierHit) chosen = heldBarrierHit;
  // Near-click film recover: only steal the click when the player is actually near the film surface.
  // Otherwise a large nuke wrap would block door clicks inside 1-6.
  let filmChosen = false;
  if (!heldBarrierHit && walker) {
    const filmHit = hits.find((h) => h.object.userData.type === 'barrier-film');
    if (filmHit) {
      const barrier = filmHit.object.userData.barrier;
      if (barrier?.film && barrier.form === 'film' && walker.building?.root) {
        const center = new THREE.Vector3();
        barrier.film.getWorldPosition(center);
        const hand = new THREE.Vector3(
          walker.pos.x,
          walker.pos.y + 0.9,
          walker.pos.z,
        ).applyMatrix4(walker.building.root.matrixWorld);
        const dist = hand.distanceTo(center);
        const nearSurface = Math.abs(dist - barrier.radius) <= 0.55
          || (dist <= barrier.radius + 0.95 && dist >= Math.max(0.05, barrier.radius - 0.95));
        if (nearSurface && (!chosen || filmHit.distance <= (chosen.distance || 0) + 0.2)) {
          chosen = filmHit;
          filmChosen = true;
        }
      }
    }
  }
  // Terminals are fixtures, not room clutter. Prefer a nearby terminal even if the
  // room ray exits a little early after a teleport or when standing by the wall.
  const termHit = hits.find((h) => h.object.userData.type === 'terminal' && h.distance <= 3.4);
  if (!heldBarrierHit && !filmChosen && termHit && (!chosen || chosen.object.userData.type !== 'terminal')) {
    if (!chosen || termHit.distance <= (chosen.distance || 0) + 0.55) chosen = termHit;
  }
  // Shift-inspect anchor only outside seal prep-in (image must not steal opens).
  if (event.shiftKey && anchor && !preferRealityPicks()) {
    const anchorHit = hits.find((h) => (h.object.userData.door?.building ?? h.object.userData.building)?.kind === 'anchor');
    if (anchorHit && (!chosen || anchorHit.distance <= chosen.distance + 0.3)) chosen = anchorHit;
  }
  if (chosen && chosen.object.userData.type === 'door') {
    const hatchHit = hits.find((h) => h.object.userData.type === 'hatch' && h.object.userData.door === chosen.object.userData.door);
    if (hatchHit && hatchHit.distance <= chosen.distance + 0.12) chosen = hatchHit;
  }
  if (chosen && chosen.object.userData.type === 'door' && chosen.object.userData.door.special) {
    const door = chosen.object.userData.door;
    const arrowHit = hits.find((h) => h.object.userData.type === 'arrow' && h.object.userData.door === door);
    const wheelHit = hits.find((h) => h.object.userData.type === 'wheel' && h.object.userData.door === door);
    if (arrowHit && Math.abs(arrowHit.distance - chosen.distance) < 0.55) chosen = arrowHit;
    else if (wheelHit && Math.abs(wheelHit.distance - chosen.distance) < 0.55) chosen = wheelHit;
  }
  return { chosen, roomHit, floorHit };
}

function activatePick(result) {
  const { chosen, roomHit, floorHit } = result;
  if (walker && !canAct(vitalsOf())) {
    const type = chosen?.object?.userData?.type;
    if (type !== 'pod-lid' && type !== 'pod' && type !== 'pod-bed') {
      setStatus('濒死状态无法行动，请进入自己房间的休眠仓修复 8 小时');
      return;
    }
  }
  // 锚入期 / 锚出准备期：身在锚定世界，一切世界交互关闭（即使看得到现实影像）。
  // Seal phase HUD buttons are separate and still work.
  if (inSealAnchorPresence() && chosen) {
    setStatus('人偶仍在锚定世界里：重演体是刚体且不可交互（锚出准备期亦然）');
    return;
  }
  if (tryAimBarrierThrow(chosen, floorHit)) return;
  if (chosen) {
    const { type } = chosen.object.userData;
    if (type === 'held') {
      const heldId = chosen.object.userData.id;
      const slot = findPackSlot(heldId);
      if (slot >= 0) removeFromBackpack(slot, { keepCarried: true });
      dropHeldItem(heldId);
      syncBackpackUi();
      return;
    }
    if (type === 'held-barrier') {
      setStatus('屏障小球在背包里。打开背包选中后点「使用屏障」');
      setPackOpen(true);
      return;
    }
    if (type === 'meteor') {
      if (meteor.silenced) {
        setStatus('陨石已安静，不再散发辐射');
        return;
      }
      openMeteorPhrasePanel();
      return;
    }
    if (type === 'seal') {
      takeSeal();
      return;
    }
    if (type === 'key') {
      if (doorState.keyGone) {
        setStatus('这把钥匙已经用掉，彻底消失了');
        return;
      }
      if (keyItem.carried || findPackSlot('key') >= 0) {
        setStatus('钥匙已在背包里');
        setPackOpen(true);
        return;
      }
      if (!canPack('key')) {
        setStatus(packCount() >= BACKPACK_SLOTS
          ? '背包已满（最多 6 格）'
          : overweightMessage());
        return;
      }
      if (!addToBackpack({ type: 'key' })) return;
      keyItem.parked = walker ? walkerCellLabel() : '1-5';
      if (keyItem.mesh) keyItem.mesh.visible = false;
      setStatus('钥匙已放入背包（0.2 千克）');
      setPackOpen(true);
      return;
    }
    if (type === 'pot') {
      if (potItem.carried || findPackSlot('pot') >= 0) {
        setStatus('透析壶已在背包里');
        setPackOpen(true);
        return;
      }
      if (!canPack('pot')) {
        setStatus(packCount() >= BACKPACK_SLOTS
          ? '背包已满（最多 6 格）'
          : overweightMessage());
        return;
      }
      if (!addToBackpack({ type: 'pot' })) return;
      potItem.parked = walker ? walkerCellLabel() : '2-5';
      if (potItem.mesh) potItem.mesh.visible = false;
      setStatus('透析壶已放入背包（1 千克）');
      setPackOpen(true);
      return;
    }
    if (type === 'lamp') {
      if (lampItem.carried || findPackSlot('lamp') >= 0) {
        setStatus('小夜灯已在背包里');
        setPackOpen(true);
        return;
      }
      if (!canPack('lamp')) {
        setStatus(packCount() >= BACKPACK_SLOTS
          ? '背包已满（最多 6 格）'
          : overweightMessage());
        return;
      }
      if (!addToBackpack({ type: 'lamp' })) return;
      lampItem.parked = walker ? walkerCellLabel() : '2-2';
      if (lampItem.mesh) lampItem.mesh.visible = false;
      syncLampLight();
      setStatus('蓝色小夜灯已放入背包（1 千克）。提在手上时会发出蓝光');
      setPackOpen(true);
      return;
    }
    if (type === 'corridor-bulb') {
      toggleCorridorLight();
      return;
    }
    if (type === 'pod-lid' || type === 'pod') {
      const index = chosen.object.userData.index;
      const pod = podRecords[index] || chosen.object.userData.pod;
      if (!pod) return;
      if (playerImmobile() && walker?.podIndex !== index && !canAct(vitalsOf())) {
        const own = POD_DEFS.findIndex((def) => def.room === dollById(currentDoll).room);
        if (index !== own) {
          setStatus('濒死状态只能操作自己房间的休眠仓');
          return;
        }
      }
      const open = !pod.userData.open;
      setPodOpen(pod, open);
      recordSeal({ type: 'pod', i: index, open });
      if (!open && walker?.podIndex === index) {
        setStatus('休眠仓盖已关闭，隔绝辐射');
      } else {
        setStatus(open ? '休眠仓已打开' : '休眠仓已关闭');
      }
      return;
    }
    if (type === 'pod-bed') {
      const index = chosen.object.userData.index;
      enterSleepPod(index);
      return;
    }
    if (type === 'terminal') {
      const term = terminalRecords.find((item) => item.pick === chosen.object) || null;
      const onAnchor = term?.building?.kind === 'anchor'
        || chosen.object.userData.building?.kind === 'anchor'
        || walker?.building?.kind === 'anchor';
      if (onAnchor) {
        setStatus('锚定世界的终端只能看见，不能操作。锚定世界里的物体状态不可改变');
        return;
      }
      openTerminalPad(term);
      return;
    }
    if (type === 'hatch') {
      tryPlayerHatch(chosen.object.userData.door);
      return;
    }
    if (type === 'shell') {
      takeShell();
      return;
    }
    if (type === 'nuke') {
      if (nuke.carried) {
        dropHeldItem('nuke');
        return;
      }
      takeNuke();
      return;
    }
    if (type === 'arrow' || type === 'wheel') {
      const door = chosen.object.userData.door;
      const sealTarget = door === alignDoor(door.building);
      if ((type === 'wheel' || door.arrowFixed) && sealTarget && door.building?.kind === 'real') {
        openSealChoices();
        return;
      }
      if (door.arrowFixed) {
        setStatus(`${door.id} 箭头固定向上，点击圆盘烙印`);
        return;
      }
      if (walker && (walker.building?.kind === 'anchor' || door.building?.kind === 'anchor')) {
        setStatus('在锚定建筑里不能改变门和箭头');
        return;
      }
      if (isFloor2Explore() && door.special) {
        setStatus('二层探索模式对齐 2-5 箭头，不再使用 1-2 箭头');
        return;
      }
      setArrowEast(door, !door.arrowEast);
      setStatus(`${buildingName(door.building)}箭头已${door.arrowEast ? '朝东（开）' : '向上（锁）'}`);
      return;
    }
    if (type === 'tower-seal') {
      if (!isTowerCastActive()) {
        setStatus('请先进入高塔（或高塔视角）再烙地面印记；新狱卒也可在塔内使用印章');
        return;
      }
      if (!chosen.object.userData.reality) {
        setStatus('锚定世界不显示地上印记，也无法烙印');
        return;
      }
      const pad = findTowerPad(chosen.object.userData.padId);
      if (!pad) return;
      towerSeal.focus = pad;
      // Default facing: edge slot faces that wall; center keeps last choice / north.
      const defaultDir = TOWER_SEAL_DIRS.includes(pad.slot) ? pad.slot : (towerSeal.brandDir || 'north');
      setTowerSealBrandDir(defaultDir);
      if (!seal.carried) {
        setSealNotice('请先把印章放入背包，再烙印地面印记', true);
        return;
      }
      openSealChoices({ towerPad: true });
      setSealNotice(`已选中 ${pad.floor} 层${({
        center: '中心', north: '北侧', east: '东侧', south: '南侧', west: '西侧',
      })[pad.slot]}白点。先选朝向，再点绿锚定 / 红回归（可反复烙）`, false);
      return;
    }
    if (type === 'tower-west-gate') {
      tryOpenTowerWestGateFromBridge();
      return;
    }
    if (type === 'rope-ladder') {
      setStatus('绳梯：靠近后按 P 抓住，再用 W/↑、S/↓ 上下，到顶/底再按 P 离开');
      return;
    }
    if (type === 'jailer-hut-door') {
      tryJailerHutDoor(chosen.object.userData.door);
      return;
    }
    if (type === 'building-gate') {
      trySideGate(chosen.object.userData.gate || chosen.object.userData.door);
      return;
    }
    if (type === 'tower-door') {
      let door = chosen.object.userData.door;
      if (!door) return;
      // Image door: never drive it, and never remap onto the reality outer twin
      // (that was popping the outer-door password pad while aiming at the inner leaf).
      if (
        chosen.object.userData.reality === false
        || objectInAnchorWorld(chosen.object)
        || isAnchorTowerDoor(door)
      ) {
        setStatus('锚定高塔是影像，不能改变门');
        return;
      }
      // Last resort: doll is inside the inner disk but the hit resolved to an outer
      // door (pad-aligned outer image behind the inner leaf). Force the same-floor inner.
      if (
        door.ring === 'outer'
        && !door.isHatch
        && preferRealityPicks()
        && standingInRealityInnerDisk()
      ) {
        const inner = towerDoors.find((d) => (
          d.floor === door.floor && d.ring === 'inner' && !d.isHatch
        ));
        if (!inner) {
          setStatus('站在内圈时应点内门；外门请到外圈或平台再操作');
          return;
        }
        door = inner;
      }
      if (door.isHatch) {
        toggleTowerRoofHatch(door);
      } else {
        requestTowerOuterDoorToggle(door);
      }
      return;
    }
    if (type === 'door') {
      if (objectInAnchorWorld(chosen.object) || chosen.object.userData.door?.building?.kind === 'anchor') {
        setStatus('锚定世界是影像，不能改变门');
        return;
      }
      tryPlayerDoor(chosen.object.userData.door);
      return;
    }
    if (type === 'barrier') {
      takeBarrier(chosen.object.userData.barrier);
      return;
    }
    if (type === 'barrier-film') {
      const barrier = chosen.object.userData.barrier;
      // Film is also a portable object: prefer packing it; otherwise recover to the floor.
      if (barrier && canPack('barrier') && findPackSlot('barrier', barrier) < 0) {
        takeBarrier(barrier, chosen.point || null);
      } else {
        recoverBarrier(barrier, chosen.point || null);
      }
      return;
    }
    if (type === 'marker') {
      removeMarker(chosen.object.userData.building, chosen.object.userData.floor, chosen.object.userData.room);
      return;
    }
  }
  if (!roomHit || markMode === 'off') return;
  const who = buildingName(roomHit.building);
  if (markMode === 'erase') {
    const removed = removeMarker(roomHit.building, roomHit.floor, roomHit.room);
    if (!removed) setStatus(`${who} ${roomHit.floor + 1}-${roomHit.room} 没有标记`);
    return;
  }
  setMarker(roomHit.building, roomHit.floor, roomHit.room, markColor);
}

let pointerDown = null;
let observer = false;
let savedCamera = null;
const joy = { x: 0, y: 0 };
const moveKeys = new Set();

function lookLocal(yaw, pitch) {
  const cp = Math.cos(pitch);
  return new THREE.Vector3(-Math.sin(yaw) * cp, Math.sin(pitch), Math.cos(yaw) * cp);
}

function canvasTex(draw) {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  draw(canvas.getContext('2d'));
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  return tex;
}

function flatTex(color) {
  return canvasTex((ctx) => {
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, 64, 64);
  });
}

function stripeUniformTex() {
  return canvasTex((ctx) => {
    const w = 64;
    const h = 64;
    const stripe = 8;
    for (let x = 0; x < w; x += stripe) {
      ctx.fillStyle = (x / stripe) % 2 === 0 ? '#111111' : '#f4f4f4';
      ctx.fillRect(x, 0, stripe, h);
    }
  });
}

function armNamePlate(name) {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 256;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.055, 0.26),
    new THREE.MeshBasicMaterial({ map: texture, side: THREE.DoubleSide }),
  );
  mesh.raycast = () => {};
  mesh.userData.canvas = canvas;
  mesh.userData.texture = texture;
  paintArmName(mesh, name);
  return mesh;
}

function paintArmName(mesh, name) {
  if (!mesh?.userData?.canvas) return;
  const ctx = mesh.userData.canvas.getContext('2d');
  ctx.clearRect(0, 0, 64, 256);
  ctx.fillStyle = '#141414';
  ctx.fillRect(4, 8, 56, 240);
  ctx.fillStyle = '#f7f4ee';
  ctx.save();
  ctx.translate(32, 128);
  ctx.rotate(-Math.PI / 2);
  ctx.font = '700 42px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(name, 0, 0);
  ctx.restore();
  mesh.userData.texture.needsUpdate = true;
}

function paintBackFloorTag(mesh, text) {
  if (!mesh?.userData?.canvas) return;
  const canvas = mesh.userData.canvas;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = 'rgba(12, 14, 18, 0.9)';
  ctx.fillRect(8, 24, canvas.width - 16, canvas.height - 48);
  ctx.fillStyle = '#f4f7fb';
  ctx.font = '700 56px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text || '', canvas.width / 2, canvas.height / 2);
  mesh.userData.texture.needsUpdate = true;
  mesh.visible = !!text;
}

function makeWalkerFigure(look = dollById(currentDoll)) {
  const skinMat = new THREE.MeshLambertMaterial({ color: 0xe0b48a });
  const hairMat = new THREE.MeshLambertMaterial({
    color: look.hair,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const striped = !!look.striped;
  const stripeMap = striped ? stripeUniformTex() : null;
  const shirtMat = new THREE.MeshLambertMaterial(
    striped ? { map: stripeMap } : { color: look.shirt },
  );
  const shirtBackMat = new THREE.MeshLambertMaterial(
    striped ? { map: stripeMap } : { color: look.coat },
  );
  const pantsMat = new THREE.MeshLambertMaterial(
    striped ? { map: stripeMap } : { color: look.pants },
  );
  const faceMap = canvasTex((ctx) => {
    ctx.fillStyle = '#e0b48a';
    ctx.fillRect(0, 0, 64, 64);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(8, 22, 16, 14);
    ctx.fillRect(40, 22, 16, 14);
    ctx.fillStyle = '#24160e';
    ctx.fillRect(13, 26, 7, 8);
    ctx.fillRect(45, 26, 7, 8);
    ctx.fillStyle = '#a85a4a';
    ctx.fillRect(22, 44, 20, 6);
  });
  const faceMat = new THREE.MeshLambertMaterial({ map: faceMap });
  const group = new THREE.Group();
  const addBox = (w, h, d, x, y, z, material) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    mesh.position.set(x, y, z);
    mesh.raycast = () => {};
    group.add(mesh);
    return mesh;
  };
  const pivot = (x, y, z) => {
    const node = new THREE.Group();
    node.position.set(x, y, z);
    group.add(node);
    return node;
  };
  const legL = pivot(-0.075, 0.38, 0);
  const legR = pivot(0.075, 0.38, 0);
  const armL = pivot(-0.165, 0.76, 0);
  const armR = pivot(0.165, 0.76, 0);
  const hang = (node, material) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.38, 0.13), material);
    mesh.position.y = -0.19;
    mesh.raycast = () => {};
    node.add(mesh);
  };
  hang(legL, pantsMat);
  hang(legR, pantsMat);
  hang(armL, shirtMat);
  hang(armR, shirtMat);
  addBox(0.20, 0.38, 0.10, 0, 0.57, 0, shirtMat);
  addBox(0.20, 0.38, 0.012, 0, 0.57, 0.056, shirtMat);
  addBox(0.20, 0.38, 0.012, 0, 0.57, -0.056, shirtBackMat);
  // Skull stays a little smaller so hair can sit outside it without z-fighting.
  const skull = skullPart();
  addBox(skull.hx * 2, skull.hy * 2, skull.hz * 2, skull.x, skull.y, skull.z, skinMat);
  let nape = null;
  const longLocks = [];
  for (const part of hairParts()) {
    const mesh = addBox(part.hx * 2, part.hy * 2, part.hz * 2, part.x, part.y, part.z, hairMat);
    mesh.userData.hair = part.style;
    if (part.style === 'short') nape = mesh;
    else if (part.style === 'long') longLocks.push(mesh);
  }
  for (const lock of longLocks) lock.visible = !!look.hairLong;
  if (nape) nape.visible = !look.hairLong;
  // Police cap for the outdoor jailer (grey uniform).
  const capMat = new THREE.MeshLambertMaterial({ color: 0x3a3f48 });
  const brimMat = new THREE.MeshLambertMaterial({ color: 0x2a2e36 });
  const badgeMat = new THREE.MeshLambertMaterial({ color: 0xc9a227 });
  const capCrown = addBox(0.23, 0.09, 0.23, 0, 1.03, 0.01, capMat);
  const capBrim = addBox(0.17, 0.028, 0.13, 0, 0.985, 0.145, brimMat);
  const capBand = addBox(0.235, 0.03, 0.235, 0, 0.99, 0.01, brimMat);
  const capBadge = addBox(0.045, 0.04, 0.02, 0, 1.01, 0.125, badgeMat);
  const capParts = [capCrown, capBrim, capBand, capBadge];
  const showCap = look.hat === 'police';
  for (const part of capParts) part.visible = showCap;
  if (showCap && nape) nape.visible = false;
  // Model +X is the left arm. Tower inmates wear their number on the left-arm rear.
  const armName = armNamePlate(look.name);
  armName.position.set(0, -0.2, -0.075);
  armName.rotation.y = Math.PI;
  (look.cast === 'tower' ? armL : armR).add(armName);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 0.18), faceMat);
  face.position.set(0, 0.88, 0.11);
  face.raycast = () => {};
  group.add(face);
  const tagCanvas = document.createElement('canvas');
  tagCanvas.width = 256;
  tagCanvas.height = 128;
  const tagTexture = new THREE.CanvasTexture(tagCanvas);
  tagTexture.colorSpace = THREE.SRGBColorSpace;
  const tagMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.22, 0.12),
    new THREE.MeshBasicMaterial({ map: tagTexture, transparent: true }),
  );
  tagMesh.position.set(0, 0.58, look.hairLong ? -0.21 : -0.09);
  tagMesh.rotation.y = Math.PI;
  tagMesh.userData.role = 'tag';
  tagMesh.raycast = () => {};
  group.add(tagMesh);
  // Permanent back plate for tower floor id (e.g. "1层").
  const backCanvas = document.createElement('canvas');
  backCanvas.width = 256;
  backCanvas.height = 128;
  const backTexture = new THREE.CanvasTexture(backCanvas);
  backTexture.colorSpace = THREE.SRGBColorSpace;
  const backFloorMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.2, 0.1),
    new THREE.MeshBasicMaterial({ map: backTexture, transparent: true, depthWrite: false }),
  );
  backFloorMesh.position.set(0, 0.72, -0.07);
  backFloorMesh.rotation.y = Math.PI;
  backFloorMesh.userData.role = 'back-floor';
  backFloorMesh.userData.canvas = backCanvas;
  backFloorMesh.userData.texture = backTexture;
  backFloorMesh.raycast = () => {};
  backFloorMesh.visible = false;
  group.add(backFloorMesh);
  paintBackFloorTag(
    backFloorMesh,
    look.cast === 'tower' ? '' : (look.towerFloor ? `${look.towerFloor}层` : ''),
  );
  group.userData.tag = {
    canvas: tagCanvas,
    ctx: tagCanvas.getContext('2d'),
    texture: tagTexture,
    text: '',
    anchor: false,
  };
  const warnEl = document.createElement('div');
  warnEl.className = 'walker-warn';
  const warn = new CSS2DObject(warnEl);
  warn.position.set(0, 1.12, 0);
  warn.center.set(0.5, 1);
  warn.visible = false;
  warn.userData.role = 'warn';
  warn.raycast = () => {};
  group.add(warn);
  group.userData.warn = warn;
  // Horizontal HP bar above the head: canvas texture so width changes are always visible.
  const hpCanvas = document.createElement('canvas');
  hpCanvas.width = 256;
  hpCanvas.height = 24;
  const hpTexture = new THREE.CanvasTexture(hpCanvas);
  hpTexture.colorSpace = THREE.SRGBColorSpace;
  const healthRoot = new THREE.Group();
  // Sit between the crown (~1.0) and the radiation mark (1.18).
  healthRoot.position.set(0, 1.09, 0);
  healthRoot.userData.healthBar = true;
  // Fixed on the head (not camera-billboarded) so orbiting the view moves the bar with the doll.
  const healthMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.38, 0.035),
    new THREE.MeshBasicMaterial({
      map: hpTexture,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  healthMesh.raycast = () => {};
  healthMesh.userData.healthBar = true;
  healthRoot.add(healthMesh);
  group.add(healthRoot);
  group.userData.healthRoot = healthRoot;
  group.userData.healthMesh = healthMesh;
  group.userData.healthCanvas = hpCanvas;
  group.userData.healthTexture = hpTexture;
  group.userData.healthDrawn = -1;
  group.userData.pivots = { legL, legR, armL, armR };
  group.userData.clothes = {
    shirt: shirtMat,
    shirtBack: shirtBackMat,
    pants: pantsMat,
    hair: hairMat,
    nape,
    longLocks,
    capParts,
    armName,
    tagMesh,
    backFloorMesh,
    armL,
    armR,
    striped,
  };
  group.userData.dollId = look.id;
  group.visible = false;
  return group;
}

function showHeadWarning(text, { kind = 'warn', ms = 1500 } = {}) {
  const warn = walker?.group?.userData?.warn;
  if (!warn) return;
  warn.element.textContent = text;
  warn.element.className = kind === 'info' ? 'walker-warn walker-warn-info' : 'walker-warn';
  warn.visible = true;
  walker.warnUntil = performance.now() + ms;
}

function applyFigureLook(group, look, showHair = true, floorOverride = null) {
  const clothes = group?.userData?.clothes;
  if (!clothes || !look) return;
  const wantStripe = !!look.striped;
  if (wantStripe) {
    const map = stripeUniformTex();
    for (const mat of [clothes.shirt, clothes.shirtBack, clothes.pants]) {
      if (!mat) continue;
      mat.map = map;
      mat.color.set(0xffffff);
      mat.needsUpdate = true;
    }
    clothes.striped = true;
  } else {
    for (const mat of [clothes.shirt, clothes.shirtBack, clothes.pants]) {
      if (!mat) continue;
      mat.map = null;
      mat.needsUpdate = true;
    }
    clothes.shirt.color.set(look.shirt);
    clothes.shirtBack.color.set(look.coat);
    clothes.pants.color.set(look.pants);
    clothes.striped = false;
  }
  clothes.hair?.color.set(look.hair);
  const showCap = look.hat === 'police';
  for (const part of clothes.capParts || []) part.visible = showCap;
  if (clothes.nape) clothes.nape.visible = showHair && !look.hairLong && !showCap;
  for (const lock of clothes.longLocks || []) lock.visible = showHair && !!look.hairLong && !showCap;
  paintArmName(clothes.armName, look.name);
  // Keep the plate on the left arm for tower cast, right arm otherwise.
  if (clothes.armName && clothes.armL && clothes.armR) {
    const host = look.cast === 'tower' ? clothes.armL : clothes.armR;
    if (clothes.armName.parent !== host) host.add(clothes.armName);
  }
  if (clothes.tagMesh) clothes.tagMesh.position.z = look.hairLong ? -0.21 : -0.09;
  // Tower cast uses the dual head tag (region ↔ counterpart) instead of a single "N层" plate.
  if (look.cast === 'tower') paintBackFloorTag(clothes.backFloorMesh, '');
  else {
    const floorNo = floorOverride ?? look.towerFloor;
    paintBackFloorTag(
      clothes.backFloorMesh,
      floorNo ? `${floorNo}层` : '',
    );
  }
  // Default scale by cast; building dolls override via syncWalkerTowerScale when in tower.
  group.scale.setScalar(
    look.cast === 'tower' || look.cast === 'jailer' ? TOWER_DOLL_SCALE : 1,
  );
  group.userData.dollId = look.id;
}

function applyWalkerOutfit() {
  if (!walker?.group) return;
  const look = dollById(currentDoll);
  const floorNo = (look.cast === 'tower' || inTowerGameplay())
    ? towerFloorNoAt(walker.pos.y)
    : null;
  applyFigureLook(walker.group, look, walker.view !== 'first', floorNo);
  syncWalkerTowerScale();
}

function syncTowerBackFloorTag() {
  if (!walker?.group || !isTowerDoll(currentDoll)) return;
  const clothes = walker.group.userData.clothes;
  if (!clothes?.backFloorMesh) return;
  // Keep the old single-floor plate hidden; head tag carries 内圈/外圈/楼道/平台.
  if (clothes.backFloorDrawn === '') return;
  clothes.backFloorDrawn = '';
  paintBackFloorTag(clothes.backFloorMesh, '');
}

function sealNowSeconds() {
  const offset = seal.clockOffset || 0;
  if (!seal.clockOn) return CLOCK_START + offset;
  return CLOCK_START + offset + (performance.now() - seal.clockStartMs) / 1000;
}

function ensureSealClock() {
  if (seal.clockOn) return;
  seal.clockOn = true;
  seal.clockStartMs = performance.now();
  seal.clockOffset = seal.clockOffset || 0;
}

function setSealClockTo(total) {
  ensureSealClock();
  const before = sealNowSeconds();
  const elapsed = (performance.now() - seal.clockStartMs) / 1000;
  seal.clockOffset = total - CLOCK_START - elapsed;
  const after = sealNowSeconds();
  lastVitalWorldSec = after;
  // Only forward jumps hurt / heal with the world clock.
  if (walker && realMode && after > before + 1e-6) {
    updateVitalsAndRadiation(after - before);
  }
}

/** Set HH:MM:SS while keeping the current calendar day (2426-…). */
function setSealClockTimeOfDay(hour, minute, second = 0) {
  const abs = worldSecondsAtTimeOfDay(sealNowSeconds(), hour, minute, second);
  setSealClockTo(abs);
}

function skipSealMinutes(mins) {
  ensureSealClock();
  const sec = Math.max(0, Number(mins) || 0) * 60;
  seal.clockOffset += sec;
  // Always apply the skipped duration itself. Do not depend on lastVital deltas
  // (those can be zero after a manual clock rewind / desync).
  lastVitalWorldSec = sealNowSeconds();
  if (walker && realMode && sec > 0) {
    updateVitalsAndRadiation(sec);
  }
}

function healthPercentLabel(vitals = vitalsOf()) {
  return `${Math.round(Math.max(0, Math.min(1, vitals.health)) * 100)}%`;
}

/**
 * Record a reality-world change.
 * Until 锚出, the live replay world keeps receiving every new reality event
 * (even after the return trigger). The current green mark also records into
 * next* / events for the next cycle.
 */
function recordSeal(event) {
  if (applyingReplay) return;
  const now = sealNowSeconds();
  const push = (list, brandAt) => {
    if (!list || !brandAt) return;
    list.push({ t: now - brandAt, ...event });
  };
  for (const lane of sealRecordLanes(seal)) {
    // Pad-aligned prep-in: mirroring a fresh tower-door toggle into the live image
    // makes the overlapping anchor outer leaf move — reads as “clicked the anchor”.
    // Historical events already in live.events still replay; only skip new mirrors.
    if (
      lane === 'live'
      && event?.type === 'tower-door'
      && towerOverlapDepthBiasActive()
    ) {
      continue;
    }
    if (lane === 'live') push(seal.live.events, seal.live.brandAt);
    else if (lane === 'next') push(seal.nextEvents, seal.nextBrandAt);
    else if (lane === 'events') push(seal.events, seal.brandAt);
  }
}

function sampleSealWalker(force) {
  if (!seal.branded || !walker || walker.building?.kind !== 'real') return;
  const now = sealNowSeconds();
  const p = walker.pos;
  const last = seal.lastSample;
  const moved = !last
    || Math.hypot(p.x - last.x, p.y - last.y, p.z - last.z) > 0.04
    || Math.abs(walker.yaw - last.yaw) > 0.08;
  if (!moved) return;
  if (!force && last && now - last.when < 0.1 && Math.hypot(p.x - last.x, p.z - last.z) < 0.4) return;
  seal.lastSample = { when: now, x: p.x, y: p.y, z: p.z, yaw: walker.yaw };
  recordSeal({
    type: 'walker', x: p.x, y: p.y, z: p.z, yaw: walker.yaw, pitch: walker.pitch,
  });
}

function captureSealSnapshot() {
  return {
    doors: reality.doors.map((door) => ({
      id: door.id,
      open: door.open,
      arrowEast: !!door.arrowEast,
      seal: door.seal || 'gray',
      hatchOpen: !!door.hatchOpen,
    })),
    towerDoors: towerDoors.map((door) => ({
      floor: door.floor,
      ring: door.ring || (door.isHatch ? 'roof' : ''),
      isHatch: !!door.isHatch,
      open: !!door.open,
    })),
    towerPads: (towerSeal.pads || []).map((pad) => ({
      id: pad.id,
      floor: pad.floor,
      slot: pad.slot,
      dir: pad.dir,
      seal: pad.seal || 'gray',
    })),
    towerGreenId: towerSeal.greenId,
    towerRedId: towerSeal.redId,
    towerGreenDir: towerSeal.greenDir,
    towerRedDir: towerSeal.redDir,
    shell: shellPose(),
    barriers: barrierPoses(),
    pods: podPoses(),
    walker: walker && walker.building === reality ? {
      x: walker.pos.x,
      y: walker.pos.y,
      z: walker.pos.z,
      yaw: walker.yaw,
      pitch: walker.pitch,
    } : null,
    doll: currentDoll,
    items: itemPoses(),
    solids: packSolids(),
  };
}

// Solid/carvable metal only. Shell is packable but hollow — keep it out of volumeLists.
const CARRIED_IDS = ['seal', 'key', 'pot', 'nuke'];
// Portable props tracked for poses/transfer but not carved as solids.
const PORTABLE_IDS = [...CARRIED_IDS, 'lamp'];
const BACKPACK_SLOTS = 6;
const PACK_META = {
  seal: { name: '印章', icon: '🔏' },
  key: { name: '钥匙', icon: '🔑' },
  pot: { name: '透析壶', icon: '🫖' },
  lamp: { name: '小夜灯', icon: '🔵' },
  nuke: { name: '核弹', icon: '💣' },
  shell: { name: '金属外壳', icon: '🛡️' },
  barrier: { name: '屏障小球', icon: '⚫' },
  doc: { name: '破译文档', icon: '📄' },
};
const HOST_META = {
  meteor: { name: '陨石', icon: '🪨' },
  'nuke-shell': { name: '核弹金属外壳', icon: '🛡️' },
  'nuke-core': { name: '核弹', icon: '💣' },
  seal: { name: '印章', icon: '🔏' },
  key: { name: '钥匙', icon: '🔑' },
  pot: { name: '透析壶', icon: '🫖' },
};
const backpack = {
  open: false,
  slots: Array.from({ length: BACKPACK_SLOTS }, () => null),
  selected: -1,
  aimingBarrier: null,
  aimMarkers: [],
};

function carriedIds() {
  const ids = [];
  for (const slot of backpack.slots) {
    if (!slot) continue;
    ids.push(slot.type);
  }
  return ids;
}

function packCount() {
  return backpack.slots.reduce((n, slot) => n + (slot ? 1 : 0), 0);
}

function canPack(type) {
  if (packCount() >= BACKPACK_SLOTS) return false;
  return canCarry(carriedIds(), type, currentBodyKg());
}

function overweightMessage() {
  const kg = currentBodyKg();
  const look = dollById(currentDoll);
  const jin = look.bodyJin != null ? `（${look.bodyJin} 斤）` : '';
  return `拿不动了，携带物品不能超过体重 ${kg} 千克${jin}`;
}

function findPackSlot(type, barrier = null) {
  return backpack.slots.findIndex((slot) => {
    if (!slot || slot.type !== type) return false;
    if (type === 'barrier') return slot.barrier === barrier;
    return true;
  });
}

function addToBackpack(entry) {
  const type = entry?.type;
  if (!type || !PACK_META[type]) return false;
  if (type !== 'barrier' && findPackSlot(type) >= 0) return false;
  if (!canPack(type)) return false;
  const idx = backpack.slots.findIndex((slot) => !slot);
  if (idx < 0) return false;
  backpack.slots[idx] = entry;
  setItemCarried(type, true, entry.barrier || null);
  syncBackpackUi();
  return true;
}

function removeFromBackpack(index, { keepCarried = false } = {}) {
  if (index < 0 || index >= backpack.slots.length) return null;
  const entry = backpack.slots[index];
  if (!entry) return null;
  backpack.slots[index] = null;
  if (backpack.selected === index) backpack.selected = -1;
  if (!keepCarried) {
    if (entry.type === 'barrier') {
      if (entry.barrier) entry.barrier.carried = false;
    } else {
      setItemCarried(entry.type, false);
    }
  }
  syncBackpackUi();
  return entry;
}

function setItemCarried(type, on, barrier = null) {
  if (type === 'seal') seal.carried = on;
  else if (type === 'key') keyItem.carried = on;
  else if (type === 'pot') potItem.carried = on;
  else if (type === 'lamp') {
    lampItem.carried = on;
    if (!on && lampItem.mesh && findPackSlot('lamp') < 0) lampItem.mesh.visible = true;
    syncLampLight();
  } else if (type === 'nuke') nuke.carried = on;
  else if (type === 'shell') nuke.shellCarried = on;
  else if (type === 'doc') docItem.carried = on;
  else if (type === 'barrier' && barrier) barrier.carried = on;
}

function selectedPackEntry() {
  if (backpack.selected < 0) return null;
  return backpack.slots[backpack.selected] || null;
}

function clearBarrierAimMarkers() {
  for (const marker of backpack.aimMarkers) {
    marker.parent?.remove(marker);
    marker.geometry?.dispose?.();
    marker.material?.dispose?.();
  }
  backpack.aimMarkers = [];
}

function cancelBarrierAim() {
  backpack.aimingBarrier = null;
  clearBarrierAimMarkers();
  const panel = document.getElementById('barrierAimPanel');
  if (panel) panel.hidden = true;
  const list = document.getElementById('barrierAimList');
  if (list) list.replaceChildren();
}

function syncBackpackUi() {
  const count = document.getElementById('packCount');
  if (count) count.textContent = String(packCount());
  const grid = document.getElementById('packGrid');
  if (grid) {
    grid.replaceChildren();
    backpack.slots.forEach((slot, index) => {
      const cell = document.createElement('button');
      cell.type = 'button';
      cell.className = `pack-slot${slot ? '' : ' empty'}${backpack.selected === index ? ' selected' : ''}`;
      cell.dataset.slot = String(index);
      if (slot) {
        const meta = PACK_META[slot.type] || { name: slot.type, icon: '?' };
        cell.draggable = true;
        cell.innerHTML = `<span class="pack-icon">${meta.icon}</span><span class="pack-label">${meta.name}</span>`;
      } else {
        cell.innerHTML = '<span class="pack-label">空</span>';
        cell.disabled = true;
      }
      grid.appendChild(cell);
    });
  }
  const entry = selectedPackEntry();
  const useBtn = document.getElementById('packUse');
  const dropBtn = document.getElementById('packDrop');
  if (useBtn) {
    const usable = entry && (
      entry.type === 'barrier'
      || entry.type === 'seal'
      || entry.type === 'doc'
      || entry.type === 'key'
      || entry.type === 'shell'
      || entry.type === 'nuke'
    );
    useBtn.disabled = !usable;
    useBtn.textContent = entry?.type === 'barrier' ? '使用屏障'
      : entry?.type === 'seal' ? '打开印章'
        : entry?.type === 'doc' ? '查看文档'
          : entry?.type === 'key' ? '使用钥匙'
            : entry?.type === 'shell'
              ? (findPackSlot('nuke') >= 0 ? '装回核心' : '拆合外壳')
              : entry?.type === 'nuke'
                ? (findPackSlot('shell') >= 0 ? '装回外壳' : '使用')
                : '使用';
  }
  if (dropBtn) dropBtn.disabled = !entry;
  const status = document.getElementById('packStatus');
  if (status) {
    status.textContent = entry
      ? `已选中：${PACK_META[entry.type]?.name || entry.type}`
      : `已占用 ${packCount()} / ${BACKPACK_SLOTS} 格`;
  }
  const panel = document.getElementById('packPanel');
  if (panel && !walker) {
    panel.hidden = true;
    backpack.open = false;
  }
}

function setPackOpen(open) {
  backpack.open = !!open && !!walker;
  const panel = document.getElementById('packPanel');
  if (panel) panel.hidden = !backpack.open;
  if (!backpack.open) backpack.selected = -1;
  syncBackpackUi();
}

function dropPackEntry(index) {
  const entry = backpack.slots[index];
  if (!entry || !walker) return false;
  if (entry.type === 'barrier') {
    removeFromBackpack(index);
    const forward = lookLocal(walker.yaw, 0);
    const floor = Math.max(0, Math.min(2, Math.floor((walker.pos.y + 0.05) / FLOOR_H)));
    landBarrierBall(
      entry.barrier,
      walker.pos.x + forward.x * 0.75,
      floor * FLOOR_H + 0.08,
      walker.pos.z + forward.z * 0.75,
      floor,
    );
    setStatus('屏障小球已放到地上');
    cancelBarrierAim();
    return true;
  }
  if (entry.type === 'shell') {
    removeFromBackpack(index, { keepCarried: true });
    dropShell();
    return true;
  }
  if (entry.type === 'doc') {
    removeFromBackpack(index);
    setStatus('破译文档已放下。请再拾起放入背包后，才能在终端上传');
    return true;
  }
  removeFromBackpack(index, { keepCarried: true });
  dropHeldItem(entry.type);
  cancelBarrierAim();
  return true;
}

function usePackEntry(index) {
  const entry = backpack.slots[index];
  if (!entry) return;
  if (entry.type === 'seal') {
    if (!seal.carried) {
      setStatus('印章不在背包里');
      return;
    }
    openSealChoices();
    setSealNotice('印章在背包中即可使用：可烙印或切换锚定时期', false);
    return;
  }
  if (entry.type === 'doc') {
    openDocView();
    return;
  }
  if (entry.type === 'key') {
    tryUseKeyOn32();
    return;
  }
  if (entry.type === 'barrier') {
    beginBarrierAim(entry.barrier, index);
    return;
  }
  if (entry.type === 'shell') {
    if (findPackSlot('nuke') >= 0) {
      assembleNukeInPack();
      return;
    }
    setNukeSplit(!nuke.split);
    setStatus(nuke.split ? '金属外壳已拆成两半（仍在背包中）' : '金属外壳已合上（仍在背包中）');
    return;
  }
  if (entry.type === 'nuke') {
    if (findPackSlot('shell') >= 0) {
      assembleNukeInPack();
      return;
    }
    setStatus('背包里没有金属外壳，无法合成整体');
  }
}

function beginBarrierAim(barrier, slotIndex) {
  if (!barrier || !walker) return;
  if (walker.view !== 'first') setWalkerView('first');
  backpack.aimingBarrier = { barrier, slotIndex };
  backpack.open = false;
  const packPanel = document.getElementById('packPanel');
  if (packPanel) packPanel.hidden = true;
  refreshBarrierAimPanel();
}

function visibleBarrierTargets() {
  if (!walker?.building?.root) return [];
  const root = walker.building.root;
  root.updateWorldMatrix(true, false);
  const eye = new THREE.Vector3(
    walker.pos.x,
    walker.pos.y + (walker.eye ?? EYE_HEIGHT),
    walker.pos.z,
  ).applyMatrix4(root.matrixWorld);
  const look = lookLocal(walker.yaw, walker.pitch).transformDirection(root.matrixWorld);
  const list = [];
  for (const host of barrierHosts()) {
    const point = hostWorldPoint(host);
    if (!lookingAtPoint(eye.toArray(), look.toArray(), point.toArray(), 0.2, 18)) continue;
    if (!clearThrowPath(point, host.id)) continue;
    list.push({ host, point, dist: eye.distanceTo(point) });
  }
  list.sort((a, b) => a.dist - b.dist);
  return list;
}

function refreshBarrierAimPanel() {
  const panel = document.getElementById('barrierAimPanel');
  const list = document.getElementById('barrierAimList');
  if (!panel || !list) return;
  clearBarrierAimMarkers();
  const targets = visibleBarrierTargets();
  list.replaceChildren();
  if (!targets.length) {
    const empty = document.createElement('p');
    empty.textContent = '视野里没有可套膜、且无遮挡的物体';
    list.appendChild(empty);
  }
  for (const item of targets) {
    const meta = HOST_META[item.host.id] || { name: item.host.id, icon: '⬜' };
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = `${meta.icon} ${meta.name}（${item.dist.toFixed(1)} 米）`;
    btn.dataset.hostId = item.host.id;
    list.appendChild(btn);

    const marker = new THREE.Mesh(
      new THREE.SphereGeometry(item.host.radius * 1.05, 18, 12),
      new THREE.MeshBasicMaterial({
        color: 0x7ad0ff,
        wireframe: true,
        transparent: true,
        opacity: 0.85,
        depthTest: false,
      }),
    );
    marker.renderOrder = 10;
    item.host.group.add(marker);
    marker.position.set(0, item.host.localY || 0, 0);
    backpack.aimMarkers.push(marker);
  }
  panel.hidden = false;
  setStatus(targets.length
    ? '选择一个发光线框物体，屏障小球会直接套成黑膜'
    : '当前没有可套膜目标，换个角度看或走近一些');
}

function applyBarrierAim(hostId) {
  const aim = backpack.aimingBarrier;
  if (!aim?.barrier) return;
  const host = barrierHosts().find((item) => item.id === hostId);
  if (!host) {
    setStatus('目标已经不可用，请重新选择');
    refreshBarrierAimPanel();
    return;
  }
  const slotIndex = aim.slotIndex;
  if (!throwBarrierAtHost(aim.barrier, host)) {
    refreshBarrierAimPanel();
    return;
  }
  // Ball left the pack when thrown onto a host.
  if (slotIndex >= 0 && backpack.slots[slotIndex]?.barrier === aim.barrier) {
    backpack.slots[slotIndex] = null;
  } else {
    const found = findPackSlot('barrier', aim.barrier);
    if (found >= 0) backpack.slots[found] = null;
  }
  backpack.selected = -1;
  cancelBarrierAim();
  syncBackpackUi();
}

function entryIsBound(entry) {
  if (!entry) return false;
  const list = seal.boundEntries || [];
  if (!list.length && (seal.boundIds || []).includes(entry.type)) return true;
  return list.some((bound) => {
    if (bound.type !== entry.type) return false;
    if (entry.type === 'barrier') return bound.barrier === entry.barrier;
    return true;
  });
}

function dropUnboundPackItems() {
  for (let i = backpack.slots.length - 1; i >= 0; i -= 1) {
    const entry = backpack.slots[i];
    if (!entry) continue;
    if (entryIsBound(entry)) continue;
    dropPackEntry(i);
  }
}

function itemMesh(id) {
  if (id === 'seal') return seal.token;
  if (id === 'key') return keyItem.mesh;
  if (id === 'nuke') return nuke.core;
  if (id === 'shell') return nuke.group;
  if (id === 'pot') return potItem.mesh;
  if (id === 'lamp') return lampItem.mesh;
  return null;
}

function handMesh(id) {
  if (id === 'seal') return seal.hand;
  if (id === 'key') return keyItem.hand;
  if (id === 'nuke') return nuke.core;
  if (id === 'shell') return nuke.group;
  if (id === 'pot') return potItem.hand;
  if (id === 'lamp') return lampItem.hand;
  return null;
}

function itemCarried(id) {
  if (id === 'seal') return seal.carried;
  if (id === 'key') return keyItem.carried;
  if (id === 'nuke') return nuke.carried;
  if (id === 'shell') return !!nuke.shellCarried;
  if (id === 'pot') return potItem.carried;
  if (id === 'lamp') return lampItem.carried;
  if (id === 'barrier') return barriers.some((barrier) => barrier.carried);
  if (id === 'doc') return !!docItem.carried;
  return false;
}

function itemRecordPose(id) {
  const carried = itemCarried(id);
  if (id === 'nuke' && nuke.core) {
    const host = nuke.seated ? nuke.group : nuke.core;
    if (host && (carried ? walker?.building === reality : meshInBuilding(host, reality))) {
      return { x: host.position.x, y: host.position.y, z: host.position.z, carried };
    }
  }
  if (carried && walker?.building === reality) {
    const side = id === 'key' ? -0.16 : id === 'pot' ? 0.28 : id === 'lamp' ? -0.22 : 0.16;
    return {
      x: walker.pos.x + side,
      y: walker.pos.y + 0.55,
      z: walker.pos.z,
      carried: true,
    };
  }
  const mesh = itemMesh(id);
  if (!mesh || !meshInBuilding(mesh, reality)) return null;
  return { x: mesh.position.x, y: mesh.position.y, z: mesh.position.z, carried: false };
}

function itemPoses() {
  const items = {};
  for (const id of PORTABLE_IDS) {
    const pose = itemRecordPose(id);
    if (pose) items[id] = pose;
  }
  return items;
}

function shellPose() {
  if (!nuke.group) return null;
  if (nuke.shellCarried) {
    if (walker?.building !== reality) return null;
    return {
      x: walker.pos.x,
      y: walker.pos.y + 0.6,
      z: walker.pos.z,
      split: !!nuke.split,
    };
  }
  if (!meshInBuilding(nuke.group, reality)) return null;
  return {
    x: nuke.group.position.x,
    y: nuke.group.position.y,
    z: nuke.group.position.z,
    split: !!nuke.split,
  };
}

function barrierPose(barrier, i) {
  let x = barrier.mesh.position.x;
  let y = barrier.mesh.position.y;
  let z = barrier.mesh.position.z;
  if (barrier.carried && walker?.building === reality) {
    x = walker.pos.x;
    y = walker.pos.y + 0.9;
    z = walker.pos.z;
  }
  return {
    i,
    x,
    y,
    z,
    form: barrier.form,
    carried: !!barrier.carried,
    host: barrier.host || null,
    trapped: !!barrier.trapped,
  };
}

function barrierPoses() {
  return barriers.map((barrier, i) => barrierPose(barrier, i));
}

function podPoses() {
  return podRecords.map((pod, i) => ({ i, open: !!pod.userData.open }));
}

function samePose(last, pose) {
  if (!last) return false;
  return last.split === pose.split
    && last.form === pose.form
    && last.carried === pose.carried
    && last.host === pose.host
    && last.trapped === pose.trapped
    && Math.hypot((pose.x || 0) - (last.x || 0), (pose.y || 0) - (last.y || 0), (pose.z || 0) - (last.z || 0)) <= 0.03;
}

function sampleShell() {
  if (!seal.branded) return;
  const pose = shellPose();
  if (!pose || samePose(seal.shellLast, pose)) return;
  seal.shellLast = pose;
  recordSeal({ type: 'shell', ...pose });
}

function sampleBarriers() {
  if (!seal.branded) return;
  if (!seal.barrierLast) seal.barrierLast = [];
  barriers.forEach((barrier, i) => {
    const pose = barrierPose(barrier, i);
    if (samePose(seal.barrierLast[i], pose)) return;
    seal.barrierLast[i] = pose;
    recordSeal({ type: 'barrier', ...pose });
  });
}

function meshInBuilding(mesh, building) {
  let node = mesh;
  while (node) {
    if (node === building?.root) return true;
    node = node.parent;
  }
  return false;
}

function sampleCarriedItems() {
  if (!seal.branded || walker?.building !== reality) return;
  if (!seal.itemLast) seal.itemLast = {};
  for (const id of PORTABLE_IDS) {
    const pose = itemRecordPose(id);
    if (!pose) continue;
    const last = seal.itemLast[id];
    const moved = !last || last.carried !== pose.carried
      || Math.hypot(pose.x - last.x, pose.y - last.y, pose.z - last.z) > 0.03;
    if (!moved) continue;
    seal.itemLast[id] = { ...pose };
    recordSeal({ type: 'item', id, ...pose });
  }
  sampleShell();
  sampleBarriers();
}

function setSealNotice(text, warn) {
  seal.notice = text;
  seal.noticeWarn = !!warn;
  seal.noticeUntil = performance.now() + 3500;
  setStatus(text);
  updateSealHud();
}

function writeReplayDoor(door, item) {
  let changed = false;
  if (door.open !== item.open) {
    door.open = item.open;
    door.pivot.rotation.y = item.open ? door.openAngle : 0;
    refreshDoorFaces(door);
    const btn = door.button;
    if (btn) {
      btn.textContent = `${door.id} ${item.open ? '开' : '关'}`;
      btn.classList.toggle('open', item.open);
    }
    changed = true;
  }
  if (door.arrow && !door.arrowFixed && door.arrowEast !== !!item.arrowEast) {
    door.arrowEast = !!item.arrowEast;
    door.arrow.rotation.z = door.arrowEast ? Math.PI / 2 : 0;
    changed = true;
  }
  // Never replay brand colors onto the anchor image (brands exist only in reality).
  if (door.building?.kind !== 'anchor' && door.arrow && item.seal && door.seal !== item.seal) {
    paintArrow(door, item.seal);
  }
  if (item.hatchOpen != null && door.hatchOpen !== !!item.hatchOpen) {
    setHatchOpen(door, !!item.hatchOpen);
    changed = true;
  }
  return changed;
}

function echoDollLook() {
  const id = seal.live?.snapshot?.doll || currentDoll;
  return dollById(id);
}

function ensureEcho() {
  if (!anchor) return;
  const look = echoDollLook();
  if (!seal.echo) {
    const group = makeWalkerFigure(look);
    group.visible = true;
    group.traverse((obj) => {
      if (obj.userData?.role === 'tag' || obj.userData?.role === 'warn') obj.visible = false;
    });
    applyFigureLook(group, look, true);
    anchor.root.add(group);
    seal.echo = group;
    syncEchoTowerScale(null);
    return;
  }
  if (seal.echo.userData.dollId !== look.id) {
    applyFigureLook(seal.echo, look, true);
    syncEchoTowerScale(null);
  }
}

function findTowerDoorRecord(doors, spec) {
  if (!doors?.length || !spec) return null;
  return doors.find((d) => (
    d.floor === spec.floor
    && !!d.isHatch === !!spec.isHatch
    && (spec.isHatch || d.ring === spec.ring)
  )) || null;
}

function writeReplayTowerDoor(door, item) {
  if (!door || !item) return false;
  if (!!door.open === !!item.open) return false;
  setTowerDoorOpen(door, !!item.open);
  return true;
}

function tickSealReplay() {
  const world = seal.live;
  if (!seal.phase || !anchor || !world) return;
  const state = reduceSealState(world.snapshot, world.events, replayLocalT(sealNowSeconds(), world.brandAt, world.triggerAt));
  applyingReplay = true;
  let buildingChanged = false;
  let towerChanged = false;
  for (const item of state.doors) {
    const door = anchor.doors.find((entry) => entry.id === item.id);
    if (door && writeReplayDoor(door, item)) buildingChanged = true;
  }
  // Replay tower ring/hatch doors onto the seal-anchor tower copy.
  if (towerAnchorComplex?.doors?.length) {
    for (const item of state.towerDoors || []) {
      const door = findTowerDoorRecord(towerAnchorComplex.doors, item);
      if (door && writeReplayTowerDoor(door, item)) towerChanged = true;
    }
  }
  applyingReplay = false;
  if (buildingChanged) {
    alignReality();
    refreshStateButtons();
  } else if (towerChanged) {
    refreshStateButtons();
  }
  ensureEcho();
  if (seal.echo) {
    const body = state.walker;
    const shown = !!(body && body.visible !== false && body.x != null);
    seal.echo.visible = shown;
    if (shown) {
      seal.echo.position.set(body.x, (body.y || 0) + 0.03, body.z);
      seal.echo.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -(body.yaw || 0));
    }
    // Building dolls recorded inside the tower must shrink like 1–9 in the anchor world.
    syncEchoTowerScale(shown ? body : null);
  }
}

/** Doors used for tower collision / hatch support during seal replay. */
function collisionTowerDoors() {
  if (
    replayBodiesSolid(seal.phase, walker?.building?.kind === 'anchor')
    && towerAnchorComplex?.doors?.length
  ) {
    return towerAnchorComplex.doors;
  }
  return towerDoors;
}

function isAnchorTowerDoor(door) {
  return !!(door && towerAnchorComplex?.doors?.includes(door));
}

/** Open/close a reality tower door and record the change for seal replay. */
function applyTowerDoorOpen(door, open, { force = false } = {}) {
  if (!door) return false;
  // Anchor tower is always replay-only; in/prep-out also lock reality interactions.
  if (!force && (isAnchorTowerDoor(door) || sealBlocksWorldInteraction(isAnchorTowerDoor(door)))) {
    setStatus(inSealAnchorPresence()
      ? '人偶仍在锚定世界里，不能交互'
      : '锚定高塔正在重演过去，不能改变门');
    return false;
  }
  const next = !!open;
  if (!!door.open === next) return false;
  setTowerDoorOpen(door, next);
  if (
    !applyingReplay
    && !force
    && !isAnchorTowerDoor(door)
    && (seal.branded || seal.nextBrandAt)
  ) {
    recordSeal({
      type: 'tower-door',
      floor: door.floor,
      ring: door.ring || (door.isHatch ? 'roof' : ''),
      isHatch: !!door.isHatch,
      open: next,
    });
  }
  return true;
}

function closeSealMenu() {
  seal.menuOpen = false;
  const menu = document.getElementById('sealMenu');
  if (menu) menu.hidden = true;
  syncTowerSealDirRow();
}

function setTowerSealBrandDir(dir) {
  const next = TOWER_SEAL_DIRS.includes(dir) ? dir : 'north';
  towerSeal.brandDir = next;
  syncTowerSealDirRow();
}

function syncTowerSealDirRow() {
  const row = document.getElementById('towerSealDirRow');
  if (!row) return;
  const show = !!(seal.menuOpen && isTowerCastActive() && towerSeal.focus);
  row.hidden = !show;
  if (!show) return;
  row.querySelectorAll('[data-tower-dir]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.towerDir === towerSeal.brandDir);
  });
}

/** Nearest reality seal pad on the walker's tower floor (center preferred if tied). */
function nearestTowerSealPad() {
  if (!walker || !towerSeal.pads?.length) return null;
  const floorNo = Math.max(
    1,
    Math.min(TOWER_FLOORS, Math.floor((walker.pos.y - TOWER_BASE_Y) / TOWER_FLOOR_H) + 1),
  );
  let best = null;
  let bestD = Infinity;
  for (const pad of towerSeal.pads) {
    if (!pad?.reality || pad.floor !== floorNo) continue;
    const dx = (pad.x ?? pad.group?.position.x ?? TOWER_CENTER_X) - walker.pos.x;
    const dz = (pad.z ?? pad.group?.position.z ?? TOWER_CENTER_Z) - walker.pos.z;
    // Prefer center when distances are close so backpack烙印落在脚下中心白点.
    const d = dx * dx + dz * dz - (pad.slot === 'center' ? 0.05 : 0);
    if (d < bestD) {
      bestD = d;
      best = pad;
    }
  }
  return best;
}

function openSealChoices({ towerPad = false } = {}) {
  if (!seal.carried) {
    setSealNotice(`印章在 ${sealHomeRoom()} 房间里，点击它才能拾取`, true);
    return;
  }
  if (!towerPad) {
    // In tower play space, backpack烙印 must target a floor pad — not the distant 1-2 door.
    if (isTowerCastActive() && walker && inTowerYardPlaySpace()) {
      const near = nearestTowerSealPad();
      if (near) {
        towerSeal.focus = near;
        towerPad = true;
        const defaultDir = TOWER_SEAL_DIRS.includes(near.slot)
          ? near.slot
          : (towerSeal.brandDir || 'north');
        setTowerSealBrandDir(defaultDir);
      } else {
        towerSeal.focus = null;
      }
    } else {
      towerSeal.focus = null;
    }
  }
  seal.menuOpen = true;
  syncTowerSealDirRow();
  if (towerPad && towerSeal.focus) {
    setSealNotice('选朝向后：绿＝锚定并开始记录；红＝随时可烙（触发才进锚入准备）', false);
  } else {
    setSealNotice('绿：开始记录；红：随时可烙（触发才进锚入准备）；灰：擦绿印并作废记录', false);
  }
}

function takeSeal() {
  if (seal.carried || findPackSlot('seal') >= 0) return;
  if (!canPack('seal')) {
    setSealNotice(packCount() >= BACKPACK_SLOTS
      ? '背包已满（最多 6 格）'
      : overweightMessage(), true);
    return;
  }
  if (!addToBackpack({ type: 'seal' })) return;
  seal.parked = walker ? walkerCellLabel() : sealHomeRoom();
  if (seal.token) seal.token.visible = false;
  setSealNotice('印章已放入背包。随身携带即可烙印或切换锚定时期', false);
  setPackOpen(true);
}

function stampAnchorMark() {
  if (!seal.carried) {
    setSealNotice(`先到 ${sealHomeRoom()} 拾取印章`, true);
    return;
  }
  const towerPad = isTowerCastActive() ? towerSeal.focus : null;
  // While a live world is up, the green from trigger→next* is the active recorder.
  if (seal.phase || seal.live) {
    setSealNotice('锚定世界还在时不能改烙新的锚定印记', true);
    return;
  }
  // Green/red order free; replacing green starts a new recording (still at most one green).
  if (seal.branded) {
    paintArrow(alignDoor(reality), 'gray');
    clearTowerPadBrand('green');
  }
  if (towerPad) {
    brandTowerPad(towerPad, 'green', towerSeal.brandDir);
  } else {
    clearTowerPadBrand('green');
    paintArrow(alignDoor(reality), 'green');
  }
  seal.branded = true;
  seal.brandAt = sealNowSeconds();
  seal.snapshot = captureSealSnapshot();
  seal.events = [];
  seal.nextSnapshot = null;
  seal.nextBrandAt = 0;
  seal.nextEvents = [];
  seal.returnBind = null;
  seal.lastSample = {
    when: seal.brandAt,
    x: walker?.pos.x ?? 0,
    y: walker?.pos.y ?? 0,
    z: walker?.pos.z ?? 0,
    yaw: walker?.yaw ?? 0,
  };
  const dirLabel = ({ north: '北', east: '东', south: '南', west: '西' })[towerSeal.brandDir] || '';
  setSealNotice(towerPad
    ? `已在高塔 ${towerPad.floor} 层烙下绿色锚定印记（朝${dirLabel}）。从此刻起开始记录现实`
    : '已烙下绿色锚定印记。从此刻起开始记录现实世界；还没有生成锚定世界', false);
}

function eraseAnchorMark() {
  if (!seal.carried) {
    setSealNotice('先把印章放进背包', true);
    return;
  }
  if (!seal.branded) {
    setSealNotice('场上没有锚定印记可擦', true);
    return;
  }
  if (seal.phase || seal.live) {
    setSealNotice('锚定世界还在时请先锚出回到现实，再擦除锚定印记', true);
    return;
  }
  // Erasing green voids its recording. Red may stay (stamp order free); bind cleared.
  destroySealLiveWorld();
  paintArrow(alignDoor(reality), 'gray');
  clearTowerPadBrand('green');
  seal.branded = false;
  seal.brandAt = 0;
  seal.snapshot = null;
  seal.events = [];
  seal.nextSnapshot = null;
  seal.nextBrandAt = 0;
  seal.nextEvents = [];
  seal.returnBind = null;
  seal.boundIds = [];
  seal.boundEntries = [];
  seal.lastSample = null;
  closeSealMenu();
  refreshEnterButton();
  refreshStateButtons();
  updateSealHud();
  setSealNotice(seal.returnMarked
    ? '已擦除锚定印记与记录。红印仍在，但要先再烙绿印并记录后才能触发'
    : '已擦除锚定印记，其记录已作废。重新烙绿印后才会再开始记录', false);
  setStatus('锚定印记已擦除，记录已清空');
}

function stampReturnMark() {
  if (!seal.carried) {
    setSealNotice(`先到 ${sealHomeRoom()} 拾取印章`, true);
    return;
  }
  // Red may be stamped in any order relative to green — stamping itself has no world effect.
  // Binding is resolved at trigger time from whatever green recording is active then.
  const towerPad = isTowerCastActive() ? towerSeal.focus : null;
  if (seal.returnMarked) {
    const door = alignDoor(reality);
    if (door?.seal === 'red') paintArrow(door, 'gray');
    clearTowerPadBrand('red');
  }
  if (towerPad) {
    brandTowerPad(towerPad, 'red', towerSeal.brandDir);
  } else {
    clearTowerPadBrand('red');
    const door = alignDoor(reality);
    paintArrow(door, 'red');
    if (door && seal.branded) recordSeal({ type: 'seal', id: door.id, seal: 'red' });
  }
  seal.returnMarked = true;
  seal.returnBind = null;
  const dirLabel = ({ north: '北', east: '东', south: '南', west: '西' })[towerSeal.brandDir] || '';
  const note = towerPad
    ? `已在高塔 ${towerPad.floor} 层烙下红色回归印记（朝${dirLabel}）。烙下无效果，触发后才进锚入准备期`
    : '已烙下红色回归印记。烙下本身无效果；触发后才进入锚入准备期';
  setSealNotice(note, false);
}

/** Active green mark recording used when a return is triggered. */
function currentSealBind() {
  if (seal.nextBrandAt && seal.nextSnapshot) {
    return { snapshot: seal.nextSnapshot, brandAt: seal.nextBrandAt, events: seal.nextEvents || [] };
  }
  if (seal.branded && seal.snapshot && seal.brandAt) {
    return { snapshot: seal.snapshot, brandAt: seal.brandAt, events: seal.events || [] };
  }
  return null;
}

function offerItemBinding() {
  if (!seal.carried) {
    setSealNotice('先把印章放进背包', true);
    return;
  }
  if (!seal.returnMarked) {
    setSealNotice('还没有回归印记', true);
    return;
  }
  if (!currentSealBind()) {
    setSealNotice('要先烙下锚定印记并开始记录，才能触发回归', true);
    return;
  }
  if (seal.phase || seal.live) {
    setSealNotice('当前锚定世界还在，要锚出回到现实后才能触发回归', true);
    return;
  }
  const box = document.getElementById('bindBox');
  const list = document.getElementById('bindList');
  if (list) {
    list.replaceChildren();
    let count = 0;
    backpack.slots.forEach((slot, index) => {
      if (!slot) return;
      const meta = PACK_META[slot.type] || { name: slot.type, icon: '?' };
      const label = document.createElement('label');
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.dataset.bindIndex = String(index);
      input.dataset.bindType = slot.type;
      input.checked = true;
      const extra = slot.type === 'barrier' && slot.barrier?.form === 'film' ? '（黑膜）' : '';
      label.append(input, document.createTextNode(` ${meta.icon} 绑定${meta.name}${extra}`));
      list.appendChild(label);
      count += 1;
    });
    if (!count) {
      const empty = document.createElement('p');
      empty.textContent = '背包是空的，没有可绑定的物品。';
      list.appendChild(empty);
    }
  }
  if (box) box.hidden = false;
  setSealNotice('只能绑定背包里的物品（含屏障小球/黑膜、外壳等）。没绑定的进入锚入期会丢在原地', false);
}

function confirmItemBinding(skip) {
  const box = document.getElementById('bindBox');
  if (box) box.hidden = true;
  if (skip) {
    seal.boundIds = [];
    seal.boundEntries = [];
  } else {
    const ids = [];
    const entries = [];
    document.querySelectorAll('#bindList input[data-bind-index]:checked').forEach((input) => {
      const index = Number(input.dataset.bindIndex);
      const entry = backpack.slots[index];
      if (!entry) return;
      ids.push(entry.type);
      entries.push({
        type: entry.type,
        barrier: entry.type === 'barrier' ? entry.barrier : null,
      });
    });
    seal.boundIds = ids;
    seal.boundEntries = entries;
  }
  triggerReturnMark();
}

function triggerReturnMark() {
  if (!seal.carried) {
    setSealNotice(`先到 ${sealHomeRoom()} 拾取印章`, true);
    return;
  }
  if (!seal.returnMarked) {
    setSealNotice('还没有回归印记', true);
    return;
  }
  if (seal.phase || seal.live) {
    setSealNotice('当前锚定世界还在，要锚出回到现实后才能再触发回归', true);
    return;
  }
  // Bind at trigger time from the current green recording (red stamp itself stored nothing).
  const bind = currentSealBind();
  if (!bind) {
    setSealNotice('要先烙下锚定印记并开始记录，才能触发回归', true);
    return;
  }
  const now = sealNowSeconds();
  // Capture mark positions before conversion — tower overlap needs both pads.
  const greenPadId = towerSeal.greenId;
  const redPadId = towerSeal.redId;
  const redDir = towerSeal.redDir;
  const usedTowerSeals = !!(greenPadId && redPadId);
  // Copy events so clearing nextEvents below does not wipe the live timeline.
  // Live keeps receiving new reality events via recordSeal until 锚出.
  seal.live = {
    snapshot: bind.snapshot,
    brandAt: bind.brandAt,
    events: bind.events.slice(),
    triggerAt: now,
  };
  seal.triggerAt = now;
  seal.returnBind = null;
  makeAnchor('seal');
  // Tower-only difference vs the three-storey building: overlap by green+red pads.
  if (usedTowerSeals) {
    makeTowerAnchor();
    alignTowerBySeals();
  }
  seal.phase = 'prep-in';
  seal.returnMarked = false;
  // Old green disappears (its live world is untouched until 锚出).
  // Red becomes the new green and starts next* recording for the following cycle.
  clearTowerPadBrand('green');
  clearTowerPadBrand('red');
  const door = alignDoor(reality);
  if (door) paintArrow(door, 'gray');
  if (redPadId) {
    const redPad = findTowerPad(redPadId);
    if (redPad) brandTowerPad(redPad, 'green', redDir || redPad.dir || 'north');
  } else if (door) {
    paintArrow(door, 'green');
  }
  seal.branded = true;
  seal.nextSnapshot = captureSealSnapshot();
  seal.nextBrandAt = now;
  seal.nextEvents = [];
  showReal = true;
  showAnchor = true;
  applyShownBuildings();
  ensureEcho();
  tickSealReplay();
  closeSealMenu();
  refreshEnterButton();
  refreshStateButtons();
  updateSealHud();
  // prep-in: still standing in reality; anchor world is a visible image only.
  if (walker && walker.building?.kind === 'anchor' && reality) {
    walker.building = reality;
  }
  setStatus(usedTowerSeals
    ? '回归已触发：旧绿印消失（锚定世界仍在），红印变新绿印；高塔已按原绿/红重合'
    : '回归已触发：旧绿印消失（锚定世界仍在），红印已成新绿印；锚入准备期');
}

function advanceSealPhase() {
  const next = nextSealPhase(seal.phase);
  if (next === 'in') {
    showReal = false;
    showAnchor = true;
    applyShownBuildings();
    // Drop unbound backpack items in reality first, but only if the transfer spot exists.
    updatePairs();
    // Tower: land by live mount relative transform (not the overlap table).
    // Building: still uses the room overlap table.
    let canEnter = false;
    if (walker && inTowerGameplay()) {
      canEnter = !!towerTransferLanding(mapWalkerTowerPose('anchor'));
    } else if (walker) {
      const here = walkerCellLabel();
      const dash = here.indexOf('-');
      const hereFloor = dash < 0 ? NaN : Number(here.slice(0, dash));
      const hereRoom = dash < 0 ? '' : here.slice(dash + 1);
      const target = transferTarget(activePairRows(), hereFloor, hereRoom, walker.building?.kind === 'anchor');
      canEnter = !!(target && spotInSpace(target.floor, target.room));
    }
    if (!canEnter) {
      showReal = true;
      applyShownBuildings();
      setStatus('对应位置在建筑外，还不能进入锚入期');
      updateSealHud();
      return;
    }
    dropUnboundPackItems();
    seal.phase = 'in';
    switchWalkerBuilding('anchor');
    if (walker?.building?.kind !== 'anchor') {
      showReal = true;
      seal.phase = 'prep-in';
      applyShownBuildings();
      setStatus('对应位置在建筑外，还不能进入锚入期');
      updateSealHud();
      return;
    }
    shiftBoundItems('anchor');
    setStatus('已进入锚入期。重演体是刚体，会撞开人偶；人偶挡不住它们。只有绑定物品被带走');
  } else if (next === 'prep-out') {
    showReal = true;
    showAnchor = true;
    applyShownBuildings();
    // Still inside the anchor world: reality is only a visible image — no interactions.
    if (walker && !walker.building?.root) {
      walker.building = anchor || reality;
    }
    if (walker && walker.building?.kind !== 'anchor' && anchor) {
      walker.building = anchor;
    }
    seal.phase = 'prep-out';
    setStatus('已进入锚出准备期。看得到现实影像，但人偶仍在锚定世界，不可交互');
  } else if (next === 'reality') {
    if (walker?.building?.kind === 'anchor') {
      switchWalkerBuilding('real');
      if (walker?.building?.kind !== 'real') {
        setStatus('对应位置在建筑外，还不能回到现实');
        return;
      }
    }
    applyAnnihilation(true);
    shiftBoundItems('real');
    seal.boundIds = [];
    seal.boundEntries = [];
    seal.lastSample = null;
    // Same as the three-storey building: returning to reality deletes the old
    // anchor world immediately (building copy + tower copy). The brand mark stays.
    destroySealLiveWorld();
    setStatus('已锚出回到现实，旧的锚定世界已删除。锚定印记还在，下一个回归印记用的是触发时记下的新起点');
  }
  refreshStateButtons();
  updateSealHud();
}

let heldStamp = null;
function sealEndTexture() {
  return canvasTex((ctx) => {
    ctx.fillStyle = '#7a756d';
    ctx.fillRect(0, 0, 64, 64);
    ctx.strokeStyle = '#d5d0c6';
    ctx.lineWidth = 1.4;
    for (let i = 6; i < 64; i += 8) {
      ctx.beginPath();
      ctx.moveTo(3, i);
      ctx.bezierCurveTo(18, i - 5, 42, i + 5, 61, i - 1);
      ctx.stroke();
    }
    ctx.strokeStyle = '#3e3b36';
    ctx.lineWidth = 1;
    for (let i = 5; i < 64; i += 6) {
      ctx.beginPath();
      ctx.moveTo(i, 3);
      ctx.lineTo(i + 8, 61);
      ctx.stroke();
    }
  });
}

function buildInkSeal() {
  const group = new THREE.Group();
  const body = new THREE.Mesh(
    new RoundedBoxGeometry(0.034, 0.078, 0.034, 3, 0.006),
    new THREE.MeshLambertMaterial({ color: 0x141414 }),
  );
  body.raycast = () => {};
  body.userData.volume = true;
  group.userData.volumeMesh = body;
  group.add(body);
  const endGeo = new THREE.PlaneGeometry(0.022, 0.022);
  const endMat = new THREE.MeshLambertMaterial({ map: sealEndTexture(), color: 0xc8c2b8 });
  const top = new THREE.Mesh(endGeo, endMat);
  top.rotation.x = -Math.PI / 2;
  top.position.y = 0.0395;
  const bottom = new THREE.Mesh(endGeo, endMat);
  bottom.rotation.x = Math.PI / 2;
  bottom.position.y = -0.0395;
  top.raycast = () => {};
  bottom.raycast = () => {};
  top.userData.decorate = true;
  bottom.userData.decorate = true;
  group.add(top, bottom);
  group.userData.weight = 0.1;
  return group;
}

function makeHeldStamp() {
  const group = buildInkSeal();
  group.position.set(0.1, -0.08, -0.22);
  group.rotation.set(1.05, 0.35, 0.15);
  group.traverse((obj) => {
    if (obj.isMesh) obj.raycast = () => {};
  });
  attachHoldPick(group, 'seal');
  return group;
}

function syncHeldStamp(show) {
  if (!heldStamp) heldStamp = makeHeldStamp();
  const want = !!(show && seal.carried && walker && walker.view === 'first');
  if (want && heldStamp.parent !== camera) camera.add(heldStamp);
  else if (!want && heldStamp.parent) heldStamp.parent.remove(heldStamp);
}

const SEAL_HOME = { x: 17.5, z: 12.5 };
// André explore-mode home: 2-1 (world x = mx(2.5) = 17.5), clear of the sleep pod.
const SEAL_HOME_ANDRE = { x: 17.5, z: 3.55, floor: 1 };
const SEAL_SHOW_SCALE = 3;
// World-space half-thickness when the stamp lies on its side (long axis horizontal).
const SEAL_GROUND_HALF = 0.034 * 0.5 * SEAL_SHOW_SCALE;

function sealHomeRoom() {
  if (isTowerViewMode()) return '高塔1层内圈';
  return isFloor2Explore() ? '2-1' : '1-4';
}

function sealHomePose() {
  if (isFloor2Explore()) {
    return {
      x: SEAL_HOME_ANDRE.x,
      y: SEAL_HOME_ANDRE.floor * FLOOR_H,
      z: SEAL_HOME_ANDRE.z,
      floor: SEAL_HOME_ANDRE.floor,
      hover: false,
    };
  }
  const spot = hoverPoint('1-4') || { x: SEAL_HOME.x, y: 0.72, z: SEAL_HOME.z };
  return { x: spot.x, y: spot.y, z: spot.z, floor: 0, hover: true };
}

function poseSealToken(mesh, x, supportY, z, { hover = false } = {}) {
  if (!mesh) return;
  // Lie flat: long axis along +X, resting on a face so it does not clip the floor.
  mesh.rotation.set(0, 0, Math.PI / 2);
  mesh.position.set(x, hover ? supportY : supportY + SEAL_GROUND_HALF + 0.002, z);
}

function moveSealToHome() {
  if (!seal.token || seal.carried || findPackSlot('seal') >= 0) return;
  if (isTowerViewMode()) {
    moveSealToTowerFloor1();
    return;
  }
  const home = sealHomePose();
  const parent = reality?.floorGroups?.[home.floor];
  if (!parent) return;
  if (seal.token.parent !== parent) parent.add(seal.token);
  poseSealToken(seal.token, home.x, home.y, home.z, { hover: home.hover });
  seal.token.visible = true;
  seal.parked = sealHomeRoom();
}

/** Place the loose seal on tower floor-1 inner-ring center (tower view). */
function moveSealToTowerFloor1() {
  if (!seal.token || seal.carried || findPackSlot('seal') >= 0) return;
  if (!towerComplex?.root) return;
  const y = TOWER_BASE_Y;
  if (seal.token.parent !== towerComplex.root) towerComplex.root.add(seal.token);
  poseSealToken(seal.token, TOWER_CENTER_X, y, TOWER_CENTER_Z, { hover: false });
  seal.token.visible = true;
  seal.parked = 'tower-1';
}

function placeRoomSeal() {
  const group = buildInkSeal();
  group.traverse((obj) => {
    if (obj.isMesh) {
      obj.raycast = () => {};
      markSolid(obj);
    }
  });
  const pick = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.28), pickMat);
  pick.position.set(0, 0, 0);
  pick.userData = { type: 'seal' };
  markVisual(pick);
  group.add(pick);
  pickList.push(pick);
  group.scale.setScalar(SEAL_SHOW_SCALE);
  const spot = hoverPoint('1-4') || { x: SEAL_HOME.x, y: 0.72, z: SEAL_HOME.z };
  poseSealToken(group, spot.x, spot.y, spot.z, { hover: true });
  reality.floorGroups[0].add(group);
  seal.token = group;
  seal.parked = '1-4';
}
placeRoomSeal();

const meteor = {
  stones: [],
  stone: null,
  progress: 0,
  last: null,
  active: false,
  silenced: false,
};
const doorState = {
  used16: false,
  open16At: null,
  open16Doll: null,
  used16Dolls: new Set(),
  open32At: null,
  locked32: false,
  keyGone: false,
};
const barriers = [];
const keyItem = { carried: false, mesh: null, parked: null, held: null };
const potItem = { carried: false, mesh: null, parked: null, hand: null };
const lampItem = { carried: false, mesh: null, parked: null, hand: null, light: null };
const echoItems = { seal: null, key: null, pot: null, nuke: null, lamp: null };
const nuke = {
  code: String(Math.floor(Math.random() * 1000000)).padStart(6, '0'),
  armed: false,
  exploded: false,
  radSeconds: 0,
  lights: [],
  timer: 0,
  ctx: null,
  sirenOn: false,
  sirenTimer: 0,
  sirenOsc: null,
  sirenGain: null,
  cinematic: false,
  group: null,
  carried: false,
  shellCarried: false,
  shellDoorWarnUntil: 0,
  hovering: null,
  parked: null,
};
const solidState = {};
const volumeLists = { seal: [], key: [], pot: [], nuke: [] };
const carveDone = new Set();
const section = {
  on: false,
  y: 1.05,
  plane: new THREE.Plane(new THREE.Vector3(0, -1, 0), 1.05),
};
const SOLID_NAME = { seal: '印章', key: '钥匙', pot: '透析壶', nuke: '核弹' };
const docItem = { carried: false, held: null, heldMesh: null };
const docNet = { draft: false, uploaded: false, recordSeconds: 0, codes: [], uploadedCodes: [] };
const matchGame = {
  open: false,
  size: 0,
  levelId: null,
  cards: [],
  lock: false,
  resolveTimer: 0,
};
const terminalRecords = [];
let activeTerminal = null;
let heldBarrier = null;
let termView = 'desktop';

function glyphTexture() {
  return canvasTex((ctx) => {
    ctx.fillStyle = '#6a5b48';
    ctx.fillRect(0, 0, 64, 64);
    ctx.strokeStyle = '#f0ddb0';
    ctx.fillStyle = '#f0ddb0';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(18, 18, 10, 6, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(18, 18, 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(40, 14);
    ctx.lineTo(54, 20);
    ctx.lineTo(42, 26);
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(8, 46);
    ctx.lineTo(18, 38);
    ctx.lineTo(28, 46);
    ctx.lineTo(40, 36);
    ctx.lineTo(56, 48);
    ctx.stroke();
  });
}

function paperTexture() {
  return canvasTex((ctx) => {
    ctx.fillStyle = '#f4efe2';
    ctx.fillRect(0, 0, 64, 64);
    ctx.fillStyle = '#2a241c';
    ctx.fillRect(8, 10, 48, 3);
    ctx.fillRect(8, 18, 40, 2);
    ctx.fillRect(8, 24, 44, 2);
    ctx.fillRect(8, 30, 36, 2);
    ctx.fillRect(8, 36, 42, 2);
    ctx.fillStyle = '#8a3b2a';
    ctx.font = '700 10px sans-serif';
    ctx.fillText('破译', 8, 54);
  });
}

function placeMeteor(building) {
  const stone = new THREE.Mesh(
    meteorStoneGeometry(),
    new THREE.MeshLambertMaterial({ map: glyphTexture(), color: 0x8d7b66 }),
  );
  stone.userData.meteor = true;
  stone.raycast = () => {};
  markSolid(stone);
  const root = new THREE.Group();
  root.add(stone);
  const meteorPick = new THREE.Mesh(new THREE.SphereGeometry(0.62, 12, 10), pickMat);
  meteorPick.position.y = 0.55;
  meteorPick.userData = { type: 'meteor', building };
  markVisual(meteorPick);
  root.add(meteorPick);
  pickList.push(meteorPick);
  root.position.set(METEOR_MESH.x, METEOR_MESH.floorY, METEOR_MESH.z);
  building.floorGroups[2].add(root);
  meteor.stones.push({ stone, building, pick: meteorPick });
  if (building === reality) meteor.stone = stone;
}

// One sleep pod per doll room. Sized so a 1 m figure lies inside without clipping.
const POD_DEFS = [
  { room: '2-1', x: 17.5, z: 2.35, yaw: 0 },
  { room: '2-2', x: 10, z: 2.35, yaw: 0 },
  { room: '2-4', x: 17.5, z: 12.65, yaw: Math.PI },
  { room: '2-5', x: 12.5, z: 12.65, yaw: Math.PI },
  { room: '2-6', x: 7.5, z: 12.65, yaw: Math.PI },
  { room: '2-7', x: 2.5, z: 12.65, yaw: Math.PI },
];
const POD_LEN = 1.32;
const POD_WID = 0.56;
const POD_H = 0.44;
const POD_MATTRESS_Y = 0.13;
const POD_BODY_Y = 0.055; // lift above mattress so back/hair do not sink into the bed
const POD_FEET_X = -0.44; // feet toward -X so the torso sits near the tub center
const POD_R = Math.hypot(POD_LEN, POD_WID) * 0.5;
const podRecords = [];
const dollVitals = new Map();
let lastVitalWorldSec = null;
let lastRadStatusAt = 0;

function vitalsOf(id = currentDoll) {
  if (!dollVitals.has(id)) dollVitals.set(id, freshVitals());
  return dollVitals.get(id);
}

function playerImmobile() {
  const vitals = vitalsOf();
  return !canAct(vitals) || walker?.podIndex >= 0;
}

function makePodModel(index, def, interactive) {
  const pod = new THREE.Group();
  const shellMat = new THREE.MeshLambertMaterial({ color: 0xc9d2da });
  const mattressMat = new THREE.MeshLambertMaterial({ color: 0xe8eef3 });
  // Outer tub: thin walls leave a tight inner cavity for the doll.
  const base = new THREE.Mesh(new THREE.BoxGeometry(POD_LEN + 0.06, 0.08, POD_WID + 0.06), shellMat);
  base.position.y = 0.04;
  base.raycast = () => {};
  if (interactive) markSolid(base);
  const wallL = new THREE.Mesh(new THREE.BoxGeometry(POD_LEN + 0.06, POD_H, 0.04), shellMat);
  wallL.position.set(0, POD_H * 0.5, -(POD_WID * 0.5 + 0.02));
  wallL.raycast = () => {};
  if (interactive) markSolid(wallL);
  const wallR = wallL.clone();
  wallR.position.z = POD_WID * 0.5 + 0.02;
  wallR.raycast = () => {};
  if (interactive) markSolid(wallR);
  const wallHead = new THREE.Mesh(new THREE.BoxGeometry(0.04, POD_H, POD_WID + 0.08), shellMat);
  wallHead.position.set(POD_LEN * 0.5 + 0.01, POD_H * 0.5, 0);
  wallHead.raycast = () => {};
  if (interactive) markSolid(wallHead);
  const wallFoot = wallHead.clone();
  wallFoot.position.x = -(POD_LEN * 0.5 + 0.01);
  wallFoot.raycast = () => {};
  if (interactive) markSolid(wallFoot);
  const mattress = new THREE.Mesh(new THREE.BoxGeometry(POD_LEN - 0.04, 0.05, POD_WID - 0.04), mattressMat);
  mattress.position.y = POD_MATTRESS_Y;
  mattress.raycast = () => {};
  if (interactive) markSolid(mattress);
  const lidPivot = new THREE.Group();
  lidPivot.position.set(0, POD_H - 0.01, -(POD_WID * 0.5 + 0.02));
  const glass = new THREE.Mesh(
    new THREE.BoxGeometry(POD_LEN - 0.02, 0.03, POD_WID + 0.04),
    new THREE.MeshLambertMaterial({
      color: 0x9ad7ec,
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
    }),
  );
  glass.position.set(0, 0.015, POD_WID * 0.5 + 0.02);
  glass.raycast = () => {};
  if (interactive) markSolid(glass);
  lidPivot.add(glass);
  pod.add(base, wallL, wallR, wallHead, wallFoot, mattress, lidPivot);
  pod.position.set(def.x, 5, def.z);
  pod.rotation.y = def.yaw || 0;
  pod.userData = {
    type: 'pod',
    index,
    room: def.room,
    open: false,
    lid: lidPivot,
    kg: POD_KG,
    radius: POD_R,
  };
  if (interactive) {
    const lidPick = new THREE.Mesh(new THREE.BoxGeometry(POD_LEN, 0.08, POD_WID + 0.08), pickMat);
    lidPick.position.set(0, POD_H + 0.02, 0);
    lidPick.userData = { type: 'pod-lid', index, pod };
    markVisual(lidPick);
    pod.add(lidPick);
    pickList.push(lidPick);
    const bedPick = new THREE.Mesh(new THREE.BoxGeometry(POD_LEN - 0.08, 0.2, POD_WID - 0.08), pickMat);
    bedPick.position.set(0, POD_MATTRESS_Y + 0.08, 0);
    bedPick.userData = { type: 'pod-bed', index, pod };
    markVisual(bedPick);
    pod.add(bedPick);
    pickList.push(bedPick);
  }
  return pod;
}

function setPodOpen(pod, open) {
  if (!pod) return;
  pod.userData.open = !!open;
  if (pod.userData.lid) pod.userData.lid.rotation.x = open ? -1.15 : 0;
}

function ownPodIndex(dollId = currentDoll) {
  const room = dollById(dollId).room;
  return POD_DEFS.findIndex((def) => def.room === room);
}

function podWorldPose(pod) {
  if (!pod) return null;
  const floorY = pod.position.y;
  return {
    x: pod.position.x,
    y: floorY,
    z: pod.position.z,
    yaw: pod.rotation.y,
    mattressY: floorY + POD_MATTRESS_Y + POD_BODY_Y,
  };
}

// Standing figure: up +Y, face +Z. Lie on back with feet→head along the pod's +X.
function podLieQuaternion(podYaw) {
  const qx = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
  const qy = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -Math.PI / 2);
  const podQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), podYaw);
  return podQ.multiply(qy.multiply(qx));
}

function podFeetWorld(pod) {
  const pose = podWorldPose(pod);
  if (!pose) return null;
  const local = new THREE.Vector3(POD_FEET_X, POD_MATTRESS_Y + POD_BODY_Y, 0);
  local.applyAxisAngle(new THREE.Vector3(0, 1, 0), pose.yaw);
  return {
    x: pose.x + local.x,
    y: pose.y + local.y,
    z: pose.z + local.z,
    yaw: pose.yaw,
    mattressY: pose.mattressY,
  };
}

function lockWalkerInPod() {
  if (!walker || walker.pose !== 'pod' || walker.podIndex < 0) return null;
  const pod = podRecords[walker.podIndex];
  const feet = podFeetWorld(pod);
  if (!feet) return null;
  // Freeze the body on the mattress. Look yaw/pitch stay free for the camera only.
  walker.pos.set(feet.x, pod.position.y, feet.z);
  const pivots = walker.group?.userData?.pivots;
  if (pivots) {
    pivots.legL.rotation.set(0, 0, 0);
    pivots.legR.rotation.set(0, 0, 0);
    pivots.armL.rotation.set(0, 0, 0);
    pivots.armR.rotation.set(0, 0, 0);
  }
  walker.gait = 0;
  return feet;
}

function enterSleepPod(index) {
  if (!walker || walker.building !== reality) {
    setStatus('只能在现实建筑里进入休眠仓');
    return;
  }
  const pod = podRecords[index];
  if (!pod) return;
  const vitals = vitalsOf();
  const own = ownPodIndex();
  if (!canAct(vitals) && index !== own) {
    setStatus('濒死状态只能进入自己房间的休眠仓');
    return;
  }
  if (!pod.userData.open) {
    setStatus('先打开仓盖，再点击仓内躺入');
    return;
  }
  if (walker.podIndex === index) {
    exitSleepPod('已从休眠仓坐起');
    return;
  }
  if (walker.podIndex >= 0) exitSleepPod(null);
  walker.podIndex = index;
  walker.pose = 'pod';
  walker.yaw = pod.rotation.y + Math.PI;
  walker.pitch = 1.05;
  walker.eye = 0.18;
  walker.orbitYaw = pod.rotation.y;
  walker.orbitPitch = -0.55;
  lockWalkerInPod();
  setWalkerView('first');
  setStatus(index === own
    ? (vitals.dying
      ? `已躺入自己的休眠仓。关上仓盖，修复满 8 小时可恢复`
      : '已躺入休眠仓。关上仓盖可隔绝辐射')
    : '已躺入休眠仓。关上仓盖可隔绝辐射（修复仅限自己房间的仓）');
}

function exitSleepPod(message) {
  if (!walker || walker.podIndex == null || walker.podIndex < 0) return;
  const pod = podRecords[walker.podIndex];
  const pose = podWorldPose(pod);
  walker.podIndex = -1;
  walker.pose = 'stand';
  walker.eye = EYE_HEIGHT;
  walker.pitch = 0;
  if (pose) {
    // Stand just beside the pod so the figure is not inside the tub.
    const side = Math.sin(pose.yaw) >= 0 ? 1 : -1;
    walker.pos.set(
      pose.x + Math.cos(pose.yaw) * 0.05 + side * Math.sin(pose.yaw) * 0.55,
      pose.y,
      pose.z - Math.sin(pose.yaw) * 0.05 + side * Math.cos(pose.yaw) * 0.55,
    );
  }
  setPose('stand');
  if (message) setStatus(message);
}

function deliverDyingToOwnPod() {
  if (!walker || walker.building !== reality) return;
  const vitals = vitalsOf();
  vitals.health = 0;
  vitals.dying = true;
  syncHealthBar();
  if (walker.podIndex >= 0) return;
  const index = ownPodIndex();
  const pod = podRecords[index];
  if (!pod) return;
  setPodOpen(pod, true);
  const pose = podWorldPose(pod);
  const side = pose.yaw === 0 ? 0.62 : -0.62;
  walker.pos.set(
    pose.x + Math.sin(pose.yaw) * side,
    pose.y,
    pose.z + Math.cos(pose.yaw) * side,
  );
  walker.yaw = pose.yaw;
  walker.pose = 'stand';
  walker.eye = EYE_HEIGHT;
  setWalkerView('first');
  syncHealthBar();
  setStatus('濒死：血量已归零，已到自己的休眠仓旁。点仓内躺入并关上仓盖，修复 8 小时');
}

function meteorRadiating() {
  if (meteor.silenced) return false;
  const covered = barriers.some((barrier) => barrier.form === 'film' && barrier.host === 'meteor');
  return !covered;
}

function podSealedForWalker() {
  if (!walker || walker.podIndex == null || walker.podIndex < 0) return false;
  const pod = podRecords[walker.podIndex];
  return !!(pod && !pod.userData.open);
}

function paintRoundRect(ctx, x, y, w, h, r) {
  const radius = Math.max(0, Math.min(r, h * 0.5, w * 0.5));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function syncHealthBar() {
  const data = walker?.group?.userData;
  const canvas = data?.healthCanvas;
  const texture = data?.healthTexture;
  const mesh = data?.healthMesh;
  if (!canvas || !texture || !mesh) return;
  const healthRoot = data.healthRoot;
  // Tower has no radiation / vitals UI — hide the floating health bar.
  if (isTowerDoll(currentDoll) || (walker && pointInTower(walker.pos.x, walker.pos.z, walker.pos.y))) {
    mesh.visible = false;
    if (healthRoot) healthRoot.visible = false;
    return;
  }
  if (healthRoot) healthRoot.visible = true;
  const vitals = vitalsOf();
  const health = vitals.dying ? 0 : Math.max(0, Math.min(1, vitals.health));
  const key = `${vitals.dying ? 1 : 0}:${health.toFixed(4)}`;
  if (data.healthDrawn === key) {
    mesh.visible = true;
    return;
  }
  data.healthDrawn = key;
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  // Track uses a milder corner radius (not a full pill).
  paintRoundRect(ctx, 2, 2, w - 4, h - 4, Math.min(5, h * 0.28));
  ctx.fillStyle = health <= 0.0005 ? '#4a1818' : '#14181c';
  ctx.fill();
  const innerW = w - 10;
  const innerH = h - 8;
  const fillW = innerW * health;
  if (fillW > 0.5) {
    paintRoundRect(ctx, 5, 4, fillW, innerH, Math.min(4, innerH * 0.28));
    ctx.fillStyle = '#3dff7a';
    ctx.fill();
  }
  texture.needsUpdate = true;
  mesh.visible = true;
}

function updateVitalsAndRadiation(dtWorld) {
  if (!walker || !realMode) {
    const badge = document.getElementById('radBadge');
    if (badge) badge.hidden = true;
    syncHealthBar();
    return;
  }
  const vitals = vitalsOf();
  const sealed = podSealedForWalker() || playerShielded();
  const radiating = meteorRadiating();
  const inTower = isTowerDoll(currentDoll)
    || pointInTower(walker.pos.x, walker.pos.z, walker.pos.y + 0.5);
  // High tower is radiation-free: no exposure, no rad HUD, no health bar.
  const zone = inTower
    ? null
    : radiationZone(mx(walker.pos.x), walker.pos.z, walker.pos.y + 0.5, radiating);
  const beforeDying = vitals.dying;
  Object.assign(vitals, tickRadiationExposure(vitals, zone, sealed ? 0 : dtWorld, sealed));
  if (!beforeDying && vitals.dying) deliverDyingToOwnPod();
  const own = ownPodIndex();
  // Healing only while lying in the own pod with the lid closed.
  if (walker.podIndex === own && walker.podIndex >= 0 && podSealedForWalker()) {
    Object.assign(vitals, tickPodHeal(vitals, dtWorld, true));
    if (beforeDying && !vitals.dying) setStatus('休眠修复完成，健康已恢复至 100%');
  }
  const badge = document.getElementById('radBadge');
  if (badge) {
    const show = !!(zone && !sealed);
    badge.hidden = !show;
    if (show) badge.textContent = zone === 'strong' ? '☢ 强辐射' : '☢ 弱辐射';
    badge.classList.toggle('is-weak', zone === 'weak');
  }
  const mark = walker?.group?.userData?.rad;
  if (mark) mark.visible = !!(zone && !sealed && walker.view === 'god');
  syncHealthBar();

  // Armed nuke cooks in any radiation zone for 60s, then detonates.
  if (nuke.armed && !nuke.exploded && walker.building === reality) {
    const exposed = armedNukeInRadiation();
    const tick = nukeRadTick(true, exposed, nuke.radSeconds || 0, dtWorld);
    nuke.radSeconds = tick.seconds;
    if (tick.blast) detonateNuke();
  }
}

function armedNukeInRadiation() {
  if (!nuke.armed || nuke.exploded || !meteorRadiating()) return false;
  if (barriers.some((b) => b.form === 'film' && b.host === 'nuke-shell')) return false;
  const packNuke = findPackSlot('nuke') >= 0 || findPackSlot('shell') >= 0;
  if (packNuke && walker) {
    return !!radiationZone(mx(walker.pos.x), walker.pos.z, walker.pos.y + 0.5, true);
  }
  const nukePos = nuke.group && !nuke.shellCarried
    ? nuke.group.position
    : (nuke.core && !nuke.carried && !nuke.seated ? nuke.core.position : null);
  if (!nukePos) return false;
  return !!radiationZone(mx(nukePos.x), nukePos.z, nukePos.y, true);
}

function detonateNuke() {
  if (nuke.exploded || nuke.cinematic) return;
  const origin = (nuke.group?.visible ? nuke.group.position.clone() : null)
    || (nuke.core?.visible ? nuke.core.position.clone() : null)
    || (walker ? walker.pos.clone() : new THREE.Vector3(7.5, 0.6, 12.5));
  origin.y = Math.max(origin.y, 0.6);
  nuke.exploded = true;
  nuke.armed = false;
  nuke.radSeconds = 0;
  stopNukeSiren();
  // Remove from backpack.
  for (let i = backpack.slots.length - 1; i >= 0; i -= 1) {
    const entry = backpack.slots[i];
    if (entry?.type === 'nuke' || entry?.type === 'shell') removeFromBackpack(i);
  }
  if (nuke.group) {
    nuke.group.visible = false;
    if (nuke.group.parent) nuke.group.parent.remove(nuke.group);
  }
  if (nuke.core) {
    nuke.core.visible = false;
    if (nuke.core.parent) nuke.core.parent.remove(nuke.core);
  }
  nuke.carried = false;
  nuke.shellCarried = false;
  nuke.seated = false;
  for (const doll of DOLLS) {
    const v = vitalsOf(doll.id);
    v.health = 0;
    v.dying = true;
    v.incapacitated = true;
    v.healSec = 0;
  }
  syncBackpackUi();
  syncHealthBar();
  setStatus('核弹起爆——切换至爆炸画面');
  playNukeMushroomCinematic(origin);
}

function forceIntoOwnPodSealed() {
  if (!walker) return;
  if (walker.building !== reality && reality) walker.building = reality;
  const vitals = vitalsOf();
  vitals.health = 0;
  vitals.dying = true;
  vitals.incapacitated = true;
  const index = ownPodIndex();
  const pod = podRecords[index];
  if (!pod) {
    deliverDyingToOwnPod();
    return;
  }
  walker.podIndex = index;
  walker.pose = 'pod';
  walker.yaw = pod.rotation.y + Math.PI;
  walker.pitch = 1.05;
  walker.eye = 0.18;
  walker.orbitYaw = pod.rotation.y;
  walker.orbitPitch = -0.55;
  lockWalkerInPod();
  setPodOpen(pod, false);
  setWalkerView('first');
  syncHealthBar();
}

function disposeNukeFxObject(obj) {
  if (!obj) return;
  obj.traverse?.((child) => {
    if (child.geometry) child.geometry.dispose();
    if (child.material) {
      if (Array.isArray(child.material)) child.material.forEach((m) => m.dispose());
      else child.material.dispose();
    }
  });
  if (obj.parent) obj.parent.remove(obj);
}

function playNukeMushroomCinematic(origin) {
  if (!reality) return;
  nuke.cinematic = true;
  const saved = {
    pos: camera.position.clone(),
    target: controls.target.clone(),
    fov: camera.fov,
    view: walker?.view || 'first',
  };
  controls.enabled = false;

  const cloud = new THREE.Group();
  cloud.position.copy(origin);
  reality.root.add(cloud);
  const fireMat = new THREE.MeshBasicMaterial({
    color: 0xffe08a, transparent: true, opacity: 0.95, depthWrite: false,
  });
  const smokeMat = new THREE.MeshBasicMaterial({
    color: 0xb8a070, transparent: true, opacity: 0.72, depthWrite: false,
  });
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 1.1, 1.2, 18, 1, true), fireMat.clone());
  stem.position.y = 0.6;
  const cap = new THREE.Mesh(new THREE.SphereGeometry(1.1, 22, 14), smokeMat.clone());
  cap.scale.set(1.7, 0.55, 1.7);
  cap.position.y = 1.35;
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(1.2, 0.28, 10, 28),
    smokeMat.clone(),
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 1.25;
  const puffs = [];
  for (let i = 0; i < 10; i += 1) {
    const puff = new THREE.Mesh(
      new THREE.SphereGeometry(0.35 + (i % 3) * 0.12, 10, 8),
      smokeMat.clone(),
    );
    const a = (i / 10) * Math.PI * 2;
    puff.position.set(Math.cos(a) * 0.9, 1.2, Math.sin(a) * 0.9);
    puffs.push(puff);
    cloud.add(puff);
  }
  cloud.add(stem, cap, ring);

  const light = new THREE.PointLight(0xfff0c0, 14, 48, 2);
  light.position.copy(origin);
  light.position.y += 1.2;
  reality.root.add(light);
  const flash = new THREE.Mesh(
    new THREE.SphereGeometry(0.5, 16, 12),
    new THREE.MeshBasicMaterial({ color: 0xfff8e0, transparent: true, opacity: 1, depthWrite: false }),
  );
  flash.position.copy(origin);
  reality.root.add(flash);

  try {
    const ctx = audioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(110, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(24, ctx.currentTime + 2.4);
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.4, ctx.currentTime + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 2.6);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 2.7);
  } catch (_) {
    /* audio optional */
  }

  reality.root.updateWorldMatrix(true, false);
  const worldOrigin = origin.clone().applyMatrix4(reality.root.matrixWorld);
  const duration = 4800;
  const start = performance.now();

  const animate = () => {
    const t = Math.min(1, (performance.now() - start) / duration);
    const rise = t * t;
    const grow = Math.min(1, t * 1.35);
    stem.scale.set(1 + grow * 1.8, 1 + grow * 4.5, 1 + grow * 1.8);
    stem.position.y = 0.6 + rise * 4.2;
    stem.material.opacity = Math.max(0, 0.9 * (1 - t * 0.55));
    cap.scale.set(1.7 + grow * 5.5, 0.55 + grow * 1.1, 1.7 + grow * 5.5);
    cap.position.y = 1.35 + rise * 7.2;
    cap.material.opacity = Math.max(0, 0.8 * (1 - t * 0.45));
    ring.scale.setScalar(1 + grow * 4.2);
    ring.position.y = 1.25 + rise * 6.8;
    ring.material.opacity = Math.max(0, 0.65 * (1 - t * 0.5));
    for (let i = 0; i < puffs.length; i += 1) {
      const puff = puffs[i];
      const a = (i / puffs.length) * Math.PI * 2 + t * 0.8;
      const rad = 0.9 + grow * 4.5;
      puff.position.set(Math.cos(a) * rad, 1.2 + rise * 7 + (i % 3) * 0.25, Math.sin(a) * rad);
      puff.scale.setScalar(1 + grow * 3.2);
      puff.material.opacity = Math.max(0, 0.7 * (1 - t * 0.55));
    }
    flash.scale.setScalar(1 + t * 22);
    flash.material.opacity = Math.max(0, 1 - t * 1.4);
    light.intensity = 14 * Math.max(0, 1 - t);
    light.position.y = origin.y + 1.2 + rise * 5;

    const ang = -0.4 + t * 0.85;
    const dist = 16 - t * 3;
    const height = worldOrigin.y + 4 + t * 7;
    camera.position.set(
      worldOrigin.x + Math.cos(ang) * dist,
      height,
      worldOrigin.z + Math.sin(ang) * dist,
    );
    camera.fov = 52;
    camera.updateProjectionMatrix();
    controls.target.set(worldOrigin.x, worldOrigin.y + 2 + rise * 5, worldOrigin.z);
    camera.lookAt(controls.target);
    camera.up.set(0, 1, 0);

    if (t < 1) {
      requestAnimationFrame(animate);
      return;
    }
    disposeNukeFxObject(cloud);
    disposeNukeFxObject(light);
    disposeNukeFxObject(flash);
    nuke.cinematic = false;
    forceIntoOwnPodSealed();
    if (saved.fov) {
      camera.fov = EYE_FOV;
      camera.updateProjectionMatrix();
    }
    syncWalkerCamera();
    setStatus('核弹已爆炸。你在休眠仓内躺着，仓盖已关上——修复满 8 小时可恢复');
  };
  requestAnimationFrame(animate);
}

function rigidCirclesAt(floorY) {
  const list = [];
  const sameFloor = (y) => Math.abs((y || 0) - floorY) < 2.4;
  if (nuke.group?.visible && !nuke.shellCarried && sameFloor(nuke.group.position.y)) {
    list.push({ x: nuke.group.position.x, z: nuke.group.position.z, r: NUKE_SHELL_R + 0.05 });
  }
  if (nuke.core?.visible && !nuke.carried && !nuke.seated && sameFloor(nuke.core.position.y)) {
    list.push({ x: nuke.core.position.x, z: nuke.core.position.z, r: NUKE_CORE_R + 0.08 });
  }
  if (potItem.mesh?.visible && !potItem.carried && sameFloor(potItem.mesh.position.y)) {
    list.push({ x: potItem.mesh.position.x, z: potItem.mesh.position.z, r: 0.18 });
  }
  for (const barrier of barriers) {
    if (barrier.form !== 'ball' || barrier.carried || !barrier.mesh?.visible) continue;
    if (!sameFloor(barrier.mesh.position.y)) continue;
    list.push({ x: barrier.mesh.position.x, z: barrier.mesh.position.z, r: 0.12 });
  }
  for (const pod of podRecords) {
    if (!sameFloor(pod.position.y)) continue;
    list.push({ x: pod.position.x, z: pod.position.z, r: POD_R * 0.72 });
  }
  const meteorHere = meteor.stones.find((entry) => entry.building === (walker?.building || reality));
  if (meteorHere?.stone && sameFloor(METEOR_MESH.floorY)) {
    list.push({
      x: METEOR_MESH.x,
      z: METEOR_MESH.z,
      r: 0.45 * (meteorHere.stone.scale?.x || 1),
    });
  }
  return list;
}

function clearSpawnFromRigids(x, z, floorY) {
  let px = x;
  let pz = z;
  for (let pass = 0; pass < 6; pass += 1) {
    let moved = false;
    for (const circle of rigidCirclesAt(floorY)) {
      const shoved = shoveFromCircle(px, pz, circle.x, circle.z, circle.r + BODY_R + 0.02);
      if (shoved.pushed) {
        px = shoved.x;
        pz = shoved.z;
        moved = true;
      }
    }
    if (!moved) break;
  }
  return { x: px, z: pz };
}

function resolvePodPush(feet) {
  if (!walker || walker.building !== reality || walker.podIndex >= 0) return;
  const floor = Math.max(0, Math.min(2, Math.floor((feet.y + 0.05) / FLOOR_H)));
  if (floor !== 1) return;
  for (const pod of podRecords) {
    const dx = pod.position.x - feet.x;
    const dz = pod.position.z - feet.z;
    const dist = Math.hypot(dx, dz) || 0.0001;
    const need = POD_R * 0.72 + BODY_R - dist;
    if (need <= 0) continue;
    const push = need + 0.01;
    const moved = slideRadius(
      pod.position.x,
      pod.position.z,
      (dx / dist) * push,
      (dz / dist) * push,
      floor,
      reality.doors,
      POD_R * 0.55,
      POD_WID + 0.08,
    );
    const shift = Math.hypot(moved.x - pod.position.x, moved.z - pod.position.z);
    pod.position.x = moved.x;
    pod.position.z = moved.z;
    if (shift + 1e-4 < push * 0.55) {
      const leftX = pod.position.x - feet.x;
      const leftZ = pod.position.z - feet.z;
      const left = Math.hypot(leftX, leftZ) || 0.0001;
      const minDist = POD_R * 0.72 + BODY_R;
      feet.x = pod.position.x - (leftX / left) * minDist;
      feet.z = pod.position.z - (leftZ / left) * minDist;
    }
  }
}

function placeWorldProps() {
  placeMeteor(reality);

  for (const label of ['1-1', '1-4', '1-5']) {
    const spot = hoverPoint(label);
    const side = HOVER_RADIUS * 2;
    const pad = new THREE.Mesh(
      new THREE.PlaneGeometry(side, side),
      new THREE.MeshLambertMaterial({ color: 0xf4f7fb, side: THREE.DoubleSide }),
    );
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(spot.x, 0.04, spot.z);
    pad.raycast = () => {};
    markSolid(pad);
    reality.floorGroups[0].add(pad);
  }

  const key = makeKeyModel();
  const keySpot = hoverPoint('1-5');
  key.position.set(keySpot.x, keySpot.y, keySpot.z);
  key.traverse((obj) => {
    if (obj.isMesh) markSolid(obj);
  });
  const keyPick = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.12, 0.12), pickMat);
  keyPick.userData = { type: 'key' };
  markVisual(keyPick);
  key.add(keyPick);
  pickList.push(keyPick);
  reality.floorGroups[0].add(key);
  keyItem.mesh = key;

  POD_DEFS.forEach((def, index) => {
    const pod = makePodModel(index, def, true);
    reality.floorGroups[1].add(pod);
    podRecords.push(pod);
  });

  const pot = makePotModel(true);
  // Room 2-5, clear of the sleep pod that occupies the middle.
  pot.position.set(14.2, 5.15, 13.9);
  const potPick = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 12), pickMat);
  potPick.userData = { type: 'pot' };
  markVisual(potPick);
  pot.add(potPick);
  pickList.push(potPick);
  reality.floorGroups[1].add(pot);
  potItem.mesh = pot;

  // Room 2-2 left (west / 2左): world x≈13.2, clear of the pod at x=10.
  const lamp = makeLampModel(true);
  lamp.position.set(13.2, 5.0, 1.85);
  const lampPick = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.22, 0.14), pickMat);
  lampPick.position.y = 0.1;
  lampPick.userData = { type: 'lamp' };
  markVisual(lampPick);
  lamp.add(lampPick);
  pickList.push(lampPick);
  reality.floorGroups[1].add(lamp);
  lampItem.mesh = lamp;
  syncLampLight();

  placeTerminals(reality);
}

function placeTerminals(building) {
  if (!building) return;
  // Terminals are only on floors 2 and 3. Floor 1 has none.
  for (const floor of [1, 2]) {
    for (const cell of cells()) {
      if (typeof cell.id === 'string' && ['I', 'II', 'III', 'IV'].includes(cell.id)) continue;
      const cx = (mx(cell.x0) + mx(cell.x1)) / 2;
      const south = cell.z0 < 5;
      const cz = south ? cell.z0 + 0.7 : cell.z1 - 0.7;
      const term = new THREE.Group();
      const desk = new THREE.Mesh(
        new THREE.BoxGeometry(0.9, 0.75, 0.42),
        new THREE.MeshLambertMaterial({ color: 0x2c343c }),
      );
      desk.position.y = 0.38;
      desk.raycast = () => {};
      markSolid(desk);
      const screen = new THREE.Mesh(
        new THREE.BoxGeometry(0.62, 0.4, 0.04),
        new THREE.MeshLambertMaterial({ color: 0x173c32 }),
      );
      screen.position.set(0, 0.95, south ? 0.12 : -0.12);
      screen.rotation.x = south ? -0.25 : 0.25;
      screen.raycast = () => {};
      markSolid(screen);
      term.add(desk, screen);
      const termPick = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.15, 0.5), pickMat);
      termPick.position.y = 0.55;
      termPick.userData = { type: 'terminal', floor: floor + 1, building };
      // Keep terminal hits pickable even when that floor's decoration is filtered out.
      termPick.userData.kind = 'pick';
      markVisual(termPick);
      term.add(termPick);
      pickList.push(termPick);
      term.position.set(cx, floor * FLOOR_H, cz);
      building.floorGroups[floor].add(term);
      terminalRecords.push({ group: term, pick: termPick, floor, cell: cell.id, building });
    }
  }
}
placeWorldProps();
placeNuke();
placeBarriers();
initItemSolids();
docNet.uploaded = false;
docNet.draft = false;
docNet.recordSeconds = 0;
docNet.codes = [];
docNet.uploadedCodes = [];

function makeNukeModel(forWorld) {
  const group = new THREE.Group();
  const metal = new THREE.MeshLambertMaterial({ color: 0xc5ced6 });
  const shellMat = new THREE.MeshLambertMaterial({
    color: 0xb7c3ce, transparent: true, opacity: 0.34, depthWrite: false, side: THREE.DoubleSide,
  });
  // Double-sided transparency otherwise recompiles the shader on every frame and freezes the view.
  shellMat.forceSinglePass = true;
  const halfA = new THREE.Group();
  const halfB = new THREE.Group();
  const addHemisphere = (parent, phiStart) => {
    const shell = new THREE.Mesh(
      new THREE.SphereGeometry(NUKE_SHELL_R, 18, 12, phiStart, Math.PI),
      shellMat,
    );
    shell.userData.hollowShell = true;
    const cage = new THREE.Mesh(
      new THREE.SphereGeometry(NUKE_SHELL_R, 8, 6, phiStart, Math.PI),
      new THREE.MeshBasicMaterial({ color: 0xe7eef4, wireframe: true }),
    );
    cage.userData.hollowShell = true;
    parent.add(shell, cage);
    if (forWorld) {
      const pick = new THREE.Mesh(
        new THREE.SphereGeometry(NUKE_SHELL_R + 0.02, 10, 8, phiStart, Math.PI),
        pickMat,
      );
      pick.userData = { type: 'shell' };
      markVisual(pick);
      parent.add(pick);
      pickList.push(pick);
    }
  };
  addHemisphere(halfA, 0);
  addHemisphere(halfB, Math.PI);
  group.add(halfA, halfB);
  group.userData.halfA = halfA;
  group.userData.halfB = halfB;
  for (let i = 0; i < 3; i += 1) {
    const angle = (i / 3) * Math.PI * 2;
    const dir = new THREE.Vector3(Math.cos(angle), 0.15, Math.sin(angle)).normalize();
    const parent = dir.z >= 0 ? halfA : halfB;
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.48, 8), metal);
    strut.userData.hollowShell = true;
    strut.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    strut.position.copy(dir).multiplyScalar(0.34);
    parent.add(strut);
    const lamp = new THREE.Mesh(
      new THREE.SphereGeometry(0.035, 10, 8),
      new THREE.MeshLambertMaterial({ color: 0xff3344, emissive: 0xff2233, emissiveIntensity: 0.8 }),
    );
    lamp.position.copy(dir).multiplyScalar(NUKE_SHELL_R + 0.02);
    lamp.userData.lamp = true;
    lamp.userData.hollowShell = true;
    parent.add(lamp);
    if (forWorld) nuke.lights.push(lamp);
  }
  const coreGroup = new THREE.Group();
  const core = new THREE.Mesh(
    new THREE.SphereGeometry(NUKE_CORE_R, 20, 14),
    new THREE.MeshLambertMaterial({ color: 0x2a3036 }),
  );
  core.userData.solidCore = true;
  core.userData.volume = true;
  core.raycast = () => {};
  coreGroup.add(core);
  coreGroup.userData.volumeMesh = core;
  group.userData.volumeMesh = core;
  group.userData.coreGroup = coreGroup;
  group.add(coreGroup);
  if (forWorld) {
    const corePick = new THREE.Mesh(new THREE.SphereGeometry(NUKE_CORE_R + 0.04, 12, 8), pickMat);
    corePick.userData = { type: 'nuke' };
    corePick.visible = false;
    markVisual(corePick);
    coreGroup.add(corePick);
    pickList.push(corePick);
    group.userData.corePick = corePick;
  }
  group.traverse((obj) => {
    if (!obj.isMesh || obj.userData.type) return;
    obj.raycast = () => {};
    if (forWorld) markSolid(obj);
  });
  return group;
}

function syncNukeCorePick() {
  const corePick = nuke.group?.userData?.corePick;
  if (!corePick) return;
  // Free core on the ground is always clickable. Seated core only while the shell is split.
  if (nuke.carried) corePick.visible = false;
  else if (!nuke.seated) corePick.visible = true;
  else corePick.visible = !!nuke.split;
}

function setNukeSplit(open) {
  if (!nuke.group) return;
  nuke.split = open;
  const halfA = nuke.group.userData.halfA;
  const halfB = nuke.group.userData.halfB;
  if (halfA) halfA.position.x = open ? 0.46 : 0;
  if (halfB) halfB.position.x = open ? -0.46 : 0;
  syncNukeCorePick();
  sampleShell();
  setStatus(open ? '金属外壳已拆成两半，支架跟着外壳分开，可以取出里面的核弹' : '金属外壳已合上');
}

function assembleNukeInPack() {
  const shellSlot = findPackSlot('shell');
  const nukeSlot = findPackSlot('nuke');
  if (shellSlot < 0 || nukeSlot < 0 || !nuke.group || !nuke.core) return false;
  removeFromBackpack(nukeSlot);
  nuke.carried = false;
  nuke.seated = true;
  nuke.hovering = null;
  if (nuke.core.parent !== nuke.group) nuke.group.add(nuke.core);
  nuke.core.position.set(0, 0, 0);
  nuke.core.visible = true;
  setNukeSplit(false);
  syncBackpackUi();
  setStatus('核弹核心已装回外壳，在背包里合成整体。携带外壳仍无法穿过宽度小于 1.2 米的门');
  return true;
}

function placeNuke() {
  const group = makeNukeModel(true);
  group.position.set(7.5, NUKE_SHELL_R, 12.5);
  reality.floorGroups[0].add(group);
  nuke.group = group;
  nuke.core = group.userData.coreGroup;
  nuke.seated = true;
  nuke.split = false;
}

function barrierHosts() {
  const building = walker?.building || reality;
  const list = [];
  if (building === reality && nuke.group) {
    list.push({ id: 'nuke-shell', group: nuke.group, radius: NUKE_SHELL_R + 0.08, localY: 0 });
  }
  const meteorEntry = meteor.stones.find((entry) => entry.building === building);
  if (meteorEntry?.stone) {
    const group = meteorEntry.stone.parent || meteorEntry.stone;
    const scale = meteorEntry.stone.scale?.x || 1;
    list.push({
      id: 'meteor',
      group,
      radius: Math.max(0.55, 0.78 * scale),
      localY: 0.61 * (meteorEntry.stone.scale?.y || scale),
    });
  }
  if (building === reality) {
    if (seal.token && !seal.carried) list.push({ id: 'seal', group: seal.token, radius: 0.22, localY: 0 });
    if (keyItem.mesh && !keyItem.carried && !doorState.keyGone) {
      list.push({ id: 'key', group: keyItem.mesh, radius: 0.16, localY: 0 });
    }
    if (potItem.mesh && !potItem.carried) list.push({ id: 'pot', group: potItem.mesh, radius: 0.22, localY: 0 });
    if (nuke.core && !nuke.carried && !nuke.seated) {
      list.push({ id: 'nuke-core', group: nuke.core, radius: 0.18, localY: 0 });
    }
  }
  return list;
}

function makeBarrierRecord() {
  const mesh = new THREE.Group();
  const ball = new THREE.Mesh(
    new THREE.SphereGeometry(0.06, 18, 12),
    new THREE.MeshLambertMaterial({ color: 0x0a0a0a }),
  );
  ball.raycast = () => {};
  markSolid(ball);
  const pick = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), pickMat);
  pick.userData = { type: 'barrier' };
  markVisual(pick);
  mesh.add(ball, pick);
  pickList.push(pick);
  const film = new THREE.Mesh(
    new THREE.SphereGeometry(1, 28, 16),
    new THREE.MeshLambertMaterial({ color: 0x070707, side: THREE.DoubleSide }),
  );
  film.userData.blocksSight = true;
  film.castShadow = true;
  film.receiveShadow = true;
  sightMeshes.push(film);
  const filmPick = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), pickMat);
  filmPick.userData = { type: 'barrier-film' };
  markVisual(filmPick);
  film.add(filmPick);
  pickList.push(filmPick);
  film.visible = false;
  const record = { mesh, film, pick, filmPick, form: 'ball', host: null, carried: false, trapped: false, radius: 0.06 };
  pick.userData.barrier = record;
  filmPick.userData.barrier = record;
  return record;
}

function showBarrierForm(barrier) {
  const showBall = barrier.form === 'ball' && !barrier.carried;
  barrier.mesh.visible = showBall;
  barrier.film.visible = barrier.form === 'film';
  // Barrier balls may be created off-tree (e.g. the nuke wrap). Force child
  // visibility here so a recovered ball is actually visible in real mode.
  barrier.mesh.traverse((obj) => {
    if (!obj.isMesh) return;
    if (obj.userData?.type === 'barrier') {
      obj.visible = showBall;
      return;
    }
    if (obj.userData?.kind === 'solid') {
      obj.visible = showBall && !!realMode;
      return;
    }
    if (obj.userData?.kind === 'wire') {
      obj.visible = showBall && !realMode;
    }
  });
}

function coatHost(barrier, host, quiet) {
  const existing = barriers.find((item) => item !== barrier && item.form === 'film' && item.host === host.id);
  if (existing) {
    existing.form = 'ball';
    existing.trapped = true;
    existing.host = host.id;
    host.group.add(existing.mesh);
    existing.mesh.position.set(0.1, (host.localY || 0) + 0.08, 0.08);
    showBarrierForm(existing);
    if (!quiet) setStatus('内层屏障收回成小球，外层黑膜把小球和物体一起包住');
  } else if (!quiet) {
    setStatus('屏障贴在物体表面，变成双向隔绝的不透明黑膜');
  }
  barrier.form = 'film';
  barrier.host = host.id;
  barrier.trapped = false;
  barrier.carried = false;
  barrier.radius = host.radius;
  host.group.add(barrier.film);
  barrier.film.position.set(0, host.localY || 0, 0);
  barrier.film.scale.setScalar(host.radius);
  showBarrierForm(barrier);
  sampleBarriers();
}

function hostWorldPoint(host) {
  const point = new THREE.Vector3(0, host.localY || 0, 0);
  host.group.updateWorldMatrix(true, false);
  host.group.localToWorld(point);
  return point;
}

function clearThrowPath(worldPoint, ignoreHostId = null) {
  if (!walker?.building) return false;
  const root = walker.building.root;
  root.updateWorldMatrix(true, false);
  const eye = new THREE.Vector3(
    walker.pos.x,
    walker.pos.y + (walker.eye ?? EYE_HEIGHT),
    walker.pos.z,
  ).applyMatrix4(root.matrixWorld);
  if (barrierBlocksPoint(eye, worldPoint, ignoreHostId)) return false;
  const dir = worldPoint.clone().sub(eye);
  const dist = dir.length();
  if (dist < 0.2) return true;
  if (dist > 22) return false;
  raycaster.set(eye, dir.multiplyScalar(1 / dist));
  raycaster.far = Math.max(0.05, dist - 0.08);
  const blockers = [
    ...sightMeshes.filter((mesh) => {
      if (!isShown(mesh)) return false;
      // The film on the target itself should not block throwing onto that object.
      if (ignoreHostId) {
        const owner = barriers.find((item) => item.film === mesh || item.filmPick === mesh);
        if (owner?.host === ignoreHostId) return false;
      }
      return true;
    }),
    ...throwMeshes.filter((mesh) => isShown(mesh)),
  ];
  const hit = raycaster.intersectObjects(blockers, false)[0];
  raycaster.far = Infinity;
  return !hit;
}

function resolveBarrierHost(chosen) {
  if (!chosen) return null;
  const type = chosen.object.userData.type;
  let id = null;
  if (type === 'shell') id = 'nuke-shell';
  else if (type === 'nuke') id = 'nuke-core';
  else if (type === 'key') id = 'key';
  else if (type === 'pot') id = 'pot';
  else if (type === 'seal') id = 'seal';
  else if (type === 'meteor') id = 'meteor';
  else if (type === 'barrier-film') id = chosen.object.userData.barrier?.host || null;
  if (!id) return null;
  return barrierHosts().find((host) => host.id === id) || null;
}

function floorAlongRay(ray) {
  if (!walker?.building) return null;
  const root = walker.building.root;
  root.updateWorldMatrix(true, false);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const origin = ray.origin.clone().applyMatrix4(inv);
  const tip = ray.origin.clone().add(ray.direction).applyMatrix4(inv);
  const dir = tip.sub(origin);
  if (dir.lengthSq() < 1e-10) return null;
  dir.normalize();
  let best = null;
  for (let floor = 0; floor < FLOORS; floor += 1) {
    if (!visibleFloors.has(floor)) continue;
    const planeY = floor * FLOOR_H;
    if (Math.abs(dir.y) < 1e-8) continue;
    const t = (planeY - origin.y) / dir.y;
    if (t < 0.25 || t > 28) continue;
    const x = origin.x + dir.x * t;
    const z = origin.z + dir.z * t;
    const layoutX = mx(x);
    const inside = cells().some((cell) => (
      layoutX >= cell.x0 - 1e-4 && layoutX <= cell.x1 + 1e-4
      && z >= cell.z0 - 1e-4 && z <= cell.z1 + 1e-4
    ));
    if (!inside) continue;
    if (!best || t < best.t) best = { floor, x, z, y: planeY + 0.08, t };
  }
  return best;
}

function landBarrierBall(barrier, x, y, z, floor) {
  barrier.carried = false;
  barrier.form = 'ball';
  barrier.host = null;
  barrier.trapped = false;
  barrier.radius = 0.06;
  if (barrier.film?.parent) barrier.film.parent.remove(barrier.film);
  if (barrier.film) barrier.film.visible = false;
  syncHeldBarrier(true);
  walker.building.floorGroups[floor].add(barrier.mesh);
  barrier.mesh.position.set(x, y, z);
  showBarrierForm(barrier);
  sampleBarriers();
}

function throwBarrierAtHost(barrier, host) {
  const target = hostWorldPoint(host);
  if (!clearThrowPath(target, host.id)) {
    setStatus('中间有遮挡，屏障小球扔不过去');
    return false;
  }
  barrier.carried = false;
  syncHeldBarrier(true);
  coatHost(barrier, host, false);
  sampleBarriers();
  return true;
}

function throwBarrierToGround(barrier, floorHit) {
  const local = new THREE.Vector3(floorHit.x, floorHit.y, floorHit.z);
  const world = local.clone().applyMatrix4(walker.building.root.matrixWorld);
  if (!clearThrowPath(world)) {
    setStatus('中间有遮挡，屏障小球扔不过去');
    return false;
  }
  landBarrierBall(barrier, floorHit.x, floorHit.y, floorHit.z, floorHit.floor);
  setStatus('屏障小球已落到地面');
  return true;
}

function tryAimBarrierThrow(_chosen, _floorHit) {
  // Barrier use is backpack-only: open pack → 使用屏障 → choose a visible target.
  return false;
}

function takeBarrier(barrier, hitPoint = null) {
  if (!barrier) return;
  if (barrier.trapped) {
    setStatus('这颗屏障小球被外层黑膜盖住了');
    return;
  }
  if (barrier.carried || findPackSlot('barrier', barrier) >= 0) {
    setStatus('这颗屏障小球已在背包里，打开背包点「使用屏障」');
    setPackOpen(true);
    return;
  }
  if (!canPack('barrier')) {
    setStatus(packCount() >= BACKPACK_SLOTS
      ? '背包已满（最多 6 格）'
      : overweightMessage());
    return;
  }
  if (barrier.form === 'film') {
    if (!walker || !barrier.film) return;
    const center = new THREE.Vector3();
    barrier.film.getWorldPosition(center);
    const hand = new THREE.Vector3(walker.pos.x, walker.pos.y + 0.9, walker.pos.z)
      .applyMatrix4(walker.building.root.matrixWorld);
    const dist = hand.distanceTo(center);
    const nearHit = hitPoint ? hand.distanceTo(hitPoint) <= 1.45 : false;
    const nearSurface = Math.abs(dist - barrier.radius) <= 0.55;
    const nearShell = dist <= barrier.radius + 0.95 && dist >= Math.max(0.05, barrier.radius - 0.95);
    if (!(nearHit || nearSurface || nearShell)) {
      setStatus('要走近并点到黑膜表面，才能收起并放入背包');
      return;
    }
    const hostId = barrier.host;
    const floor = Math.max(0, Math.min(2, Math.floor((walker.pos.y + 0.05) / FLOOR_H)));
    const forward = lookLocal(walker.yaw, 0);
    barrier.form = 'ball';
    barrier.host = null;
    barrier.trapped = false;
    barrier.radius = 0.06;
    barrier.film.visible = false;
    if (barrier.film.parent) barrier.film.parent.remove(barrier.film);
    if (barrier.mesh.parent) barrier.mesh.parent.remove(barrier.mesh);
    walker.building.floorGroups[floor].add(barrier.mesh);
    barrier.mesh.position.set(
      walker.pos.x + forward.x * 0.55,
      floor * FLOOR_H + 0.08,
      walker.pos.z + forward.z * 0.55,
    );
    barrier.mesh.scale.set(1, 1, 1);
    for (const inner of barriers) {
      if (!inner.trapped || inner.host !== hostId) continue;
      inner.trapped = false;
      inner.host = null;
      inner.carried = false;
      if (inner.mesh.parent) inner.mesh.parent.remove(inner.mesh);
      walker.building.floorGroups[floor].add(inner.mesh);
      inner.mesh.position.set(
        walker.pos.x + forward.x * 0.85,
        floor * FLOOR_H + 0.08,
        walker.pos.z + forward.z * 0.85,
      );
      inner.mesh.scale.set(1, 1, 1);
      showBarrierForm(inner);
    }
  } else if (barrier.form !== 'ball') {
    return;
  }
  if (!addToBackpack({ type: 'barrier', barrier })) return;
  barrier.mesh.visible = false;
  showBarrierForm(barrier);
  sampleBarriers();
  syncHeldBarrier(false);
  setStatus('屏障已放入背包。打开背包选中它，点「使用屏障」再选目标套膜');
  setPackOpen(true);
}

function takeShell() {
  if (!nuke.group || !walker) return;
  if (nuke.shellCarried || findPackSlot('shell') >= 0) {
    setStatus('金属外壳已在背包里');
    setPackOpen(true);
    return;
  }
  if (!canPack('shell')) {
    setStatus(packCount() >= BACKPACK_SLOTS
      ? '背包已满（最多 6 格）'
      : overweightMessage());
    return;
  }
  if (!addToBackpack({ type: 'shell' })) return;
  nuke.shellCarried = true;
  nuke.group.visible = false;
  // Outer barrier films on the shell stay logically attached; hide with the shell.
  for (const barrier of barriers) {
    if (barrier.form === 'film' && barrier.host === 'nuke-shell' && barrier.film) {
      barrier.film.visible = false;
    }
  }
  sampleShell();
  setStatus('金属外壳已放入背包。可点「使用」拆合外壳，或「放到地上」');
  setPackOpen(true);
}

function dropShell() {
  if (!walker || !nuke.group || !nuke.shellCarried) return;
  const forward = lookLocal(walker.yaw, 0);
  const floor = Math.max(0, Math.min(2, Math.floor((walker.pos.y + 0.05) / FLOOR_H)));
  const placed = slide(
    walker.pos.x,
    walker.pos.z,
    forward.x * 0.9,
    forward.z * 0.9,
    floor,
    walker.building.doors,
  );
  walker.building.floorGroups[floor].add(nuke.group);
  nuke.group.position.set(placed.x, floor * FLOOR_H + NUKE_SHELL_R, placed.z);
  nuke.group.visible = true;
  nuke.shellCarried = false;
  for (const barrier of barriers) {
    if (barrier.form === 'film' && barrier.host === 'nuke-shell' && barrier.film) {
      barrier.film.visible = true;
    }
  }
  sampleShell();
  setStatus('金属外壳已放到地上');
}

function dropBarrier(barrier) {
  if (!walker || !barrier?.carried) return;
  const forward = lookLocal(walker.yaw, 0);
  const floor = Math.max(0, Math.min(2, Math.floor((walker.pos.y + 0.05) / FLOOR_H)));
  const x = walker.pos.x + forward.x * 0.75;
  const z = walker.pos.z + forward.z * 0.75;
  const y = floor * FLOOR_H + 0.08;
  landBarrierBall(barrier, x, y, z, floor);
  setStatus('屏障小球已放到面前地上');
}

function recoverBarrier(barrier, hitPoint = null) {
  if (!barrier || barrier.form !== 'film' || !walker || !barrier.film) return;
  const center = new THREE.Vector3();
  barrier.film.getWorldPosition(center);
  const hand = new THREE.Vector3(walker.pos.x, walker.pos.y + 0.9, walker.pos.z).applyMatrix4(walker.building.root.matrixWorld);
  const dist = hand.distanceTo(center);
  // Prefer the clicked surface point so a film that clips into floor/walls stays recoverable.
  const nearHit = hitPoint ? hand.distanceTo(hitPoint) <= 1.45 : false;
  const nearSurface = Math.abs(dist - barrier.radius) <= 0.55;
  const nearShell = dist <= barrier.radius + 0.95 && dist >= Math.max(0.05, barrier.radius - 0.95);
  if (!(nearHit || nearSurface || nearShell)) {
    setStatus('要走近并点到黑膜表面，屏障才会收回成小球');
    return;
  }
  const hostId = barrier.host;
  const floor = Math.max(0, Math.min(2, Math.floor((walker.pos.y + 0.05) / FLOOR_H)));
  const forward = lookLocal(walker.yaw, 0);
  const dropX = walker.pos.x + forward.x * 0.55;
  const dropZ = walker.pos.z + forward.z * 0.55;
  const dropY = floor * FLOOR_H + 0.08;
  barrier.form = 'ball';
  barrier.host = null;
  barrier.trapped = false;
  barrier.carried = false;
  barrier.radius = 0.06;
  barrier.film.visible = false;
  if (barrier.film.parent) barrier.film.parent.remove(barrier.film);
  // Detach ball mesh from whatever host it was parked on, then place on the floor.
  if (barrier.mesh.parent) barrier.mesh.parent.remove(barrier.mesh);
  walker.building.floorGroups[floor].add(barrier.mesh);
  barrier.mesh.position.set(dropX, dropY, dropZ);
  barrier.mesh.scale.set(1, 1, 1);
  showBarrierForm(barrier);
  for (const inner of barriers) {
    if (!inner.trapped || inner.host !== hostId) continue;
    inner.trapped = false;
    inner.host = null;
    inner.carried = false;
    if (inner.mesh.parent) inner.mesh.parent.remove(inner.mesh);
    walker.building.floorGroups[floor].add(inner.mesh);
    inner.mesh.position.set(
      walker.pos.x + forward.x * 0.85,
      floor * FLOOR_H + 0.08,
      walker.pos.z + forward.z * 0.85,
    );
    inner.mesh.scale.set(1, 1, 1);
    showBarrierForm(inner);
  }
  sampleBarriers();
  setStatus('黑膜已收回成屏障小球，落在地上，可以再拿再扔');
}

function placeBarriers() {
  const loose = makeBarrierRecord();
  loose.mesh.position.set(7.5, 10.08, 2.5);
  reality.floorGroups[2].add(loose.mesh);
  barriers.push(loose);
  const wrap = makeBarrierRecord();
  barriers.push(wrap);
  coatHost(wrap, barrierHosts().find((host) => host.id === 'nuke-shell'), true);
}

function barrierBlocksPoint(eye, point, ignoreHostId = null) {
  for (const barrier of barriers) {
    if (barrier.form !== 'film' || !barrier.film) continue;
    if (ignoreHostId && barrier.host === ignoreHostId) continue;
    const center = new THREE.Vector3();
    barrier.film.getWorldPosition(center);
    if (segmentHitsSphere(eye.x, eye.y, eye.z, point.x, point.y, point.z, center.x, center.y, center.z, barrier.radius * 0.98)) {
      return true;
    }
  }
  return false;
}

function playerShielded() {
  if (!walker) return false;
  const body = new THREE.Vector3(walker.pos.x, walker.pos.y + 0.9, walker.pos.z).applyMatrix4(walker.building.root.matrixWorld);
  return barriers.some((barrier) => {
    if (barrier.form !== 'film' || !barrier.film) return false;
    const center = new THREE.Vector3();
    barrier.film.getWorldPosition(center);
    return body.distanceTo(center) < barrier.radius - 0.05;
  });
}

function hexCodesPlainText(codes) {
  return (codes || []).join('\n');
}

function setHexCopyEnabled(enabled) {
  for (const id of ['docViewCopy', 'termDocCopy']) {
    const btn = document.getElementById(id);
    if (btn) btn.disabled = !enabled;
  }
}

function fillHexCodes(el, codes) {
  if (!el) return;
  if (!codes?.length) {
    el.textContent = '暂无成果（破译满整点后才会出现十六进制）';
    el.dataset.hexPlain = '';
    setHexCopyEnabled(false);
    return;
  }
  el.textContent = codes.map((code, i) => `#${i + 1}\n${code}`).join('\n\n');
  el.dataset.hexPlain = hexCodesPlainText(codes);
  setHexCopyEnabled(true);
}

async function copyHexCodesFrom(el, button) {
  const text = el?.dataset?.hexPlain || el?.textContent || '';
  if (!text.trim()) {
    setStatus('没有可复制的十六进制成果');
    return false;
  }
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
    } else {
      const area = document.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      document.execCommand('copy');
      area.remove();
    }
    if (button) {
      const old = button.textContent;
      button.textContent = '已复制';
      setTimeout(() => {
        if (button.textContent === '已复制') button.textContent = old || '一键复制';
      }, 1200);
    }
    setStatus('十六进制成果已复制到剪贴板');
    return true;
  } catch {
    setStatus('复制失败，请手动选中文本复制');
    return false;
  }
}

function syncDecipherCodes() {
  docNet.codes = ensureHourCodes(docNet.codes, meteor.progress);
  return docNet.codes;
}

function setTerminalView(view) {
  termView = view;
  const desktop = document.getElementById('termDesktop');
  const uploadView = document.getElementById('termAppUploadView');
  const viewView = document.getElementById('termAppViewView');
  const nukeView = document.getElementById('termAppNukeView');
  const title = document.getElementById('termBarTitle');
  if (desktop) desktop.hidden = view !== 'desktop';
  if (uploadView) uploadView.hidden = view !== 'upload';
  if (viewView) viewView.hidden = view !== 'view';
  if (nukeView) nukeView.hidden = view !== 'nuke';
  if (title) {
    title.textContent = view === 'upload' ? '上传文档'
      : view === 'view' ? '查看记录'
        : view === 'nuke' ? '核弹密钥'
          : '终端桌面';
  }
  if (view === 'upload') refreshTerminalUpload();
  if (view === 'view') refreshTerminalView();
  if (view === 'nuke') {
    const entry = document.getElementById('codeEntry');
    const note = document.getElementById('termNukeNote');
    if (entry) {
      entry.value = '';
      entry.focus();
    }
    if (note) note.textContent = nuke.armed ? '核弹已激活。' : '密钥正确后核弹指示灯会变绿。';
  }
}

function refreshTerminalUpload() {
  const status = document.getElementById('termUploadStatus');
  const note = document.getElementById('termUploadNote');
  const upload = document.getElementById('termUpload');
  const hasPackDoc = findPackSlot('doc') >= 0;
  if (status) {
    status.textContent = docNet.uploaded
      ? `终端网已有记录 · 当前累计 ${formatDuration(meteor.progress)}`
      : `等待上传 · 本地累计 ${formatDuration(meteor.progress)}`;
  }
  if (note) {
    const codes = syncDecipherCodes();
    const latest = codes[codes.length - 1];
    if (docNet.uploaded) {
      note.textContent = latest
        ? `终端网已同步。本地最新：${latest}`
        : '终端网已有记录。背包若有新文档可再上传覆盖。';
    } else if (hasPackDoc && docNet.draft) {
      note.textContent = latest
        ? `检测到背包破译文档。最新十六进制：${latest}`
        : '检测到背包破译文档。上传后文档消失，全网可查看十六进制成果。';
    } else if (docNet.draft) {
      note.textContent = '有待上传草稿，但背包里没有文档。请先把纸质文档放进背包。';
    } else if (meteor.progress > 0) {
      note.textContent = '请先结束破译，让纸质文档进入背包，再到这里上传。';
    } else {
      note.textContent = '还没有可上传的破译文档。';
    }
  }
  if (upload) {
    upload.hidden = !(hasPackDoc && (docNet.draft || meteor.progress > 0));
    upload.textContent = '上传背包文档';
  }
}

function refreshTerminalView() {
  const meta = document.getElementById('termDocMeta');
  const codesEl = document.getElementById('termDocCodes');
  if (docNet.uploaded) {
    docNet.recordSeconds = meteor.progress;
    syncDecipherCodes();
  }
  const synced = !!docNet.uploaded;
  const seconds = synced ? meteor.progress : 0;
  const codes = synced ? (docNet.uploadedCodes.length ? docNet.uploadedCodes : docNet.codes) : [];
  if (meta) {
    meta.textContent = synced
      ? `破译总时长：${formatDuration(seconds)}`
      : '尚未上传，终端网无记录';
  }
  fillHexCodes(codesEl, codes);
}

function openDocView() {
  const panel = document.getElementById('docViewPanel');
  const meta = document.getElementById('docViewMeta');
  const codesEl = document.getElementById('docViewCodes');
  if (!panel) return;
  syncDecipherCodes();
  if (meta) meta.textContent = `累计破译时长：${formatDuration(meteor.progress)}`;
  fillHexCodes(codesEl, docNet.codes);
  setPackOpen(false);
  panel.hidden = false;
  panel.style.removeProperty('display');
  setStatus('正在查看破译手记');
}

function closeDocView() {
  const panel = document.getElementById('docViewPanel');
  if (!panel) return;
  panel.hidden = true;
  panel.style.removeProperty('display');
}

function onDocViewClose(event) {
  event?.preventDefault?.();
  event?.stopPropagation?.();
  closeDocView();
  setPackOpen(true);
  setStatus('已关闭纸质文档');
}

function uploadDecipherDoc() {
  const docSlot = findPackSlot('doc');
  if (docSlot < 0) {
    setStatus('背包里没有破译文档，无法上传');
    refreshTerminalUpload();
    return false;
  }
  if (!docNet.draft && meteor.progress <= 0 && !docNet.codes.length) {
    setStatus('没有可上传的破译内容');
    refreshTerminalUpload();
    return false;
  }
  syncDecipherCodes();
  docNet.draft = false;
  docNet.uploaded = true;
  docNet.recordSeconds = meteor.progress;
  docNet.uploadedCodes = docNet.codes.slice();
  removeFromBackpack(docSlot);
  closeDocView();
  refreshTerminalUpload();
  refreshTerminalView();
  const latest = docNet.uploadedCodes[docNet.uploadedCodes.length - 1] || '';
  setStatus(latest
    ? `已上传。终端网最新成果：${latest}`
    : '已上传背包文档。纸质文档已消失，终端网已同步');
  return true;
}

function closeTerminalPad() {
  const pad = document.getElementById('codePad');
  if (pad) pad.hidden = true;
  setTerminalView('desktop');
}

function openTerminalPad(term = null) {
  const onAnchor = term?.building?.kind === 'anchor' || walker?.building?.kind === 'anchor';
  if (onAnchor) {
    setStatus('锚定世界的终端只能看见，不能操作。锚定世界里的物体状态不可改变');
    return;
  }
  if (term) activeTerminal = term;
  const pad = document.getElementById('codePad');
  if (pad) pad.hidden = false;
  setTerminalView('desktop');
  setStatus('终端已打开。可选「上传文档」「查看记录」或「核弹密钥」');
}

function submitNukeCode() {
  const entry = document.getElementById('codeEntry');
  const value = (entry?.value || '').trim();
  if (value === nuke.code) {
    nuke.armed = true;
    for (const lamp of nuke.lights) {
      lamp.material.color.set(0x39e27a);
      lamp.material.emissive.set(0x1fa85a);
    }
    const note = document.getElementById('termNukeNote');
    if (note) note.textContent = '密钥正确，核弹已激活。若进入辐射区将拉响全建筑防空警报。';
    setStatus(armedNukeInRadiation()
      ? '密钥正确，核弹已激活，且正处于辐射区：防空警报已拉响'
      : '密钥正确，核弹已激活');
    updateNukeSiren();
    return;
  }
  const note = document.getElementById('termNukeNote');
  if (note) note.textContent = '密钥不对，请重试。';
  setStatus('密钥不对');
}

function audioCtx() {
  if (!nuke.ctx) nuke.ctx = new AudioContext();
  if (nuke.ctx.state === 'suspended') nuke.ctx.resume();
  return nuke.ctx;
}

function stopNukeBroadcast() {
  if (nuke.timer) clearTimeout(nuke.timer);
  nuke.timer = 0;
  if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel();
}

function playNukeBroadcast() {
  stopNukeBroadcast();
  const ctx = audioCtx();
  const digits = nuke.code.split('').map((n) => Number(n));
  let when = ctx.currentTime + 0.05;
  for (const digit of digits) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = 380 + digit * 48;
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.exponentialRampToValueAtTime(0.07, when + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + 0.26);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(when);
    osc.stop(when + 0.28);
    when += 0.36;
  }
  if (typeof speechSynthesis !== 'undefined') {
    const voice = new SpeechSynthesisUtterance(`密钥 ${nuke.code.split('').join(' ')}`);
    voice.lang = 'zh-CN';
    voice.rate = 0.85;
    speechSynthesis.speak(voice);
  }
  nuke.timer = setTimeout(playNukeBroadcast, Math.max(400, (when - ctx.currentTime) * 1000 + 500));
}

function updateNukeBroadcast() {
  const door = reality?.doors?.find((item) => item.id === '1-6');
  const inside = walker?.building === reality && walkerCellLabel() === '1-6';
  const hear = !!(door && !door.open && inside);
  if (hear && !nuke.timer) playNukeBroadcast();
  if (!hear && nuke.timer) stopNukeBroadcast();
}

function stopNukeSiren() {
  nuke.sirenOn = false;
  if (nuke.sirenTimer) clearTimeout(nuke.sirenTimer);
  nuke.sirenTimer = 0;
  if (nuke.sirenOsc) {
    try {
      const ctx = nuke.ctx;
      const now = ctx ? ctx.currentTime : 0;
      if (nuke.sirenGain && ctx) {
        nuke.sirenGain.gain.cancelScheduledValues(now);
        nuke.sirenGain.gain.setValueAtTime(Math.max(0.0001, nuke.sirenGain.gain.value || 0.0001), now);
        nuke.sirenGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
      }
      nuke.sirenOsc.stop(now + 0.14);
    } catch (_) {
      /* already stopped */
    }
  }
  nuke.sirenOsc = null;
  nuke.sirenGain = null;
}

function scheduleNukeSirenSweep() {
  if (!nuke.sirenOn || !nuke.sirenOsc || !nuke.ctx) return;
  const ctx = nuke.ctx;
  const t = ctx.currentTime;
  const osc = nuke.sirenOsc;
  osc.frequency.cancelScheduledValues(t);
  osc.frequency.setValueAtTime(620, t);
  osc.frequency.linearRampToValueAtTime(980, t + 1.35);
  osc.frequency.linearRampToValueAtTime(620, t + 2.7);
  nuke.sirenTimer = setTimeout(scheduleNukeSirenSweep, 2700);
}

function startNukeSiren() {
  if (nuke.sirenOn) return;
  const ctx = audioCtx();
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sawtooth';
  gain.gain.setValueAtTime(0.0001, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.045, ctx.currentTime + 0.2);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start();
  nuke.sirenOn = true;
  nuke.sirenOsc = osc;
  nuke.sirenGain = gain;
  scheduleNukeSirenSweep();
  setStatus('防空警报：激活的核弹正处于辐射区，全建筑持续示警');
}

function updateNukeSiren() {
  // Armed nuke under radiation → air-raid siren fills the whole reality building.
  const hear = !!(walker?.building === reality && armedNukeInRadiation());
  if (hear) startNukeSiren();
  else if (nuke.sirenOn) stopNukeSiren();
}

function shiftBoundItems(toKind) {
  const entries = seal.boundEntries?.length
    ? seal.boundEntries
    : (seal.boundIds || []).map((type) => ({ type, barrier: null }));
  if (!entries.length || !reality || !anchor) return;
  updatePairs();
  const seen = new Set();
  for (const entry of entries) {
    const key = entry.type === 'barrier' ? `barrier:${barriers.indexOf(entry.barrier)}` : entry.type;
    if (seen.has(key)) continue;
    seen.add(key);
    if (entry.type === 'barrier') {
      const barrier = entry.barrier || barriers.find((item) => item.carried);
      if (!barrier) continue;
      if (barrier.carried) continue;
      moveFreeBarrier(barrier, toKind);
      continue;
    }
    if (itemCarried(entry.type)) continue;
    moveFreeItem(entry.type, toKind);
  }
}

function moveFreeBarrier(barrier, toKind) {
  if (!barrier?.mesh || !reality || !anchor) return;
  const from = meshInBuilding(barrier.mesh, anchor) ? anchor : reality;
  const to = toKind === 'anchor' ? anchor : reality;
  if (from === to) return;
  const layoutX = mx(barrier.mesh.position.x);
  const label = areaLabel(layoutX, barrier.mesh.position.z, barrier.mesh.position.y + 0.05);
  const parsed = parseAreaLabel(label);
  const cell = regionAt(layoutX, barrier.mesh.position.z);
  if (!parsed || !cell) return;
  const target = transferTarget(pairRows, parsed.floor, parsed.room, from === anchor);
  const spot = target ? spotInSpace(target.floor, target.room) : null;
  if (!spot) {
    setStatus('屏障对应到建筑外，留在原地');
    return;
  }
  const cx = (cell.x0 + cell.x1) / 2;
  const cz = (cell.z0 + cell.z1) / 2;
  const floorY = (parsed.floor - 1) * FLOOR_H;
  const destX = mx(spot.x + (layoutX - cx));
  const destZ = spot.z + (barrier.mesh.position.z - cz);
  const destY = (target.floor - 1) * FLOOR_H + (barrier.mesh.position.y - floorY);
  if (barrier.form === 'film' && barrier.film) {
    // Film stays on its host; only free balls are re-parented across buildings.
    return;
  }
  to.floorGroups[target.floor - 1].add(barrier.mesh);
  barrier.mesh.position.set(destX, destY, destZ);
  barrier.mesh.visible = true;
}

function moveFreeItem(id, toKind) {
  const mesh = itemMesh(id);
  const from = meshInBuilding(mesh, anchor) ? anchor : reality;
  const to = toKind === 'anchor' ? anchor : reality;
  if (!mesh || from === to) return;
  const layoutX = mx(mesh.position.x);
  const label = areaLabel(layoutX, mesh.position.z, mesh.position.y + 0.05);
  const parsed = parseAreaLabel(label);
  const cell = regionAt(layoutX, mesh.position.z);
  if (!parsed || !cell) return;
  const target = transferTarget(pairRows, parsed.floor, parsed.room, from === anchor);
  const spot = target ? spotInSpace(target.floor, target.room) : null;
  if (!spot) {
    const names = { seal: '印章', key: '钥匙', pot: '透析壶', lamp: '小夜灯', nuke: '核弹' };
    setStatus(`${names[id] || '物品'}对应到建筑外，留在原地`);
    return;
  }
  const cx = (cell.x0 + cell.x1) / 2;
  const cz = (cell.z0 + cell.z1) / 2;
  const floorY = (parsed.floor - 1) * FLOOR_H;
  const destX = mx(spot.x + (layoutX - cx));
  const destZ = spot.z + (mesh.position.z - cz);
  const destY = (target.floor - 1) * FLOOR_H + (mesh.position.y - floorY);
  to.floorGroups[target.floor - 1].add(mesh);
  mesh.position.set(destX, destY, destZ);
  mesh.visible = true;
}

function parseAreaLabel(label) {
  const dash = label.indexOf('-');
  if (dash < 0) return null;
  const floor = Number(label.slice(0, dash));
  const roomRaw = label.slice(dash + 1);
  if (!floor) return null;
  return { floor, room: /^[0-9]+$/.test(roomRaw) ? Number(roomRaw) : roomRaw };
}

function ensureItemEcho(id) {
  if (!anchor) return null;
  if (echoItems[id]) return echoItems[id];
  const group = id === 'seal' ? buildInkSeal()
    : id === 'key' ? makeKeyModel()
      : id === 'nuke' ? makeNukeModel(false)
        : id === 'lamp' ? makeLampModel(false)
          : makePotModel();
  if (id === 'seal') group.scale.setScalar(SEAL_SHOW_SCALE);
  group.traverse((obj) => {
    if (obj.isMesh) obj.raycast = () => {};
  });
  if (id === 'lamp') ensureEchoLampLight(group);
  anchor.root.add(group);
  echoItems[id] = group;
  return group;
}

function makePotModel(forWorld) {
  const group = new THREE.Group();
  const ball = new THREE.Mesh(
    new THREE.SphereGeometry(0.15, 28, 18),
    new THREE.MeshLambertMaterial({ color: 0xd5dde6 }),
  );
  ball.raycast = () => {};
  ball.userData.volume = true;
  group.userData.volumeMesh = ball;
  const wire = new THREE.Mesh(
    new THREE.SphereGeometry(0.15, 14, 10),
    new THREE.MeshBasicMaterial({ color: 0xf2f6fa, wireframe: true }),
  );
  wire.raycast = () => {};
  if (forWorld) {
    markSolid(ball);
    markWire(wire);
  }
  group.add(ball, wire);
  return group;
}

function makeLampModel(forWorld = false) {
  const group = new THREE.Group();
  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(0.055, 0.065, 0.03, 20),
    new THREE.MeshLambertMaterial({ color: 0x2a3340 }),
  );
  base.position.y = 0.015;
  base.raycast = () => {};
  const stem = new THREE.Mesh(
    new THREE.CylinderGeometry(0.012, 0.016, 0.08, 12),
    new THREE.MeshLambertMaterial({ color: 0x3a4554 }),
  );
  stem.position.y = 0.07;
  stem.raycast = () => {};
  const bulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.045, 20, 14),
    new THREE.MeshLambertMaterial({
      color: 0xa8dcff,
      emissive: 0x4db0ff,
      emissiveIntensity: 2.6,
    }),
  );
  bulb.position.y = 0.145;
  bulb.raycast = () => {};
  const shade = new THREE.Mesh(
    new THREE.CylinderGeometry(0.02, 0.07, 0.05, 20, 1, true),
    new THREE.MeshLambertMaterial({
      color: 0xb8e2ff,
      emissive: 0x3390ff,
      emissiveIntensity: 1.4,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.78,
    }),
  );
  shade.position.y = 0.155;
  shade.raycast = () => {};
  shade.castShadow = false;
  if (forWorld) {
    markSolid(base);
    markSolid(stem);
    markSolid(bulb);
    markVisual(shade);
    shade.userData.kind = 'solid';
  }
  group.add(base, stem, bulb, shade);
  group.userData.bulb = bulb;
  group.userData.shade = shade;
  return group;
}

function makeBlueLampLight() {
  // Brighter / longer reach so blue spill remains visible through open hatches.
  const light = new THREE.PointLight(0x6ec4ff, LAMP_LIGHT_INTENSITY, LAMP_LIGHT_DISTANCE, 1.2);
  light.castShadow = true;
  light.shadow.mapSize.set(1024, 1024);
  light.shadow.bias = -0.01;
  light.shadow.normalBias = 0.04;
  light.shadow.camera.near = 0.08;
  light.shadow.camera.far = LAMP_LIGHT_DISTANCE;
  light.position.set(0, 0.15, 0);
  return light;
}

function ensureLampLight() {
  if (lampItem.light) return lampItem.light;
  lampItem.light = makeBlueLampLight();
  return lampItem.light;
}

function ensureEchoLampLight(echo) {
  if (!echo) return null;
  if (echo.userData.lampLight) return echo.userData.lampLight;
  const light = makeBlueLampLight();
  echo.add(light);
  echo.userData.lampLight = light;
  return light;
}

function syncLampLight() {
  const light = ensureLampLight();
  const held = !!(lampItem.carried && lampItem.hand?.visible && walker);
  const worldOn = !!(lampItem.mesh?.visible && !lampItem.carried && findPackSlot('lamp') < 0);
  const host = held ? lampItem.hand : worldOn ? lampItem.mesh : null;
  if (!host) {
    if (light.parent) light.parent.remove(light);
    light.intensity = 0;
  } else {
    if (light.parent !== host) host.add(light);
    light.position.set(0, 0.15, 0);
    light.intensity = LAMP_LIGHT_INTENSITY;
  }
  if (seal.phase || seal.live) syncEchoLampLight();
  else syncAnchorLampEcho();
}

function syncEchoLampLight() {
  const echo = echoItems.lamp;
  if (!echo) return;
  const light = ensureEchoLampLight(echo);
  // Anchor lamp keeps glowing whenever it is present in the scene.
  const on = !!echo.visible && !!echo.parent;
  light.intensity = on ? LAMP_LIGHT_INTENSITY : 0;
  light.distance = LAMP_LIGHT_DISTANCE;
  light.visible = on;
}

// Copy-anchor keeps a glowing lamp twin so the anchored world also shines blue.
function syncAnchorLampEcho() {
  if (!anchor || seal.phase || seal.live) {
    syncEchoLampLight();
    return;
  }
  const echo = ensureItemEcho('lamp');
  if (!echo) return;
  if (lampItem.carried || findPackSlot('lamp') >= 0 || !lampItem.mesh?.visible) {
    echo.visible = false;
    syncEchoLampLight();
    return;
  }
  if (echo.parent !== anchor.root) anchor.root.add(echo);
  echo.position.copy(lampItem.mesh.position);
  echo.quaternion.copy(lampItem.mesh.quaternion);
  echo.visible = true;
  syncEchoLampLight();
}

function makeKeyModel() {
  const key = new THREE.Group();
  const gold = new THREE.MeshLambertMaterial({ color: 0xd4b15a });
  const solid = new THREE.Mesh(keySolidGeometry().clone(), gold);
  solid.raycast = () => {};
  solid.userData.volume = true;
  key.userData.volumeMesh = solid;
  key.add(solid);
  return key;
}

function placeReplayItems() {
  if (!seal.live || !anchor || !seal.phase) return;
  const state = reduceSealState(seal.live.snapshot, seal.live.events, replayLocalT(sealNowSeconds(), seal.live.brandAt, seal.live.triggerAt));
  for (const id of PORTABLE_IDS) {
    if (id === 'nuke') continue;
    const pose = state.items?.[id];
    const echo = ensureItemEcho(id);
    if (!echo) continue;
    if (!pose) {
      echo.visible = false;
      continue;
    }
    echo.visible = true;
    if (pose.carried && seal.echo?.userData?.pivots) {
      const arm = (id === 'key' || id === 'lamp')
        ? seal.echo.userData.pivots.armL
        : seal.echo.userData.pivots.armR;
      if (echo.parent !== arm) arm.add(echo);
      echo.position.set(
        id === 'pot' ? 0.28 : id === 'seal' ? -0.02 : id === 'lamp' ? -0.22 : 0,
        -0.4,
        0.06,
      );
      echo.rotation.set(0, 0, 0);
      if (id === 'seal') echo.scale.setScalar(1);
    } else {
      if (echo.parent !== anchor.root) anchor.root.add(echo);
      echo.position.set(pose.x, pose.y, pose.z);
      if (id === 'seal') echo.scale.setScalar(SEAL_SHOW_SCALE);
    }
  }
  placeReplayNuke(state);
  placeReplayProps(state);
  syncEchoLampLight();
}

function placeReplayNuke(state) {
  const echo = ensureItemEcho('nuke');
  if (!echo) return;
  const shell = state.shell;
  const core = state.items?.nuke;
  const halfA = echo.userData.halfA;
  const halfB = echo.userData.halfB;
  const coreGroup = echo.userData.coreGroup;
  if (!shell && !core) {
    echo.visible = false;
    return;
  }
  echo.visible = true;
  if (shell) {
    if (echo.parent !== anchor.root) anchor.root.add(echo);
    echo.position.set(shell.x, shell.y, shell.z);
    echo.rotation.set(0, 0, 0);
    if (halfA) {
      halfA.visible = true;
      halfA.position.x = shell.split ? 0.46 : 0;
    }
    if (halfB) {
      halfB.visible = true;
      halfB.position.x = shell.split ? -0.46 : 0;
    }
  } else {
    if (halfA) halfA.visible = false;
    if (halfB) halfB.visible = false;
  }
  if (!coreGroup) return;
  const seated = !!(shell && core && !core.carried
    && Math.hypot(core.x - shell.x, core.y - shell.y, core.z - shell.z) < 0.25);
  if (!core) {
    coreGroup.visible = !!shell;
    if (coreGroup.parent !== echo) echo.add(coreGroup);
    coreGroup.position.set(0, 0, 0);
    return;
  }
  coreGroup.visible = true;
  if (seated) {
    if (coreGroup.parent !== echo) echo.add(coreGroup);
    coreGroup.position.set(0, 0, 0);
  } else if (core.carried && seal.echo?.userData?.pivots) {
    const arm = seal.echo.userData.pivots.armR;
    if (coreGroup.parent !== arm) arm.add(coreGroup);
    coreGroup.position.set(0, -0.4, 0.06);
  } else {
    if (coreGroup.parent !== anchor.root) anchor.root.add(coreGroup);
    coreGroup.position.set(core.x, core.y, core.z);
  }
}

function ensureEchoPods() {
  if (seal.echoPods || !anchor) return;
  seal.echoPods = POD_DEFS.map((def, index) => {
    const pod = makePodModel(index, def, false);
    anchor.root.add(pod);
    return pod;
  });
}

function ensureEchoBarriers() {
  if (seal.echoBarriers || !anchor) return;
  seal.echoBarriers = [0, 1].map(() => {
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.06, 14, 10),
      new THREE.MeshLambertMaterial({ color: 0x0a0a0a }),
    );
    mesh.raycast = () => {};
    const film = new THREE.Mesh(
      new THREE.SphereGeometry(1, 18, 12),
      new THREE.MeshLambertMaterial({ color: 0x070707, side: THREE.DoubleSide }),
    );
    film.raycast = () => {};
    film.visible = false;
    anchor.root.add(mesh, film);
    return { mesh, film };
  });
}

function echoHostObject(id) {
  if (id === 'nuke-shell') return echoItems.nuke;
  if (id === 'nuke-core') return echoItems.nuke?.userData?.coreGroup;
  if (id === 'meteor') return meteor.stones.find((entry) => entry.building === anchor)?.stone?.parent;
  return echoItems[id] || null;
}

function placeReplayProps(state) {
  ensureEchoPods();
  ensureEchoBarriers();
  for (const pose of state.pods || []) {
    const pod = seal.echoPods?.[pose.i];
    if (!pod) continue;
    pod.visible = true;
    setPodOpen(pod, !!pose.open);
  }
  for (const pose of state.barriers || []) {
    const echo = seal.echoBarriers?.[pose.i];
    if (!echo) continue;
    const host = pose.host ? echoHostObject(pose.host) : null;
    if (pose.form === 'film' && host) {
      echo.mesh.visible = false;
      if (echo.film.parent !== host) host.add(echo.film);
      echo.film.position.set(0, pose.host === 'meteor' ? 0.61 : 0, 0);
      const radius = pose.host === 'nuke-shell' ? NUKE_SHELL_R + 0.08
        : pose.host === 'meteor' ? 0.78
          : pose.host === 'pot' || pose.host === 'seal' ? 0.22
            : pose.host === 'nuke-core' ? 0.18 : 0.16;
      echo.film.scale.setScalar(radius);
      echo.film.visible = true;
    } else if (pose.carried && seal.echo?.userData?.pivots) {
      echo.film.visible = false;
      const arm = seal.echo.userData.pivots.armL;
      if (echo.mesh.parent !== arm) arm.add(echo.mesh);
      echo.mesh.position.set(0.12, -0.35, 0.08);
      echo.mesh.visible = true;
    } else if (pose.trapped && host) {
      echo.film.visible = false;
      if (echo.mesh.parent !== host) host.add(echo.mesh);
      echo.mesh.position.set(0.1, 0.08, 0.08);
      echo.mesh.visible = true;
    } else {
      echo.film.visible = false;
      if (echo.mesh.parent !== anchor.root) anchor.root.add(echo.mesh);
      echo.mesh.position.set(pose.x, pose.y, pose.z);
      echo.mesh.visible = true;
    }
  }
}

function shownInWorld(obj) {
  let node = obj;
  while (node) {
    if (node.visible === false) return false;
    node = node.parent;
  }
  return !!obj;
}

const _anchorPoint = new THREE.Vector3();
function anchorPointOf(obj) {
  if (!obj || !anchor) return null;
  obj.updateWorldMatrix(true, false);
  obj.getWorldPosition(_anchorPoint);
  anchor.root.worldToLocal(_anchorPoint);
  return { x: _anchorPoint.x, y: _anchorPoint.y, z: _anchorPoint.z };
}

function replaySolidCircles() {
  const list = [];
  if (shownInWorld(seal.echo)) {
    list.push({
      x: seal.echo.position.x,
      z: seal.echo.position.z,
      y: seal.echo.position.y + 0.5,
      r: 0.22,
    });
  }
  const add = (obj, radius) => {
    if (!shownInWorld(obj)) return;
    const point = anchorPointOf(obj);
    if (!point) return;
    list.push({ x: point.x, z: point.z, y: point.y, r: radius });
  };
  add(echoItems.seal, 0.08 * (echoItems.seal?.scale.x || 1));
  add(echoItems.key, 0.12);
  add(echoItems.pot, 0.15);
  const nukeEcho = echoItems.nuke;
  if (shownInWorld(nukeEcho) && nukeEcho.userData.halfA?.visible !== false) {
    const point = anchorPointOf(nukeEcho);
    const split = Math.abs(nukeEcho.userData.halfA?.position.x || 0) > 0.1;
    if (point) list.push({ x: point.x, z: point.z, y: point.y, r: NUKE_SHELL_R + (split ? 0.4 : 0) });
  }
  const core = nukeEcho?.userData?.coreGroup;
  if (core && core.parent !== nukeEcho) add(core, NUKE_CORE_R);
  for (const barrier of seal.echoBarriers || []) add(barrier.mesh, 0.08);
  for (const pod of seal.echoPods || []) {
    if (!pod.visible) continue;
    list.push({ x: pod.position.x, z: pod.position.z, y: pod.position.y + 0.2, r: POD_R * 0.72 });
  }
  return list;
}

function pushDollFromReplay() {
  // 锚入期 / 锚出准备期：重演体是刚体，人偶挡不住它们的轨迹，只会被撞开。
  if (!replayBodiesSolid(seal.phase, walker?.building?.kind === 'anchor')) return false;
  if (isTowerDoll(currentDoll) || pointInTower(walker.pos.x, walker.pos.z, walker.pos.y)) {
    return pushDollFromTowerReplay();
  }
  if (!anchor) return false;
  const feet = walker.pos;
  const floor = Math.max(0, Math.min(2, Math.floor((feet.y + 0.05) / FLOOR_H)));
  anchor.root.updateWorldMatrix(true, true);
  const segments = blockersForFloor(floor, anchor.doors);
  const beforeX = feet.x;
  const beforeZ = feet.z;
  for (let pass = 0; pass < 2; pass += 1) {
    const wall = shoveFromSegments(feet.x, feet.z, segments, BODY_R);
    feet.x = wall.x;
    feet.z = wall.z;
    for (const body of replaySolidCircles()) {
      if (!verticalHit(body.y, body.r, feet.y)) continue;
      const next = shoveFromCircle(feet.x, feet.z, body.x, body.z, body.r + BODY_R);
      feet.x = next.x;
      feet.z = next.z;
    }
  }
  return feet.x !== beforeX || feet.z !== beforeZ;
}

/** Tower: closed replay doors are solids; shove the player off their leaf / ring. */
function pushDollFromTowerReplay() {
  const doors = towerAnchorComplex?.doors;
  if (!doors?.length) return false;
  const beforeX = walker.pos.x;
  const beforeZ = walker.pos.z;
  const shoved = shoveFromTowerDoors(walker.pos.x, walker.pos.z, walker.pos.y, doors, BODY_R);
  walker.pos.x = shoved.x;
  walker.pos.z = shoved.z;
  // Replay doll / carried echoes that happen to sit in tower space also shove.
  for (const body of replaySolidCircles()) {
    if (!verticalHit(body.y, body.r, walker.pos.y)) continue;
    if (!pointInTower(body.x, body.z, body.y)) continue;
    const next = shoveFromCircle(walker.pos.x, walker.pos.z, body.x, body.z, body.r + BODY_R);
    walker.pos.x = next.x;
    walker.pos.z = next.z;
  }
  return walker.pos.x !== beforeX || walker.pos.z !== beforeZ;
}

function packSolids() {
  const solids = {};
  for (const id of CARRIED_IDS) {
    if (!solidState[id]) continue;
    solids[id] = packGeometry(solidState[id].geometry);
    if (solidState[id].generation > 0) solids[id].carved = true;
  }
  return solids;
}

function initItemSolids() {
  for (const id of CARRIED_IDS) {
    const group = itemMesh(id);
    const mesh = group?.userData?.volumeMesh;
    if (!mesh) continue;
    const geometry = mesh.geometry.clone();
    geometry.computeBoundingBox();
    mesh.geometry = geometry;
    solidState[id] = { geometry, generation: 0 };
    registerVolume(id, group);
  }
}

function registerVolume(id, group) {
  const mesh = group?.userData?.volumeMesh;
  if (!mesh) return;
  if (!volumeLists[id]) volumeLists[id] = [];
  if (!volumeLists[id].includes(mesh)) {
    mesh.material = mesh.material.clone();
    mesh.material.side = THREE.DoubleSide;
    volumeLists[id].push(mesh);
  }
  if (solidState[id]) mesh.geometry = solidState[id].geometry;
  syncSectionMaterial(mesh);
  syncSection();
}

function syncSectionMaterial(mesh) {
  if (!mesh?.material) return;
  mesh.material.clippingPlanes = section.on ? [section.plane] : [];
  mesh.material.clipShadows = true;
  mesh.material.side = THREE.DoubleSide;
  mesh.material.needsUpdate = true;
}

function clearEchoClip(group) {
  group?.traverse((obj) => {
    if (!obj.isMesh || !obj.material) return;
    const mats = [].concat(obj.material);
    for (const mat of mats) {
      if (!mat || !mat.clippingPlanes?.length) continue;
      mat.clippingPlanes = [];
      mat.needsUpdate = true;
    }
  });
}

function syncSection() {
  section.plane.normal.set(0, -1, 0);
  section.plane.constant = section.y;
  for (const id of CARRIED_IDS) {
    for (const mesh of (volumeLists[id] || [])) syncSectionMaterial(mesh);
    clearEchoClip(echoItems[id]);
  }
  renderer.localClippingEnabled = true;
  const label = document.getElementById('sectionHeight');
  if (label) label.textContent = section.on ? `剖面 ${section.y.toFixed(2)} 米` : '';
}

function setSection(on, y) {
  section.on = on;
  if (y != null) section.y = y;
  syncSection();
  const button = document.getElementById('sectionToggle');
  if (button) button.classList.toggle('active', section.on);
}

function activeSolidGroup(id) {
  if (id === 'nuke') return nuke.core;
  if (!itemCarried(id)) return itemMesh(id);
  if (id === 'seal') return seal.hand || seal.token;
  if (id === 'key') return keyItem.hand || keyItem.mesh;
  return potItem.hand || potItem.mesh;
}

function poseStamp(matrix) {
  const p = new THREE.Vector3().setFromMatrixPosition(matrix);
  const q = new THREE.Quaternion().setFromRotationMatrix(matrix);
  const n = (value) => Math.round(value * 50);
  return [n(p.x), n(p.y), n(p.z), n(q.x), n(q.y), n(q.z), n(q.w)].join(',');
}

function worldBox(geometry, matrix) {
  if (!geometry.boundingBox) geometry.computeBoundingBox();
  return geometry.boundingBox.clone().applyMatrix4(matrix);
}

function applySnapshotSolid(group, id) {
  const packed = seal.live?.snapshot?.solids?.[id];
  const mesh = group?.userData?.volumeMesh;
  if (!packed || !mesh || group.userData.solidPack === packed) return;
  group.userData.solidPack = packed;
  mesh.geometry = unpackGeometry(packed);
  if (!mesh.userData.clipMat) {
    mesh.material = mesh.material.clone();
    mesh.userData.clipMat = true;
  }
  mesh.material.side = THREE.DoubleSide;
  mesh.material.clippingPlanes = [];
  if (packed.carved && mesh.material.emissive) {
    mesh.material.emissive.set(0x8fd0ff);
    mesh.material.emissiveIntensity = 0.55;
  }
  if (!packed.carved) return;
  group.traverse((obj) => {
    if (!obj.isMesh || obj === mesh) return;
    if (obj.material?.wireframe || obj.userData.decorate) obj.visible = false;
  });
}

function adoptSolid(id, geometry, cutterId) {
  const prev = solidState[id]?.geometry;
  geometry.computeBoundingBox();
  solidState[id] = { geometry, generation: (solidState[id]?.generation || 0) + 1 };
  for (const mesh of (volumeLists[id] || [])) {
    mesh.geometry = geometry;
    const group = mesh.parent;
    if (!group) continue;
    group.traverse((obj) => {
      if (!obj.isMesh || obj === mesh) return;
      if (obj.material?.wireframe || obj.userData.decorate) obj.visible = false;
    });
    if (id === 'nuke') {
      mesh.material.emissive?.set(0x8fd0ff);
      mesh.material.emissiveIntensity = 0.55;
    }
  }
  if (prev && prev !== geometry) prev.dispose();
  if (seal.nextSnapshot) {
    seal.nextSnapshot.solids = { ...(seal.nextSnapshot.solids || packSolids()), [id]: packGeometry(geometry) };
    seal.nextSnapshot.solids[id].carved = true;
  }
  const hole = cutterId === 'key' ? '钥匙形状的镂空已经留下。' : '重叠的实心部分已经去掉。';
  setStatus(`${SOLID_NAME[id]}被锚定世界的${SOLID_NAME[cutterId]}湮灭。${hole}下一次进入锚定世界时，那边的${SOLID_NAME[id]}也是这个形状。需要看内部时再打开剖视。`);
}

function applyAnnihilation(force) {
  if (!anchor || (!force && !seal.phase)) return;
  reality.root.updateMatrixWorld(true);
  anchor.root.updateMatrixWorld(true);
  for (const id of CARRIED_IDS) applySnapshotSolid(echoItems[id], id);
  const echoGeom = {};
  const echoMatrix = {};
  for (const id of CARRIED_IDS) {
    const echo = echoItems[id];
    const mesh = echo?.userData?.volumeMesh;
    if (!echo?.visible || !mesh) continue;
    echo.updateWorldMatrix(true, true);
    echoGeom[id] = mesh.geometry;
    echoMatrix[id] = echo.matrixWorld.clone();
  }
  const carving = force || seal.phase === 'in';
  if (!carving) return;
  const brought = new Set();
  for (const id of CARRIED_IDS) {
    const world = itemMesh(id);
    const hand = handMesh(id);
    if (world) brought.add(world);
    if (hand && hand !== world) brought.add(hand);
  }
  for (const id of CARRIED_IDS) {
    const group = activeSolidGroup(id);
    const geometry = solidState[id]?.geometry;
    if (!group?.visible || !geometry) continue;
    if (!annihilationAllowed('real', 'anchor')) continue;
    group.updateWorldMatrix(true, true);
    const matrix = group.matrixWorld.clone();
    const origin = new THREE.Vector3().setFromMatrixPosition(matrix);
    const box = worldBox(geometry, matrix);
    for (const cutterId of CARRIED_IDS) {
      const echo = echoItems[cutterId];
      if (!echoGeom[cutterId] || !echo || brought.has(echo)) continue;
      // Items carried in together are not carved by each other's past copies.
      if (itemCarried(id) && itemCarried(cutterId)) continue;
      const cutterOrigin = new THREE.Vector3().setFromMatrixPosition(echoMatrix[cutterId]);
      if (id === cutterId && samePlace(origin.distanceTo(cutterOrigin))) continue;
      if (!box.intersectsBox(worldBox(echoGeom[cutterId], echoMatrix[cutterId]))) continue;
      const token = `${id}:${cutterId}:${poseStamp(matrix)}:${poseStamp(echoMatrix[cutterId])}:${echoGeom[cutterId].attributes.position.count}`;
      if (carveDone.has(token)) continue;
      let next = null;
      try {
        next = subtractGeometry(geometry, matrix, echoGeom[cutterId], echoMatrix[cutterId]);
      } catch (err) {
        carveDone.add(token);
        continue;
      }
      const before = geometryVolume(geometry);
      const after = geometryVolume(next);
      carveDone.add(token);
      if (before - after > 1e-6) adoptSolid(id, next, cutterId);
      else next.dispose?.();
    }
  }
}

function attachHoldPick(group, id, size = 0.14) {
  if (group.userData.holdPick) return;
  const pick = new THREE.Mesh(new THREE.BoxGeometry(size, size, size), pickMat);
  pick.userData = { type: 'held', id };
  group.add(pick);
  pickList.push(pick);
  group.userData.holdPick = pick;
}

function takeNuke() {
  if (nuke.carried || findPackSlot('nuke') >= 0 || !nuke.core) return;
  // Free core on the ground can always be picked up.
  if (nuke.seated || nuke.shellCarried) {
    if (!nuke.split) {
      setStatus(nuke.shellCarried
        ? '金属外壳还在背包里。先对其点「拆合外壳」，再取出核弹'
        : '外壳和支架是一体的，核弹只是被撑在里面。先把外壳拆成两半，再取出核弹');
      return;
    }
  }
  if (!canPack('nuke')) {
    setStatus(packCount() >= BACKPACK_SLOTS
      ? '背包已满（最多 6 格）'
      : overweightMessage());
    return;
  }
  if (!addToBackpack({ type: 'nuke' })) return;
  nuke.seated = false;
  nuke.hovering = null;
  nuke.parked = walker ? walkerCellLabel() : '1-6';
  if (nuke.core) nuke.core.visible = false;
  syncNukeCorePick();
  setStatus(nuke.shellCarried
    ? '核弹已放入背包。可对核心或外壳点「使用」重新合成整体'
    : findPackSlot('shell') >= 0
      ? '核弹已放入背包。可对核心或外壳点「使用」重新合成整体'
      : '核弹已放入背包。金属外壳留在原地，也可被屏障套膜');
  setPackOpen(true);
}

function dropHeldItem(id) {
  if (!walker || !itemCarried(id)) return;
  const forward = lookLocal(walker.yaw, 0);
  const floor = Math.max(0, Math.min(2, Math.floor((walker.pos.y + 0.05) / FLOOR_H)));
  const mesh = itemMesh(id);
  if (id === 'nuke') {
    const hold = 0.55;
    const placed = slide(
      walker.pos.x,
      walker.pos.z,
      forward.x * hold,
      forward.z * hold,
      floor,
      walker.building.doors,
    );
    walker.building.floorGroups[floor].add(mesh);
    mesh.position.set(placed.x, floor * FLOOR_H + NUKE_CORE_R, placed.z);
    mesh.visible = true;
    nuke.carried = false;
    nuke.seated = false;
    nuke.parked = walkerCellLabel();
    syncNukeCorePick();
    setStatus('核弹已放在面前，可再点击拾取');
    return;
  }
  const reach = 0.75;
  const placed = slide(
    walker.pos.x,
    walker.pos.z,
    forward.x * reach,
    forward.z * reach,
    floor,
    walker.building.doors,
  );
  const lift = id === 'pot' ? 0.15 : id === 'lamp' ? 0.0 : 0.02;
  walker.building.floorGroups[floor].add(mesh);
  if (id === 'seal') {
    poseSealToken(mesh, placed.x, floor * FLOOR_H, placed.z, { hover: false });
    mesh.visible = true;
    seal.carried = false;
    seal.parked = walkerCellLabel();
  } else {
    mesh.position.set(placed.x, floor * FLOOR_H + lift, placed.z);
    mesh.visible = true;
    if (id === 'key') {
      keyItem.carried = false;
      keyItem.parked = walkerCellLabel();
    } else if (id === 'lamp') {
      lampItem.carried = false;
      lampItem.parked = walkerCellLabel();
      syncLampLight();
    } else {
      potItem.carried = false;
      potItem.parked = walkerCellLabel();
    }
  }
  const name = id === 'seal' ? '印章'
    : id === 'key' ? '钥匙'
      : id === 'lamp' ? '小夜灯'
        : '透析壶';
  setStatus(`${name}已放在面前的地上`);
}

function syncHandItems() {
  if (!walker?.group?.userData?.pivots) return;
  const arms = walker.group.userData.pivots;
  if (!seal.hand) {
    seal.hand = buildInkSeal();
    seal.hand.traverse((obj) => {
      if (!obj.isMesh) return;
      obj.raycast = () => {};
      obj.userData.handItem = true;
    });
    seal.hand.position.set(-0.02, -0.4, 0.05);
    attachHoldPick(seal.hand, 'seal');
    registerVolume('seal', seal.hand);
  }
  if (!keyItem.hand) {
    keyItem.hand = makeKeyModel();
    keyItem.hand.scale.setScalar(0.85);
    keyItem.hand.traverse((obj) => {
      if (!obj.isMesh) return;
      obj.raycast = () => {};
      obj.userData.handItem = true;
    });
    keyItem.hand.position.set(0, -0.4, 0.05);
    attachHoldPick(keyItem.hand, 'key');
    registerVolume('key', keyItem.hand);
  }
  if (seal.carried) {
    if (seal.hand.parent !== arms.armR) arms.armR.add(seal.hand);
    seal.hand.visible = true;
  } else {
    seal.hand.visible = false;
  }
  if (keyItem.carried) {
    if (keyItem.hand.parent !== arms.armL) arms.armL.add(keyItem.hand);
    keyItem.hand.visible = true;
  } else {
    keyItem.hand.visible = false;
  }
  if (!potItem.hand) {
    potItem.hand = makePotModel();
    potItem.hand.traverse((obj) => {
      if (!obj.isMesh) return;
      obj.raycast = () => {};
      obj.userData.handItem = true;
    });
    potItem.hand.position.set(0.28, -0.42, 0.08);
    attachHoldPick(potItem.hand, 'pot', 0.22);
    registerVolume('pot', potItem.hand);
  }
  if (potItem.carried) {
    if (potItem.hand.parent !== arms.armR) arms.armR.add(potItem.hand);
    potItem.hand.visible = true;
  } else {
    potItem.hand.visible = false;
  }
  if (!lampItem.hand) {
    lampItem.hand = makeLampModel(false);
    lampItem.hand.traverse((obj) => {
      if (!obj.isMesh) return;
      obj.raycast = () => {};
      obj.userData.handItem = true;
    });
    lampItem.hand.position.set(0.22, -0.38, 0.06);
    lampItem.hand.scale.setScalar(0.9);
    attachHoldPick(lampItem.hand, 'lamp', 0.16);
  }
  if (lampItem.carried) {
    if (lampItem.hand.parent !== arms.armL) arms.armL.add(lampItem.hand);
    lampItem.hand.visible = true;
  } else if (lampItem.hand) {
    lampItem.hand.visible = false;
  }
  syncLampLight();
}

function heldSheet() {
  if (docItem.held) return docItem.held;
  const group = new THREE.Group();
  const page = new THREE.Mesh(
    new THREE.BoxGeometry(0.16, 0.22, 0.008),
    new THREE.MeshLambertMaterial({ map: paperTexture(), color: 0xf4efe2 }),
  );
  page.raycast = () => {};
  docItem.heldMesh = page;
  group.add(page);
  group.position.set(0.12, -0.06, -0.24);
  group.rotation.set(-0.4, -0.3, 0.1);
  docItem.held = group;
  return group;
}

function syncHeldDoc(show) {
  const sheet = heldSheet();
  const want = !!(show && docItem.carried && walker && walker.view === 'first');
  if (want && sheet.parent !== camera) camera.add(sheet);
  else if (!want && sheet.parent) sheet.parent.remove(sheet);
}

function syncHeldBarrier(_show) {
  // Barrier balls are used from the backpack UI, not as a camera-hand mesh.
  const carried = barriers.find((barrier) => barrier.carried);
  if (!heldBarrier) {
    const group = new THREE.Group();
    const ball = new THREE.Mesh(
      new THREE.SphereGeometry(0.05, 14, 10),
      new THREE.MeshBasicMaterial({ color: 0x111111 }),
    );
    ball.raycast = () => {};
    const pick = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), pickMat);
    pick.userData = { type: 'held-barrier', barrier: null };
    group.add(ball, pick);
    group.position.set(0.16, -0.1, -0.28);
    pickList.push(pick);
    heldBarrier = { group, pick };
  }
  heldBarrier.pick.userData.barrier = carried || null;
  if (heldBarrier.group.parent) heldBarrier.group.parent.remove(heldBarrier.group);
  heldBarrier.group.visible = false;
}

function syncHeldKey(show) {
  if (!keyItem.held) {
    const mini = new THREE.Group();
    const gold = new THREE.MeshLambertMaterial({ color: 0xd4b15a });
    const bow = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.007, 8, 14), gold);
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.01, 0.014), gold);
    shaft.position.x = 0.055;
    bow.rotation.y = Math.PI / 2;
    mini.add(bow, shaft);
    mini.position.set(-0.1, -0.07, -0.22);
    mini.rotation.set(0.2, 0.6, 1.2);
    mini.traverse((obj) => {
      if (obj.isMesh) obj.raycast = () => {};
    });
    attachHoldPick(mini, 'key');
    keyItem.held = mini;
  }
  const want = !!(show && keyItem.carried && walker && walker.view === 'first');
  if (want && keyItem.held.parent !== camera) camera.add(keyItem.held);
  else if (!want && keyItem.held.parent) keyItem.held.parent.remove(keyItem.held);
}

function syncHoverItems() {
  // Backpack items never ride the hover pads. Only free items on the ground do.
  if (!walker || walker.building !== reality) return;
  parkNukeIfHover();
}

function meteorSurfacePoints(stone, count = 10) {
  const pos = stone.geometry.attributes.position;
  const step = Math.max(1, Math.floor(pos.count / count));
  const points = [];
  stone.updateWorldMatrix(true, false);
  for (let i = 0; i < pos.count && points.length < count; i += step) {
    points.push(stone.localToWorld(new THREE.Vector3(pos.getX(i), pos.getY(i), pos.getZ(i))));
  }
  return points;
}

function meteorInSight() {
  if (!walker) return false;
  if (barriers.some((barrier) => barrier.form === 'film' && barrier.host === 'meteor')) return false;
  const root = walker.building?.root;
  if (!root) return false;
  root.updateWorldMatrix(true, false);
  const eye = new THREE.Vector3(walker.pos.x, walker.pos.y + (walker.eye ?? EYE_HEIGHT), walker.pos.z);
  eye.applyMatrix4(root.matrixWorld);
  const look = lookLocal(walker.yaw, walker.pitch).transformDirection(root.matrixWorld);
  const blockers = sightMeshes.filter((mesh) => isShown(mesh));
  for (const entry of meteor.stones) {
    if (!entry.stone || !isShown(entry.stone)) continue;
    for (const point of meteorSurfacePoints(entry.stone)) {
      if (!lookingAtPoint(eye.toArray(), look.toArray(), point.toArray())) continue;
      if (barrierBlocksPoint(eye, point)) continue;
      const dir = point.clone().sub(eye);
      const dist = dir.length();
      if (dist < 0.2) return true;
      raycaster.set(eye, dir.multiplyScalar(1 / dist));
      raycaster.far = dist - 0.05;
      const hit = raycaster.intersectObjects(blockers, false)[0];
      raycaster.far = Infinity;
      if (!hit) return true;
    }
  }
  return false;
}

function paintDecipherSheet(mesh, seconds) {
  const tex = canvasTex((ctx) => {
    ctx.fillStyle = '#f4efe2';
    ctx.fillRect(0, 0, 64, 64);
    ctx.fillStyle = '#2a241c';
    ctx.font = '700 8px sans-serif';
    ctx.fillText('破译记录', 4, 12);
    ctx.font = '8px sans-serif';
    ctx.fillText(formatDuration(seconds), 4, 28);
  });
  mesh.material.map = tex;
  mesh.material.needsUpdate = true;
  mesh.userData.seconds = seconds;
}

function updateMeteorAndDecipher() {
  const now = sealNowSeconds();
  for (const entry of meteor.stones) {
    if (!entry.stone) continue;
    const seconds = entry.building?.kind === 'anchor' && seal.live?.triggerAt
      ? anchorMoment(now, seal.live.brandAt, seal.live.triggerAt)
      : now;
    entry.stone.scale.setScalar(meteorScale(seconds));
  }
  // Decipher follows the world clock while watching. Match clears only skipSealMinutes
  // (same as the +60/+120/+240 buttons), so one hour of world time → one hour of decipher.
  const watching = meteor.active && meteorInSight();
  const step = decipherTick(meteor.progress, watching, now, meteor.last);
  meteor.progress = step.progress;
  meteor.last = step.last;
  if (meteor.active || meteor.progress > 0) syncDecipherCodes();
  const label = document.getElementById('decipherTime');
  if (label) {
    const latest = docNet.codes[docNet.codes.length - 1];
    label.textContent = meteor.active
      ? `破译中 ${formatDuration(meteor.progress)}${latest ? ` · ${latest.slice(0, 8)}…` : ''}${watching ? '' : '（视线离开）'}`
      : '';
  }
  if (!document.getElementById('codePad')?.hidden) {
    if (termView === 'upload') refreshTerminalUpload();
    else if (termView === 'view') refreshTerminalView();
  }
}

function updateRadiationMark() {
  // Radiation UI and damage run through updateVitalsAndRadiation on the world clock.
  if (!walker) {
    const badge = document.getElementById('radBadge');
    if (badge) badge.hidden = true;
  }
}

function updateSealHud() {
  const on = !!(realMode && walker);
  document.body.classList.toggle('seal-time', on);
  const clock = document.getElementById('sealClock');
  const box = document.getElementById('sealBox');
  if (clock) clock.hidden = !on;
  if (box) box.hidden = !on;
  // Building dolls / 新狱卒 walk into the tower without switching orbit view —
  // keep floor seal pads visible/pickable whenever tower cast is active.
  refreshTowerSealCastIfNeeded();
  syncHeldStamp(on);
  syncHeldKey(on);
  syncHeldBarrier(on);
  updateMeteorAndDecipher();
  updateRadiationMark();
  syncHandItems();
  applyDoorPolicy();
  tickCorridorLight();
  placeReplayItems();
  applyAnnihilation();
  updateNukeBroadcast();
  updateNukeSiren();
  if (!on) return;
  ensureSealClock();
  const now = sealNowSeconds();
  const time = formatWorldDateTime(now);
  const weatherEl = document.getElementById('sealWeather');
  const weatherText = weatherSystem?.getLabel?.() || '';
  const timeEl = document.getElementById('sealTime');
  const phaseEl = document.getElementById('sealPhase');
  const anchorEl = document.getElementById('sealAnchorTime');
  if (timeEl && timeEl.textContent !== time) timeEl.textContent = time;
  if (weatherEl && weatherEl.textContent !== weatherText) weatherEl.textContent = weatherText;
  if (phaseEl) phaseEl.textContent = sealPhaseLabel(seal.phase);
  // Keep hour/minute/second inputs synced to the current world clock.
  const parts = worldDateTime(now);
  const hourEl = document.getElementById('clockHour');
  const minuteEl = document.getElementById('clockMinute');
  const secondEl = document.getElementById('clockSecond');
  if (hourEl && document.activeElement !== hourEl) hourEl.value = String(parts.hour);
  if (minuteEl && document.activeElement !== minuteEl) minuteEl.value = String(parts.minute);
  if (secondEl && document.activeElement !== secondEl) secondEl.value = String(parts.second);
  if (anchorEl) {
    const label = seal.live && seal.live.triggerAt
      ? `锚定 ${formatClock(anchorMoment(now, seal.live.brandAt, seal.live.triggerAt))}`
      : '';
    if (anchorEl.textContent !== label) anchorEl.textContent = label;
  }
  const choosing = !!(on && (seal.menuOpen || seal.phase));
  if (box) box.hidden = !choosing;
  const menu = document.getElementById('sealMenu');
  if (menu) menu.hidden = !choosing;
  const phaseBtn = document.getElementById('sealBtn');
  if (phaseBtn) {
    phaseBtn.hidden = !seal.phase;
    const caption = phaseBtn.querySelector('.seal-caption');
    const label = sealPhaseAction(seal.phase) || '下一时期';
    if (caption && caption.textContent !== label) caption.textContent = label;
  }
  const stampAnchorBtn = document.getElementById('stampAnchor');
  const eraseAnchorBtn = document.getElementById('eraseAnchor');
  const stampReturnBtn = document.getElementById('stampReturn');
  const triggerBtn = document.getElementById('triggerReturn');
  if (stampAnchorBtn) {
    // Green anytime except during a live world; replacing keeps a single green.
    stampAnchorBtn.disabled = !!(seal.phase || seal.live);
  }
  if (eraseAnchorBtn) {
    eraseAnchorBtn.disabled = !seal.branded || !!(seal.phase || seal.live);
  }
  // Red anytime (order free); trigger needs red + a green recording, and no live world.
  if (stampReturnBtn) stampReturnBtn.disabled = false;
  if (triggerBtn) {
    triggerBtn.disabled = !seal.returnMarked || !currentSealBind() || !!(seal.phase || seal.live);
  }
  syncTowerSealDirRow();
  const hint = document.getElementById('sealHint');
  if (hint) {
    const noticed = seal.notice && performance.now() < seal.noticeUntil;
    let text = '绿：烙锚定并开始记录；红：随时可烙（本身无效果）；触发回归才进锚入准备；灰：擦绿印并作废记录。';
    if (noticed) text = seal.notice;
    else if (seal.phase === 'prep-in') text = '锚入准备期：人偶仍在现实，看得到锚定世界影像（不可交互）。';
    else if (seal.phase === 'in') text = '锚入期：重演人偶/门是刚体，会撞开现实人偶；不可阻挡它们，也不能改锚定世界。';
    else if (seal.phase === 'prep-out') text = '锚出准备期：人偶仍在锚定世界，看得到现实影像，但一切交互仍不可发生。';
    else if (seal.returnMarked && !seal.branded) text = '已有红印。先烙绿印开始记录，再触发回归。';
    else if (seal.returnMarked) text = '回归印记已烙下（尚未触发）。触发后才进入锚入准备期。';
    else if (seal.branded && seal.nextBrandAt && !(seal.phase || seal.live)) text = '已锚出：旧世界已删。当前绿印正在记录；可烙/触发回归，或灰色擦除印记。';
    else if (seal.branded) text = '锚定印记已开始记录现实。可随时烙回归，或用灰色擦除（作废记录）。';
    if (hint.textContent !== text) hint.textContent = text;
    hint.classList.toggle('is-warn', !!(noticed && seal.noticeWarn));
  }
}

function syncAnchorHudTools() {
  const tools = document.getElementById('anchorHudTools');
  // Seal-created anchors hide these copy-only visibility/enter tools.
  if (tools) tools.hidden = !(anchor && anchorSource === 'copy');
  const panel = document.getElementById('pairPanel');
  if (panel) panel.hidden = !anchor;
  refreshEnterButton();
}

function refreshEnterButton() {
  const inAnchor = walker?.building?.kind === 'anchor';
  const locked = !!seal.phase || !anchor;
  const enterReal = document.getElementById('enterReal');
  const enterAnchor = document.getElementById('enterAnchor');
  if (enterReal) {
    enterReal.disabled = locked || !walker || !inAnchor;
    enterReal.classList.toggle('active', !!walker && !inAnchor);
  }
  if (enterAnchor) {
    enterAnchor.disabled = locked || !walker || inAnchor;
    enterAnchor.classList.toggle('active', !!inAnchor);
  }
}

function lookUpLocal(yaw, pitch) {
  const up = new THREE.Vector3(
    -Math.sin(yaw) * Math.sin(pitch),
    Math.cos(pitch),
    -Math.cos(yaw) * Math.sin(pitch),
  );
  if (up.lengthSq() < 1e-8) up.set(0, 1, 0);
  return up.normalize();
}

function placeWalkerGroup() {
  if (!walker?.building?.root) {
    if (walker && reality) walker.building = reality;
    if (!walker?.building?.root) return;
  }
  const root = walker.building.root;
  root.updateWorldMatrix(true, false);
  const buildingQ = new THREE.Quaternion().setFromRotationMatrix(root.matrixWorld);
  const planted = walker.pos.clone();
  if (walker.pose === 'pod' && walker.podIndex >= 0) {
    const pod = podRecords[walker.podIndex];
    const feet = lockWalkerInPod() || podFeetWorld(pod);
    // Body orientation is locked to the pod; looking around does not twist the doll.
    walker.group.quaternion.copy(buildingQ).multiply(podLieQuaternion(pod?.rotation.y || 0));
    if (feet) planted.set(feet.x, feet.y, feet.z);
  } else {
    // Tower corridor: final yaw comes from travel direction (down = reverse of up).
    let faceYaw = walker.yaw;
    if (
      canUseTowerControls()
      && walker.stairLock
      && !isOnRoofDeck(walker.pos.y)
    ) {
      const goingUp = towerCorridorAscending();
      faceYaw = stairYawAtPoint(walker.pos.x, walker.pos.z, goingUp);
      walker.yaw = faceYaw;
      walker.stairAscending = goingUp;
    }
    const yawQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -faceYaw);
    walker.group.quaternion.copy(buildingQ).multiply(yawQ);
    planted.y += 0.03;
  }
  walker.group.position.copy(planted).applyMatrix4(root.matrixWorld);
  const showBody = walker.view === 'god';
  walker.group.visible = true;
  const hideTowerVitals = isTowerDoll(currentDoll)
    || pointInTower(walker.pos.x, walker.pos.z, walker.pos.y);
  walker.group.traverse((obj) => {
    if (!obj.isMesh) return;
    if (obj.userData.healthBar) obj.visible = !hideTowerVitals;
    else if (obj.userData.handItem) obj.visible = true;
    else obj.visible = showBody;
  });
  const healthRoot = walker.group.userData.healthRoot;
  if (healthRoot) {
    healthRoot.quaternion.identity();
    healthRoot.visible = !hideTowerVitals;
  }
  const radMark = walker.group.userData.rad;
  if (radMark && hideTowerVitals) radMark.visible = false;
  const lines = headAreaLines();
  paintHeadTag(walker.group.userData.tag, lines.top, lines.bottom, lines.inAnchor);
  applyWalkerOutfit();
  syncHealthBar();
}

function inTowerGameplay() {
  if (!walker) return false;
  // Inside the three-storey building → room labels / 锚入 / 印章 follow the building.
  if (inBuildingGameplay()) return false;
  const inTowerSpace = !!(
    pointInsideTowerShell(walker.pos.x, walker.pos.z, walker.pos.y)
    || pointInTower(walker.pos.x, walker.pos.z, walker.pos.y)
  );
  // 新狱卒 / 三层六人偶：人在高塔内才按高塔规则匹配。
  if (isOutdoorDoll(currentDoll) || isBuildingCastDoll(currentDoll)) return inTowerSpace;
  return !!(isTowerDoll(currentDoll) || inTowerSpace);
}

function walkerCellLabel() {
  if (inTowerGameplay()) {
    const reg = towerRegionAt(walker.pos.x, walker.pos.z, walker.pos.y + 0.5);
    return reg?.label || '楼外';
  }
  return areaLabel(mx(walker.pos.x), walker.pos.z, walker.pos.y + 0.5);
}

function headAreaLines() {
  const here = walkerCellLabel();
  const inAnchor = walker.building?.kind === 'anchor';
  updatePairs();
  const other = inTowerGameplay()
    ? towerCounterpartLabel(inAnchor)
    : counterpartLabel(here, inAnchor);
  return { top: here, bottom: other, inAnchor };
}

function activePairRows() {
  return inTowerGameplay() ? towerPairRows : pairRows;
}

function counterpartLabel(here, inAnchor) {
  const rows = activePairRows();
  if (!rows.length || !here || here === '楼外') return '无';
  const dash = here.indexOf('-');
  if (dash < 0) return '无';
  const floor = Number(here.slice(0, dash));
  const roomRaw = here.slice(dash + 1);
  const room = /^[0-9]+$/.test(roomRaw) ? Number(roomRaw) : roomRaw;
  return labelCounterparts(rows, floor, room, inAnchor);
}

/** Live region under the other tower mount at the walker's mapped world point. */
function towerCounterpartLabel(inAnchor) {
  const mapped = mapWalkerTowerPose(inAnchor ? 'real' : 'anchor');
  if (!mapped) return '无';
  const reg = towerRegionAt(mapped.x, mapped.z, mapped.y + 0.5);
  return reg?.label || '楼外';
}

/**
 * Map the doll's tower-local pose into the other mount via current relative transform.
 * kind = destination world ('anchor' | 'real').
 */
function mapWalkerTowerPose(kind) {
  if (!walker) return null;
  const fromMount = walker.building?.kind === 'anchor' ? towerAnchorMount : towerRealityMount;
  const toMount = kind === 'anchor' ? towerAnchorMount : towerRealityMount;
  if (!fromMount || !toMount) return null;
  fromMount.updateWorldMatrix(true, false);
  toMount.updateWorldMatrix(true, false);
  const point = mapTowerPointBetweenMounts(
    walker.pos.x, walker.pos.y, walker.pos.z,
    fromMount.matrixWorld, toMount.matrixWorld,
  );
  if (!point) return null;
  const yaw = mapTowerYawBetweenMounts(
    walker.yaw, fromMount.matrixWorld, toMount.matrixWorld,
  );
  return { ...point, yaw };
}

/** Whether a mapped tower pose is a safe landing for 锚入/锚出. */
function towerTransferLanding(mapped, { preferHatch = null } = {}) {
  if (!mapped || !pointInTower(mapped.x, mapped.z, mapped.y)) return null;
  const hatch = preferHatch == null ? towerHatchOpen() : !!preferHatch;
  const support = towerSupportY(mapped.x, mapped.z, mapped.y, hatch);
  if (support == null) return null;
  return {
    x: mapped.x,
    y: support,
    z: mapped.z,
    yaw: mapped.yaw,
    region: towerRegionAt(mapped.x, mapped.z, support + 0.5),
  };
}

function paintHeadTag(tag, top, bottom, inAnchor) {
  const key = `${inAnchor ? 1 : 0}|${top}|${bottom}`;
  if (!tag || tag.text === key) return;
  tag.text = key;
  const ctx = tag.ctx;
  ctx.clearRect(0, 0, 256, 128);
  const drawLine = (text, y, fill, ink) => {
    ctx.fillStyle = fill;
    ctx.fillRect(6, y - 26, 244, 52);
    ctx.fillStyle = ink;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    let size = 42;
    ctx.font = `700 ${size}px sans-serif`;
    while (size > 22 && ctx.measureText(text).width > 228) {
      size -= 2;
      ctx.font = `700 ${size}px sans-serif`;
    }
    ctx.fillText(text, 128, y);
  };
  if (inAnchor) {
    drawLine(top, 38, 'rgba(184, 90, 40, 0.96)', '#fff4e8');
    drawLine(bottom, 96, 'rgba(26, 82, 120, 0.96)', '#e7f4ff');
  } else {
    drawLine(top, 38, 'rgba(26, 82, 120, 0.96)', '#e7f4ff');
    drawLine(bottom, 96, 'rgba(184, 90, 40, 0.96)', '#fff4e8');
  }
  tag.texture.needsUpdate = true;
}

function godViewYaw() {
  const dir = lookLocal(walker.orbitYaw || 0, walker.orbitPitch ?? -0.28);
  if (dir.x * dir.x + dir.z * dir.z < 1e-6) return walker.yaw;
  return Math.atan2(-dir.x, dir.z);
}

/** Current corridor/platform facing: true = uphill. Toggled only by Space (or snap defaults). */
function towerCorridorAscending() {
  return !walker || walker.stairAscending !== false;
}

/** Snap corridor facing to the up or down outer-ring tangent. Position unchanged. */
function applyTowerCorridorFacing(ascending) {
  if (!walker) return;
  walker.stairAscending = !!ascending;
  walker.yaw = stairYawAtPoint(walker.pos.x, walker.pos.z, !!ascending);
  walker.pitch = ascending ? -0.14 : 0.2;
}

/** Space: flip uphill/downhill facing without moving. */
function toggleTowerCorridorFacing() {
  if (!walker?.stairLock || isOnRoofDeck(walker.pos.y)) return false;
  applyTowerCorridorFacing(!towerCorridorAscending());
  setStatus(towerCorridorAscending() ? '朝向上楼方向' : '朝向下楼方向');
  return true;
}

/** Keep tower-corridor facing on the live outer-ring tangent (rotates with the helix). */
function syncTowerCorridorFacing(stairState, dt = 1 / 60) {
  if (!walker || !stairState || !canUseTowerControls()) return false;
  // Roof terrace restores free look / free facing — no corridor lock.
  if (stairState.onRoof || isOnRoofDeck(walker.pos.y)) return false;
  // Stairs and outer-door platforms share the same corridor tangent facing.
  if (!(stairState.onStairs || stairState.onLanding || stairState.inAnnulus)) return false;
  const ascending = towerCorridorAscending();
  const target = stairYawAtPoint(walker.pos.x, walker.pos.z, ascending);
  if (stairState.onLanding || walker.stairMode) {
    walker.yaw = target;
  } else {
    const maxStep = Math.max(0.25, Math.min(3.2, (dt || 1 / 60) * 12));
    walker.yaw = approachYaw(walker.yaw, target, maxStep);
  }
  walker.pitch = ascending ? -0.14 : 0.2;
  return true;
}

function towerOuterDoorAtFloor(floorNo) {
  return collisionTowerDoors().find((d) => d.ring === 'outer' && d.floor === floorNo && !d.isHatch) || null;
}

/** Near the south outer door on the interior floor disk. */
function nearTowerOuterDoorInside() {
  if (!walker) return false;
  const floorNo = towerFloorNoAt(walker.pos.y);
  const spot = outerDoorInsidePoint(floorNo);
  const r = radiusOf(walker.pos.x, walker.pos.z);
  if (r > OUTER_RING_R - 0.05) return false;
  return Math.hypot(walker.pos.x - spot.x, walker.pos.z - spot.z) < 0.85
    && Math.abs(walker.pos.y - spot.y) < 0.6;
}

/**
 * P near the east-rim rope ladder: mount / dismount.
 * While mounted, W/↑ climbs up and S/↓ climbs down.
 */
function tryRopeLadderPass() {
  // Any walker near the ladder may climb (1–9 / 新狱卒 / 三层六人偶).
  if (!walker) return false;
  if (!(
    isOutdoorExploreActive()
    || isOutdoorDoll(currentDoll)
    || isTowerDoll(currentDoll)
    || isBuildingCastDoll(currentDoll)
    || canUseTowerControls()
  )) {
    return false;
  }
  if (!nearRopeLadder(walker.pos.x, walker.pos.z, walker.pos.y)) return false;
  const path = ropeLadderPath();
  if (walker.ladderLock) {
    const distTop = Math.abs(walker.pos.y - path.yTop);
    const distBot = Math.abs(walker.pos.y - path.yBottom);
    if (distTop > 1.8 && distBot > 1.8) {
      setStatus('请先爬到绳梯顶端或底端，再按 P 离开');
      return true;
    }
    walker.ladderLock = false;
    if (distTop <= distBot) {
      // Step onto east rim ground, slightly outside the shaft.
      walker.pos.set(path.x - 0.85, 0, path.z);
      walker.yaw = Math.PI / 2;
      setStatus('已离开绳梯，站在深井东侧地面');
    } else {
      // Step into the well annulus at the bottom (do not snap to the top).
      walker.pos.set(path.x + 0.95, path.yBottom, path.z);
      walker.yaw = -Math.PI / 2;
      setStatus('已离开绳梯，可在井底自由活动');
    }
    syncWalkerCamera();
    return true;
  }
  // Mount at the current height — never jump to the other end.
  clearTowerStairLock();
  walker.ladderLock = true;
  walker.pos.x = path.x;
  walker.pos.z = path.z;
  if (!(walker.pos.y > path.yBottom - 0.5 && walker.pos.y < path.yTop + 0.5)) {
    // Prefer the nearer end when y is wild.
    const distTop = Math.abs(walker.pos.y - path.yTop);
    const distBot = Math.abs(walker.pos.y - path.yBottom);
    walker.pos.y = distTop <= distBot ? path.yTop : path.yBottom;
  } else {
    walker.pos.y = Math.max(path.yBottom, Math.min(path.yTop, walker.pos.y));
  }
  setStatus('已抓住绳梯：W/↑ 上、S/↓ 下；到顶或底再按 P 离开');
  syncWalkerCamera();
  return true;
}

/**
 * P near the roof hatch: open → terrace, or close → back under the hatch.
 * Stair camera is locked so the overhead leaf is hard to click; keyboard is the primary path.
 */
function tryTowerRoofHatchPass() {
  if (!walker || !canUseTowerControls()) return false;
  if (inSealAnchorPresence() || sealBlocksWorldInteraction(false)) {
    setStatus('人偶仍在锚定世界里，不能交互');
    return true;
  }
  const hatchOpen = towerHatchOpen();
  if (!nearTowerRoofHatch(walker.pos.x, walker.pos.z, walker.pos.y, hatchOpen)) return false;
  const door = collisionTowerDoors().find((d) => d.isHatch);
  if (!door) return false;
  if (isAnchorTowerDoor(door) || objectInAnchorWorld(door.pick) || objectInAnchorWorld(door.leaf)) {
    setStatus('锚定高塔是影像，不能改变门');
    return true;
  }
  toggleTowerRoofHatch(door);
  return true;
}

/**
 * P: pass the outer door.
 * - Platform + standing in the floor-label circle → enter the floor.
 * - Inside near the outer door → exit onto the platform label circle.
 */
function tryTowerOuterDoorPass() {
  if (!walker || !canUseTowerControls() || isOnRoofDeck(walker.pos.y)) return false;
  const hatch = towerHatchOpen();
  const state = towerStairState(walker.pos.x, walker.pos.z, walker.pos.y, hatch);
  const floorNo = towerFloorNoAt(walker.pos.y);
  const door = towerOuterDoorAtFloor(floorNo);

  if (state.onLanding) {
    // Platform side: must stand in the scorched floor-number circle.
    if (!pointInLandingBrand(walker.pos.x, walker.pos.z, floorNo)) {
      setStatus('请站到楼层标签的圈内，再按 P 进门');
      return false;
    }
    if (door && !door.open) {
      setStatus(`请先打开 ${floorNo} 层外门，再按 P 进门`);
      return false;
    }
    const inside = outerDoorInsidePoint(floorNo);
    walker.pos.set(inside.x, inside.y, inside.z);
    walker.yaw = inside.yaw;
    walker.pitch = -0.12;
    clearTowerStairLock();
    setStatus(`已进入 ${floorNo} 层`);
    syncWalkerCamera();
    return true;
  }

  if (!state.inAnnulus && nearTowerOuterDoorInside()) {
    if (door && !door.open) {
      setStatus(`请先打开 ${floorNo} 层外门，再按 P 出门`);
      return false;
    }
    // Exit onto the label circle (not a hard snap from stairs — only via P).
    const spot = landingCenterPoint(floorNo);
    walker.pos.set(spot.x, spot.y, spot.z);
    walker.stairLock = true;
    walker.stairMode = null;
    walker._wasOnLanding = true;
    applyTowerCorridorFacing(true);
    if (walker.landingFloorAnnounced !== floorNo) {
      walker.landingFloorAnnounced = floorNo;
      showHeadWarning(`已到${floorNo}层`, { kind: 'info', ms: 2200 });
    }
    setStatus(`已出到 ${floorNo} 层平台`);
    syncWalkerCamera();
    return true;
  }

  if (walker.stairLock && state.onLanding) {
    setStatus('请站到楼层标签的圈内，再按 P 进门');
  } else if (canUseTowerControls()) {
    setStatus('靠近外门或站在平台楼层标签圈内，再按 P 进出门');
  }
  return false;
}

function syncWalkerCamera() {
  if (nuke.cinematic || !walker) return;
  if (!walker.building?.root) {
    walker.building = reality || walker.building;
    if (!walker.building?.root) return;
  }
  const root = walker.building.root;
  root.updateWorldMatrix(true, false);
  const inPod = walker.pose === 'pod' && walker.podIndex >= 0;
  const towerCam = canUseTowerControls();
  const hatch = towerCam ? towerHatchOpen() : false;
  const stairState = (!inPod && towerCam)
    ? towerStairState(walker.pos.x, walker.pos.z, walker.pos.y, hatch)
    : null;
  // Finalize corridor facing BEFORE planting the doll so the mesh rotates with the stair.
  const corridorFacing = syncTowerCorridorFacing(stairState, walker._stairDt || 1 / 60);
  if (walker.view === 'god' && !inPod && !corridorFacing) walker.yaw = godViewYaw();
  placeWalkerGroup();
  const pod = inPod ? podRecords[walker.podIndex] : null;
  const podPose = inPod ? podWorldPose(pod) : null;

  // Stair / outer-platform lock: same corridor chase cam (landing only adds the floor tip).
  if (walker.stairLock && canUseTowerControls() && !inPod) {
    const { rMid } = towerAnnulusRadii();
    const inward = new THREE.Vector3(
      TOWER_CENTER_X - walker.pos.x,
      0,
      TOWER_CENTER_Z - walker.pos.z,
    );
    if (inward.lengthSq() > 1e-6) inward.normalize();
    else inward.set(0, 0, 1);
    const focus = walker.pos.clone().add(new THREE.Vector3(0, 0.55 * TOWER_DOLL_SCALE, 0));
    const ascending = towerCorridorAscending();
    // Body + camera follow the chosen tangent (up key → uphill, down key → downhill).
    applyTowerCorridorFacing(ascending);
    placeWalkerGroup();
    const forward = lookLocal(walker.yaw, 0).normalize();
    const camLocal = focus.clone()
      .addScaledVector(forward, -1.35)
      .addScaledVector(inward, 0.55)
      .add(new THREE.Vector3(0, 0.55, 0));
    const camR = Math.hypot(camLocal.x - TOWER_CENTER_X, camLocal.z - TOWER_CENTER_Z);
    if (camR > 0.01) {
      const want = Math.min(TOWER_RADIUS - 0.35, Math.max(OUTER_RING_R + 0.25, rMid - 0.15));
      const s = want / camR;
      camLocal.x = TOWER_CENTER_X + (camLocal.x - TOWER_CENTER_X) * s;
      camLocal.z = TOWER_CENTER_Z + (camLocal.z - TOWER_CENTER_Z) * s;
    }
    camera.position.copy(camLocal).applyMatrix4(root.matrixWorld);
    camera.up.set(0, 1, 0).transformDirection(root.matrixWorld);
    controls.target.copy(focus).applyMatrix4(root.matrixWorld);
    camera.lookAt(controls.target);
    return;
  }

  if (walker.view === 'god') {
    const orbitYaw = walker.orbitYaw || 0;
    const orbitPitch = walker.orbitPitch ?? -0.28;
    const dir = lookLocal(orbitYaw, orbitPitch);
    const towerGod = wantsTowerBodyScale();
    const focus = (podPose
      ? new THREE.Vector3(podPose.x, podPose.mattressY + 0.12, podPose.z)
      : walker.pos.clone().add(new THREE.Vector3(0, towerGod ? 0.32 : 0.48, 0)));
    // Tower-scale dolls are smaller — keep god view closer so the doll fills the frame.
    const godDist = inPod ? -1.45 : (towerGod ? -1.05 : -1.65);
    const camLocal = focus.clone().addScaledVector(dir, godDist);
    camera.position.copy(camLocal).applyMatrix4(root.matrixWorld);
    camera.up.copy(lookUpLocal(orbitYaw, orbitPitch).transformDirection(root.matrixWorld));
    controls.target.copy(focus).applyMatrix4(root.matrixWorld);
    camera.lookAt(controls.target);
    return;
  }
  const eyeLocal = walker.pos.clone();
  if (inPod && podPose) {
    // Eyes sit near the skull, along the pod length toward +X from the feet.
    const along = new THREE.Vector3(0.86, 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), podPose.yaw);
    eyeLocal.set(
      walker.pos.x + along.x,
      podPose.mattressY + 0.12,
      walker.pos.z + along.z,
    );
  } else {
    eyeLocal.y += walker.eye ?? EYE_HEIGHT;
  }
  const eye = eyeLocal.applyMatrix4(root.matrixWorld);
  const worldDir = lookLocal(walker.yaw, walker.pitch).transformDirection(root.matrixWorld);
  const worldUp = lookUpLocal(walker.yaw, walker.pitch).transformDirection(root.matrixWorld);
  if (walker.wakeUntil && performance.now() < walker.wakeUntil) {
    const k = (walker.wakeUntil - performance.now()) / 1400;
    eye.y += Math.sin(k * 48) * 0.04 * k;
    worldDir.applyAxisAngle(worldUp, Math.sin(k * 32) * 0.08 * k);
  }
  camera.position.copy(eye);
  camera.up.copy(worldUp);
  controls.target.copy(eye).add(worldDir);
  camera.lookAt(controls.target);
}

function transferAlignSealPaint(prevExplore, nextExplore) {
  if (!reality || prevExplore === nextExplore) return;
  const from = prevExplore
    ? reality.doors.find((d) => d.id === '2-5')
    : specialDoor(reality);
  const to = nextExplore
    ? reality.doors.find((d) => d.id === '2-5')
    : specialDoor(reality);
  if (!from?.arrow || !to?.arrow || from === to) return;
  const color = from.seal || 'gray';
  paintArrow(to, color);
  if (color !== 'gray') paintArrow(from, 'gray');
  // Anchor building never carries brand colors — keep both align doors gray.
  if (anchor) {
    const aFrom = prevExplore
      ? anchor.doors.find((d) => d.id === '2-5')
      : specialDoor(anchor);
    const aTo = nextExplore
      ? anchor.doors.find((d) => d.id === '2-5')
      : specialDoor(anchor);
    if (aFrom?.arrow) paintArrow(aFrom, 'gray');
    if (aTo?.arrow) paintArrow(aTo, 'gray');
  }
}

function sameCastWalk(look) {
  if (!walker) return false;
  if (isOutdoorDoll(look.id)) return isOutdoorDoll(currentDoll);
  if (look.cast === 'tower') return isTowerDoll(currentDoll) && !isOutdoorDoll(currentDoll);
  return !isTowerDoll(currentDoll) && !isOutdoorDoll(currentDoll);
}

function switchDoll(id) {
  const known = DOLLS.concat(TOWER_DOLLS, OUTDOOR_DOLLS).some((d) => d.id === id);
  if (!known) return;
  const chosen = dollById(id);
  const nextView = viewForDoll(chosen);
  const prevExplore = isFloor2Explore();

  // Cross-cast while walking → leave first-person, then switch the orbit scene.
  if (walker && !sameCastWalk(chosen)) {
    exitWalker(true);
  }

  if (!dollSceneReady(chosen)) {
    setView(nextView, { doll: chosen.id, quiet: true });
  } else {
    currentDoll = chosen.id;
    applyWalkerOutfit();
    refreshCharMenu();
  }

  const nextExplore = isFloor2Explore();
  transferAlignSealPaint(prevExplore, nextExplore);
  applyExploreMode();
  if (anchor) alignReality();

  if (!walker) {
    if (chosen.cast === 'tower') {
      setStatus(`已选定 ${chosen.name}（${chosen.bodyJin} 斤）：高塔场景。平视出生在 1 层内圈`);
    } else if (isOutdoorDoll(chosen.id)) {
      setStatus(`已选定 ${chosen.name}（${chosen.bodyJin} 斤）：小屋场景。平视出生在小屋门外`);
    } else if (nextExplore) {
      syncWalkPlaceToRoom('2-1');
      setStatus(`已选定 ${chosen.name}（${chosen.room}）：三层建筑。二层探索模式出生在 2-1`);
    } else {
      syncWalkPlaceToRoom(chosen.room);
      setStatus(`已选定 ${chosen.name}（${chosen.room}）：三层建筑。平视出生在自己的房间 ${chosen.room}`);
    }
    return;
  }

  if (walker.podIndex >= 0) exitSleepPod(null);
  if (chosen.cast === 'tower') {
    applyDefaultSpawn(towerDefaultSpawn());
    setWalkerView('first');
    syncHealthBar();
    setStatus(`${chosen.name} 出现在高塔 1 层内圈（${chosen.bodyJin} 斤）`);
    return;
  }
  if (isOutdoorDoll(chosen.id)) {
    applyDefaultSpawn(hutDefaultSpawn());
    setWalkerView('first');
    syncHealthBar();
    setStatus(`${chosen.name} 已站在小屋门外（${chosen.bodyJin} 斤）`);
    return;
  }
  if (nextExplore) {
    const spawn = buildingDollSpawn(dollById('andre')); // 2-1
    applyDefaultSpawn(spawn);
    syncWalkPlaceToRoom('2-1');
    walker.wakeUntil = performance.now() + 1400;
    setWalkerView('first');
    syncHealthBar();
    setStatus(`${chosen.name} 在 2-1 休眠仓醒来。二层探索模式：印章在 2-1`);
    return;
  }
  const spawn = buildingDollSpawn(chosen);
  applyDefaultSpawn(spawn);
  syncWalkPlaceToRoom(chosen.room);
  walker.wakeUntil = performance.now() + 1400;
  setWalkerView('first');
  syncHealthBar();
  setStatus(`${chosen.name} 在 ${chosen.room} 休眠仓旁醒来`);
}

function enterWalker() {
  const towerCast = isTowerViewMode();
  const outdoorCast = outdoorExplore;
  if (outdoorCast) {
    currentDoll = 'jailer';
  } else if (towerCast) {
    if (!isTowerDoll(currentDoll) || isOutdoorDoll(currentDoll)) currentDoll = 'tower1';
  } else if (isTowerDoll(currentDoll) || isOutdoorDoll(currentDoll) || !DOLLS.some((d) => d.id === currentDoll)) {
    // Entering 三层建筑 from another cast → Bolchi; keep current building doll otherwise.
    currentDoll = 'bolchi';
  }

  const kind = document.getElementById('walkBuilding').value;
  const building = kind === 'anchor' ? anchor : reality;
  if (!building) {
    setStatus('请先复制锚定建筑');
    return;
  }
  if (isFloor2Explore()) {
    const walkPlaceEl = document.getElementById('walkPlace');
    if (walkPlaceEl) walkPlaceEl.value = '2-1';
    moveSealToHome();
  }

  let spot = null;
  let spawn = null;
  if (outdoorCast) {
    spawn = hutDefaultSpawn();
  } else if (towerCast) {
    spawn = towerDefaultSpawn();
  } else if (isFloor2Explore()) {
    spot = placeSpots().find((item) => item.value === '2-1');
  } else {
    // Building doll starts in their own room (Bolchi → 2-4 by default).
    const look = dollById(currentDoll);
    spawn = buildingDollSpawn(look);
    syncWalkPlaceToRoom(look.room);
    spot = placeSpots().find((item) => item.value === look.room);
  }
  if (!spawn && !spot) {
    setStatus('请选择一个房间或走廊标签');
    return;
  }
  const floor = spot ? spot.floor - 1 : 0;
  if (!walker) {
    walker = {
      group: makeWalkerFigure(),
      pos: new THREE.Vector3(),
      yaw: spawn ? spawn.yaw : spot.yaw,
      pitch: 0,
      orbitYaw: spawn ? spawn.yaw : spot.yaw,
      orbitPitch: -0.28,
      eye: EYE_HEIGHT,
      pose: 'stand',
      podIndex: -1,
      view: 'first',
      building,
    };
    scene.add(walker.group);
    const radEl = document.createElement('div');
    radEl.className = 'rad-mark';
    radEl.textContent = '☢';
    const rad = new CSS2DObject(radEl);
    rad.position.set(0, 1.18, 0);
    rad.visible = false;
    walker.group.add(rad);
    walker.group.userData.rad = rad;
  }
  walker.building = building;
  walker.view = 'first';
  walker.yaw = spawn ? spawn.yaw : spot.yaw;
  walker.orbitYaw = walker.yaw;
  walker.pitch = 0;
  walker.eye = EYE_HEIGHT;
  walker.pose = 'stand';
  clearTowerStairLock();
  if (spawn) walker.pos.set(spawn.x, spawn.y, spawn.z);
  else walker.pos.set(mx(spot.x), floor * FLOOR_H, spot.z);
  if (!savedCamera) {
    savedCamera = {
      pos: camera.position.clone(),
      target: controls.target.clone(),
      fov: camera.fov,
    };
  }
  camera.fov = EYE_FOV;
  camera.near = 0.05;
  camera.updateProjectionMatrix();
  controls.enabled = false;
  document.body.classList.add('walking');
  document.getElementById('walkPanel').hidden = true;
  document.getElementById('joystick').hidden = false;
  document.getElementById('walkHud').hidden = false;
  document.getElementById('observerMode').textContent = '退出平视';
  setPose('stand');
  applyWalkerOutfit();
  setWalkerView('first');
  syncAnchorHudTools();
  refreshStateButtons();
  updateSealHud();
  setPackOpen(false);
  syncBackpackUi();
  refreshCharMenu();
  if (outdoorCast) {
    setStatus('新狱卒已站在小屋门外。可开关三层建筑东西大门；深井东侧绳梯按 P 上下，西侧吊桥通往六层高塔大门');
    return;
  }
  if (towerCast) {
    const look = dollById(currentDoll);
    setStatus(realMode
      ? `${look.name} 已站在高塔 1 层内圈（${look.bodyJin} 斤）。右上角可切换 1号–9号。`
      : `${look.name} 已站在高塔 1 层内圈。可切换 1号–9号人偶。`);
    return;
  }
  const placeLabel = spot?.value || '2-4';
  setStatus(realMode
    ? `人偶已站在${kind === 'anchor' ? '锚定' : '现实'} ${placeLabel}。右上角从 08:00:00 计时。左上角打开背包可使用随身物品。`
    : `人偶已站在${kind === 'anchor' ? '锚定' : '现实'} ${placeLabel}。拖拽可看向任意方向，点门可从内或外打开。`);
}

// God view derives the walk direction from orbitYaw and orbitPitch. Store the orbit
// so that direction is the yaw that just tested clear, even if the camera is pitched over.
function commitWalkerFacing(yaw) {
  const pitch = walker.view === 'god' ? (walker.orbitPitch ?? -0.28) : 0;
  walker.yaw = yaw;
  walker.orbitYaw = Math.cos(pitch) < 0 ? yaw + Math.PI : yaw;
}

function setPose(pose) {
  if (!walker) return;
  walker.pose = pose;
  if (pose === 'stand') {
    walker.eye = EYE_HEIGHT;
    walker.pitch = 0;
  } else if (pose === 'back') {
    walker.eye = 0.18;
    walker.pitch = 1.48;
  } else {
    walker.eye = 0.16;
    walker.pitch = -1.48;
  }
  syncWalkerCamera();
}

/** True when flash / 闪现 should list three-storey rooms. */
function useBuildingFlashTargets() {
  if (!walker) return isBuildingCastDoll(currentDoll);
  // Feet inside the three-storey footprint → building rooms.
  if (inBuildingGameplay()) return true;
  // In tower (incl. 三层六人偶 / 1–9 / 新狱卒) → tower zones.
  if (inTowerGameplay()) return false;
  if (isOutdoorDoll(currentDoll)) return false;
  if (isTowerDoll(currentDoll)) return false;
  return true;
}

function isBuildingPlaceValue(value) {
  return placeSpots().some((item) => item.value === value);
}

function teleportWalker(value) {
  if (!walker) return;
  if (!canAct(vitalsOf())) {
    setStatus('濒死状态无法闪现，请先进入自己的休眠仓修复');
    return;
  }
  if (walker.podIndex >= 0) exitSleepPod(null);
  // Location decides the target set: building footprint vs tower zones.
  if (inBuildingGameplay()) {
    teleportWalkerBuilding(value);
    return;
  }
  if (inTowerGameplay() || parseTowerRegionLabel(value)) {
    teleportWalkerTower(value);
    return;
  }
  if (isBuildingPlaceValue(value)) {
    teleportWalkerBuilding(value);
    return;
  }
  teleportWalkerBuilding(value);
}

function teleportWalkerBuilding(value) {
  const spot = placeSpots().find((item) => item.value === value);
  if (!spot) return;
  if (!walker.building?.doors) {
    walker.building = reality || walker.building;
  }
  if (!walker.building?.doors) {
    setStatus('请先进入三层建筑再闪现');
    return;
  }
  clearTowerStairLock();
  const floor = spot.floor - 1;
  const floorY = floor * FLOOR_H;
  const found = regionAt(spot.x, spot.z);
  const roomBounds = found
    ? { x0: mx(found.x1), x1: mx(found.x0), z0: found.z0, z1: found.z1 }
    : { x0: mx(spot.x + 2.5), x1: mx(spot.x - 2.5), z0: spot.z - 2.5, z1: spot.z + 2.5 };
  let settled = stepIntoRegion(mx(spot.x), spot.z, floor, walker.building.doors, roomBounds);
  const cleared = clearSpawnFromRigids(settled.x, settled.z, floorY);
  settled = stepIntoRegion(cleared.x, cleared.z, floor, walker.building.doors, roomBounds);
  walker.pos.set(settled.x, floorY, settled.z);
  const landedYaw = yawWithClearance(
    walker.pos.x,
    walker.pos.z,
    spot.yaw,
    floor,
    walker.building.doors,
    { x: (roomBounds.x0 + roomBounds.x1) / 2, z: (roomBounds.z0 + roomBounds.z1) / 2 },
  );
  commitWalkerFacing(landedYaw);
  walker.pitch = 0;
  walker.eye = EYE_HEIGHT;
  walker.pose = 'stand';
  setPose('stand');
  sampleSealWalker(true);
  refreshStateButtons();
  setStatus(`已闪现到${walker.building.kind === 'anchor' ? '锚定' : '现实'} ${spot.value}`);
}

function teleportWalkerTower(value) {
  const parsed = parseTowerRegionLabel(value);
  if (!parsed) return;
  const spot = towerRegionSpot(parsed.floor, parsed.zone);
  const hatch = towerHatchOpen();
  const support = towerSupportY(spot.x, spot.z, spot.y, hatch) ?? spot.y;
  walker.pos.set(spot.x, support, spot.z);
  walker.pitch = 0;
  walker.eye = EYE_HEIGHT;
  walker.pose = 'stand';
  if (parsed.zone === 'corridor' || parsed.zone === 'platform') {
    walker.stairLock = true;
    walker.stairAscending = true;
    applyTowerCorridorFacing(true);
  } else {
    clearTowerStairLock();
    commitWalkerFacing(spot.yaw ?? walker.yaw);
  }
  setPose('stand');
  sampleSealWalker(true);
  setStatus(`已闪现到高塔 ${spot.label}`);
}

function switchWalkerBuilding(kind) {
  const next = kind === 'anchor' ? anchor : reality;
  if (!next) {
    setStatus('请先复制锚定建筑');
    return;
  }
  if (!walker) {
    setStatus('请先进入平视');
    return;
  }
  if (walker.building === next) return;
  if (inTowerGameplay()) {
    switchWalkerTowerWorld(kind);
    return;
  }
  const leftKind = walker.building.kind;
  walker.building.root.updateWorldMatrix(true, false);
  next.root.updateWorldMatrix(true, false);
  updatePairs();
  const here = walkerCellLabel();
  const dash = here.indexOf('-');
  const hereFloor = dash < 0 ? NaN : Number(here.slice(0, dash));
  const hereRoom = dash < 0 ? '' : here.slice(dash + 1);
  const inAnchor = walker.building.kind === 'anchor';
  const target = transferTarget(pairRows, hereFloor, hereRoom, inAnchor);
  const spot = target ? spotInSpace(target.floor, target.room) : null;
  if (!spot) {
    showHeadWarning('此处危险，不能闪现');
    setStatus('此处危险，表格里对应到建筑外，已取消闪现');
    return;
  }
  const worldForward = lookLocal(walker.yaw, 0).transformDirection(walker.building.root.matrixWorld);
  const inv = next.root.matrixWorld.clone().invert();
  const localForward = worldForward.clone().transformDirection(inv);
  localForward.y = 0;
  const floor = target.floor - 1;
  const mapped = mapPairedPosition(mx(walker.pos.x), walker.pos.z, hereRoom, target.room, target.floor)
    || { x: spot.x, z: spot.z, y: spot.y };
  const found = regionAt(mapped.x, mapped.z) || regionAt(spot.x, spot.z);
  const roomBounds = found
    ? { x0: mx(found.x1), x1: mx(found.x0), z0: found.z0, z1: found.z1 }
    : { x0: mx(spot.x + 2.5), x1: mx(spot.x - 2.5), z0: spot.z - 2.5, z1: spot.z + 2.5 };
  // Keep the paired coordinates; only nudge inward if the feet land inside a wall.
  let settled = stepIntoRegion(mx(mapped.x), mapped.z, floor, next.doors, roomBounds);
  const cleared = clearSpawnFromRigids(settled.x, settled.z, mapped.y);
  settled = stepIntoRegion(cleared.x, cleared.z, floor, next.doors, roomBounds);
  walker.pos.set(settled.x, mapped.y, settled.z);
  let landedYaw = walker.yaw;
  if (localForward.lengthSq() > 1e-6) landedYaw = Math.atan2(-localForward.x, localForward.z);
  landedYaw = yawWithClearance(
    walker.pos.x,
    walker.pos.z,
    landedYaw,
    floor,
    next.doors,
    { x: (roomBounds.x0 + roomBounds.x1) / 2, z: (roomBounds.z0 + roomBounds.z1) / 2 },
  );
  commitWalkerFacing(landedYaw);
  walker.pitch = 0;
  walker.gait = 0;
  walker.building = next;
  const pivots = walker.group.userData.pivots;
  if (pivots) {
    pivots.legL.rotation.x = 0;
    pivots.legR.rotation.x = 0;
    pivots.armL.rotation.x = 0;
    pivots.armR.rotation.x = 0;
  }
  setPose('stand');
  applyWalkerOutfit();
  refreshEnterButton();
  if (seal.branded && leftKind === 'real' && next.kind === 'anchor') {
    recordSeal({ type: 'presence', visible: false });
  } else if (seal.branded && leftKind === 'anchor' && next.kind === 'real') {
    recordSeal({
      type: 'presence',
      visible: true,
      x: walker.pos.x,
      y: walker.pos.y,
      z: walker.pos.z,
      yaw: walker.yaw,
      pitch: walker.pitch,
    });
    seal.lastSample = {
      when: sealNowSeconds(),
      x: walker.pos.x,
      y: walker.pos.y,
      z: walker.pos.z,
      yaw: walker.yaw,
    };
  }
  const where = kind === 'anchor' ? '锚定建筑' : '现实建筑';
  const doors = kind === 'anchor' ? '这里不能改门。' : '可以开门。';
  const landed = `${target.floor}-${target.room}`;
  setStatus(`已进入${where} ${landed}，与重叠表对应。人偶已按这栋楼的重力方向站直。${doors}`);
}

/** Reality ↔ anchor transfer while standing in the tower. */
function switchWalkerTowerWorld(kind) {
  const next = kind === 'anchor' ? anchor : reality;
  if (!next || !walker) return;
  if (kind === 'anchor' && !towerAnchorMount && !anchor) {
    setStatus('请先生成锚定高塔（回归印记）或复制锚定建筑');
    return;
  }
  if (walker.building === next) return;
  const leftKind = walker.building.kind;
  updatePairs();
  // Continuous map through the current reality/anchor mount alignment — not the zone table.
  const destDoors = kind === 'anchor' ? towerAnchorComplex?.doors : towerDoors;
  const destHatch = !!destDoors?.find((d) => d.isHatch && d.open);
  const landing = towerTransferLanding(mapWalkerTowerPose(kind), { preferHatch: destHatch });
  if (!landing) {
    showHeadWarning('此处危险，不能闪现');
    setStatus('对应位置落在高塔外，已取消闪现');
    return;
  }
  walker.pos.set(landing.x, landing.y, landing.z);
  walker.building = next;
  walker.pitch = 0;
  walker.gait = 0;
  const zoneKey = landing.region?.zone;
  if (zoneKey === 'corridor' || zoneKey === 'platform') {
    walker.stairLock = true;
    walker.stairAscending = true;
    applyTowerCorridorFacing(true);
  } else {
    clearTowerStairLock();
    commitWalkerFacing(landing.yaw ?? walker.yaw);
  }
  setPose('stand');
  applyWalkerOutfit();
  if (kind === 'anchor') {
    showAnchor = true;
    // Match three-storey 锚入期: only the anchor world is shown.
    if (towerAnchorMount || seal.phase === 'in') showReal = false;
  } else {
    showReal = true;
  }
  applyShownBuildings();
  refreshEnterButton();
  if (seal.branded && leftKind === 'real' && next.kind === 'anchor') {
    recordSeal({ type: 'presence', visible: false });
  } else if (seal.branded && leftKind === 'anchor' && next.kind === 'real') {
    recordSeal({
      type: 'presence',
      visible: true,
      x: walker.pos.x,
      y: walker.pos.y,
      z: walker.pos.z,
      yaw: walker.yaw,
      pitch: walker.pitch,
    });
  }
  const where = kind === 'anchor' ? '锚定高塔' : '现实高塔';
  const label = landing.region?.label || '高塔';
  setStatus(`已进入${where} ${label}（按两塔相对位置映射）`);
}

/**
 * prep-in / prep-out: both towers stay fully opaque after pad alignment.
 * Coplanar z-fighting causes mosaic flicker — bias the anchor tower's depth
 * with polygonOffset (no transparency) so overlapping faces stay sharp.
 */
function towerOverlapDepthBiasActive() {
  if (!towerAnchorComplex?.root || !towerAnchorMount?.visible) return false;
  if (!towerRealityMount?.visible) return false;
  if (!showAnchor || !showReal) return false;
  return seal.phase === 'prep-in' || seal.phase === 'prep-out';
}

function applyTowerDepthBias(root, biasOn, { factor = 4, units = 4 } = {}) {
  if (!root) return;
  root.traverse((obj) => {
    if (!obj.isMesh && !obj.isLine && !obj.isLine2 && !obj.isLineSegments2) return;
    const mats = obj.material
      ? (Array.isArray(obj.material) ? obj.material : [obj.material])
      : [];
    for (const mat of mats) {
      if (!mat) continue;
      if (mat.userData._depthBiasBase == null) {
        mat.userData._depthBiasBase = {
          polygonOffset: !!mat.polygonOffset,
          polygonOffsetFactor: mat.polygonOffsetFactor || 0,
          polygonOffsetUnits: mat.polygonOffsetUnits || 0,
        };
      }
      const base = mat.userData._depthBiasBase;
      if (biasOn) {
        mat.polygonOffset = true;
        mat.polygonOffsetFactor = factor;
        mat.polygonOffsetUnits = units;
      } else {
        mat.polygonOffset = base.polygonOffset;
        mat.polygonOffsetFactor = base.polygonOffsetFactor;
        mat.polygonOffsetUnits = base.polygonOffsetUnits;
      }
      mat.needsUpdate = true;
    }
  });
}

function syncTowerOverlapDepthBias() {
  const on = towerOverlapDepthBiasActive();
  // Push anchor slightly farther in depth so equal faces resolve stably; both stay opaque.
  applyTowerDepthBias(towerAnchorComplex?.root, on, { factor: 6, units: 6 });
  // Reality keeps a mild opposite bias so the pair never share an identical depth.
  applyTowerDepthBias(towerComplex?.root, on, { factor: -1, units: -1 });
}

function applyShownBuildings() {
  if (reality) reality.root.visible = showReal;
  if (anchor) anchor.root.visible = showAnchor;
  if (towerRealityMount) towerRealityMount.visible = showReal;
  if (towerAnchorMount) towerAnchorMount.visible = showAnchor;
  syncTowerSealPadVisibility();
  syncTowerOverlapDepthBias();
  const realBtn = document.getElementById('showReal');
  const hideAnchorBtn = document.getElementById('hideAnchor');
  if (realBtn) {
    realBtn.classList.toggle('active', showReal);
    realBtn.textContent = showReal ? '隐藏现实' : '显示现实';
  }
  if (hideAnchorBtn) {
    hideAnchorBtn.classList.toggle('active', showAnchor && !!anchor);
    hideAnchorBtn.textContent = showAnchor ? '隐藏锚定' : '显示锚定';
  }
  syncAnchorHudTools();
}

function setWalkerView(view) {
  if (!walker) return;
  if (view === 'god') walker.orbitYaw = walker.yaw;
  walker.view = view;
  const toggle = document.getElementById('viewToggle');
  const label = document.getElementById('viewToggleLabel');
  if (toggle) toggle.classList.toggle('is-god', view === 'god');
  if (label) label.textContent = view === 'god' ? '上帝视角' : '第一人称';
  applyWalkerOutfit();
  syncWalkerCamera();
}

function closeFlashMap() {
  const map = document.getElementById('flashMap');
  if (map) map.hidden = true;
}

function syncFlashHint(towerMode) {
  const hint = document.querySelector('#flashMap .flash-hint');
  if (!hint) return;
  hint.textContent = towerMode
    ? '九层高塔分区小地图。点内圈 / 外圈 / 楼道 / 平台即可闪现。'
    : '三层同比例小地图，北在上。点房间或走廊即可闪现。';
}

function openFlashMap() {
  if (!walker) {
    setStatus('请先进入平视');
    return;
  }
  if (!canAct(vitalsOf())) {
    setStatus('濒死状态无法闪现，请先进入自己的休眠仓修复');
    return;
  }
  if (walker.podIndex >= 0) {
    setStatus('请先从休眠仓起身再闪现');
    return;
  }
  const host = document.getElementById('flashFloors');
  const map = document.getElementById('flashMap');
  if (!host || !map) return;
  const here = walkerCellLabel();
  host.replaceChildren();
  // 1–9 standing in the three-storey → building rooms, not tower zones.
  if (useBuildingFlashTargets()) {
    host.classList.remove('is-tower');
    syncFlashHint(false);
    openBuildingFlashMap(host, here);
  } else {
    host.classList.add('is-tower');
    syncFlashHint(true);
    openTowerFlashMap(host, here);
  }
  map.hidden = false;
}

function openBuildingFlashMap(host, here) {
  for (let floor = 1; floor <= 3; floor += 1) {
    const wrap = document.createElement('div');
    wrap.className = 'flash-floor';
    const title = document.createElement('div');
    title.className = 'flash-floor-title';
    title.textContent = `${floor} 层`;
    const board = document.createElement('div');
    board.className = 'flash-map';
    for (const cell of cells()) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'flash-cell';
      const value = `${floor}-${cell.id}`;
      btn.dataset.value = value;
      btn.textContent = String(cell.id);
      btn.title = value;
      btn.style.left = `${(cell.x0 / 20) * 100}%`;
      btn.style.top = `${((15 - cell.z1) / 15) * 100}%`;
      btn.style.width = `${((cell.x1 - cell.x0) / 20) * 100}%`;
      btn.style.height = `${((cell.z1 - cell.z0) / 15) * 100}%`;
      if (value === here) btn.classList.add('is-here');
      board.appendChild(btn);
    }
    wrap.append(title, board);
    host.appendChild(wrap);
  }
}

function openTowerFlashMap(host, here) {
  for (let floor = 1; floor <= TOWER_FLOORS; floor += 1) {
    const wrap = document.createElement('div');
    wrap.className = 'flash-floor flash-floor-tower';
    const title = document.createElement('div');
    title.className = 'flash-floor-title';
    title.textContent = `${floor} 层`;
    const board = document.createElement('div');
    board.className = 'flash-map flash-map-tower';
    for (const zone of TOWER_ZONES) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `flash-cell flash-cell-tower zone-${zone}`;
      const value = `${floor}-${towerZoneName(zone)}`;
      btn.dataset.value = value;
      btn.textContent = towerZoneName(zone);
      btn.title = value;
      if (value === here) btn.classList.add('is-here');
      board.appendChild(btn);
    }
    wrap.append(title, board);
    host.appendChild(wrap);
  }
}

function exitWalker(silent) {
  if (seal.phase && !silent) {
    setStatus('印记时期还没结束，先用印章走完再退出平视');
    return;
  }
  if (walker?.group.parent) walker.group.parent.remove(walker.group);
  walker = null;
  joy.x = 0;
  joy.y = 0;
  moveKeys.clear();
  const knob = document.getElementById('joyKnob');
  if (knob) knob.style.transform = 'translate(0px, 0px)';
  if (savedCamera) {
    camera.position.copy(savedCamera.pos);
    controls.target.copy(savedCamera.target);
    camera.fov = savedCamera.fov;
    camera.near = 0.08;
    camera.updateProjectionMatrix();
    savedCamera = null;
  }
  controls.enabled = true;
  document.body.classList.remove('walking');
  document.body.classList.remove('observer');
  const panel = document.getElementById('walkPanel');
  const stick = document.getElementById('joystick');
  if (panel) panel.hidden = true;
  if (stick) stick.hidden = true;
  const hud = document.getElementById('walkHud');
  if (hud) hud.hidden = true;
  setPackOpen(false);
  cancelBarrierAim();
  closeDocView();
  if (matchGame.open || meteor.active) stopDecipherSession('已退出平视，破译结束');
  closeMeteorPhrasePanel();
  closeFlashMap();
  const button = document.getElementById('observerMode');
  if (button) {
    button.classList.remove('active');
    button.textContent = '平视';
  }
  observer = false;
  if (!seal.branded) {
    seal.clockOn = false;
    seal.clockOffset = 0;
  }
  if (isTowerDoll(currentDoll) && !isTowerViewMode()) currentDoll = 'bolchi';
  if (isTowerViewMode()) moveSealToTowerFloor1();
  else if (seal.parked === 'tower-1') moveSealToHome();
  updateSealHud();
  refreshStateButtons();
  refreshCharMenu();
  if (!silent) setStatus('已退出平视，回到原来的视角');
}

function towerHatchOpen() {
  return !!collisionTowerDoors().find((d) => d.isHatch && d.open);
}

function clearTowerStairLock() {
  if (!walker) return;
  walker.stairLock = false;
  walker.ladderLock = false;
  walker.stairMode = null;
  walker.landingFloorAnnounced = null;
  walker._wasOnLanding = false;
  walker._platformDoorExit = false;
  walker._platformWalk = 0;
  walker._corridorWalked = 0;
}

/** Open hatch → roof terrace; close hatch → back under the hatch in the corridor. */
function toggleTowerRoofHatch(door) {
  if (!door?.isHatch) return;
  if (isAnchorTowerDoor(door)) {
    setStatus('锚定高塔正在重演过去，不能改变门');
    return;
  }
  const opening = !door.open;
  applyTowerDoorOpen(door, opening);
  if (walker && canUseTowerControls()) {
    if (opening) {
      const spot = roofTerracePoint();
      walker.pos.set(spot.x, spot.y, spot.z);
      walker.yaw = spot.yaw;
      walker.pitch = -0.12;
      walker.orbitYaw = spot.yaw;
      walker.orbitPitch = -0.35;
      clearTowerStairLock();
      setStatus('天台门已打开，已到天台，可自由活动');
    } else {
      const spot = hatchCorridorPoint();
      walker.pos.set(spot.x, spot.y, spot.z);
      walker.yaw = spot.yaw;
      walker.pitch = -0.14;
      walker.stairAscending = true;
      walker.stairLock = true;
      walker.stairMode = null;
      setStatus('天台门已关闭，已回到楼道');
    }
    syncWalkerCamera();
  } else {
    setStatus(opening ? '天台门已向上打开' : '天台门已关闭');
  }
}

function keyboardAxes({ allowStrafe = true, allowForward = true } = {}) {
  let x = 0;
  let y = 0;
  if (allowStrafe) {
    if (moveKeys.has('KeyD') || moveKeys.has('ArrowRight')) x += 1;
    if (moveKeys.has('KeyA') || moveKeys.has('ArrowLeft')) x -= 1;
  }
  if (allowForward) {
    if (moveKeys.has('KeyS') || moveKeys.has('ArrowDown')) y += 1;
    if (moveKeys.has('KeyW') || moveKeys.has('ArrowUp')) y -= 1;
  }
  return { x, y };
}

/**
 * Corridor / platform: hold Up to walk forward in the Space-chosen facing.
 * Planar XZ walk on the annulus centerline; Y follows the deck / helix support.
 * Returns distance walked this frame (for gait), or 0.
 */
function walkTowerFacingForward(distance, hatchOpen) {
  if (!walker || distance <= 0) return 0;
  const facingUp = towerCorridorAscending();
  applyTowerCorridorFacing(facingUp);
  const state = towerStairState(walker.pos.x, walker.pos.z, walker.pos.y, hatchOpen);
  const onFloor1Deck = walker.pos.y <= TOWER_BASE_Y + 0.45;

  if (state.onLanding) {
    const step = stepOnLanding(
      walker.pos.x, walker.pos.z, walker.pos.y,
      facingUp, true, distance,
    );
    const canLeaveUp = step.leaveUp && facingUp;
    const canLeaveDown = step.leaveDown && !facingUp && !onFloor1Deck;

    // At the matching stair edge: go onto the helix directly (do not keep the
    // clamped pad pose — that oscillates with isLandingAngle slop and feels stuck).
    if (canLeaveUp || canLeaveDown) {
      const leave = stepAlongStair(
        walker.pos.x, walker.pos.z, walker.pos.y,
        facingUp, distance, hatchOpen,
      );
      const moved = slideTower(
        walker.pos.x, walker.pos.z,
        leave.x - walker.pos.x, leave.z - walker.pos.z,
        collisionTowerDoors(), BODY_R, walker.pos.y,
      );
      walker.pos.x = moved.x;
      walker.pos.z = moved.z;
      walker.pos.y = leave.y;
      applyTowerCorridorFacing(facingUp);
      if (leave.atHatch && !hatchOpen) {
        setStatus('已到九层天花板下的天台门，按 P 打开后可上天台（也可抬头点击）');
      }
      return distance;
    }

    if (step.leaveDown && !facingUp && onFloor1Deck) {
      const now = performance.now();
      if (!walker._floor1DownTipUntil || now > walker._floor1DownTipUntil) {
        walker._floor1DownTipUntil = now + 1800;
        setStatus('一层没有向下的楼梯');
      }
    }

    const dx = step.x - walker.pos.x;
    const dz = step.z - walker.pos.z;
    walker.pos.x = step.x;
    walker.pos.z = step.z;
    walker.pos.y = step.y;
    applyTowerCorridorFacing(facingUp);
    return Math.hypot(dx, dz) > 1e-5 ? distance : (step.atEdge ? distance : 0);
  }

  if (!(state.onStairs || state.inAnnulus)) return 0;

  const step = stepAlongStair(
    walker.pos.x, walker.pos.z, walker.pos.y,
    facingUp, distance, hatchOpen,
  );
  const moved = slideTower(
    walker.pos.x, walker.pos.z,
    step.x - walker.pos.x, step.z - walker.pos.z,
    collisionTowerDoors(), BODY_R, walker.pos.y,
  );
  const walked = Math.hypot(moved.x - walker.pos.x, moved.z - walker.pos.z);
  walker.pos.x = moved.x;
  walker.pos.z = moved.z;
  walker.pos.y = step.y;
  applyTowerCorridorFacing(facingUp);
  if (step.atHatch && !hatchOpen) {
    setStatus('已到九层天花板下的天台门，按 P 打开后可上天台（也可抬头点击）');
  }
  if (step.landed) {
    // Arrive on the platform where the stair ends — keep current facing (no flip).
    const floorNo = towerFloorNoAt(step.y);
    walker._wasOnLanding = true;
    applyTowerCorridorFacing(facingUp);
    if (walker.landingFloorAnnounced !== floorNo) {
      walker.landingFloorAnnounced = floorNo;
      showHeadWarning(`已到${floorNo}层`, { kind: 'info', ms: 2200 });
    }
  }
  return walked > 1e-5 || step.landed ? distance : 0;
}

function updateTowerStairMode() {
  if (!walker || !canUseTowerControls()) {
    if (walker) {
      walker.stairLock = false;
      walker.stairMode = null;
      walker.landingFloorAnnounced = null;
      walker._wasOnLanding = false;
      walker._platformDoorExit = false;
      walker._platformWalk = 0;
      walker._corridorWalked = 0;
    }
    return null;
  }
  const hatch = towerHatchOpen();
  const state = towerStairState(walker.pos.x, walker.pos.z, walker.pos.y, hatch);
  // Roof terrace: free movement + full camera, never stair-locked.
  if (state.onRoof || isOnRoofDeck(walker.pos.y)) {
    clearTowerStairLock();
    walker._wasOnLanding = false;
    return state;
  }
  // Inside the outer ring (floor disk): free move. Crossing back onto a landing snaps.
  if (!state.inAnnulus) {
    clearTowerStairLock();
    walker._wasOnLanding = false;
    walker._platformDoorExit = false;
    return state;
  }

  walker.stairLock = true;
  walker.stairMode = null;
  walker._platformWalk = 0;
  walker._platformDoorExit = false;

  if (state.onLanding) {
    // Enter platform from stairs: keep position and facing (Space-chosen / travel dir).
    if (!walker._wasOnLanding) {
      const floorNo = towerFloorNoAt(walker.pos.y);
      applyTowerCorridorFacing(towerCorridorAscending());
      if (walker.landingFloorAnnounced !== floorNo) {
        walker.landingFloorAnnounced = floorNo;
        showHeadWarning(`已到${floorNo}层`, { kind: 'info', ms: 2200 });
      }
    }
    walker._wasOnLanding = true;
  } else {
    walker._wasOnLanding = false;
    if (state.onStairs) walker.landingFloorAnnounced = null;
  }
  return state;
}

function nukeFloor() {
  if (!nuke.group) return 0;
  return Math.max(0, Math.min(2, Math.floor((nuke.group.position.y + 0.05) / FLOOR_H)));
}

function placeCarriedNuke() {
  if (!nuke.carried || !nuke.core || !walker?.building) return;
  const forward = lookLocal(walker.yaw, 0);
  const floor = Math.max(0, Math.min(2, Math.floor((walker.pos.y + 0.05) / FLOOR_H)));
  const parent = walker.building.floorGroups[floor];
  if (nuke.core.parent !== parent) parent.add(nuke.core);
  nuke.core.visible = true;
  nuke.core.position.set(
    walker.pos.x + forward.x * 0.45,
    floor * FLOOR_H + NUKE_CORE_R,
    walker.pos.z + forward.z * 0.45,
  );
}

function parkLooseMetal(id, mesh) {
  // Only ground items float. Anything carried / in the backpack is ignored.
  if (!mesh?.visible || itemCarried(id) || findPackSlot(id) >= 0 || walker?.building !== reality) return;
  if (id === 'nuke' && nuke.carried) return;
  if (id === 'nuke-core' && nuke.carried) return;
  // Seal parked on the tower must stay there (not snapped onto main-building hover pads).
  if (id === 'seal' && (isTowerViewMode() || seal.parked === 'tower-1')) return;
  const pad = hoverPadAt(mesh.position.x, mesh.position.z, mesh.position.y);
  if (!pad) {
    if (id === 'nuke' || id === 'nuke-core') nuke.hovering = null;
    return;
  }
  const entered = Math.hypot(mesh.position.x - pad.x, mesh.position.z - pad.z) > 0.03
    || Math.abs(mesh.position.y - pad.y) > 0.03;
  const padFloor = pad.y >= FLOOR_H - 0.2 ? Math.floor(pad.y / FLOOR_H + 1e-6) : 0;
  const padParent = reality.floorGroups[padFloor] || reality.floorGroups[0];
  if (mesh.parent !== padParent) padParent.add(mesh);
  if (id === 'seal') {
    poseSealToken(mesh, pad.x, pad.y, pad.z, { hover: true });
  } else {
    mesh.position.set(pad.x, pad.y, pad.z);
  }
  if (id === 'nuke' || id === 'nuke-core') {
    if (nuke.hovering !== pad.label) setStatus('核弹进入白方台，停在悬浮台上方');
    nuke.hovering = pad.label;
  } else if (entered) {
    const names = { seal: '印章', key: '钥匙', pot: '透析壶' };
    setStatus(`${names[id]}进入白方台，停在悬浮台上方`);
  }
}

function parkNukeIfHover() {
  parkLooseMetal('nuke', nuke.group);
  if (!nuke.seated && !nuke.carried) parkLooseMetal('nuke-core', nuke.core);
  parkLooseMetal('seal', seal.token);
  parkLooseMetal('key', keyItem.mesh);
  parkLooseMetal('pot', potItem.mesh);
}

function verticalHit(centerY, radius, feetY, bodyTop = 1.05) {
  return feetY < centerY + radius && feetY + bodyTop > centerY - radius;
}

function resolveNukeBody(feet) {
  if (!nuke.group || nuke.carried || walker?.building !== reality || feet.y > 4.6) return;
  if (!verticalHit(nuke.group.position.y, NUKE_SHELL_R, feet.y)) return;
  const dx = nuke.group.position.x - feet.x;
  const dz = nuke.group.position.z - feet.z;
  const dist = Math.hypot(dx, dz) || 0.0001;
  const contact = nukeContact(dist, BODY_R);
  if (!contact) return;
  if (contact === 'core' && !verticalHit(nuke.group.position.y, NUKE_CORE_R, feet.y)) return;
  const target = (contact === 'core' ? NUKE_CORE_R : NUKE_SHELL_R) + BODY_R;
  const need = target - dist;
  if (need <= 0) return;
  let shift = 0;
  if (!nuke.hovering) {
    const moved = slideRadius(
      nuke.group.position.x,
      nuke.group.position.z,
      (dx / dist) * (need + 0.01),
      (dz / dist) * (need + 0.01),
      nukeFloor(),
      reality.doors,
      NUKE_SHELL_R,
      NUKE_MIN_OPENING,
    );
    shift = Math.hypot(moved.x - nuke.group.position.x, moved.z - nuke.group.position.z);
    nuke.group.position.x = moved.x;
    nuke.group.position.z = moved.z;
  }
  if (!bodyStoppedByNuke(contact, shift, need)) return;
  const leftX = nuke.group.position.x - feet.x;
  const leftZ = nuke.group.position.z - feet.z;
  const left = Math.hypot(leftX, leftZ) || 0.0001;
  const minDist = NUKE_CORE_R + BODY_R;
  if (left < minDist) {
    feet.x = nuke.group.position.x - (leftX / left) * minDist;
    feet.z = nuke.group.position.z - (leftZ / left) * minDist;
  }
}

function stepWalker(dt) {
  if (nuke.cinematic) {
    // Keep vitals ticking during the cutscene, but leave the camera alone.
    const nowWorld = sealNowSeconds();
    const dtWorld = lastVitalWorldSec == null ? 0 : Math.max(0, nowWorld - lastVitalWorldSec);
    lastVitalWorldSec = nowWorld;
    updateVitalsAndRadiation(dtWorld);
    return;
  }
  if (walker.warnUntil && performance.now() >= walker.warnUntil) {
    const warn = walker.group.userData.warn;
    if (warn) warn.visible = false;
    walker.warnUntil = 0;
  }
  const inPod = walker.pose === 'pod' && walker.podIndex >= 0;
  walker._stairDt = dt;
  if (inPod) lockWalkerInPod();
  const immobile = playerImmobile();
  const onLadder = !!(walker?.ladderLock);
  // Bridge / well are outdoor locomotion even for 1–9 (after west-gate exit).
  const inWellShaft = !!(walker && pointInWell(walker.pos.x, walker.pos.z, BODY_R));
  const onBridgeDeck = !!(walker && pointOnDrawbridge(
    walker.pos.x, walker.pos.z, BODY_R, walker.pos.y,
  ));
  // Use the hard shell (not pointInTower's soft pad) so hugging the outer wall
  // from the well / yard never flips into in-tower physics and sucks the body in.
  const outsideShell = !!(walker && !pointInsideTowerShell(
    walker.pos.x, walker.pos.z, walker.pos.y,
  ));
  const insideShell = !!(walker && pointInsideTowerShell(
    walker.pos.x, walker.pos.z, walker.pos.y,
  ));
  // Freefall + floor inside the well annulus — never while standing on the drawbridge.
  const inWellVolume = !!(
    walker
    && inWellShaft
    && outsideShell
    && walker.pos.y < 0.35
    && !onBridgeDeck
  );
  const onWellFloor = !!(inWellVolume && walker.pos.y < -1.0);
  const outsideBuilding = !!(walker && !pointInBuildingFootprint(walker.pos.x, walker.pos.z));
  // 新狱卒 outdoorExplore：仅在楼外院子用户外移动；进三层楼 / 高塔后改用对应规则。
  const outdoorNow = isOutdoorExploreActive() && outsideBuilding && outsideShell;
  // Bridge / well / dirt near tower — 1–9, 新狱卒, and building dolls outside the 3F.
  const towerOnOutdoorPad = !!(
    walker
    && !onLadder
    && !walker.stairLock
    && walker.pos.y > -0.5
    && outsideShell
    && outsideBuilding
    && (isTowerDoll(currentDoll) || isOutdoorDoll(currentDoll) || isBuildingCastDoll(currentDoll))
  );
  const yardMove = outdoorNow || onBridgeDeck || inWellVolume || towerOnOutdoorPad
    || (outsideBuilding && !isTowerDoll(currentDoll) && !onLadder);
  // Tower shell physics for 1–9 / 新狱卒 / building dolls who entered the tower.
  const inTower = canUseTowerControls()
    && !onLadder
    && !onBridgeDeck
    && !inWellVolume
    && !towerOnOutdoorPad
    && (insideShell || !!walker?.stairLock);
  const hatchOpen = inTower && towerHatchOpen();
  const stairState = inTower ? updateTowerStairMode() : null;
  const onStairsRun = !!(stairState && stairState.onStairs);
  const onLandingPad = !!(stairState && stairState.onLanding);
  const onCorridor = !!(walker.stairLock && (onStairsRun || onLandingPad));

  // Corridor / platform: only Up walks forward in Space-chosen facing.
  let corridorWalked = 0;
  const wantCorridorUp = !immobile && (moveKeys.has('ArrowUp') || moveKeys.has('KeyW'));
  if (inTower && !inPod && walker.stairLock && wantCorridorUp && !isOnRoofDeck(walker.pos.y)) {
    corridorWalked = walkTowerFacingForward(1.55 * dt, hatchOpen);
  }
  walker._corridorWalked = corridorWalked;

  if (walker.view === 'god' && !inPod && !onCorridor) {
    walker.yaw = godViewYaw();
  }

  // Rope ladder (mounted via P): W/S climb only while ladderLock is on.
  if (!immobile && !inPod && onLadder) {
    const up = moveKeys.has('KeyW') || moveKeys.has('ArrowUp') || joy.y < -0.35;
    const down = moveKeys.has('KeyS') || moveKeys.has('ArrowDown') || joy.y > 0.35;
    if (up || down) {
      const stepped = climbRopeLadder(walker.pos.y, (up ? 1 : -1) * dt, 5.2);
      walker.pos.x = stepped.x;
      walker.pos.z = stepped.z;
      walker.pos.y = stepped.y;
      if (stepped.atTop) setStatus('已到绳梯顶端，按 P 离开到东侧地面');
      else if (stepped.atBottom) setStatus('已到绳梯底端，按 P 离开后可在井底活动');
    }
  }

  // Free move only off stair / ladder locks.
  const keys = keyboardAxes({
    allowStrafe: !walker?.stairLock && !onLadder,
    allowForward: !walker?.stairLock && !onLadder,
  });
  let axisX = 0;
  let axisY = 0;
  if (!immobile && !walker.stairLock && !onLadder) {
    axisX = joy.x + keys.x;
    axisY = joy.y + keys.y;
  }
  const mag = Math.hypot(axisX, axisY);
  if (mag > 1) {
    axisX /= mag;
    axisY /= mag;
  }
  const freeMove = !walker.stairLock && !onLadder;
  if (mag > 0.12 && !inPod && freeMove) {
    const forward = lookLocal(walker.yaw, 0).normalize();
    const right = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0));
    const speed = (1.15 + 2.15 * Math.min(mag, 1)) * dt;
    const p = walker.pos;
    const dx = (right.x * axisX - forward.x * axisY) * speed;
    const dz = (right.z * axisX - forward.z * axisY) * speed;
    if (inTower) {
      const moved = slideTower(p.x, p.z, dx, dz, collisionTowerDoors(), BODY_R, p.y);
      const support = towerSupportY(moved.x, moved.z, p.y, hatchOpen);
      if (support != null && support <= p.y + 1.25) {
        p.x = moved.x;
        p.z = moved.z;
      }
    } else if (yardMove) {
      let nx = p.x + dx;
      let nz = p.z + dz;
      const onDeck = pointOnDrawbridge(p.x, p.z, BODY_R, p.y);
      const bounds = drawbridgeWalkBounds(BODY_R);
      if (onDeck) {
        // Stay on the flush deck; hard-stop outside the tower shell.
        nz = Math.max(bounds.z - bounds.halfW, Math.min(bounds.z + bounds.halfW, nz));
        nx = Math.max(bounds.minX, Math.min(bounds.maxX, nx));
        // Stepping west (+X) off the rim → dirt past the well wall (not slideInWell).
        if (dx > 0 && p.x >= bounds.maxX - 0.2) {
          const stepX = Math.max(p.x + Math.max(dx, 0.1), WELL_WEST_X + BODY_R + 0.08);
          const step = clampToOutdoor(stepX, nz, BODY_R);
          nx = step.x;
          nz = step.z;
        }
      } else if (
        // Well annulus only east of the west rim — never pull someone back off the dirt.
        p.x < WELL_WEST_X - 0.02
        && (inWellVolume || ((pointInWell(nx, nz, -0.05) || inWellShaft) && p.y < 0.35))
      ) {
        // Free roam / freefall in the well annulus — shell is solid from outside.
        const moved = slideInWell(p.x, p.z, nx - p.x, nz - p.z, BODY_R);
        nx = moved.x;
        nz = moved.z;
      } else {
        const clamped = clampToOutdoor(nx, nz, BODY_R);
        nx = clamped.x;
        nz = clamped.z;
        // Don't fall into the open well from dirt — skirt the rim.
        if (pointInWell(nx, nz, BODY_R) && p.y > -0.2) {
          const dxw = nx - TOWER_CENTER_X;
          const dzw = nz - TOWER_CENTER_Z;
          const r = Math.hypot(dxw, dzw) || 1;
          const outR = WELL_RADIUS + BODY_R + 0.05;
          nx = TOWER_CENTER_X + (dxw / r) * outR;
          nz = TOWER_CENTER_Z + (dzw / r) * outR;
        }
        // Jailer hut walls are solid; only an open door leaves a gap.
        const hutMoved = slideJailerHut(
          p.x, p.z, nx - p.x, nz - p.z,
          !!jailerHut?.door?.open, BODY_R,
        );
        nx = hutMoved.x;
        nz = hutMoved.z;
        // Three-storey shell + room doors; open E/W gates let dolls in/out.
        if (realMode) {
          const build = walker.building?.doors ? walker.building : reality;
          const segs = blockersForFloor(0, build?.doors || [], {
            sideGates: sideGateOpenState(build || reality),
          });
          const moved = slideSegments(p.x, p.z, nx - p.x, nz - p.z, segs, BODY_R);
          nx = moved.x;
          nz = moved.z;
        }
      }
      // Outer stone shell is solid from outside (west-gate entry is teleport-only).
      const shell = clampOutsideTowerShell(nx, nz, BODY_R);
      nx = shell.x;
      nz = shell.z;
      p.x = nx;
      p.z = nz;
    } else if (realMode) {
      const floor = Math.max(0, Math.min(2, Math.floor((p.y + 0.05) / FLOOR_H)));
      const gates = sideGateOpenState(walker.building || reality);
      let moved;
      if (nuke.shellCarried) {
        moved = slideRadius(p.x, p.z, dx, dz, floor, walker.building.doors, BODY_R, NUKE_MIN_OPENING);
        const want = Math.hypot(dx, dz);
        const got = Math.hypot(moved.x - p.x, moved.z - p.z);
        if (want > 0.02 && got < want * 0.3) {
          if (!nuke.shellDoorWarnUntil || performance.now() > nuke.shellDoorWarnUntil) {
            setStatus('背包里的金属外壳宽 1.2 米，过不了更窄的门');
            nuke.shellDoorWarnUntil = performance.now() + 1600;
          }
        }
      } else {
        moved = slide(p.x, p.z, dx, dz, floor, walker.building.doors, {
          sideGates: gates,
          allowSideExit: true,
        });
      }
      p.x = moved.x;
      p.z = moved.z;
    } else {
      p.x += dx;
      p.z += dz;
    }
  }
  const feet = walker.pos;
  if (inPod) {
    lockWalkerInPod();
  } else if (onLadder) {
    // Y driven by climbRopeLadder.
  } else if (inTower) {
    feet.y = dropTowardTower(feet.x, feet.z, feet.y, dt, 12, hatchOpen);
    syncTowerBackFloorTag();
  } else if (yardMove) {
    if (pointOnDrawbridge(feet.x, feet.z, BODY_R, feet.y)) {
      // Stand on top of the planks so legs are not buried in the deck.
      feet.y = drawbridgeWalkBounds(BODY_R).deckY;
    } else if (
      feet.x < WELL_WEST_X - 0.02
      && (inWellVolume
        || (pointInWell(feet.x, feet.z, BODY_R * 0.35)
          && !pointInsideTowerShell(feet.x, feet.z, feet.y)
          && feet.y < 0.35))
    ) {
      // Well shaft has a solid floor at the bottom — never snap up onto the building.
      const fall = feet.y - 16 * dt;
      feet.y = Math.max(TOWER_BASE_Y, fall);
      if (feet.y <= TOWER_BASE_Y + 0.4) feet.y = TOWER_BASE_Y;
    } else {
      // East yard follows uneven terrain; west dirt stays flat at 0.
      feet.y = outdoorGroundHeight(feet.x, feet.z);
    }
  } else {
    const inside = pointInBuildingFootprint(feet.x, feet.z);
    feet.y = dropTowardFloor(feet.y, inside, dt);
  }
  syncWalkerTowerScale();
  const pivots = walker.group.userData.pivots;
  if (pivots) {
    if (inPod) {
      pivots.legL.rotation.set(0, 0, 0);
      pivots.legR.rotation.set(0, 0, 0);
      pivots.armL.rotation.set(0, 0, 0);
      pivots.armR.rotation.set(0, 0, 0);
    } else {
      // Corridor/platform Up-walk uses the same gait as free WASD.
      const moving = mag > 0.12 || (walker._corridorWalked || 0) > 1e-5;
      if (moving) walker.gait = (walker.gait || 0) + dt * 9;
      const swing = moving ? Math.sin(walker.gait || 0) * 0.75 : 0;
      pivots.legL.rotation.x = swing;
      pivots.legR.rotation.x = -swing;
      pivots.armL.rotation.x = -swing * 0.85;
      pivots.armR.rotation.x = swing * 0.85;
    }
  }
  if (nuke.carried) placeCarriedNuke();
  else if (!inPod) {
    resolveNukeBody(feet);
    resolvePodPush(feet);
    parkNukeIfHover();
    if (nuke.hovering) resolveNukeBody(feet);
  }
  const meteorHere = meteor.stones.find((entry) => entry.building === walker.building);
  if (meteorHere?.stone && walker.pose !== 'pod') {
    const dx = feet.x - METEOR_MESH.x;
    const dz = feet.z - METEOR_MESH.z;
    const reach = 0.42 * (meteorHere.stone.scale.x || 1) + 0.15;
    if (feet.y > 9.4 && feet.y < 14.6 && dx * dx + dz * dz < reach * reach) {
      const dist = Math.hypot(dx, dz) || 1;
      feet.x = METEOR_MESH.x + (dx / dist) * reach;
      feet.z = METEOR_MESH.z + (dz / dist) * reach;
    }
  }
  syncHoverItems();
  sampleCarriedItems();
  updateMeteorAndDecipher();
  // Use the full world-clock delta so +60m / match skips also advance radiation exposure.
  const nowWorld = sealNowSeconds();
  const dtWorld = lastVitalWorldSec == null ? 0 : Math.max(0, nowWorld - lastVitalWorldSec);
  lastVitalWorldSec = nowWorld;
  updateVitalsAndRadiation(dtWorld);
  syncWalkerCamera();
  sampleSealWalker(false);
  // Keep 外内锁开 dock in sync as the doll enters/leaves the three-storey footprint.
  if (realMode) refreshStateButtons();
  else syncStateDockVisibility();
}

renderer.domElement.addEventListener('pointerdown', (event) => {
  if (event.button !== 0) return;
  if (nuke.ctx && nuke.ctx.state === 'suspended') nuke.ctx.resume();
  pointerDown = { x: event.clientX, y: event.clientY, moved: false };
});
renderer.domElement.addEventListener('pointerup', (event) => {
  if (!pointerDown || event.button !== 0) return;
  const dx = event.clientX - pointerDown.x;
  const dy = event.clientY - pointerDown.y;
  const moved = pointerDown.moved || dx * dx + dy * dy > 16;
  pointerDown = null;
  if (moved) return;
  activatePick(pickPointer(event));
});
window.addEventListener('pointerup', (event) => {
  if (event.target === renderer.domElement) return;
  pointerDown = null;
});
window.addEventListener('pointercancel', () => {
  pointerDown = null;
});
const MOVE_CODES = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
window.addEventListener('keydown', (event) => {
  if (event.code === 'Escape' && !document.getElementById('flashMap')?.hidden) {
    closeFlashMap();
    event.preventDefault();
    return;
  }
  if (event.code === 'Escape' && !document.getElementById('docViewPanel')?.hidden) {
    onDocViewClose();
    event.preventDefault();
    return;
  }
  if (event.code === 'Escape' && !document.getElementById('meteorPhrasePanel')?.hidden) {
    closeMeteorPhrasePanel();
    event.preventDefault();
    return;
  }
  if (event.code === 'Escape' && matchGame.open) {
    stopDecipherSession();
    event.preventDefault();
    return;
  }
  if (event.code === 'Escape' && !document.getElementById('gatePad')?.hidden) {
    closeGatePad();
    event.preventDefault();
    return;
  }
  if (event.code === 'Escape' && !document.getElementById('codePad')?.hidden) {
    if (termView !== 'desktop') setTerminalView('desktop');
    else closeTerminalPad();
    event.preventDefault();
    return;
  }
  const tag = event.target && event.target.tagName;
  if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
  // Platform / stair corridor: Space flips facing without moving.
  if (event.code === 'Space' && walker && canUseTowerControls() && walker.stairLock) {
    if (!event.repeat) toggleTowerCorridorFacing();
    event.preventDefault();
    return;
  }
  // O: 6F west gate exit code while on the outer landing.
  if (event.code === 'KeyO' && walker && canUseTowerControls()) {
    if (!event.repeat) tryExitTowerWestGateWithCode();
    event.preventDefault();
    return;
  }
  // P: rope ladder → roof hatch → outer-door pass.
  if (event.code === 'KeyP' && walker && (
    canUseTowerControls()
    || isBuildingCastDoll(currentDoll)
    || isOutdoorExploreActive()
  )) {
    if (!event.repeat) {
      if (!tryRopeLadderPass() && !tryTowerRoofHatchPass()) tryTowerOuterDoorPass();
    }
    event.preventDefault();
    return;
  }
  if (!walker || !MOVE_CODES.has(event.code)) return;
  moveKeys.add(event.code);
  event.preventDefault();
});
syncAnchorHudTools();
window.addEventListener('keyup', (event) => {
  moveKeys.delete(event.code);
});
window.addEventListener('blur', () => moveKeys.clear());
renderer.domElement.addEventListener('pointermove', (event) => {
  if (walker && pointerDown && (event.buttons & 1)) {
    const dx = event.clientX - pointerDown.x;
    const dy = event.clientY - pointerDown.y;
    if (!pointerDown.moved && dx * dx + dy * dy < 9) return;
    pointerDown.moved = true;
    pointerDown.x = event.clientX;
    pointerDown.y = event.clientY;
    if (walker.view === 'god') {
      walker.orbitYaw = (walker.orbitYaw || 0) + dx * 0.0045;
      walker.orbitPitch = (walker.orbitPitch ?? -0.28) - dy * 0.0035;
      // Keep the lying doll fixed while orbiting around the pod.
      if (walker.pose !== 'pod') walker.yaw = godViewYaw();
    } else if (walker.pose === 'pod') {
      // First-person look only; body stays locked to the pod axis.
      walker.pitch = Math.max(0.2, Math.min(1.45, walker.pitch - dy * 0.0035));
      walker.yaw += dx * 0.0045;
    } else if (walker.stairLock) {
      // Stair yaw stays locked, but near the roof hatch allow looking up to click the leaf.
      const nearHatch = nearTowerRoofHatch(
        walker.pos.x, walker.pos.z, walker.pos.y, towerHatchOpen(),
      );
      if (nearHatch) {
        walker.pitch = Math.max(-1.35, Math.min(0.35, (walker.pitch || 0) - dy * 0.0035));
      }
      return;
    } else {
      walker.yaw += dx * 0.0045;
      walker.pitch -= dy * 0.0035;
    }
    return;
  }
  if (event.buttons) return;
  const { chosen, roomHit } = pickPointer(event);
  if (chosen) {
    const { type, door } = chosen.object.userData;
    renderer.domElement.style.cursor = 'pointer';
    if (type === 'held') setStatus('点击放到面前的地上');
    else if (type === 'seal') setStatus(seal.carried ? '印章已在背包中，可直接烙印' : `${sealHomeRoom()} 的印章，点击放入背包`);
    else if (type === 'arrow') setStatus(`${buildingName(door.building)}箭头：点击切换向上（锁）/ 朝东（开）`);
    else if (type === 'wheel') setStatus(seal.carried ? '箭头区域：点击后选择要烙的印记' : '箭头区域：先把印章放入背包，再点这里');
    else if (type === 'tower-seal') {
      const pad = findTowerPad(chosen.object.userData.padId);
      const slotName = ({
        center: '中心', north: '北', east: '东', south: '南', west: '西',
      })[pad?.slot] || '';
      const markHint = ({
        gray: '未烙', green: '已有绿锚定', red: '已有红回归', both: '绿+红都有',
      })[pad?.seal] || '未烙';
      setStatus(seal.carried
        ? `高塔 ${pad?.floor || '?'} 层${slotName}白点（${markHint}）：点击选择朝向并烙印`
        : `高塔 ${pad?.floor || '?'} 层${slotName}白点（${markHint}）：先把印章放入背包再烙印`);
    }
    else if (type === 'tower-west-gate') {
      setStatus('六层高塔大门：站在吊桥上点击，立即传到 6 层外门平台；平台按 O 可回吊桥');
    }
    else if (type === 'rope-ladder') {
      setStatus('深井东侧绳梯：靠近后按 P 抓住，W/↑ 上、S/↓ 下，到顶/底再按 P 离开');
    }
    else if (type === 'jailer-hut-door') {
      setStatus(door?.open
        ? '狱卒小屋门（已开）：仅新狱卒可关闭'
        : '狱卒小屋门：仅新狱卒可打开');
    }
    else if (type === 'building-gate') {
      const gate = chosen.object.userData.gate || door;
      const which = gate?.side === 'west' ? '西侧' : '东侧';
      setStatus(gate?.open
        ? `三层建筑${which}大门（已开）：仅新狱卒可关闭`
        : `三层建筑${which}大门：仅新狱卒可打开`);
    }
    else if (type === 'tower-door') {
      if (
        chosen.object.userData.reality === false
        || objectInAnchorWorld(chosen.object)
        || isAnchorTowerDoor(door)
      ) {
        setStatus('锚定高塔是影像，不能改变门');
      } else if (door.isHatch) {
        setStatus(door.open
          ? '天台门（已开）：按 P 或点击关闭并回到楼道'
          : '天台门：按 P 或点击打开并上到天台');
      } else if (door.ring === 'outer') {
        setStatus(door.open
          ? `高塔 ${door.floor} 层外圈门（已开）：点击可直接关闭`
          : `高塔 ${door.floor} 层外圈门：打开需输入本层 4 位密钥`);
      } else {
        const where = door.ring === 'inner' ? '内圈' : '外圈';
        setStatus(`高塔 ${door.floor} 层${where}门，点击${door.open ? '关闭' : '打开'}`);
      }
    }
    else if (type === 'door') {
      if (door.id === '3-2' && !door.open) {
        setStatus(doorState.keyGone || doorState.locked32
          ? '3-2 已锁死，钥匙用过后不会再开'
          : '3-2 需要钥匙：靠近房门后，在背包里点「使用钥匙」');
      } else {
        setStatus(`${buildingName(door.building)} ${door.id} 房门，点击${door.open ? '关闭' : '向内打开'}`);
      }
    }
    else if (type === 'hatch') setStatus(chosen.object.userData.door.hatchOpen ? '小窗已拉开，点击关上' : '小窗，点击拉开。和脑袋一样高，可以看外面');
    else if (type === 'shell') setStatus(nuke.shellCarried ? '金属外壳已在背包里' : '点击拾取金属外壳（背包里可拆合）');
    else if (type === 'nuke') setStatus(nuke.carried ? '核弹已在背包里' : '取出核弹并放入背包');
    else if (type === 'key') {
      setStatus(keyItem.carried
        ? '钥匙已在背包里。靠近 3-2 后点「使用钥匙」开锁，用一次即销毁'
        : '1-5 的钥匙，点击放入背包；用于开 3-2');
    }
    else if (type === 'pot') setStatus(potItem.carried ? '透析壶已在背包里' : '透析壶，点击放入背包');
    else if (type === 'lamp') setStatus(lampItem.carried ? '小夜灯已在背包里，提在手上会发蓝光' : '蓝色小夜灯（1 千克），点击放入背包');
    else if (type === 'corridor-bulb') {
      setStatus(exploreLightState.corridorOn
        ? '走廊灯已亮，点击关闭（否则十分钟后自动关）'
        : '走廊灯泡，点击开灯（十分钟后自动关）。走廊与 2-5 默认无光');
    }
    else if (type === 'terminal') {
      const term = terminalRecords.find((item) => item.pick === chosen.object) || null;
      const onAnchor = term?.building?.kind === 'anchor'
        || chosen.object.userData.building?.kind === 'anchor'
        || walker?.building?.kind === 'anchor';
      setStatus(onAnchor
        ? '锚定世界的终端：可见，但不能操作'
        : '终端机：点击打开电脑桌面');
    }
    else if (type === 'barrier') setStatus('屏障小球，点击放入背包后，在背包里「使用屏障」选择目标');
    else if (type === 'held-barrier') setStatus('请打开背包使用屏障小球');
    else if (type === 'meteor') setStatus('陨石。背包里使用屏障小球后，可在列表中选它套膜');
    else if (type === 'barrier-film') setStatus('走近并点击黑膜表面，才能收回成小球并落在地上');
    else setStatus(`${buildingName(chosen.object.userData.building)} ${chosen.object.userData.floor + 1}-${chosen.object.userData.room} 人偶，点击擦除`);
    return;
  }
  if (roomHit && markMode !== 'off') {
    renderer.domElement.style.cursor = 'pointer';
    const who = buildingName(roomHit.building);
    setStatus(markMode === 'erase'
      ? `${who} ${roomHit.floor + 1}-${roomHit.room}：点击擦除人偶`
      : `${who} ${roomHit.floor + 1}-${roomHit.room}：点击在地板放置人偶`);
    return;
  }
  renderer.domElement.style.cursor = 'grab';
});
renderer.domElement.addEventListener('contextmenu', (event) => event.preventDefault());

document.querySelectorAll('[data-view]').forEach((btn) => {
  btn.addEventListener('click', () => {
    setView(btn.dataset.view);
  });
});
document.getElementById('floorToggle').addEventListener('click', (event) => {
  const btn = event.target.closest('[data-floor]');
  if (!btn) return;
  if (isFloor2Explore()) {
    visibleFloors.clear();
    visibleFloors.add(1);
    applyFloorVisibility();
    setStatus('André 二层探索模式固定只显示 2 层');
    return;
  }
  visibleFloors.clear();
  if (btn.dataset.floor === 'all') visibleFloors.add(0).add(1).add(2);
  else visibleFloors.add(Number(btn.dataset.floor));
  document.querySelectorAll('#floorToggle button').forEach((el) => {
    el.classList.toggle('active', el === btn);
  });
  applyFloorVisibility();
  setStatus(btn.dataset.floor === 'all' ? '显示全部楼层' : `只显示 ${Number(btn.dataset.floor) + 1} 层`);
});
document.getElementById('occlusion').addEventListener('change', (event) => {
  occlusionOn = event.target.checked;
  applyFloorVisibility();
  setStatus(occlusionOn ? '遮挡已打开：被挡住的边改成虚线' : '遮挡已关闭：所有边都画成实线');
});
document.getElementById('floorOcc').addEventListener('change', (event) => {
  floorOcclusion = event.target.checked;
  applyFloorVisibility();
  setStatus(floorOcclusion ? '楼板参与遮挡' : '楼板不参与遮挡');
});
document.getElementById('masterOverride')?.addEventListener('change', (event) => {
  const on = !!event.target.checked;
  setStatus(on
    ? '主宰者覆盖已开启：门锁规则与锚定重演限制暂停'
    : '主宰者覆盖已关闭：门锁规则恢复生效');
});
document.getElementById('masterRealDoorsOpen')?.addEventListener('click', () => {
  masterSetAll(reality, { doors: true });
});
document.getElementById('masterRealDoorsClose')?.addEventListener('click', () => {
  masterSetAll(reality, { doors: false });
});
document.getElementById('masterRealHatchesOpen')?.addEventListener('click', () => {
  masterSetAll(reality, { hatches: true });
});
document.getElementById('masterRealHatchesClose')?.addEventListener('click', () => {
  masterSetAll(reality, { hatches: false });
});
document.getElementById('masterAnchorDoorsOpen')?.addEventListener('click', () => {
  masterSetAll(anchor, { doors: true });
});
document.getElementById('masterAnchorDoorsClose')?.addEventListener('click', () => {
  masterSetAll(anchor, { doors: false });
});
document.getElementById('masterAnchorHatchesOpen')?.addEventListener('click', () => {
  masterSetAll(anchor, { hatches: true });
});
document.getElementById('masterAnchorHatchesClose')?.addEventListener('click', () => {
  masterSetAll(anchor, { hatches: false });
});
function bindStateChip(id, kind, apply) {
  document.getElementById(id).addEventListener('click', () => {
    const building = kind === 'anchor' ? anchor : reality;
    if (!building) {
      setStatus('请先复制锚定建筑');
      return;
    }
    const door = alignDoor(building);
    if (!door) return;
    const who = kind === 'anchor' ? '锚定' : '现实';
    apply(door, who);
  });
}
bindStateChip('realOut', 'real', (door, who) => {
  if (isFloor2Explore()) {
    if (!setDoorOpen(door, false)) return;
    setStatus(`${who} 2-5 门已关闭`);
    return;
  }
  setDoorOpen(door, false);
  setStatus(`${who} 1-2 门已关闭`);
});
bindStateChip('realIn', 'real', (door, who) => {
  if (isFloor2Explore()) {
    if (!setDoorOpen(door, true)) return;
    setStatus(`${who} 2-5 门已打开`);
    return;
  }
  setDoorOpen(door, true);
  setStatus(`${who} 1-2 门已向内打开`);
});
bindStateChip('realUp', 'real', (door, who) => {
  if (isFloor2Explore()) return;
  setArrowEast(door, false);
  setStatus(`${who}箭头已向上，记为锁，并与另一栋贴合`);
});
bindStateChip('realLock', 'real', (door, who) => {
  if (isFloor2Explore()) return;
  setArrowEast(door, true);
  setStatus(`${who}箭头已朝东，记为开，并与另一栋贴合`);
});
bindStateChip('anchorOut', 'anchor', (door, who) => {
  if (!setDoorOpen(door, false)) return;
  setStatus(isFloor2Explore()
    ? `${who} 2-5 门已关闭，现实建筑已重新贴合`
    : `${who} 1-2 门已关闭，现实建筑已重新贴合`);
});
bindStateChip('anchorIn', 'anchor', (door, who) => {
  if (!setDoorOpen(door, true)) return;
  setStatus(isFloor2Explore()
    ? `${who} 2-5 门已打开，现实建筑已重新贴合`
    : `${who} 1-2 门已向内打开，现实建筑已重新贴合`);
});
bindStateChip('anchorUp', 'anchor', (door, who) => {
  if (isFloor2Explore()) return;
  if (!setArrowEast(door, false)) return;
  setStatus(`${who}箭头已向上，记为锁，现实建筑已重新贴合`);
});
bindStateChip('anchorLock', 'anchor', (door, who) => {
  if (isFloor2Explore()) return;
  if (!setArrowEast(door, true)) return;
  setStatus(`${who}箭头已朝东，记为开，现实建筑已重新贴合`);
});
document.getElementById('panelToggle').addEventListener('click', () => {
  const collapsed = document.body.classList.toggle('panel-collapsed');
  const btn = document.getElementById('panelToggle');
  btn.textContent = collapsed ? '显示面板' : '隐藏面板';
  btn.setAttribute('aria-expanded', String(!collapsed));
});
document.getElementById('observerMode').addEventListener('click', () => {
  if (walker || observer) {
    exitWalker();
    return;
  }
  if (outdoorExplore) {
    if (!reality) {
      setStatus('请先生成现实建筑');
      return;
    }
    const walkBuilding = document.getElementById('walkBuilding');
    if (walkBuilding) walkBuilding.value = 'real';
    currentDoll = 'jailer';
    refreshCharMenu();
    enterWalker();
    return;
  }
  if (isTowerViewMode()) {
    if (!reality) {
      setStatus('请先复制锚定建筑');
      return;
    }
    const walkBuilding = document.getElementById('walkBuilding');
    if (walkBuilding) walkBuilding.value = 'real';
    currentDoll = 'tower1';
    refreshCharMenu();
    enterWalker();
    return;
  }
  observer = true;
  document.getElementById('observerMode').classList.add('active');
  document.body.classList.add('observer');
  document.getElementById('walkPanel').hidden = false;
  document.querySelector('#walkBuilding option[value="anchor"]').disabled = !anchor;
  setStatus('输入楼层和位置后进入平视。西为 x=0，东为 x=20，南为 z=0，北为 z=15。');
});
document.getElementById('gatePadClose')?.addEventListener('click', () => closeGatePad());
document.getElementById('gatePadSubmit')?.addEventListener('click', () => submitGatePad());
document.getElementById('gatePadEntry')?.addEventListener('keydown', (event) => {
  if (event.code === 'Enter') {
    event.preventDefault();
    submitGatePad();
  }
});
const walkPlace = document.getElementById('walkPlace');
for (const spot of placeSpots()) {
  const option = document.createElement('option');
  option.value = spot.value;
  option.textContent = spot.value;
  walkPlace.appendChild(option);
}
walkPlace.value = '2-4';
document.getElementById('flashBtn').addEventListener('click', openFlashMap);
document.getElementById('flashClose').addEventListener('click', closeFlashMap);
document.getElementById('flashFloors').addEventListener('click', (event) => {
  const btn = event.target.closest('.flash-cell');
  if (!btn?.dataset?.value || !walker) return;
  teleportWalker(btn.dataset.value);
  closeFlashMap();
  renderer.domElement.focus();
});
document.getElementById('showReal').addEventListener('click', () => {
  if (seal.phase) {
    setStatus('这个时期的建筑显示由印章控制');
    return;
  }
  if (anchorSource !== 'copy') {
    setStatus('只有侧边栏复制出的锚定世界才能用这些按钮');
    return;
  }
  showReal = !showReal;
  applyShownBuildings();
  setStatus(showReal ? '现实建筑已显示' : '现实建筑已隐藏，重叠处保持当前建筑风格');
});
document.getElementById('hideAnchor').addEventListener('click', () => {
  if (seal.phase) {
    setStatus('这个时期的建筑显示由印章控制');
    return;
  }
  if (!anchor || anchorSource !== 'copy') {
    setStatus('只有侧边栏复制出的锚定世界才能用这些按钮');
    return;
  }
  showAnchor = !showAnchor;
  applyShownBuildings();
  setStatus(showAnchor ? '锚定建筑已显示' : '锚定建筑已隐藏，重叠处保持当前建筑风格');
});
document.getElementById('enterReal').addEventListener('click', () => {
  if (!walker) {
    setStatus('请先进入平视');
    return;
  }
  if (!anchor || anchorSource !== 'copy') {
    setStatus('只有侧边栏复制出的锚定世界才能用这些按钮');
    return;
  }
  if (seal.phase) {
    setStatus('时期由印章按顺序切换，不能从这里跳转');
    return;
  }
  if (walker.building?.kind === 'real') {
    setStatus('已经在现实建筑里');
    return;
  }
  switchWalkerBuilding('real');
});
document.getElementById('enterAnchor').addEventListener('click', () => {
  if (!walker) {
    setStatus('请先进入平视');
    return;
  }
  if (!anchor || anchorSource !== 'copy') {
    setStatus('只有侧边栏复制出的锚定世界才能用这些按钮');
    return;
  }
  if (seal.phase) {
    setStatus('时期由印章按顺序切换，不能从这里跳转');
    return;
  }
  if (walker.building?.kind === 'anchor') {
    setStatus('已经在锚定建筑里');
    return;
  }
  switchWalkerBuilding('anchor');
});
document.getElementById('viewToggle').addEventListener('click', () => {
  if (!walker) return;
  setWalkerView(walker.view === 'god' ? 'first' : 'god');
});
document.getElementById('walkPanel').addEventListener('submit', (event) => {
  event.preventDefault();
  enterWalker();
});
function setRealMode(on) {
  realMode = on;
  const btn = document.getElementById('realModeBtn');
  btn.classList.toggle('active', on);
  btn.setAttribute('aria-pressed', on ? 'true' : 'false');
  grid.visible = !on;
  syncExploreLighting();
  applyFloorVisibility();
  syncTowerVisual();
  syncOutdoorVisual();
  refreshStateButtons();
  updateSealHud();
  setStatus(on
    ? `真实模式：一层中世纪，二层日式，三层中式喜庆。楼外平地/绳梯/吊桥已显示。平视从 08:00:00 计时。印章在 ${sealHomeRoom()}。`
    : '已回到透明线框（楼外场景仅在真实模式显示）');
}
document.getElementById('realModeBtn').addEventListener('click', () => setRealMode(!realMode));
document.getElementById('corridorLightBtn')?.addEventListener('click', () => toggleCorridorLight());
document.getElementById('walkEnter').addEventListener('click', enterWalker);
document.getElementById('walkExit').addEventListener('click', () => exitWalker());
document.getElementById('sealBtn').addEventListener('click', () => {
  if (seal.phase) advanceSealPhase();
});
document.getElementById('stampAnchor').addEventListener('click', stampAnchorMark);
document.getElementById('eraseAnchor').addEventListener('click', eraseAnchorMark);
document.getElementById('stampReturn').addEventListener('click', stampReturnMark);
document.getElementById('triggerReturn').addEventListener('click', offerItemBinding);
document.getElementById('towerSealDirRow')?.addEventListener('click', (event) => {
  const btn = event.target.closest('[data-tower-dir]');
  if (!btn) return;
  setTowerSealBrandDir(btn.dataset.towerDir);
  const label = ({ north: '北', east: '东', south: '南', west: '西' })[towerSeal.brandDir] || '';
  setSealNotice(`烙印朝向：${label}。再点绿锚定或红回归`, false);
});
document.getElementById('bindConfirm').addEventListener('click', () => confirmItemBinding(false));
document.getElementById('bindSkip').addEventListener('click', () => confirmItemBinding(true));
document.getElementById('packBtn').addEventListener('click', () => {
  if (!walker) {
    setStatus('请先进入平视');
    return;
  }
  setPackOpen(!backpack.open);
});
document.getElementById('packClose').addEventListener('click', () => setPackOpen(false));
document.getElementById('packGrid').addEventListener('click', (event) => {
  const slot = event.target.closest('.pack-slot');
  if (!slot || slot.classList.contains('empty')) return;
  backpack.selected = Number(slot.dataset.slot);
  syncBackpackUi();
});
document.getElementById('packGrid').addEventListener('dragstart', (event) => {
  const slot = event.target.closest('.pack-slot');
  if (!slot || slot.classList.contains('empty')) return;
  event.dataTransfer.setData('text/plain', `pack:${slot.dataset.slot}`);
  event.dataTransfer.effectAllowed = 'move';
  backpack.selected = Number(slot.dataset.slot);
  syncBackpackUi();
});
renderer.domElement.addEventListener('dragover', (event) => {
  event.preventDefault();
  event.dataTransfer.dropEffect = 'move';
});
renderer.domElement.addEventListener('drop', (event) => {
  const raw = event.dataTransfer.getData('text/plain') || '';
  if (!raw.startsWith('pack:')) return;
  event.preventDefault();
  dropPackEntry(Number(raw.slice(5)));
});
document.getElementById('packUse').addEventListener('click', () => {
  if (backpack.selected < 0) return;
  usePackEntry(backpack.selected);
});
document.getElementById('packDrop').addEventListener('click', () => {
  if (backpack.selected < 0) return;
  dropPackEntry(backpack.selected);
});
document.getElementById('barrierAimCancel').addEventListener('click', () => {
  cancelBarrierAim();
  setStatus('已取消屏障套膜');
  setPackOpen(true);
});
document.getElementById('barrierAimList').addEventListener('click', (event) => {
  const btn = event.target.closest('button[data-host-id]');
  if (!btn) return;
  applyBarrierAim(btn.dataset.hostId);
});
document.getElementById('codeOk').addEventListener('click', submitNukeCode);
document.getElementById('termAppNukeView').addEventListener('submit', (event) => {
  event.preventDefault();
  submitNukeCode();
});
document.getElementById('termUpload').addEventListener('click', () => {
  uploadDecipherDoc();
});
document.getElementById('termAppUpload').addEventListener('click', () => setTerminalView('upload'));
document.getElementById('termAppView').addEventListener('click', () => setTerminalView('view'));
document.getElementById('termAppNuke').addEventListener('click', () => setTerminalView('nuke'));
document.querySelectorAll('[data-term-back]').forEach((btn) => {
  btn.addEventListener('click', () => setTerminalView('desktop'));
});
document.getElementById('codeClose').addEventListener('click', () => {
  closeTerminalPad();
});
['termUploadClose', 'termNukeClose'].forEach((id) => {
  document.getElementById(id)?.addEventListener('click', () => {
    closeTerminalPad();
  });
});
const docViewPanelEl = document.getElementById('docViewPanel');
docViewPanelEl?.addEventListener('pointerdown', (event) => {
  event.stopPropagation();
});
docViewPanelEl?.addEventListener('click', (event) => {
  const closeBtn = event.target.closest('#docViewClose');
  if (closeBtn) {
    onDocViewClose(event);
    return;
  }
  if (event.target === docViewPanelEl) onDocViewClose(event);
});
document.getElementById('sealCancel').addEventListener('click', closeSealMenu);
document.getElementById('clockSet').addEventListener('submit', (event) => {
  event.preventDefault();
  const hour = document.getElementById('clockHour').value;
  const minute = document.getElementById('clockMinute').value;
  const second = document.getElementById('clockSecond').value;
  setSealClockTimeOfDay(hour, minute, second === '' ? 0 : second);
  setStatus(`时间已设为 ${formatWorldDateTime(sealNowSeconds())}（${weatherSystem.getLabel()}）`);
});
function applyClockSkip(mins) {
  const beforeHp = walker && realMode ? vitalsOf().health : null;
  const corridorWasOn = exploreLightState.corridorOn;
  skipSealMinutes(mins);
  tickCorridorLight();
  const corridorAutoOff = corridorWasOn && !exploreLightState.corridorOn;
  const now = formatWorldDateTime(sealNowSeconds());
  const weatherNote = `；${weatherSystem.getLabel()}`;
  const corridorNote = corridorAutoOff ? '；走廊灯已到时自动关闭' : '';
  if (beforeHp == null || !walker) {
    setStatus(`时间已快进 ${mins} 分钟，现在 ${now}${weatherNote}${corridorNote}`);
    return;
  }
  const vitals = vitalsOf();
  const sealed = podSealedForWalker() || playerShielded();
  const radiating = meteorRadiating();
  const inTower = isTowerDoll(currentDoll)
    || pointInTower(walker.pos.x, walker.pos.z, walker.pos.y + 0.5);
  const zone = inTower
    ? null
    : radiationZone(mx(walker.pos.x), walker.pos.z, walker.pos.y + 0.5, radiating);
  if (inTower) {
    setStatus(`时间已快进 ${mins} 分钟（高塔内无辐射）· ${now}${weatherNote}${corridorNote}`);
  } else if (sealed) {
    setStatus(`时间已快进 ${mins} 分钟（当前隔绝辐射），血量 ${healthPercentLabel(vitals)} · ${now}${corridorNote}`);
  } else if (!zone) {
    setStatus(`时间已快进 ${mins} 分钟（当前位置无辐射），血量 ${healthPercentLabel(vitals)} · ${now}${corridorNote}`);
  } else {
    const dropped = beforeHp - vitals.health;
    setStatus(dropped > 1e-6
      ? `时间已快进 ${mins} 分钟，${zone === 'strong' ? '强' : '弱'}辐射使血量 ${healthPercentLabel({ health: beforeHp })} → ${healthPercentLabel(vitals)} · ${now}${corridorNote}`
      : `时间已快进 ${mins} 分钟，血量 ${healthPercentLabel(vitals)} · ${now}${corridorNote}`);
  }
  syncHealthBar();
}

function closeHudMenus(exceptId = null) {
  for (const id of ['charMenu', 'boostMenu', 'skillMenu']) {
    const el = document.getElementById(id);
    if (!el) continue;
    el.hidden = exceptId === id ? el.hidden : true;
  }
  for (const id of ['charBtn', 'boostBtn', 'skillBtn']) {
    const btn = document.getElementById(id);
    if (!btn) continue;
    const openId = id === 'charBtn' ? 'charMenu' : id === 'boostBtn' ? 'boostMenu' : 'skillMenu';
    btn.classList.toggle('is-open', exceptId === openId && !document.getElementById(exceptId)?.hidden);
  }
}

function toggleHudMenu(menuId, btnId) {
  const menu = document.getElementById(menuId);
  if (!menu) return;
  const willOpen = menu.hidden;
  closeHudMenus(willOpen ? menuId : null);
  menu.hidden = !willOpen;
  document.getElementById(btnId)?.classList.toggle('is-open', willOpen);
}

function dollMenuIcon(doll) {
  // Cecilia / Echo / Fina / tower 1–4 use a female glyph; the others stay masculine.
  if (doll.female) return '👩';
  if (doll.id === 'cecilia' || doll.id === 'echo' || doll.id === 'fina') return '👩';
  return '🧍';
}

function refreshCharMenu() {
  const list = document.getElementById('charMenuList');
  if (!list) return;
  list.replaceChildren();
  // Orbit: show all casts so picking a doll also switches the scene.
  // Walking: keep the active cast only (cross-cast exits flat-view first via switchDoll).
  let dolls;
  if (walker) {
    const outdoorMode = isOutdoorDoll(currentDoll);
    const towerMode = !outdoorMode && isTowerDoll(currentDoll);
    dolls = dollsForCast(towerMode, outdoorMode);
  } else {
    dolls = [...DOLLS, ...TOWER_DOLLS, ...OUTDOOR_DOLLS];
  }
  for (const doll of dolls) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.dataset.doll = doll.id;
    btn.classList.toggle('active', doll.id === currentDoll);
    const weight = doll.bodyJin != null ? `　${doll.bodyJin}斤` : '';
    btn.innerHTML = `<span class="hud-item-icon">${dollMenuIcon(doll)}</span>${doll.name}　${doll.room}${weight}`;
    list.appendChild(btn);
  }
}
function setMatchStatus(text) {
  const el = document.getElementById('matchStatus');
  if (el) el.textContent = text || '';
}

function clearMatchResolveTimer() {
  if (matchGame.resolveTimer) {
    clearTimeout(matchGame.resolveTimer);
    matchGame.resolveTimer = 0;
  }
}

function closeMatchPanel() {
  clearMatchResolveTimer();
  matchGame.open = false;
  matchGame.lock = false;
  matchGame.cards = [];
  matchGame.size = 0;
  matchGame.levelId = null;
  const panel = document.getElementById('matchPanel');
  const board = document.getElementById('matchBoard');
  const levels = document.getElementById('matchLevels');
  const again = document.getElementById('matchAgain');
  if (panel) {
    panel.hidden = true;
    panel.style.display = 'none';
  }
  if (board) {
    board.hidden = true;
    board.innerHTML = '';
  }
  if (levels) levels.hidden = false;
  if (again) again.hidden = true;
  setMatchStatus('');
}

function renderMatchBoard() {
  const board = document.getElementById('matchBoard');
  if (!board) return;
  board.hidden = false;
  board.className = `match-board size-${matchGame.size}`;
  board.innerHTML = '';
  matchGame.cards.forEach((card, index) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'match-tile';
    if (card.flipped || card.matched) btn.classList.add(card.matched ? 'is-matched' : 'is-flipped');
    btn.textContent = (card.flipped || card.matched) ? card.animal : '◈';
    btn.disabled = !!card.matched || matchGame.lock;
    btn.dataset.matchIndex = String(index);
    board.appendChild(btn);
  });
}

function showMatchLevelSelect() {
  const board = document.getElementById('matchBoard');
  const levels = document.getElementById('matchLevels');
  const again = document.getElementById('matchAgain');
  if (board) {
    board.hidden = true;
    board.innerHTML = '';
  }
  if (levels) levels.hidden = false;
  if (again) again.hidden = true;
  matchGame.cards = [];
  matchGame.size = 0;
  matchGame.levelId = null;
  matchGame.lock = false;
  clearMatchResolveTimer();
  const codes = syncDecipherCodes();
  const latest = codes[codes.length - 1];
  setMatchStatus(latest
    ? `当前 ${formatDuration(meteor.progress)} · 最新 ${latest}`
    : `当前 ${formatDuration(meteor.progress)} · 满整点后才会出现十六进制成果`);
}

function openMeteorPhrasePanel() {
  const panel = document.getElementById('meteorPhrasePanel');
  const entry = document.getElementById('meteorPhraseEntry');
  const note = document.getElementById('meteorPhraseNote');
  if (!panel) return;
  if (meteor.silenced) {
    setStatus('陨石已安静，不再散发辐射');
    return;
  }
  panel.hidden = false;
  panel.style.display = '';
  if (note) note.textContent = '在陨石表面输入完整英文（含空格与句号）。正确则可令陨石停止辐射。';
  if (entry) {
    entry.value = '';
    entry.focus();
  }
  setStatus('已打开陨石表面输入');
}

function closeMeteorPhrasePanel() {
  const panel = document.getElementById('meteorPhrasePanel');
  if (!panel) return;
  panel.hidden = true;
  panel.style.display = 'none';
}

function submitMeteorPhrase() {
  const entry = document.getElementById('meteorPhraseEntry');
  const note = document.getElementById('meteorPhraseNote');
  const value = entry?.value ?? '';
  if (!phraseSilencesMeteor(value)) {
    if (note) note.textContent = '不对。必须完整匹配那句英文，包括空格和句号。';
    setStatus('陨石没有反应');
    return false;
  }
  meteor.silenced = true;
  updateRadiationMark();
  closeMeteorPhrasePanel();
  setStatus('密文已应验。陨石不再散发辐射');
  return true;
}

function openMatchPanel() {
  const panel = document.getElementById('matchPanel');
  if (!panel) return;
  matchGame.open = true;
  panel.hidden = false;
  panel.style.display = '';
  showMatchLevelSelect();
}

function startMatchLevel(levelId) {
  const level = matchLevelById(levelId);
  clearMatchResolveTimer();
  matchGame.levelId = level.id;
  matchGame.size = level.size;
  matchGame.cards = buildMatchDeck(level.size);
  matchGame.lock = false;
  const levels = document.getElementById('matchLevels');
  const again = document.getElementById('matchAgain');
  if (levels) levels.hidden = true;
  if (again) again.hidden = true;
  renderMatchBoard();
  setMatchStatus(`${level.label} ${level.size}×${level.size} · 通关等同快进 ${level.rewardMin} 分钟`);
}

function finishMatchLevel() {
  const level = matchLevelById(matchGame.levelId);
  // Same effect as the HUD +60 / +120 / +240 buttons: only the world clock jumps.
  // Decipher progress then picks up that one jump via sealNowSeconds — no extra bonus.
  skipSealMinutes(level.rewardMin);
  const codes = syncDecipherCodes();
  const again = document.getElementById('matchAgain');
  if (again) again.hidden = false;
  matchGame.lock = true;
  renderMatchBoard();
  const latest = codes[codes.length - 1] || '';
  setMatchStatus(`通关！已快进 ${level.rewardMin} 分钟 · 现在 ${formatWorldDateTime(sealNowSeconds())}`);
  setStatus(`消消乐通关，效果同 +${level.rewardMin} 分。现在 ${formatWorldDateTime(sealNowSeconds())}，破译累计 ${formatDuration(meteor.progress)}`);
  if (decipherReady(meteor.progress)) {
    setStatus(`破译已超过四小时。最新成果 ${latest || '（无）'}，可结束破译后上传`);
  }
}

function onMatchTile(index) {
  if (!matchGame.open || matchGame.lock) return;
  const flipped = flipMatchCard(matchGame.cards, index);
  if (!flipped.changed) return;
  matchGame.cards = flipped.cards;
  renderMatchBoard();
  if (flipped.opened.length < 2) return;
  matchGame.lock = true;
  renderMatchBoard();
  clearMatchResolveTimer();
  matchGame.resolveTimer = setTimeout(() => {
    const resolved = resolveMatchPair(matchGame.cards);
    matchGame.cards = resolved.cards;
    matchGame.lock = false;
    matchGame.resolveTimer = 0;
    renderMatchBoard();
    if (resolved.cleared) finishMatchLevel();
    else if (resolved.matched) setMatchStatus('配对成功，继续翻牌');
    else setMatchStatus('不一样，已盖回');
  }, resolvedDelayMs());
}

function resolvedDelayMs() {
  return 480;
}

function stopDecipherSession(message) {
  closeMatchPanel();
  meteor.active = false;
  meteor.last = null;
  const button = document.getElementById('decipherSkill');
  const label = document.getElementById('decipherSkillLabel');
  if (label) label.textContent = '破译陨石';
  else if (button) button.textContent = '破译陨石';
  syncDecipherCodes();
  if (meteor.progress > 0 || docNet.codes.length) {
    docNet.draft = true;
    const latest = docNet.codes[docNet.codes.length - 1] || '';
    if (findPackSlot('doc') >= 0) {
      setItemCarried('doc', true);
      setStatus(message || `破译已结束（${formatDuration(meteor.progress)}）。最新成果 ${latest || '尚未满整点'}。可到终端上传或从背包查看`);
    } else if (canPack('doc')) {
      addToBackpack({ type: 'doc' });
      setStatus(message || `破译已结束，文档已放入背包（${formatDuration(meteor.progress)}）。最新成果 ${latest || '尚未满整点'}`);
    } else {
      docItem.carried = false;
      setStatus(message || `破译已结束（${formatDuration(meteor.progress)}）。背包满了，腾出空位后再拿文档去上传`);
    }
  } else {
    setStatus(message || '破译已结束');
  }
}

function toggleDecipher() {
  if (!walker) return;
  ensureSealClock();
  if (meteor.active || matchGame.open) {
    stopDecipherSession();
    return;
  }
  if (!meteorInSight()) {
    setStatus('要先看到陨石表面，才能使用破译技能');
    return;
  }
  closeDocView();
  setPackOpen(false);
  meteor.active = true;
  meteor.last = null;
  const button = document.getElementById('decipherSkill');
  const label = document.getElementById('decipherSkillLabel');
  if (label) label.textContent = '终止破译';
  else if (button) button.textContent = '终止破译';
  openMatchPanel();
  setStatus('破译消消乐已打开。通关效果同右上角加速；看着陨石时，世界时间流逝才会计入破译');
}

document.getElementById('decipherSkill').addEventListener('click', () => {
  closeHudMenus();
  toggleDecipher();
});
document.getElementById('matchExit').addEventListener('click', () => stopDecipherSession());
document.getElementById('matchAgain').addEventListener('click', () => showMatchLevelSelect());
document.getElementById('matchLevels').addEventListener('click', (event) => {
  const btn = event.target.closest('[data-match-level]');
  if (!btn) return;
  startMatchLevel(btn.dataset.matchLevel);
});
document.getElementById('matchBoard').addEventListener('click', (event) => {
  const tile = event.target.closest('[data-match-index]');
  if (!tile) return;
  onMatchTile(Number(tile.dataset.matchIndex));
});
document.getElementById('matchPanel').addEventListener('pointerdown', (event) => {
  event.stopPropagation();
});
function bindHexCopyButton(id, sourceId) {
  document.getElementById(id)?.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopPropagation();
    copyHexCodesFrom(document.getElementById(sourceId), event.currentTarget);
  });
}
bindHexCopyButton('docViewCopy', 'docViewCodes');
bindHexCopyButton('termDocCopy', 'termDocCodes');
document.getElementById('meteorPhraseClose').addEventListener('click', () => closeMeteorPhrasePanel());
document.getElementById('meteorPhraseForm').addEventListener('submit', (event) => {
  event.preventDefault();
  submitMeteorPhrase();
});
document.getElementById('meteorPhrasePanel').addEventListener('pointerdown', (event) => {
  event.stopPropagation();
});
document.getElementById('meteorPhrasePanel').addEventListener('click', (event) => {
  if (event.target === document.getElementById('meteorPhrasePanel')) closeMeteorPhrasePanel();
});
document.getElementById('charBtn')?.addEventListener('click', () => {
  refreshCharMenu();
  toggleHudMenu('charMenu', 'charBtn');
});
document.getElementById('boostBtn')?.addEventListener('click', () => {
  toggleHudMenu('boostMenu', 'boostBtn');
});
document.getElementById('skillBtn')?.addEventListener('click', () => {
  toggleHudMenu('skillMenu', 'skillBtn');
});
document.getElementById('charMenu')?.addEventListener('click', (event) => {
  const btn = event.target.closest('[data-doll]');
  if (!btn) return;
  switchDoll(btn.dataset.doll);
  closeHudMenus();
});
document.getElementById('boostMenu')?.addEventListener('click', (event) => {
  const btn = event.target.closest('[data-skip]');
  if (!btn) return;
  applyClockSkip(Number(btn.dataset.skip));
  closeHudMenus();
});
document.getElementById('sectionToggle').addEventListener('click', () => {
  closeHudMenus();
  if (section.on) {
    setSection(false);
    setStatus('剖视已关闭');
    return;
  }
  let y = walker ? walker.pos.y + 0.8 : 1.05;
  if (walker) {
    let best = Infinity;
    for (const id of CARRIED_IDS) {
      const group = activeSolidGroup(id);
      if (!group) continue;
      const place = new THREE.Vector3().setFromMatrixPosition(group.matrixWorld);
      const dist = Math.hypot(place.x - walker.pos.x, place.z - walker.pos.z);
      if (dist < best) {
        best = dist;
        y = place.y;
      }
    }
  }
  setSection(true, y);
  setStatus('剖析已打开。剖面以上被切开，用技能里的上移/下移查看物体内部');
});
document.getElementById('sectionUp').addEventListener('click', () => {
  closeHudMenus();
  setSection(true, Math.min(15, section.y + 0.05));
});
document.getElementById('sectionDown').addEventListener('click', () => {
  closeHudMenus();
  setSection(true, Math.max(0, section.y - 0.05));
});
const joyBase = document.getElementById('joyBase');
const joyKnob = document.getElementById('joyKnob');
const JOY_LIMIT = 46;
let joyPointer = null;
function placeKnob(clientX, clientY) {
  const rect = joyBase.getBoundingClientRect();
  let dx = clientX - (rect.left + rect.width / 2);
  let dy = clientY - (rect.top + rect.height / 2);
  const len = Math.hypot(dx, dy) || 1;
  const clamped = Math.min(len, JOY_LIMIT);
  dx = (dx / len) * clamped;
  dy = (dy / len) * clamped;
  joy.x = dx / JOY_LIMIT;
  joy.y = dy / JOY_LIMIT;
  joyKnob.style.transform = `translate(${dx}px, ${dy}px)`;
}
joyBase.addEventListener('pointerdown', (event) => {
  event.preventDefault();
  event.stopPropagation();
  joyPointer = event.pointerId;
  joyBase.setPointerCapture(event.pointerId);
  placeKnob(event.clientX, event.clientY);
});
joyBase.addEventListener('pointermove', (event) => {
  if (event.pointerId !== joyPointer) return;
  placeKnob(event.clientX, event.clientY);
});
function releaseJoy(event) {
  if (event.pointerId !== joyPointer) return;
  joyPointer = null;
  joy.x = 0;
  joy.y = 0;
  joyKnob.style.transform = 'translate(0px, 0px)';
}
joyBase.addEventListener('pointerup', releaseJoy);
joyBase.addEventListener('pointercancel', releaseJoy);
document.getElementById('overlap').addEventListener('change', (event) => {
  showOverlap = event.target.checked;
  setStatus(showOverlap ? '重叠区域用光影显示' : '已关闭重叠光影');
});
function setOverlapOnly(on) {
  overlapOnly = on;
  clipKey = '';
  document.getElementById('overlapOnly').checked = on;
  document.getElementById('overlapOnlyBtn').classList.toggle('active', on);
  document.getElementById('overlapOnlyBtn').setAttribute('aria-pressed', on ? 'true' : 'false');
  setStatus(on ? '只显示两栋建筑重叠的部分，其余已隐藏' : '已恢复显示整栋建筑');
}
document.getElementById('overlapOnly').addEventListener('change', (event) => {
  setOverlapOnly(event.target.checked);
});
document.getElementById('overlapOnlyBtn').addEventListener('click', () => {
  setOverlapOnly(!overlapOnly);
});
document.getElementById('makeAnchor').addEventListener('click', makeAnchor);
document.getElementById('removeAnchor').addEventListener('click', removeAnchor);
document.getElementById('realColor').addEventListener('input', (event) => {
  setBuildingColor(reality, event.target.value);
  document.getElementById('realPip').style.background = event.target.value;
});
document.getElementById('anchorColor').addEventListener('input', (event) => {
  setBuildingColor(anchor, event.target.value);
  document.getElementById('anchorPip').style.background = event.target.value;
});
document.getElementById('themeNight').addEventListener('click', () => applyTheme('night'));
document.getElementById('themeDay').addEventListener('click', () => applyTheme('day'));

const PALETTE = ['#ff3b30', '#ff9500', '#ffcc00', '#34c759', '#00c2d1', '#2f80ed', '#af52de', '#ff2d55', '#ffffff'];
const paletteEl = document.getElementById('palette');
const colorPicker = document.getElementById('colorPicker');
function paintPalette() {
  paletteEl.querySelectorAll('button').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.color.toLowerCase() === markColor.toLowerCase());
  });
}
for (const color of PALETTE) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'swatch-btn';
  btn.style.background = color;
  btn.dataset.color = color;
  btn.addEventListener('click', () => {
    markColor = color;
    colorPicker.value = color;
    paintPalette();
    setMarkMode('mark');
  });
  paletteEl.appendChild(btn);
}
paintPalette();
colorPicker.addEventListener('input', () => {
  markColor = colorPicker.value;
  paintPalette();
});
function setMarkMode(mode) {
  markMode = mode;
  for (const id of ['modeOff', 'modeMark', 'modeErase']) {
    document.getElementById(id).classList.toggle('active', id === `mode${mode === 'off' ? 'Off' : mode === 'mark' ? 'Mark' : 'Erase'}`);
  }
}
document.getElementById('modeOff').addEventListener('click', () => {
  setMarkMode('off');
  setStatus('人偶标记已关闭。点击房间不会再放置或擦除');
});
document.getElementById('modeMark').addEventListener('click', () => {
  setMarkMode('mark');
  setStatus('放置模式：点击房间，在地板中央放一个 1 米的人偶');
});
document.getElementById('modeErase').addEventListener('click', () => {
  setMarkMode('erase');
  setStatus('擦除模式：点击房间或人偶即可擦掉');
});
document.getElementById('clearMarkers').addEventListener('click', clearMarkers);

function paintGrid(centerHex, otherHex) {
  const attr = grid.geometry.getAttribute('color');
  const center = new THREE.Color(centerHex);
  const other = new THREE.Color(otherHex);
  const divisions = 120;
  const mid = divisions / 2;
  for (let i = 0; i <= divisions; i += 1) {
    const color = i === mid ? center : other;
    for (let k = 0; k < 4; k += 1) color.toArray(attr.array, (i * 4 + k) * 3);
  }
  attr.needsUpdate = true;
}

let showOverlap = false;
let clipKey = '';
let pairKey = '';
let pairRows = [];
let towerPairRows = [];

function matrixKey() {
  if (!reality?.root || !anchor?.root) return 'none';
  reality.root.updateWorldMatrix(true, false);
  anchor.root.updateWorldMatrix(true, false);
  return `${reality.root.matrixWorld.elements.join(',')}|${anchor.root.matrixWorld.elements.join(',')}`;
}

function renderPairTable(rows) {
  const body = document.getElementById('pairBody');
  const empty = document.getElementById('pairEmpty');
  const count = document.getElementById('pairCount');
  document.getElementById('realPip').style.background = document.getElementById('realColor').value;
  document.getElementById('anchorPip').style.background = document.getElementById('anchorColor').value;
  syncAnchorHudTools();
  if (!anchor) {
    body.replaceChildren();
    empty.hidden = false;
    empty.textContent = '当前没有重叠的房间。';
    count.textContent = '';
    return;
  }
  if (!rows || !rows.length) {
    body.replaceChildren();
    empty.hidden = false;
    empty.textContent = '当前没有重叠的房间。';
    count.textContent = '0 对';
    return;
  }
  empty.hidden = true;
  count.textContent = `${rows.length} 对`;
  const frag = document.createDocumentFragment();
  for (const row of rows) {
    const tr = document.createElement('tr');
    const real = document.createElement('td');
    real.className = 'tag-real';
    real.textContent = placeName(row.realFloor, row.realRoom);
    const other = document.createElement('td');
    other.className = 'tag-anchor';
    other.textContent = placeName(row.anchorFloor, row.anchorRoom);
    const extent = document.createElement('td');
    extent.className = row.extent === '整间' ? 'tag-full' : 'tag-part';
    extent.textContent = row.extent;
    tr.append(real, other, extent);
    frag.append(tr);
  }
  body.replaceChildren(frag);
}

function updatePairs() {
  // Always refresh tower overlap when both tower mounts exist (seal anchor world).
  if (towerRealityMount && towerAnchorMount) {
    towerRealityMount.updateWorldMatrix(true, false);
    towerAnchorMount.updateWorldMatrix(true, false);
    towerPairRows = overlappingTowerRegions(
      towerRealityMount.matrixWorld,
      towerAnchorMount.matrixWorld,
    );
  } else {
    towerPairRows = [];
  }

  if (!anchor || !reality) {
    if (pairKey !== 'none' && !towerPairRows.length) {
      pairKey = 'none';
      overlapRoomKeys = null;
      pairRows = [];
      renderPairTable(null);
    } else if (inTowerGameplay() && towerPairRows.length) {
      // No main-building anchor: key only on tower mounts (matrixKey needs both roots).
      pairKey = `tower-only:${towerRealityMount.matrixWorld.elements.join(',')}|${towerAnchorMount.matrixWorld.elements.join(',')}`;
      overlapRoomKeys = new Set();
      for (const row of towerPairRows) {
        overlapRoomKeys.add(row.keyReal);
        overlapRoomKeys.add(row.keyAnchor);
      }
      renderPairTable(towerPairRows);
    }
    return;
  }
  const key = matrixKey();
  const towerKey = towerPairRows.length ? `:t${towerPairRows.length}` : '';
  const showTower = inTowerGameplay() && towerPairRows.length;
  const nextKey = showTower ? `tower:${key}${towerKey}` : `${key}${towerKey}`;
  if (nextKey === pairKey) return;
  pairKey = nextKey;
  const rows = overlappingRooms(reality.root.matrixWorld, anchor.root.matrixWorld);
  overlapRoomKeys = new Set();
  pairRows = rows;
  const shown = showTower ? towerPairRows : rows;
  for (const row of shown) {
    overlapRoomKeys.add(row.keyReal);
    overlapRoomKeys.add(row.keyAnchor);
  }
  renderPairTable(shown);
}

function syncClip() {
  if (!overlapOnly || !anchor || !reality) {
    if (renderer.clippingPlanes.length) renderer.clippingPlanes = [];
    clipKey = '';
    return;
  }
  const key = matrixKey();
  if (key === clipKey && renderer.clippingPlanes.length === 12) return;
  clipKey = key;
  renderer.clippingPlanes = [
    ...inwardPlanes(reality.root.matrixWorld, BUILDING_MIN, BUILDING_MAX),
    ...inwardPlanes(anchor.root.matrixWorld, BUILDING_MIN, BUILDING_MAX),
  ];
}
const overlapScene = new THREE.Scene();
overlapScene.add(new THREE.HemisphereLight(0xdde7f0, 0x2a3542, 0.85));
const overlapSun = new THREE.DirectionalLight(0xffffff, 1.55);
overlapSun.position.set(12, 28, 6);
overlapScene.add(overlapSun);
const overlapFrontMat = new THREE.MeshStandardMaterial({
  color: 0xb7c6ff,
  roughness: 0.42,
  metalness: 0.02,
  emissive: 0x243056,
  emissiveIntensity: 0.45,
  transparent: true,
  opacity: 0.46,
  side: THREE.FrontSide,
  depthWrite: true,
});
const overlapBackMat = new THREE.MeshStandardMaterial({
  color: 0x6e7cab,
  roughness: 0.62,
  metalness: 0,
  emissive: 0x121828,
  emissiveIntensity: 0.3,
  transparent: true,
  opacity: 0.28,
  side: THREE.BackSide,
  depthWrite: true,
});
const overlapFront = new THREE.Mesh(new THREE.BufferGeometry(), overlapFrontMat);
const overlapBack = new THREE.Mesh(overlapFront.geometry, overlapBackMat);
overlapFront.frustumCulled = false;
overlapBack.frustumCulled = false;
overlapFront.renderOrder = 2;
overlapBack.renderOrder = 1;
overlapFront.visible = false;
overlapBack.visible = false;
const overlapEdgeMat = makeLineMat(0xf7f1ff, false, 2.2);
overlapEdgeMat.depthTest = true;
overlapEdgeMat.polygonOffset = true;
overlapEdgeMat.polygonOffsetFactor = -2;
overlapEdgeMat.polygonOffsetUnits = -2;
const overlapEdges = new LineSegments2(new LineSegmentsGeometry(), overlapEdgeMat);
overlapEdges.frustumCulled = false;
overlapEdges.visible = false;
overlapEdges.renderOrder = 3;
overlapScene.add(overlapBack, overlapFront, overlapEdges);

const shadowMat = new THREE.MeshBasicMaterial({
  color: 0x061018,
  transparent: true,
  opacity: 0.32,
  depthWrite: false,
  side: THREE.DoubleSide,
});
const shadowMesh = new THREE.Mesh(new THREE.BufferGeometry(), shadowMat);
shadowMesh.frustumCulled = false;
shadowMesh.renderOrder = 0;
shadowMesh.visible = false;
scene.add(shadowMesh);
const shadowDir = new THREE.Vector3(10 - 12, 6 - 28, 7.5 - 6).normalize();

function shadowPositions(positions) {
  const out = [];
  const verts = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  for (let i = 0; i + 8 < positions.length; i += 9) {
    let ok = true;
    for (let k = 0; k < 3; k += 1) {
      verts[k].set(positions[i + k * 3], positions[i + k * 3 + 1], positions[i + k * 3 + 2]);
      if (shadowDir.y >= -1e-4) { ok = false; break; }
      const t = (0.02 - verts[k].y) / shadowDir.y;
      if (t < 0) { ok = false; break; }
      verts[k].addScaledVector(shadowDir, t);
    }
    if (!ok) continue;
    for (const vert of verts) out.push(vert.x, vert.y, vert.z);
  }
  return out;
}

function replaceGeometry(mesh, positions, normals) {
  mesh.geometry.dispose();
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  if (normals) geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  else geo.computeVertexNormals();
  mesh.geometry = geo;
  return geo;
}

let overlapKey = '';
function updateOverlap() {
  const enabled = showOverlap && anchor && reality;
  if (!enabled) {
    overlapKey = '';
    overlapFront.visible = false;
    overlapBack.visible = false;
    overlapEdges.visible = false;
    shadowMesh.visible = false;
    return;
  }
  reality.root.updateWorldMatrix(true, true);
  anchor.root.updateWorldMatrix(true, true);
  const key = `${reality.root.matrixWorld.elements.join(',')}|${anchor.root.matrixWorld.elements.join(',')}`;
  if (key === overlapKey && overlapFront.visible) return;
  overlapKey = key;
  const data = overlapGeometry(reality.root.matrixWorld, anchor.root.matrixWorld);
  if (!data) {
    overlapFront.visible = false;
    overlapBack.visible = false;
    overlapEdges.visible = false;
    shadowMesh.visible = false;
    return;
  }
  const geo = replaceGeometry(overlapFront, data.positions, data.normals);
  overlapBack.geometry = geo;
  overlapFront.visible = true;
  overlapBack.visible = true;
  const edgeGeo = new LineSegmentsGeometry();
  edgeGeo.setPositions(data.edges);
  overlapEdges.geometry.dispose();
  overlapEdges.geometry = edgeGeo;
  overlapEdges.computeLineDistances();
  overlapEdges.visible = true;
  const shadow = shadowPositions(data.positions);
  if (shadow.length >= 9) {
    replaceGeometry(shadowMesh, shadow, null);
    shadowMesh.visible = true;
  } else {
    shadowMesh.visible = false;
  }
}

function applyThemeColors(mode) {
  const pair = THEME_COLORS[mode] || THEME_COLORS.night;
  document.getElementById('realColor').value = pair.real;
  document.getElementById('anchorColor').value = pair.anchor;
  setBuildingColor(reality, pair.real);
  setBuildingColor(anchor, pair.anchor);
  const realPip = document.getElementById('realPip');
  const anchorPip = document.getElementById('anchorPip');
  if (realPip) realPip.style.background = pair.real;
  if (anchorPip) anchorPip.style.background = pair.anchor;
}

function applyTheme(mode) {
  document.body.classList.toggle('day', mode === 'day');
  document.getElementById('themeNight').classList.toggle('active', mode !== 'day');
  document.getElementById('themeDay').classList.toggle('active', mode === 'day');
  applyThemeColors(mode === 'day' ? 'day' : 'night');
  const day = mode === 'day';
  if (day) paintGrid(0x6d8496, 0xb7c6d4);
  else paintGrid(0x2c4154, 0x1b2a38);
  wheelSolidMat.color.set(day ? 0x243848 : 0xf4f7fb);
  wheelDashMat.color.set(day ? 0x243848 : 0xf4f7fb);
  overlapFrontMat.color.set(day ? 0x6d8fd6 : 0xb7c6ff);
  overlapFrontMat.emissive.set(day ? 0x1a3358 : 0x243056);
  overlapBackMat.color.set(day ? 0x3d5678 : 0x6e7cab);
  overlapEdgeMat.color.set(day ? 0x1b2838 : 0xf7f1ff);
  shadowMat.color.set(day ? 0x1a3344 : 0x061018);
  shadowMat.opacity = day ? 0.22 : 0.32;
  setStatus(day ? '已切换到白天' : '已切换到黑夜');
}

const clock = new THREE.Clock();
function frame() {
  const dt = Math.min(clock.getDelta(), 0.05);
  // Sky / weather follows the absolute world clock (date + time).
  weatherSystem.update(dt, sealNowSeconds(), { suppressOutdoorLight: isFloor2Explore() });
  // Apply seal replay (incl. tower doors) before walking so collision matches the lagged world.
  tickSealReplay();
  if (walker) stepWalker(dt);
  else controls.update();
  updateSealHud();
  if (walker && pushDollFromReplay()) syncWalkerCamera();
  if (realMode) {
    reality.root.updateWorldMatrix(true, false);
    overlapUniforms.realInv.value.copy(reality.root.matrixWorld).invert();
    if (anchor && showReal && showAnchor) {
      anchor.root.updateWorldMatrix(true, false);
      overlapUniforms.anchorInv.value.copy(anchor.root.matrixWorld).invert();
      overlapUniforms.hasAnchor.value = 1;
      overlapUniforms.homeFloor.value = walker
        ? Math.max(0, Math.min(2, Math.floor((walker.pos.y + 0.05) / FLOOR_H)))
        : -1;
    } else {
      overlapUniforms.hasAnchor.value = 0;
      overlapUniforms.homeFloor.value = -1;
    }
  }
  updateOverlap();
  updatePairs();
  syncClip();
  updateLabels();
  updateCompass();
  renderer.clear(true, true, true);
  if (occlusionOn && !realMode) {
    camera.layers.set(1);
    renderer.render(scene, camera);
    camera.layers.set(0);
  } else {
    camera.layers.set(0);
  }
  renderer.render(scene, camera);
  if (overlapFront.visible) {
    renderer.clearDepth();
    renderer.render(overlapScene, camera);
  }
  labelRenderer.render(scene, camera);
  requestAnimationFrame(frame);
}
refreshStateButtons();
refreshMasterConsole();
refreshCharMenu();
applyExploreMode();
resize();
document.addEventListener('pointerdown', (event) => {
  if (event.target.closest('#sealClock')) return;
  closeHudMenus();
}, true);
if (window.matchMedia('(max-width: 800px)').matches) {
  document.body.classList.add('panel-collapsed');
  const toggle = document.getElementById('panelToggle');
  toggle.textContent = '显示面板';
  toggle.setAttribute('aria-expanded', 'false');
}
requestAnimationFrame(frame);

if (import.meta.env.DEV) {
  window.__viewer = {
    get reality() { return reality; },
    get anchor() { return anchor; },
    visibleFloors,
    applyFloorVisibility,
    buildings,
    specialDoor,
    alignDoor,
    isFloor2Explore,
    setArrowEast,
    setDoorOpen,
    makeAnchor,
    doorPlacement,
    setMarker,
    get markMode() { return markMode; },
    get clipCount() { return renderer.clippingPlanes.length; },
    get camera() { return camera.position.toArray(); },
    get target() { return controls.target.toArray(); },
    lookAt(px, py, pz, tx, ty, tz) {
      if (walker) exitWalker();
      camera.position.set(px, py, pz);
      controls.target.set(tx, ty, tz);
      controls.update();
    },
  };
}
