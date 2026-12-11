export const SIGNAL_START = 8 * 3600 + 1;
export const SIGNAL_PERIOD = 48 * 3600;
export const DOOR_HOLD = 10 * 60;

export const DOLLS = [
  { id: 'andre', name: 'André', room: '2-1', hair: 0x2a1c14, coat: 0x3d4f3a, shirt: 0xd8d2c4, pants: 0x1c1c1c, hairLong: false },
  { id: 'bolchi', name: 'Bolchi', room: '2-4', hair: 0xb5b5b5, coat: 0x4a3428, shirt: 0x4a3428, pants: 0x2c3a55, hairLong: false },
  { id: 'cecilia', name: 'Cecilia', room: '2-2', hair: 0xf4f4f4, coat: 0xf7f7f7, shirt: 0xf7f7f7, pants: 0xe4e4e4, hairLong: true },
  { id: 'deepak', name: 'Deepak', room: '2-5', hair: 0x1a1a1a, coat: 0xf4f4f4, shirt: 0xf4f4f4, pants: 0x161616, hairLong: false },
  { id: 'echo', name: 'Echo', room: '2-6', hair: 0x111111, coat: 0x1a1a1a, shirt: 0x1a1a1a, pants: 0x243044, hairLong: true },
  { id: 'fina', name: 'Fina', room: '2-7', hair: 0x6b4423, coat: 0x141414, shirt: 0xf4f4f4, pants: 0x141414, hairLong: false },
];

/**
 * Outdoor exploration cast — grey uniform + police cap.
 * Can open the three-storey building's east/west side gates.
 * Only available in 外部探索 / 小屋 mode.
 */
export const OUTDOOR_DOLLS = [
  {
    id: 'jailer',
    name: '新狱卒',
    room: '楼外',
    towerFloor: null,
    hair: 0x1a1a1a,
    coat: 0x5c6068,
    shirt: 0x8a9098,
    pants: 0x4a4e56,
    hairLong: false,
    female: false,
    striped: false,
    hat: 'police',
    bodyJin: 140,
    bodyKg: 70,
    cast: 'jailer',
    outdoor: true,
  },
];

/** East / west gates of the three-storey building — jailer only. */
export function canToggleSideGate(dollId) {
  return dollId === 'jailer';
}

// Tower cast: 1号–9号. Weight starts at 130 斤 (=65 kg) and rises 5 斤 each.
// 1–4 female, 5–9 male; all short hair, striped black/white uniforms.
export const TOWER_DOLLS = Array.from({ length: 9 }, (_, i) => {
  const n = i + 1;
  const jin = 130 + i * 5;
  return {
    id: `tower${n}`,
    name: `${n}号`,
    room: `塔${n}`,
    towerFloor: n,
    hair: 0x1a1a1a,
    coat: 0xf5f5f5,
    shirt: 0x111111,
    pants: 0xf5f5f5,
    hairLong: false,
    female: n <= 4,
    striped: true,
    bodyJin: jin,
    bodyKg: jin * 0.5,
    cast: 'tower',
  };
});

// Default open at spawn; players may freely open/close (not forced every tick).
// 2-5: normally open for everyone outside floor-2 explore; explore mode closes it
// and only André / Deepak may open.
export const DEFAULT_OPEN = new Set(['1-1', '1-4', '1-7', '2-5']);
const ALWAYS_LOCKED = new Set(['2-3', '3-1', '3-3', '3-4', '3-5', '3-6', '3-7']);
const DOLL_DOOR = {
  '2-1': 'andre',
  '2-2': 'cecilia',
  '2-4': 'bolchi',
  '2-5': 'deepak',
  '2-6': 'echo',
  '2-7': 'fina',
};

export function dollDoorOwner(id) {
  return DOLL_DOOR[id] || null;
}

export function dollRooms() {
  return new Set(Object.keys(DOLL_DOOR));
}

/** @param {{ exploreFloor2?: boolean }} [ctx] */
export function canControlDollDoor(id, dollId, ctx = {}) {
  const owner = DOLL_DOOR[id];
  if (!owner) return true;
  if (id === '2-5') {
    // Floor-2 explore: only Deepak and André. Otherwise any doll.
    if (ctx.exploreFloor2) return dollId === 'deepak' || dollId === 'andre';
    return true;
  }
  if (dollId === owner) return true;
  return false;
}

export function lastSignalAt(seconds) {
  if (seconds + 1e-9 < SIGNAL_START) return null;
  const n = Math.floor((seconds - SIGNAL_START) / SIGNAL_PERIOD + 1e-9);
  return SIGNAL_START + n * SIGNAL_PERIOD;
}

// 1-3 closes at each midnight and stays shut until the next 08:00:01 signal.
export function door13Open(seconds) {
  const signal = lastSignalAt(seconds);
  if (signal == null) return false;
  const midnight = Math.floor(seconds / 86400) * 86400;
  return signal >= midnight;
}

export function dollById(id) {
  return DOLLS.find((doll) => doll.id === id)
    || TOWER_DOLLS.find((doll) => doll.id === id)
    || OUTDOOR_DOLLS.find((doll) => doll.id === id)
    || DOLLS[0];
}

export function isTowerDoll(id) {
  // Jailer shares tower-doll body/controls; still filtered out of the 1–9 menu.
  return TOWER_DOLLS.some((doll) => doll.id === id) || id === 'jailer';
}

export function isOutdoorDoll(id) {
  return OUTDOOR_DOLLS.some((doll) => doll.id === id)
    || dollById(id)?.outdoor === true;
}

export function dollsForCast(towerMode, outdoorMode = false) {
  if (outdoorMode) return OUTDOOR_DOLLS;
  return towerMode ? TOWER_DOLLS : DOLLS;
}

// Tick: what open state the door should be forced to. null means leave it.
export function forcedOpen(id, ctx) {
  if (ALWAYS_LOCKED.has(id)) return false;
  if (id === '1-3') return door13Open(ctx.seconds);
  if (id === '1-5' && !ctx.metalOn15) return false;
  // 1-6 auto-closes 10 minutes after the current doll opened it.
  if (id === '1-6' && ctx.open16At != null && ctx.seconds - ctx.open16At >= DOOR_HOLD) return false;
  if (id === '3-2' && (ctx.locked32 || (ctx.open32At != null && ctx.seconds - ctx.open32At >= DOOR_HOLD))) {
    return false;
  }
  if (DOLL_DOOR[id] && ctx.open && !canControlDollDoor(id, ctx.doll, ctx)) return false;
  return null;
}

function dollDoorDenied(id, dollId, ctx = {}) {
  const owner = DOLL_DOOR[id];
  if (!owner || canControlDollDoor(id, dollId, ctx)) return null;
  if (id === '2-5' && ctx.exploreFloor2) {
    return { ok: false, message: '二层探索模式：2-5 只认 Deepak 与 André' };
  }
  const doll = DOLLS.find((item) => item.id === owner);
  return { ok: false, message: `${id} 只认 ${doll.name}，其他人打不开` };
}

// Player tries to open or close. Returns whether the click is allowed.
export function canToggleDoor(id, open, ctx) {
  // 2-5 is in DEFAULT_OPEN for non-explore spawn; explore still needs André/Deepak checks.
  if (DEFAULT_OPEN.has(id) && !(id === '2-5' && ctx.exploreFloor2)) return { ok: true };
  if (ALWAYS_LOCKED.has(id)) return { ok: false, message: `${id} 锁着` };
  if (id === '1-3') return { ok: false, message: door13Open(ctx.seconds) ? '1-3 要等零点后才会自动关闭' : '1-3 等陨石下次 08:00:01 的信号才会打开' };
  if (id === '1-5' && open && !ctx.metalOn15) return { ok: false, message: '1-5 悬浮台上没有金属物品，防盗锁已锁上' };
  if (id === '1-6') {
    // Inside can never open. Closing from inside is allowed while it is open.
    if (open && ctx.side === 'in') {
      return { ok: false, message: '1-6 从内侧无法打开' };
    }
    if (open) {
      if (ctx.dollUsed16) {
        return { ok: false, message: '这个人偶已经开过 1-6，关闭后已永久锁定' };
      }
      if (ctx.open) return { ok: true, message: '1-6 已经开着' };
      return {
        ok: true,
        message: '1-6 已从外侧打开。十分钟后自动关闭，或可手动关闭；关闭后该人偶永久无法再开',
        use16: true,
      };
    }
    // Closing: allowed from either side while open; locks this doll forever.
    if (!ctx.open) return { ok: false, message: '1-6 已经关着' };
    return { ok: true, message: '1-6 已关闭，当前人偶永久锁定', lock16: true };
  }
  if (id === '3-2') {
    if (open) {
      if (ctx.locked32 || (ctx.keyGone && !ctx.open)) {
        return { ok: false, message: '3-2 已锁死，钥匙用过后不会再开' };
      }
      // Door click alone never unlocks. Must explicitly use the key while nearby.
      if (!ctx.viaKeyUse) {
        return { ok: false, message: '请靠近 3-2，在背包里点「使用钥匙」开锁（内外都需要）' };
      }
      if (ctx.keyGone || !ctx.holdingKey) {
        return { ok: false, message: '3-2 需要钥匙，而且钥匙只能用一次' };
      }
      if (!ctx.near32) {
        return { ok: false, message: '要走到 3-2 房门附近，才能使用钥匙' };
      }
      return {
        ok: true,
        message: '钥匙打开了 3-2（内外通用）。钥匙已销毁。十分钟后自动关闭并锁死',
        consumeKey: true,
      };
    }
    if (!ctx.open) return { ok: false, message: '3-2 已经关着' };
    return { ok: true, message: '3-2 已关闭' };
  }
  const denied = dollDoorDenied(id, ctx.doll, ctx);
  if (denied) return denied;
  return { ok: true, message: '' };
}

export function canToggleHatch(id, ctx) {
  const denied = dollDoorDenied(id, ctx.doll, ctx);
  if (denied) {
    return {
      ok: false,
      message: denied.message.replace('打不开', '不能开关小窗').replace('也可操作', '也可开关小窗'),
    };
  }
  return { ok: true };
}

export function segmentHitsSphere(ax, ay, az, bx, by, bz, cx, cy, cz, radius) {
  const abx = bx - ax;
  const aby = by - ay;
  const abz = bz - az;
  const acx = cx - ax;
  const acy = cy - ay;
  const acz = cz - az;
  const ab2 = abx * abx + aby * aby + abz * abz || 1;
  let t = (acx * abx + acy * aby + acz * abz) / ab2;
  t = Math.max(0, Math.min(1, t));
  const dx = ax + abx * t - cx;
  const dy = ay + aby * t - cy;
  const dz = az + abz * t - cz;
  return dx * dx + dy * dy + dz * dz <= radius * radius;
}
