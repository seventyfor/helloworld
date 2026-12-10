import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FEED_WIN, INNER_RING_R, NORTH, OUTER_RING_R, SOUTH, TOWER_BASE_Y, TOWER_CENTER_X, TOWER_CENTER_Z,
  TOWER_FLOOR_H, TOWER_RADIUS, TOWER_TOP_Y, clampOutsideTowerShell, doorHalfAngle, dropTowardTower,
  landingBrandPoint, landingBrandRadius, landingCenterPoint, landingHalfAngle, approachYaw,
  hatchCorridorPoint, isOnRoofDeck, nearTowerRoofHatch, outerDoorInsidePoint, pointInLandingBrand,
  pointInsideTowerShell, pointInTower, roofTerracePoint,
  setTowerDoorOpen, shoveFromTowerDoors, slideTower, stairYawAt, stairYawAtPoint, stepAlongStair, stepOnLanding,
  toCylinderTheta, towerFloorNoAt, towerStairState, towerSupportY, yawFromStep,
} from './tower.js';

test('tower rings block crossing unless the matching door is open', () => {
  const y = TOWER_BASE_Y;
  const doors = [{
    ring: 'inner',
    floor: 1,
    doorCenter: Math.PI / 2,
    halfAngle: 0.2,
    open: false,
  }];
  // Walk outward across the inner ring near +Z (north door), door closed.
  const inside = TOWER_CENTER_Z + INNER_RING_R - 0.4;
  const blocked = slideTower(
    TOWER_CENTER_X, inside,
    0, 0.8,
    doors, 0.18, y,
  );
  assert.ok(Math.hypot(blocked.x - TOWER_CENTER_X, blocked.z - TOWER_CENTER_Z) < INNER_RING_R + 0.05);

  doors[0].open = true;
  const openMove = slideTower(
    TOWER_CENTER_X, inside,
    0, 0.8,
    doors, 0.18, y,
  );
  assert.ok(openMove.z > inside + 0.3);
});

test('closed replay doors passively shove the doll off the ring', () => {
  const y = TOWER_BASE_Y;
  const doors = [{
    ring: 'inner',
    floor: 1,
    doorCenter: Math.PI / 2,
    halfAngle: 0.2,
    open: false,
  }];
  // Stand on the closed north door leaf.
  const onLeafZ = TOWER_CENTER_Z + INNER_RING_R;
  const shoved = shoveFromTowerDoors(TOWER_CENTER_X, onLeafZ, y, doors, 0.18);
  assert.equal(shoved.moved, true);
  assert.ok(Math.abs(Math.hypot(shoved.x - TOWER_CENTER_X, shoved.z - TOWER_CENTER_Z) - INNER_RING_R) > 0.15);

  doors[0].open = true;
  const free = shoveFromTowerDoors(TOWER_CENTER_X, onLeafZ, y, doors, 0.18);
  assert.equal(free.moved, false);
});

test('outer shell clamps the walker inside the tower', () => {
  const y = TOWER_BASE_Y;
  const r = TOWER_RADIUS - 0.05;
  const x = TOWER_CENTER_X + r;
  const moved = slideTower(x, TOWER_CENTER_Z, 1, 0, [], 0.18, y);
  assert.ok(Math.hypot(moved.x - TOWER_CENTER_X, moved.z - TOWER_CENTER_Z) <= TOWER_RADIUS - 0.18);
});

test('outer shell is impassable from outside', () => {
  const bodyR = 0.18;
  const minR = TOWER_RADIUS + bodyR + 0.05;
  // Step from the well annulus straight into the shell → pushed back out.
  const insidePad = TOWER_CENTER_X + TOWER_RADIUS + 0.1;
  const pushed = clampOutsideTowerShell(insidePad, TOWER_CENTER_Z, bodyR);
  assert.ok(Math.hypot(pushed.x - TOWER_CENTER_X, pushed.z - TOWER_CENTER_Z) >= minR - 1e-9);
  assert.equal(pointInsideTowerShell(pushed.x, pushed.z, TOWER_BASE_Y), false);
  // Deep inside the cylinder also gets ejected.
  const deep = clampOutsideTowerShell(TOWER_CENTER_X + 0.5, TOWER_CENTER_Z, bodyR);
  assert.ok(Math.hypot(deep.x - TOWER_CENTER_X, deep.z - TOWER_CENTER_Z) >= minR - 1e-9);
  // Already outside stays put.
  const outX = TOWER_CENTER_X + TOWER_RADIUS + 1;
  const stay = clampOutsideTowerShell(outX, TOWER_CENTER_Z, bodyR);
  assert.equal(stay.x, outX);
  assert.equal(stay.z, TOWER_CENTER_Z);
});

test('support is a floor disk inside the outer ring and a landing only at the outer door', () => {
  const y0 = TOWER_BASE_Y;
  const inner = towerSupportY(TOWER_CENTER_X, TOWER_CENTER_Z, y0 + 0.2);
  assert.equal(inner, y0);

  const landHalf = landingHalfAngle();
  const landR = (OUTER_RING_R + TOWER_RADIUS) / 2;
  const landX = TOWER_CENTER_X + Math.cos(SOUTH) * landR;
  const landZ = TOWER_CENTER_Z + Math.sin(SOUTH) * landR;
  assert.equal(towerSupportY(landX, landZ, y0 + 0.2), y0);

  // Opposite side of the annulus (north) has no platform at floor height.
  const northX = TOWER_CENTER_X + Math.cos(Math.PI / 2) * landR;
  const northZ = TOWER_CENTER_Z + Math.sin(Math.PI / 2) * landR;
  const northY = towerSupportY(northX, northZ, y0 + 0.2);
  assert.notEqual(northY, y0);
});

test('cylinder theta puts north/south doors on +Z/−Z', () => {
  // CylinderGeometry: θ=0 → +Z, θ=π → −Z.
  assert.ok(Math.abs(toCylinderTheta(NORTH)) < 1e-9);
  assert.ok(Math.abs(toCylinderTheta(SOUTH) - Math.PI) < 1e-9);
});

test('inner-door feed opening is a 30 cm arc centered on the north door', () => {
  const feedHalfA = (FEED_WIN / 2) / INNER_RING_R;
  const chord = 2 * INNER_RING_R * Math.sin(feedHalfA);
  assert.ok(Math.abs(chord - FEED_WIN) < 0.002);
  assert.ok(feedHalfA * 2 < doorHalfAngle(INNER_RING_R) * 2);
});

test('stairs provide continuous ramp support between landings', () => {
  const y0 = TOWER_BASE_Y;
  const landHalf = landingHalfAngle();
  const aStart = SOUTH + landHalf + 0.4;
  const r = (OUTER_RING_R + TOWER_RADIUS) / 2;
  const x = TOWER_CENTER_X + Math.cos(aStart) * r;
  const z = TOWER_CENTER_Z + Math.sin(aStart) * r;
  const y = towerSupportY(x, z, y0 + 1);
  assert.ok(y != null);
  assert.ok(y > y0);
  assert.ok(y < y0 + TOWER_FLOOR_H);
  const span = (SOUTH - landHalf + Math.PI * 2) - (SOUTH + landHalf);
  let u = aStart - (SOUTH + landHalf);
  if (u < 0) u += Math.PI * 2;
  const expected = y0 + (u / span) * TOWER_FLOOR_H;
  assert.ok(Math.abs(y - expected) < 0.05);
});

test('descending from floor 2 picks the ramp below, not the ramp above', () => {
  const y2 = TOWER_BASE_Y + TOWER_FLOOR_H;
  const landHalf = landingHalfAngle();
  // Just west of the landing — top of the 1→2 ramp.
  const ang = SOUTH - landHalf - 0.15;
  const r = (OUTER_RING_R + TOWER_RADIUS) / 2;
  const x = TOWER_CENTER_X + Math.cos(ang) * r;
  const z = TOWER_CENTER_Z + Math.sin(ang) * r;
  const y = towerSupportY(x, z, y2 - 0.05);
  assert.ok(y != null);
  assert.ok(y < y2 + 0.2);
  assert.ok(y > TOWER_BASE_Y + 0.5);
});

test('floor-1 support never falls below the first deck', () => {
  const r = (OUTER_RING_R + TOWER_RADIUS) / 2;
  const ang = SOUTH + landingHalfAngle() + 0.5;
  const x = TOWER_CENTER_X + Math.cos(ang) * r;
  const z = TOWER_CENTER_Z + Math.sin(ang) * r;
  const y = towerSupportY(x, z, TOWER_BASE_Y - 2);
  assert.ok(y >= TOWER_BASE_Y - 1e-6);
  assert.ok(y < TOWER_BASE_Y + TOWER_FLOOR_H);
});

test('floor-1 outer door is well-floor level with only an upward stair', () => {
  const r = (OUTER_RING_R + TOWER_RADIUS) / 2;
  const landHalf = landingHalfAngle();
  // On the south landing itself: support is the well floor.
  const landX = TOWER_CENTER_X + Math.cos(SOUTH) * r;
  const landZ = TOWER_CENTER_Z + Math.sin(SOUTH) * r;
  assert.equal(towerSupportY(landX, landZ, TOWER_BASE_Y + 0.1), TOWER_BASE_Y);

  // West of the landing is the top of the 1→2 ribbon — not walkable from floor 1.
  const westAng = SOUTH - landHalf - 0.2;
  const westX = TOWER_CENTER_X + Math.cos(westAng) * r;
  const westZ = TOWER_CENTER_Z + Math.sin(westAng) * r;
  assert.equal(towerSupportY(westX, westZ, TOWER_BASE_Y + 0.1), null);

  // East of the landing starts the upward 1→2 ramp near floor level.
  const eastAng = SOUTH + landHalf + 0.2;
  const eastX = TOWER_CENTER_X + Math.cos(eastAng) * r;
  const eastZ = TOWER_CENTER_Z + Math.sin(eastAng) * r;
  const up = towerSupportY(eastX, eastZ, TOWER_BASE_Y + 0.1);
  assert.ok(up != null);
  assert.ok(up < TOWER_BASE_Y + 3);

  // Descending from the floor-1 landing stays on the deck (no stairs below).
  const down = stepAlongStair(landX, landZ, TOWER_BASE_Y, false, 0.8);
  assert.equal(down.landed, true);
  assert.ok(Math.abs(down.y - TOWER_BASE_Y) < 1e-6);
});

test('closed hatch clamps the roof ramp under the ceiling', () => {
  const y9 = TOWER_BASE_Y + 8 * TOWER_FLOOR_H;
  const landHalf = landingHalfAngle();
  const span = (SOUTH - landHalf + Math.PI * 2) - (SOUTH + landHalf);
  const t = 0.95;
  const ang = SOUTH + landHalf + span * t;
  const r = (OUTER_RING_R + TOWER_RADIUS) / 2;
  const x = TOWER_CENTER_X + Math.cos(ang) * r;
  const z = TOWER_CENTER_Z + Math.sin(ang) * r;
  const closed = towerSupportY(x, z, y9 + 9, false);
  assert.ok(closed < TOWER_TOP_Y - 0.05);
  const open = towerSupportY(x, z, y9 + 9, true);
  assert.ok(open >= TOWER_TOP_Y - 0.05);
});

test('roof terrace never drops into the stair corridor', () => {
  assert.equal(isOnRoofDeck(TOWER_TOP_Y), true);
  assert.equal(isOnRoofDeck(TOWER_TOP_Y - 1), false);
  const roof = roofTerracePoint();
  assert.equal(roof.y, TOWER_TOP_Y);
  // Anywhere on the deck at roof height stays on the roof — even over the helix.
  const r = (OUTER_RING_R + TOWER_RADIUS) / 2;
  const ang = SOUTH + 1.2;
  const x = TOWER_CENTER_X + Math.cos(ang) * r;
  const z = TOWER_CENTER_Z + Math.sin(ang) * r;
  assert.equal(towerSupportY(x, z, TOWER_TOP_Y, false), TOWER_TOP_Y);
  assert.equal(towerSupportY(x, z, TOWER_TOP_Y, true), TOWER_TOP_Y);
  // Roof slide ignores inner/outer rings.
  const crossed = slideTower(TOWER_CENTER_X, TOWER_CENTER_Z, 3, 0, [], 0.18, TOWER_TOP_Y);
  assert.ok(Math.hypot(crossed.x - TOWER_CENTER_X, crossed.z - TOWER_CENTER_Z) > INNER_RING_R);
  const under = hatchCorridorPoint();
  assert.ok(under.y < TOWER_TOP_Y - 0.05);
  assert.ok(under.y > TOWER_BASE_Y + 7 * TOWER_FLOOR_H);
});

test('towerFloorNoAt follows absolute deck elevation', () => {
  assert.equal(towerFloorNoAt(TOWER_BASE_Y + 0.1), 1);
  assert.equal(towerFloorNoAt(TOWER_BASE_Y + TOWER_FLOOR_H + 0.1), 2);
  assert.equal(towerFloorNoAt(TOWER_BASE_Y + 8 * TOWER_FLOOR_H + 0.1), 9);
});

test('opening a tower door flips its pivot flag', () => {
  const door = { open: false, openAngle: 1, pivot: { rotation: { y: 0 } } };
  setTowerDoorOpen(door, true);
  assert.equal(door.open, true);
  assert.equal(door.pivot.rotation.y, 1);
  setTowerDoorOpen(door, false);
  assert.equal(door.open, false);
  assert.equal(door.pivot.rotation.y, 0);
});

test('gravity settles onto tower support', () => {
  const y = dropTowardTower(TOWER_CENTER_X, TOWER_CENTER_Z, TOWER_BASE_Y + 2, 0.5);
  assert.equal(y, TOWER_BASE_Y);
});

test('pointInTower covers the cylinder and rejects the outside', () => {
  assert.equal(pointInTower(TOWER_CENTER_X, TOWER_CENTER_Z, TOWER_BASE_Y + 1), true);
  assert.equal(pointInTower(TOWER_CENTER_X + TOWER_RADIUS - 0.1, TOWER_CENTER_Z, 0), true);
  assert.equal(pointInTower(TOWER_CENTER_X + TOWER_RADIUS + 1, TOWER_CENTER_Z, 0), false);
});

test('stair facing stays tangent to the outer wall and reverses downhill', () => {
  const ang = Math.PI / 4;
  const up = stairYawAt(ang, true);
  const down = stairYawAt(ang, false);
  // lookLocal forward at yaw: (-sin yaw, cos yaw)
  const fx = (yaw) => -Math.sin(yaw);
  const fz = (yaw) => Math.cos(yaw);
  const ccx = -Math.sin(ang);
  const ccz = Math.cos(ang);
  assert.ok(Math.abs(fx(up) * ccx + fz(up) * ccz - 1) < 1e-9);
  assert.ok(Math.abs(fx(down) * -ccx + fz(down) * -ccz - 1) < 1e-9);
  // Down is the reverse of up (about 180°).
  assert.ok(Math.abs(fx(up) * fx(down) + fz(up) * fz(down) + 1) < 1e-9);
  let turn = Math.abs(down - up);
  if (turn > Math.PI) turn = Math.PI * 2 - turn;
  assert.ok(Math.abs(turn - Math.PI) < 1e-9);
  // yawFromStep follows the chord of travel.
  assert.ok(Math.abs(yawFromStep(ccx, ccz) - up) < 1e-9);
  assert.ok(Math.abs(yawFromStep(-ccx, -ccz) - down) < 1e-9);

  // A downhill step returns the reversed facing yaw.
  const r = (OUTER_RING_R + TOWER_RADIUS) / 2;
  const a = SOUTH + landingHalfAngle() + 1.0;
  const x = TOWER_CENTER_X + Math.cos(a) * r;
  const z = TOWER_CENTER_Z + Math.sin(a) * r;
  const y = TOWER_BASE_Y + TOWER_FLOOR_H + 2;
  const upStep = stepAlongStair(x, z, y, true, 0.4);
  const downStep = stepAlongStair(x, z, y, false, 0.4);
  assert.ok(upStep.yaw != null && downStep.yaw != null);
  let stepTurn = Math.abs(downStep.yaw - upStep.yaw);
  if (stepTurn > Math.PI) stepTurn = Math.PI * 2 - stepTurn;
  assert.ok(stepTurn > 2.5);
});

test('landing brands sit on each outer-door platform', () => {
  const rMid = (OUTER_RING_R + TOWER_RADIUS) / 2;
  for (let f = 1; f <= 9; f += 1) {
    const p = landingBrandPoint(f);
    assert.equal(p.floor, f);
    assert.ok(Math.abs(p.x - TOWER_CENTER_X) < 1e-9);
    assert.ok(Math.abs(p.z - (TOWER_CENTER_Z - rMid)) < 1e-6);
    assert.ok(Math.abs(p.y - (TOWER_BASE_Y + (f - 1) * TOWER_FLOOR_H + 0.045)) < 1e-9);
    assert.equal(towerSupportY(p.x, p.z, p.y + 0.2), TOWER_BASE_Y + (f - 1) * TOWER_FLOOR_H);
  }
});

test('landing center is the platform mid-point with up/down yaws', () => {
  const rMid = (OUTER_RING_R + TOWER_RADIUS) / 2;
  const spot = landingCenterPoint(3);
  assert.equal(spot.floor, 3);
  assert.ok(Math.abs(spot.x - TOWER_CENTER_X) < 1e-9);
  assert.ok(Math.abs(spot.z - (TOWER_CENTER_Z - rMid)) < 1e-6);
  assert.equal(spot.y, TOWER_BASE_Y + 2 * TOWER_FLOOR_H);
  assert.ok(Math.abs(spot.yawUp - stairYawAt(SOUTH, true)) < 1e-9);
  assert.ok(Math.abs(spot.yawDown - stairYawAt(SOUTH, false)) < 1e-9);
  let turn = Math.abs(spot.yawDown - spot.yawUp);
  if (turn > Math.PI) turn = Math.PI * 2 - turn;
  assert.ok(Math.abs(turn - Math.PI) < 1e-9);
});

test('stepAlongStair from a landing leaves toward the matching stair end', () => {
  const spot = landingCenterPoint(2);
  const up = stepAlongStair(spot.x, spot.z, spot.y, true, 0.5);
  const down = stepAlongStair(spot.x, spot.z, spot.y, false, 0.5);
  assert.equal(up.landed, false);
  assert.equal(down.landed, false);
  assert.ok(up.y > spot.y);
  assert.ok(down.y < spot.y);
});

test('landing brand circle covers the platform mid-point only', () => {
  const mid = landingCenterPoint(2);
  assert.equal(pointInLandingBrand(mid.x, mid.z, 2), true);
  const r = landingBrandRadius();
  assert.equal(pointInLandingBrand(mid.x + r + 0.2, mid.z, 2), false);
  const inside = outerDoorInsidePoint(2);
  assert.ok(inside.z > TOWER_CENTER_Z - OUTER_RING_R);
  assert.ok(Math.hypot(inside.x - TOWER_CENTER_X, inside.z - TOWER_CENTER_Z) < OUTER_RING_R);
});

test('stair arrival lands on the platform edge, not the center', () => {
  const spot = landingCenterPoint(2);
  // Near the end of the 1→2 ramp (about to enter floor-2 landing while ascending).
  const { aStart, span } = (() => {
    const landHalf = landingHalfAngle();
    const a0 = SOUTH + landHalf;
    return { aStart: a0, span: (SOUTH - landHalf + Math.PI * 2) - a0 };
  })();
  const rMid = (OUTER_RING_R + TOWER_RADIUS) / 2;
  const ang = aStart + span * 0.98;
  const x = TOWER_CENTER_X + Math.cos(ang) * rMid;
  const z = TOWER_CENTER_Z + Math.sin(ang) * rMid;
  const y = TOWER_BASE_Y + TOWER_FLOOR_H * 0.98;
  const step = stepAlongStair(x, z, y, true, 0.8);
  assert.equal(step.landed, true);
  const distMid = Math.hypot(step.x - spot.x, step.z - spot.z);
  assert.ok(distMid > landingBrandRadius(), 'should not flash onto brand center');
});

test('leaving a landing onto the up stair clears the landing sector', () => {
  const spot = landingCenterPoint(1);
  let x = spot.x;
  let z = spot.z;
  let y = spot.y;
  let leftLanding = false;
  for (let i = 0; i < 50; i += 1) {
    const pad = stepOnLanding(x, z, y, true, true, 0.2);
    if (pad.leaveUp) {
      const leave = stepAlongStair(x, z, y, true, 0.2, false);
      x = leave.x;
      z = leave.z;
      y = leave.y;
      const st = towerStairState(x, z, y, false);
      assert.equal(st.onLanding, false);
      assert.equal(st.onStairs, true);
      assert.ok(y > spot.y);
      leftLanding = true;
      break;
    }
    x = pad.x;
    z = pad.z;
    y = pad.y;
  }
  assert.equal(leftLanding, true);
});

test('stepOnLanding walks forward/back and reports stair edges', () => {
  const spot = landingCenterPoint(2);
  // Facing up + forward eventually hits the uphill stair edge.
  let p = { x: spot.x, z: spot.z, y: spot.y };
  let hit = null;
  for (let i = 0; i < 40; i += 1) {
    hit = stepOnLanding(p.x, p.z, p.y, true, true, 0.2);
    p = hit;
    if (hit.leaveUp) break;
  }
  assert.ok(hit.leaveUp);
  assert.equal(hit.leaveDown, false);
  // Facing up + backward hits the downhill edge but stays on the pad.
  p = { x: spot.x, z: spot.z, y: spot.y };
  hit = null;
  for (let i = 0; i < 40; i += 1) {
    hit = stepOnLanding(p.x, p.z, p.y, true, false, 0.2);
    p = hit;
    if (hit.leaveDown) break;
  }
  assert.ok(hit.leaveDown);
  assert.equal(hit.leaveUp, false);
  // Another backward step stays clamped at the edge.
  const clamped = stepOnLanding(hit.x, hit.z, hit.y, true, false, 0.5);
  assert.ok(clamped.leaveDown);
  assert.ok(Math.hypot(clamped.x - hit.x, clamped.z - hit.z) < 1e-6);
});

test('nearTowerRoofHatch detects the floor-9 tip and roof stand', () => {
  const tip = hatchCorridorPoint();
  assert.equal(nearTowerRoofHatch(tip.x, tip.z, tip.y, false), true);
  const mid = landingCenterPoint(5);
  assert.equal(nearTowerRoofHatch(mid.x, mid.z, mid.y, false), false);
  const roof = roofTerracePoint();
  assert.equal(nearTowerRoofHatch(roof.x, roof.z, roof.y, true), true);
});

test('stair facing rotates with plan angle around the outer ring', () => {
  const r = (OUTER_RING_R + TOWER_RADIUS) / 2;
  const yaws = [0, Math.PI / 2, Math.PI, -Math.PI / 2].map((ang) => {
    const x = TOWER_CENTER_X + Math.cos(ang) * r;
    const z = TOWER_CENTER_Z + Math.sin(ang) * r;
    return stairYawAtPoint(x, z, true);
  });
  // Consecutive samples differ — facing is not a fixed world yaw.
  for (let i = 1; i < yaws.length; i += 1) {
    let d = Math.abs(yaws[i] - yaws[i - 1]);
    if (d > Math.PI) d = Math.PI * 2 - d;
    assert.ok(d > 1);
  }
  // approachYaw fine-tunes toward the next tangent without jumping the long way.
  const turned = approachYaw(yaws[0], yaws[1], 0.2);
  let step = yaws[1] - yaws[0];
  while (step > Math.PI) step -= Math.PI * 2;
  while (step < -Math.PI) step += Math.PI * 2;
  assert.ok(Math.abs(turned - (yaws[0] + Math.sign(step) * 0.2)) < 1e-9);
});
