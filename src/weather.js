import * as THREE from 'three';
import { DAY_SECONDS, moonPhase01, worldDateTime } from './seal.js';

/** Weather kinds (day & night share the same kinds; lighting differs). */
export const WEATHER_KINDS = ['sunny', 'cloudy', 'rainy', 'thunder', 'snow'];

export const WEATHER_LABEL = {
  sunny: '晴天',
  cloudy: '阴天',
  rainy: '雨天',
  thunder: '雷雨',
  snow: '雪天',
};

const DAWN = 6 * 3600;
const DUSK = 18 * 3600;
const SLOT_SEC = 3 * 3600; // weather rolls every 3 hours

function hash32(n) {
  let x = (n | 0) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x7feb352d);
  x = Math.imul(x ^ (x >>> 15), 0x846ca68b);
  x ^= x >>> 16;
  return x >>> 0;
}

function slotRng(slot) {
  let s = hash32(slot * 2654435761 + 0x9e3779b9);
  return () => {
    s = hash32(s + 0x6a09e667);
    return (s >>> 0) / 4294967296;
  };
}

/** Deterministic weather for a world-time slot. */
export function weatherKindAt(totalSeconds) {
  const slot = Math.floor(Math.max(0, totalSeconds) / SLOT_SEC);
  const rng = slotRng(slot);
  const i = Math.min(WEATHER_KINDS.length - 1, Math.floor(rng() * WEATHER_KINDS.length));
  return WEATHER_KINDS[i];
}

/** Sun altitude 0 at 06:00/18:00, 1 at noon; negative at night. */
export function solarAltitude(daySeconds) {
  const t = daySeconds;
  if (t < DAWN || t > DUSK) {
    // Night: sink below horizon.
    if (t < DAWN) return -0.15 - 0.35 * ((DAWN - t) / DAWN);
    return -0.15 - 0.35 * ((t - DUSK) / (DAY_SECONDS - DUSK));
  }
  const u = (t - DAWN) / (DUSK - DAWN);
  return Math.sin(u * Math.PI);
}

/** Sun azimuth radians: -π/2 east at dawn → +π/2 west at dusk. */
export function solarAzimuth(daySeconds) {
  const t = Math.max(DAWN, Math.min(DUSK, daySeconds));
  const u = (t - DAWN) / (DUSK - DAWN);
  return -Math.PI / 2 + u * Math.PI;
}

export function isDaytime(daySeconds) {
  return daySeconds >= DAWN && daySeconds <= DUSK;
}

/**
 * Build sky / celestial / precip group. Call update(dt, worldSeconds) each frame.
 * Uses existing hemi + sun lights from the host scene.
 */
export function createWeatherSystem({
  scene,
  hemiLight,
  sunLight,
  center = { x: 30, y: 0, z: 7.5 },
} = {}) {
  const root = new THREE.Group();
  root.name = 'weather-sky';
  scene.add(root);

  // Soft sky dome (inside-facing).
  const skyGeo = new THREE.SphereGeometry(380, 32, 16);
  const skyMat = new THREE.MeshBasicMaterial({
    color: 0x87b5e0,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  const sky = new THREE.Mesh(skyGeo, skyMat);
  sky.position.set(center.x, center.y, center.z);
  sky.renderOrder = -10;
  root.add(sky);

  // Sun disc.
  const sunMesh = new THREE.Mesh(
    new THREE.SphereGeometry(6.5, 24, 16),
    new THREE.MeshBasicMaterial({ color: 0xfff2c2, fog: false }),
  );
  sunMesh.renderOrder = -9;
  root.add(sunMesh);

  // Moon disc + dark cap for phase.
  const moonGroup = new THREE.Group();
  const moonLit = new THREE.Mesh(
    new THREE.SphereGeometry(5.2, 24, 16),
    new THREE.MeshBasicMaterial({ color: 0xe8eef8, fog: false }),
  );
  const moonDark = new THREE.Mesh(
    new THREE.SphereGeometry(5.35, 24, 16, 0, Math.PI),
    new THREE.MeshBasicMaterial({ color: 0x1a1e28, fog: false }),
  );
  moonDark.rotation.y = Math.PI / 2;
  moonGroup.add(moonLit, moonDark);
  moonGroup.renderOrder = -9;
  root.add(moonGroup);

  // Stars.
  const starN = 900;
  const starPos = new Float32Array(starN * 3);
  const starRng = slotRng(42);
  for (let i = 0; i < starN; i += 1) {
    const u = starRng();
    const v = starRng();
    const theta = u * Math.PI * 2;
    const phi = Math.acos(2 * v - 1);
    const r = 340;
    starPos[i * 3] = center.x + r * Math.sin(phi) * Math.cos(theta);
    starPos[i * 3 + 1] = center.y + Math.abs(r * Math.cos(phi));
    starPos[i * 3 + 2] = center.z + r * Math.sin(phi) * Math.sin(theta);
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const stars = new THREE.Points(
    starGeo,
    new THREE.PointsMaterial({
      color: 0xffffff,
      size: 1.1,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      fog: false,
    }),
  );
  root.add(stars);

  // Cloud billboards (white + dark).
  const clouds = new THREE.Group();
  root.add(clouds);
  const cloudMats = {
    white: new THREE.MeshLambertMaterial({
      color: 0xf4f7fb,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    }),
    dark: new THREE.MeshLambertMaterial({
      color: 0x4a5564,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    }),
  };
  const cloudPool = [];
  for (let i = 0; i < 18; i += 1) {
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(8 + (i % 5) * 2.2, 10, 8),
      cloudMats.white,
    );
    mesh.scale.set(1.6 + (i % 3) * 0.35, 0.45 + (i % 4) * 0.08, 1.1);
    clouds.add(mesh);
    cloudPool.push({
      mesh,
      baseY: 42 + (i % 6) * 4,
      radius: 70 + (i % 7) * 12,
      speed: 0.04 + (i % 5) * 0.012,
      phase: i * 0.7,
    });
  }

  // Precipitation.
  const precipN = 1400;
  const precipPos = new Float32Array(precipN * 3);
  const precipVel = new Float32Array(precipN);
  for (let i = 0; i < precipN; i += 1) {
    precipPos[i * 3] = center.x + (Math.random() - 0.5) * 120;
    precipPos[i * 3 + 1] = 5 + Math.random() * 55;
    precipPos[i * 3 + 2] = center.z + (Math.random() - 0.5) * 100;
    precipVel[i] = 18 + Math.random() * 22;
  }
  const precipGeo = new THREE.BufferGeometry();
  precipGeo.setAttribute('position', new THREE.BufferAttribute(precipPos, 3));
  const precip = new THREE.Points(
    precipGeo,
    new THREE.PointsMaterial({
      color: 0xa8c8ff,
      size: 0.35,
      transparent: true,
      opacity: 0.75,
      depthWrite: false,
    }),
  );
  precip.visible = false;
  root.add(precip);

  let flashT = 0;
  let lastKind = null;
  let lastLabel = '';

  const state = {
    kind: 'sunny',
    label: WEATHER_LABEL.sunny,
    day: true,
    moonPhase: 0,
  };

  function placeCelestial(mesh, altitude, azimuth, distance) {
    const elev = Math.max(-0.35, altitude) * (Math.PI / 2);
    const x = center.x + Math.cos(elev) * Math.sin(azimuth) * distance;
    const y = center.y + Math.sin(elev) * distance;
    const z = center.z + Math.cos(elev) * Math.cos(azimuth) * distance;
    mesh.position.set(x, y, z);
  }

  function applyPalette(kind, day, altitude, suppressOutdoorLight = false) {
    const night = !day;
    let sky = 0x87b5e0;
    let hemiSky = 0xdde7f0;
    let hemiGround = 0x2a3542;
    let hemiInt = 1.15;
    let sunInt = 1.35;
    let sunCol = 0xfff5e0;
    let fogCol = 0xb7c9dc;
    let fogNear = 80;
    let fogFar = 420;
    let bg = sky;

    if (night) {
      sky = 0x0b1220;
      hemiSky = 0x1a2740;
      hemiGround = 0x080c14;
      hemiInt = 0.28;
      sunInt = 0.05;
      fogCol = 0x0b1220;
      fogNear = 60;
      fogFar = 380;
      bg = sky;
    } else if (altitude < 0.18) {
      // Sunrise / sunset wash.
      sky = 0xe39a6a;
      hemiSky = 0xffc39a;
      hemiGround = 0x3a2a28;
      hemiInt = 0.85;
      sunInt = 0.9;
      sunCol = 0xffb070;
      fogCol = 0xe8b090;
      bg = sky;
    }

    if (kind === 'cloudy') {
      sky = night ? 0x121824 : 0x8fa0b4;
      hemiInt *= 0.75;
      sunInt *= 0.35;
      fogCol = night ? 0x121824 : 0x9aabbc;
      bg = sky;
    } else if (kind === 'rainy' || kind === 'thunder') {
      sky = night ? 0x0a0e16 : 0x5c6a7a;
      hemiInt *= 0.55;
      sunInt *= 0.15;
      fogCol = night ? 0x0a0e16 : 0x6a7888;
      fogNear = 40;
      fogFar = 280;
      bg = sky;
    } else if (kind === 'snow') {
      sky = night ? 0x141a28 : 0xc5d2e0;
      hemiInt *= 0.7;
      sunInt *= 0.4;
      fogCol = night ? 0x141a28 : 0xd5e0ea;
      fogNear = 50;
      fogFar = 320;
      bg = sky;
    }

    skyMat.color.setHex(sky);
    if (hemiLight) {
      hemiLight.color.setHex(hemiSky);
      hemiLight.groundColor.setHex(hemiGround);
      hemiLight.intensity = suppressOutdoorLight ? 0 : hemiInt + flashT * 2.2;
    }
    if (sunLight) {
      sunLight.color.setHex(sunCol);
      sunLight.intensity = suppressOutdoorLight ? 0 : Math.max(0.02, sunInt + flashT * 1.5);
    }
    scene.background = new THREE.Color(bg);
    if (!scene.fog) scene.fog = new THREE.Fog(fogCol, fogNear, fogFar);
    else {
      scene.fog.color.setHex(fogCol);
      scene.fog.near = fogNear;
      scene.fog.far = fogFar;
    }
  }

  function update(dt, totalSeconds, opts = {}) {
    const parts = worldDateTime(totalSeconds);
    const kind = weatherKindAt(totalSeconds);
    const day = isDaytime(parts.daySeconds);
    const alt = solarAltitude(parts.daySeconds);
    const az = solarAzimuth(parts.daySeconds);
    const phase = moonPhase01(parts.year, parts.month, parts.day);
    // Floor-2 explore keeps ambient/sun at 0 so unlit rooms stay pitch black.
    const suppressOutdoorLight = !!opts.suppressOutdoorLight;

    state.kind = kind;
    state.label = WEATHER_LABEL[kind] || kind;
    state.day = day;
    state.moonPhase = phase;

    // Sun.
    const sunUp = alt > 0.02 && (kind === 'sunny' || kind === 'cloudy' || kind === 'snow');
    sunMesh.visible = sunUp;
    if (sunUp) {
      placeCelestial(sunMesh, alt, az, 300);
      sunMesh.material.color.setHex(alt < 0.2 ? 0xffa060 : 0xfff2c2);
      if (sunLight) {
        sunLight.position.copy(sunMesh.position);
        sunLight.target.position.set(center.x, 0, center.z);
        sunLight.target.updateMatrixWorld();
      }
    } else if (sunLight && day) {
      // Overcast daytime: keep a soft overhead key.
      sunLight.position.set(center.x + 20, 80, center.z + 10);
    }

    // Moon + stars on clear-ish nights.
    const clearNight = !day && (kind === 'sunny' || kind === 'cloudy');
    const showMoon = clearNight || (!day && kind === 'snow' && phase > 0.05);
    moonGroup.visible = showMoon;
    if (showMoon) {
      // Opposite-ish to noon sun track; rise as sun sets.
      const nightT = parts.daySeconds < DAWN
        ? (parts.daySeconds + (DAY_SECONDS - DUSK)) / ((DAY_SECONDS - DUSK) + DAWN)
        : (parts.daySeconds - DUSK) / ((DAY_SECONDS - DUSK) + DAWN);
      const moonAlt = Math.sin(Math.max(0, Math.min(1, nightT)) * Math.PI) * 0.85;
      const moonAz = Math.PI / 2 - nightT * Math.PI;
      placeCelestial(moonGroup, Math.max(0.05, moonAlt), moonAz, 290);
      // Phase: rotate dark cap (0 new → hide lit with dark facing camera approx).
      moonDark.rotation.y = Math.PI / 2 + phase * Math.PI * 2;
      moonDark.visible = phase > 0.02 && phase < 0.98;
    }
    stars.visible = clearNight || (!day && kind === 'sunny');
    if (stars.visible) {
      stars.material.opacity = kind === 'cloudy' ? 0.35 : 0.9;
    }

    // Clouds.
    const needClouds = kind !== 'sunny' || !day;
    clouds.visible = kind !== 'sunny' || day; // light day haze clouds optional
    const useDark = kind === 'rainy' || kind === 'thunder' || kind === 'cloudy';
    const cloudCover = kind === 'sunny' ? (day ? 0.25 : 0) : 1;
    clouds.visible = cloudCover > 0.05;
    const t = totalSeconds * 0.02;
    for (let i = 0; i < cloudPool.length; i += 1) {
      const c = cloudPool[i];
      const show = i < Math.ceil(cloudPool.length * cloudCover);
      c.mesh.visible = show && needClouds || (kind === 'sunny' && day && i < 4);
      if (!c.mesh.visible) continue;
      c.mesh.material = useDark ? cloudMats.dark : cloudMats.white;
      const ang = t * c.speed + c.phase;
      c.mesh.position.set(
        center.x + Math.cos(ang) * c.radius,
        c.baseY + Math.sin(ang * 0.7) * 3,
        center.z + Math.sin(ang) * c.radius * 0.55,
      );
    }

    // Precip.
    const raining = kind === 'rainy' || kind === 'thunder';
    const snowing = kind === 'snow';
    precip.visible = raining || snowing;
    if (precip.visible) {
      precip.material.color.setHex(snowing ? 0xffffff : 0x9ec0ff);
      precip.material.size = snowing ? 0.55 : 0.28;
      const arr = precip.geometry.attributes.position.array;
      const fall = snowing ? 9 : 28;
      for (let i = 0; i < precipN; i += 1) {
        arr[i * 3 + 1] -= (snowing ? precipVel[i] * 0.35 : precipVel[i]) * dt * (fall / 22);
        if (snowing) {
          arr[i * 3] += Math.sin(totalSeconds * 1.3 + i) * 0.015;
        }
        if (arr[i * 3 + 1] < -2) {
          arr[i * 3] = center.x + (Math.random() - 0.5) * 120;
          arr[i * 3 + 1] = 40 + Math.random() * 30;
          arr[i * 3 + 2] = center.z + (Math.random() - 0.5) * 100;
        }
      }
      precip.geometry.attributes.position.needsUpdate = true;
    }

    // Thunder flashes.
    if (kind === 'thunder' && !suppressOutdoorLight) {
      if (flashT <= 0 && Math.random() < dt * 0.35) flashT = 0.12 + Math.random() * 0.18;
    }
    if (flashT > 0) flashT = Math.max(0, flashT - dt);

    applyPalette(kind, day, Math.max(0, alt), suppressOutdoorLight);

    if (kind !== lastKind) {
      lastKind = kind;
      lastLabel = `${state.label}${day ? '·昼' : '·夜'}`;
    }
    return state;
  }

  function getLabel() {
    return `${state.label}${state.day ? '·昼' : '·夜'}`;
  }

  return {
    root,
    update,
    getState: () => ({ ...state }),
    getLabel,
    dispose() {
      scene.remove(root);
      if (scene.fog) scene.fog = null;
    },
  };
}
