import * as THREE from 'three';
import {
  DEBRIS_SIM_ITEMS,
  DebrisSimItem,
  SAT_COLLAPSE_SEC,
  SIM_TOTAL_DURATION_SEC,
  evaluateDebrisSnapshot,
  getDebrisPositionAt,
  getSimImpactVelocityDir,
  getSimSatellitePos,
} from '../lib/debrisSimulation';
import {
  createBrushedMetalTextures,
  createGoldMliTextures,
  createSolarPanelTextures,
  createSpaceRockTextures,
} from './proceduralTextures';

function rockNoise3(x: number, y: number, z: number, seed: number): number {
  const s = seed * 1.37;
  const n1 = Math.sin(x * 3.1 + s) * Math.cos(y * 2.9 - s * 0.7) * Math.sin(z * 3.3 + s * 0.4);
  const n2 = Math.sin(x * 6.4 - z * 5.2 + s * 2.1) * Math.cos(y * 5.8 + x * 4.1 - s);
  const n3 = Math.cos(y * 10.7 + z * 9.3 - s * 1.3) * Math.sin(x * 11.2 + y * 8.4 + s * 0.9);
  return n1 * 0.55 + n2 * 0.3 + n3 * 0.15;
}

/**
 * Builds a unique, jagged, cratered, asymmetric 3D space rock / meteoroid
 * with realistic dark matte stone PBR textures.
 */
function createSpaceRockModel(
  seed: number,
  sharedTextures: ReturnType<typeof createSpaceRockTextures>,
  isImpactor: boolean
): { group: THREE.Group; dispose: () => void } {
  const group = new THREE.Group();
  const baseRadius = isImpactor ? 0.044 : 0.032 + seededUnit(seed * 2.3) * 0.011;

  // High-detail displaced icosahedron for organic craggy rock silhouette (no identical spheres/boxes)
  const geo = new THREE.IcosahedronGeometry(baseRadius, 4);
  const posAttr = geo.attributes.position as THREE.BufferAttribute;
  const uvAttr = geo.attributes.uv as THREE.BufferAttribute;

  // Asymmetric triaxial stretching unique per rock
  const sx = 0.78 + seededUnit(seed * 3.7 + 0.5) * 0.62;
  const sy = 0.64 + seededUnit(seed * 5.3 + 1.2) * 0.54;
  const sz = 0.72 + seededUnit(seed * 7.9 + 2.4) * 0.64;

  // Pre-generate 7–11 sculpted impact crater centers on the unit sphere
  const craterCount = 7 + Math.floor(seededUnit(seed * 11.1) * 5);
  const craters: Array<{ x: number; y: number; z: number; cosRad: number; angRad: number; depth: number }> = [];
  for (let c = 0; c < craterCount; c++) {
    const theta = seededUnit(seed * 13.3 + c * 7.1) * Math.PI * 2;
    const phi = Math.acos(2 * seededUnit(seed * 17.9 + c * 11.3) - 1);
    const angRad = 0.24 + seededUnit(seed * 19.7 + c * 3.9) * 0.34;
    craters.push({
      x: Math.sin(phi) * Math.cos(theta),
      y: Math.cos(phi),
      z: Math.sin(phi) * Math.sin(theta),
      angRad,
      cosRad: Math.cos(angRad),
      depth: 0.14 + seededUnit(seed * 23.1 + c * 5.7) * 0.16,
    });
  }

  // Dominant fracture plane flattening direction for angular meteoroid facets
  const fx = seededUnit(seed * 29.3) * 2 - 1;
  const fy = seededUnit(seed * 31.7) * 2 - 1;
  const fz = seededUnit(seed * 37.1) * 2 - 1;
  const fLen = Math.hypot(fx, fy, fz) || 1;
  const fnx = fx / fLen;
  const fny = fy / fLen;
  const fnz = fz / fLen;

  const v = new THREE.Vector3();
  for (let i = 0; i < posAttr.count; i++) {
    v.fromBufferAttribute(posAttr, i);
    const len = v.length() || 1;
    const ux = v.x / len;
    const uy = v.y / len;
    const uz = v.z / len;

    // Multi-octave rocky ridge displacement
    const ridge = rockNoise3(ux, uy, uz, seed * 4.7);
    const fine = Math.abs(rockNoise3(ux * 2.1, uy * 2.1, uz * 2.1, seed * 9.3 + 5.1));
    let disp = 1.0 + ridge * 0.24 - fine * 0.08;

    // Subtle angular shear/cleavage face
    const planeDot = ux * fnx + uy * fny + uz * fnz;
    if (planeDot > 0.56) {
      disp -= (planeDot - 0.56) * 0.34;
    }

    // Carve concave crater bowls with subtle raised ejecta rims
    for (let ci = 0; ci < craters.length; ci++) {
      const cr = craters[ci];
      const dDot = ux * cr.x + uy * cr.y + uz * cr.z;
      const ang = Math.acos(Math.max(-1, Math.min(1, dDot)));
      if (ang < cr.angRad * 1.28) {
        const k = ang / cr.angRad;
        if (k < 0.82) {
          const bowl = 1.0 - (k / 0.82) * (k / 0.82);
          disp -= bowl * cr.depth;
        } else {
          const rim = Math.sin(((k - 0.82) / 0.46) * Math.PI);
          disp += rim * cr.depth * 0.28;
        }
      }
    }

    posAttr.setXYZ(i, ux * baseRadius * sx * disp, uy * baseRadius * sy * disp, uz * baseRadius * sz * disp);

    // Clean triplanar-ish wrap UV scaling so crater texture stays crisp
    const u = 0.5 + Math.atan2(uz, ux) / (Math.PI * 2);
    const vv = 0.5 - Math.asin(Math.max(-1, Math.min(1, uy))) / Math.PI;
    uvAttr.setXY(i, u * 1.6, vv * 1.6);
  }

  posAttr.needsUpdate = true;
  uvAttr.needsUpdate = true;
  geo.computeVertexNormals();
  geo.computeBoundingSphere();

  // Natural charcoal / slate gray-brown mineral tint variation per asteroid
  const tintPalette = [
    0xb2aba3, // dusty chondrite gray-brown
    0x8f8c89, // dark carbonaceous charcoal
    0xa1968b, // iron-silicate slate brown
    0x878e96, // cool basaltic slate
    0xaba093, // warm regolith stone
    0x948d88, // weathered graphite rock
    0x9c9891, // stony meteoroid
  ];
  const rockTint = tintPalette[(seed - 1) % tintPalette.length];

  const mat = new THREE.MeshStandardMaterial({
    color: rockTint,
    map: sharedTextures.map,
    normalMap: sharedTextures.normalMap,
    normalScale: new THREE.Vector2(1.35, 1.35),
    roughnessMap: sharedTextures.roughnessMap,
    roughness: 0.96,
    metalness: 0.08 + seededUnit(seed * 41.3) * 0.06,
    envMapIntensity: 0.48,
    flatShading: false,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = `space-rock-${seed}`;
  group.add(mesh);

  return {
    group,
    dispose: () => {
      geo.dispose();
      mat.dispose();
    },
  };
}

function seededUnit(seed: number): number {
  const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

/**
 * Generates an organic, turbulent radial fire-puff canvas texture so the
 * satellite explosion renders as realistic billowing plasma and fire clouds.
 */
function createFireCloudTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size * 0.5;

  ctx.clearRect(0, 0, size, size);

  const core = ctx.createRadialGradient(half, half, 2, half, half, half);
  core.addColorStop(0.0, 'rgba(255, 255, 245, 1.0)');
  core.addColorStop(0.22, 'rgba(255, 224, 130, 0.94)');
  core.addColorStop(0.48, 'rgba(255, 118, 32, 0.62)');
  core.addColorStop(0.76, 'rgba(170, 32, 12, 0.24)');
  core.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = core;
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 18; i++) {
    const a = seededUnit(i * 4.7 + 1.1) * Math.PI * 2;
    const d = (0.06 + seededUnit(i * 9.3 + 2.4) * 0.24) * size;
    const x = half + Math.cos(a) * d;
    const y = half + Math.sin(a) * d;
    const r = (0.14 + seededUnit(i * 13.9 + 5.7) * 0.16) * size;
    const g = ctx.createRadialGradient(x, y, 1, x, y, r);
    const bright = i % 3 === 0 ? '255, 238, 175' : '255, 132, 42';
    g.addColorStop(0, `rgba(${bright}, 0.44)`);
    g.addColorStop(0.55, 'rgba(235, 76, 20, 0.26)');
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates a soft dark-amber smoke puff texture trailing the cooling fireball.
 */
function createSmokeCloudTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size * 0.5;
  ctx.clearRect(0, 0, size, size);

  const grad = ctx.createRadialGradient(half, half, 4, half, half, half);
  grad.addColorStop(0.0, 'rgba(90, 56, 42, 0.72)');
  grad.addColorStop(0.45, 'rgba(54, 38, 34, 0.42)');
  grad.addColorStop(0.8, 'rgba(26, 20, 22, 0.14)');
  grad.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates a soft feathered shockwave pulse ring texture so expanding
 * plasma waves blend organically instead of looking like flat solid rings.
 */
function createShockwaveTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size * 0.5;
  ctx.clearRect(0, 0, size, size);

  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 0.0)');
  grad.addColorStop(0.56, 'rgba(255, 255, 255, 0.0)');
  grad.addColorStop(0.72, 'rgba(255, 240, 210, 0.14)');
  grad.addColorStop(0.83, 'rgba(255, 250, 235, 0.72)');
  grad.addColorStop(0.87, 'rgba(255, 255, 255, 0.85)');
  grad.addColorStop(0.92, 'rgba(255, 220, 175, 0.28)');
  grad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

interface FirePuff {
  sprite: THREE.Sprite;
  mat: THREE.SpriteMaterial;
  vel: THREE.Vector3;
  baseScale: number;
  delay: number;
  isSmoke: boolean;
}

interface WreckagePiece {
  mesh: THREE.Object3D;
  vel: THREE.Vector3;
  rotVel: THREE.Vector3;
  offset: THREE.Vector3;
}

interface DebrisMeshEntry {
  mesh: THREE.Mesh;
  origMaterial: THREE.Material | THREE.Material[];
}

interface DebrisRuntime {
  item: DebrisSimItem;
  model: ReturnType<typeof createSpaceRockModel>;
  meshes: DebrisMeshEntry[];
  tumbleVel: THREE.Vector3;
  initRot: THREE.Euler;
  trailLine: THREE.Line;
  trailMat: THREE.LineBasicMaterial;
  glowSprite: THREE.Sprite;
  glowMat: THREE.SpriteMaterial;
}

export interface DebrisSimAssembly {
  group: THREE.Group;
  update: (simSec: number, calm: boolean, camPos: THREE.Vector3, visionaryMode?: boolean) => void;
  dispose: () => void;
}

const SPARK_COUNT = 220;
const FIRE_PUFF_COUNT = 18;
const SMOKE_PUFF_COUNT = 10;

const _cWhite = new THREE.Color(0xfffbe8);
const _cYellow = new THREE.Color(0xffd268);
const _cOrange = new THREE.Color(0xff6b21);
const _cCrimson = new THREE.Color(0xb82410);
const _cSmoke = new THREE.Color(0x3a2d28);

export function createDebrisSimAssembly(
  maxAniso: number,
  glowTex: THREE.Texture
): DebrisSimAssembly {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  const fireTex = createFireCloudTexture();
  const smokeTex = createSmokeCloudTexture();
  const shockTex = createShockwaveTexture();
  disposables.push(fireTex, smokeTex, shockTex);

  // Reusable high-emissive materials for Visionary View toggle
  const neonGreenMat = new THREE.MeshStandardMaterial({
    color: 0x39ff14,
    emissive: 0x39ff14,
    emissiveIntensity: 1.85,
    metalness: 0.2,
    roughness: 0.25,
  });
  const neonRedMat = new THREE.MeshStandardMaterial({
    color: 0xff073a,
    emissive: 0xff073a,
    emissiveIntensity: 1.85,
    metalness: 0.2,
    roughness: 0.25,
  });
  disposables.push(neonGreenMat, neonRedMat);

  let appliedVisionary: boolean | null = null;

  const impactOriginArr = getSimSatellitePos(SAT_COLLAPSE_SEC);
  const impactOrigin = new THREE.Vector3(impactOriginArr[0], impactOriginArr[1], impactOriginArr[2]);
  const satVelArr = getSimImpactVelocityDir();
  const satVelDir = new THREE.Vector3(satVelArr[0], satVelArr[1], satVelArr[2]);

  // 1. Incoming irregular 3D space rocks / meteoroids (no orbit lines visible unless Visionary View is ON)
  const rockTextures = createSpaceRockTextures(maxAniso);
  disposables.push(rockTextures.map, rockTextures.normalMap, rockTextures.roughnessMap);

  const runtimes: DebrisRuntime[] = [];

  for (let idx = 0; idx < DEBRIS_SIM_ITEMS.length; idx++) {
    const item = DEBRIS_SIM_ITEMS[idx];
    const seed = idx + 1;
    const model = createSpaceRockModel(seed, rockTextures, item.hitsSatellite);
    group.add(model.group);

    // Unique natural slow tumbling rotation rates across all 3 axes
    const dirX = seededUnit(seed * 6.1) > 0.5 ? 1 : -1;
    const dirY = seededUnit(seed * 8.3) > 0.5 ? 1 : -1;
    const dirZ = seededUnit(seed * 10.7) > 0.5 ? 1 : -1;
    const tumbleVel = new THREE.Vector3(
      dirX * (0.28 + seededUnit(seed * 12.1) * 0.42),
      dirY * (0.34 + seededUnit(seed * 14.3) * 0.48),
      dirZ * (0.18 + seededUnit(seed * 16.9) * 0.34)
    );
    const initRot = new THREE.Euler(
      seededUnit(seed * 21.1) * Math.PI * 2,
      seededUnit(seed * 23.7) * Math.PI * 2,
      seededUnit(seed * 27.3) * Math.PI * 2
    );

    // Cache original rocky PBR materials so turning Visionary View OFF restores them instantaneously
    const meshes: DebrisMeshEntry[] = [];
    model.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        meshes.push({ mesh: obj, origMaterial: obj.material });
      }
    });

    // Trajectory arc (hidden by default; shown in neon green/red ONLY in Visionary View)
    const sampleCount = 64;
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= sampleCount; i++) {
      const sec = (i / sampleCount) * SIM_TOTAL_DURATION_SEC;
      const p = getDebrisPositionAt(item, sec);
      pts.push(new THREE.Vector3(p[0], p[1], p[2]));
    }
    const trailGeo = new THREE.BufferGeometry().setFromPoints(pts);
    const trailMat = new THREE.LineBasicMaterial({
      color: item.hitsSatellite ? 0xff073a : 0x39ff14,
      transparent: true,
      opacity: item.hitsSatellite ? 0.92 : 0.65,
      depthWrite: false,
    });
    const trailLine = new THREE.Line(trailGeo, trailMat);
    trailLine.visible = false;
    group.add(trailLine);
    disposables.push(trailGeo, trailMat);

    // Subtle atmospheric tracking halo (faint by default so rocky textures read naturally; intensified in Visionary View)
    const glowMat = new THREE.SpriteMaterial({
      map: glowTex,
      color: item.hitsSatellite ? 0xffb380 : 0x9aa4b5,
      transparent: true,
      opacity: item.hitsSatellite ? 0.28 : 0.12,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const glowSprite = new THREE.Sprite(glowMat);
    glowSprite.scale.setScalar(item.hitsSatellite ? 0.15 : 0.09);
    group.add(glowSprite);
    disposables.push(glowMat);

    runtimes.push({ item, model, meshes, tumbleVel, initRot, trailLine, trailMat, glowSprite, glowMat });
  }

  // 2. Satellite collapse explosion group (activated at t >= SAT_COLLAPSE_SEC)
  const blastGroup = new THREE.Group();
  blastGroup.visible = false;
  group.add(blastGroup);

  // Core blinding hypervelocity flash
  const flashMat = new THREE.SpriteMaterial({
    map: glowTex,
    color: 0xfff8e0,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const flash = new THREE.Sprite(flashMat);
  flash.position.copy(impactOrigin);
  blastGroup.add(flash);
  disposables.push(flashMat);

  // Lingering warm ember glow at breakup epicenter
  const emberMat = new THREE.SpriteMaterial({
    map: fireTex,
    color: 0xff9238,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const emberCore = new THREE.Sprite(emberMat);
  emberCore.position.copy(impactOrigin);
  blastGroup.add(emberCore);
  disposables.push(emberMat);

  // Soft radial outer cyan-white plasma shockwave
  const shockOuterMat = new THREE.SpriteMaterial({
    map: shockTex,
    color: 0xbbe8ff,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const shockOuter = new THREE.Sprite(shockOuterMat);
  shockOuter.position.copy(impactOrigin);
  blastGroup.add(shockOuter);
  disposables.push(shockOuterMat);

  // Soft radial inner amber thermal shockwave
  const shockInnerMat = new THREE.SpriteMaterial({
    map: shockTex,
    color: 0xffb35c,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const shockInner = new THREE.Sprite(shockInnerMat);
  shockInner.position.copy(impactOrigin);
  blastGroup.add(shockInner);
  disposables.push(shockInnerMat);

  // Fire & plasma cloud puffs + trailing smoke
  const firePuffs: FirePuff[] = [];
  for (let i = 0; i < FIRE_PUFF_COUNT + SMOKE_PUFF_COUNT; i++) {
    const isSmoke = i >= FIRE_PUFF_COUNT;
    const mat = new THREE.SpriteMaterial({
      map: isSmoke ? smokeTex : fireTex,
      color: isSmoke ? 0x5c463c : 0xffe4a0,
      transparent: true,
      opacity: 0,
      blending: isSmoke ? THREE.NormalBlending : THREE.AdditiveBlending,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.position.copy(impactOrigin);
    blastGroup.add(sprite);
    disposables.push(mat);

    const theta = seededUnit(i * 7.1 + 2.3) * Math.PI * 2;
    const phi = Math.acos(2 * seededUnit(i * 11.7 + 4.9) - 1);
    const speed = isSmoke
      ? 0.03 + seededUnit(i * 17.3) * 0.055
      : 0.045 + seededUnit(i * 13.1) * 0.11;
    const vel = new THREE.Vector3(
      Math.sin(phi) * Math.cos(theta) * speed,
      Math.cos(phi) * speed,
      Math.sin(phi) * Math.sin(theta) * speed
    ).addScaledVector(satVelDir, 0.045);

    firePuffs.push({
      sprite,
      mat,
      vel,
      baseScale: isSmoke
        ? 0.24 + seededUnit(i * 5.9) * 0.18
        : 0.16 + seededUnit(i * 3.7) * 0.22,
      delay: isSmoke
        ? 0.14 + seededUnit(i * 6.3) * 0.28
        : seededUnit(i * 8.9) * 0.12,
      isSmoke,
    });
  }

  // High-speed radial spark & shrapnel cloud
  const sparkPos = new Float32Array(SPARK_COUNT * 3);
  const sparkCol = new Float32Array(SPARK_COUNT * 3);
  const sparkVel = new Float32Array(SPARK_COUNT * 3);
  for (let i = 0; i < SPARK_COUNT; i++) {
    const theta = seededUnit(i * 5.3 + 0.7) * Math.PI * 2;
    const phi = Math.acos(2 * seededUnit(i * 15.1 + 1.9) - 1);
    const spd = 0.08 + Math.pow(seededUnit(i * 23.7), 0.75) * 0.34;
    sparkVel[i * 3] = Math.sin(phi) * Math.cos(theta) * spd + satVelDir.x * 0.06;
    sparkVel[i * 3 + 1] = Math.cos(phi) * spd + satVelDir.y * 0.06;
    sparkVel[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * spd + satVelDir.z * 0.06;

    const heat = seededUnit(i * 9.7);
    const c = heat > 0.65 ? _cWhite : heat > 0.3 ? _cYellow : _cOrange;
    sparkCol[i * 3] = c.r;
    sparkCol[i * 3 + 1] = c.g;
    sparkCol[i * 3 + 2] = c.b;
  }
  const sparkGeo = new THREE.BufferGeometry();
  const sparkPosAttr = new THREE.BufferAttribute(sparkPos, 3);
  sparkGeo.setAttribute('position', sparkPosAttr);
  sparkGeo.setAttribute('color', new THREE.BufferAttribute(sparkCol, 3));
  const sparkMat = new THREE.PointsMaterial({
    size: 0.068,
    map: glowTex,
    vertexColors: true,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const sparks = new THREE.Points(sparkGeo, sparkMat);
  sparks.frustumCulled = false;
  blastGroup.add(sparks);
  disposables.push(sparkGeo, sparkMat);

  // 3. Collapsing Meghna-Sat 1 structural wreckage pieces (detached bus halves, snapped solar wings, dish, nozzle, struts)
  const goldTex = createGoldMliTextures(maxAniso);
  const solarTex = createSolarPanelTextures(maxAniso);
  const brushedTex = createBrushedMetalTextures(maxAniso);
  disposables.push(
    goldTex.map,
    goldTex.bumpMap,
    goldTex.roughnessMap,
    solarTex.map,
    solarTex.roughnessMap,
    brushedTex.map,
    brushedTex.bumpMap,
    brushedTex.roughnessMap
  );

  const busMat = new THREE.MeshPhysicalMaterial({
    color: 0xffefc2,
    map: goldTex.map,
    bumpMap: goldTex.bumpMap,
    bumpScale: 0.014,
    roughnessMap: goldTex.roughnessMap,
    metalness: 0.94,
    roughness: 0.25,
    envMapIntensity: 1.45,
  });
  const solarMat = new THREE.MeshPhysicalMaterial({
    map: solarTex.map,
    roughnessMap: solarTex.roughnessMap,
    metalness: 0.72,
    roughness: 0.18,
    clearcoat: 0.9,
    clearcoatRoughness: 0.1,
    envMapIntensity: 1.5,
    side: THREE.DoubleSide,
  });
  const metalMat = new THREE.MeshPhysicalMaterial({
    color: 0xd0d9e2,
    map: brushedTex.map,
    bumpMap: brushedTex.bumpMap,
    bumpScale: 0.004,
    roughnessMap: brushedTex.roughnessMap,
    metalness: 0.92,
    roughness: 0.24,
    envMapIntensity: 1.45,
  });
  const scorchedMat = new THREE.MeshPhysicalMaterial({
    color: 0x3b3432,
    metalness: 0.72,
    roughness: 0.52,
    envMapIntensity: 1.0,
  });
  disposables.push(busMat, solarMat, metalMat, scorchedMat);

  const wreckage: WreckagePiece[] = [];
  const addWreck = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    vel: THREE.Vector3,
    rotVel: THREE.Vector3,
    offset: THREE.Vector3
  ) => {
    const mesh = new THREE.Mesh(geo, mat);
    blastGroup.add(mesh);
    disposables.push(geo);
    wreckage.push({ mesh, vel, rotVel, offset });
  };

  // Two split gold-MLI bus halves
  addWreck(
    new THREE.BoxGeometry(0.056, 0.044, 0.048),
    busMat,
    new THREE.Vector3(0.06, 0.045, -0.025).addScaledVector(satVelDir, 0.08),
    new THREE.Vector3(2.4, 3.1, 1.5),
    new THREE.Vector3(-0.015, 0.01, 0)
  );
  addWreck(
    new THREE.BoxGeometry(0.052, 0.042, 0.046),
    busMat,
    new THREE.Vector3(-0.055, -0.038, 0.035).addScaledVector(satVelDir, 0.05),
    new THREE.Vector3(-2.9, 1.8, -2.2),
    new THREE.Vector3(0.015, -0.01, 0)
  );
  // Two snapped silicon solar array wings
  addWreck(
    new THREE.BoxGeometry(0.145, 0.005, 0.052),
    solarMat,
    new THREE.Vector3(0.125, 0.03, 0.048).addScaledVector(satVelDir, 0.06),
    new THREE.Vector3(1.6, -2.8, 3.2),
    new THREE.Vector3(0.08, 0, 0)
  );
  addWreck(
    new THREE.BoxGeometry(0.135, 0.005, 0.05),
    solarMat,
    new THREE.Vector3(-0.118, -0.026, -0.052).addScaledVector(satVelDir, 0.04),
    new THREE.Vector3(-2.1, 3.3, -2.4),
    new THREE.Vector3(-0.08, 0, 0)
  );
  // Detached white antenna dish
  addWreck(
    new THREE.CylinderGeometry(0.038, 0.012, 0.016, 16),
    metalMat,
    new THREE.Vector3(0.025, 0.11, -0.045).addScaledVector(satVelDir, 0.07),
    new THREE.Vector3(3.4, 2.2, 1.9),
    new THREE.Vector3(0, 0.035, 0)
  );
  // Thruster nozzle & scorched shroud
  addWreck(
    new THREE.ConeGeometry(0.024, 0.034, 12),
    scorchedMat,
    new THREE.Vector3(-0.03, -0.095, 0.055).addScaledVector(satVelDir, 0.03),
    new THREE.Vector3(-3.8, -1.6, 2.5),
    new THREE.Vector3(0, -0.02, -0.025)
  );
  // Bent frame struts & fragments
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.5;
    addWreck(
      new THREE.BoxGeometry(0.052 + (i % 2) * 0.018, 0.007, 0.009),
      i % 2 === 0 ? metalMat : scorchedMat,
      new THREE.Vector3(Math.cos(a) * 0.11, Math.sin(a) * 0.09, ((i % 2) * 2 - 1) * 0.085).addScaledVector(
        satVelDir,
        0.055
      ),
      new THREE.Vector3(2.8 + i * 0.6, -2.4 - i * 0.4, 3.1),
      new THREE.Vector3(Math.cos(a) * 0.02, Math.sin(a) * 0.02, 0)
    );
  }

  const update = (
    simSec: number,
    calm: boolean,
    camPos: THREE.Vector3,
    visionaryMode = false
  ) => {
    const t = Math.max(0, simSec);

    // Only swap mesh materials when Visionary View actually toggles (zero GC/overhead)
    if (appliedVisionary !== visionaryMode) {
      appliedVisionary = visionaryMode;
      for (let i = 0; i < runtimes.length; i++) {
        const rt = runtimes[i];
        rt.trailLine.visible = visionaryMode;
        if (visionaryMode) {
          // Neon RED for satellite-hitting debris (DEB-02), Neon GREEN for missed/passing debris
          const overrideMat = rt.item.hitsSatellite ? neonRedMat : neonGreenMat;
          for (let j = 0; j < rt.meshes.length; j++) {
            rt.meshes[j].mesh.material = overrideMat;
          }
          rt.glowMat.color.setHex(rt.item.hitsSatellite ? 0xff073a : 0x39ff14);
          rt.glowMat.opacity = rt.item.hitsSatellite ? 0.96 : 0.84;
          rt.trailMat.color.setHex(rt.item.hitsSatellite ? 0xff073a : 0x39ff14);
        } else {
          for (let j = 0; j < rt.meshes.length; j++) {
            rt.meshes[j].mesh.material = rt.meshes[j].origMaterial;
          }
          rt.glowMat.color.setHex(rt.item.hitsSatellite ? 0xffb380 : 0x9aa4b5);
          rt.glowMat.opacity = rt.item.hitsSatellite ? 0.28 : 0.12;
        }
      }
    }

    // Update all 7 tumbling rocky meteoroids along their orbital paths
    for (let i = 0; i < runtimes.length; i++) {
      const rt = runtimes[i];
      const snap = evaluateDebrisSnapshot(rt.item, t);
      rt.model.group.position.set(snap.pos[0], snap.pos[1], snap.pos[2]);
      if (!calm) {
        rt.model.group.rotation.set(
          rt.initRot.x + t * rt.tumbleVel.x,
          rt.initRot.y + t * rt.tumbleVel.y,
          rt.initRot.z + t * rt.tumbleVel.z
        );
      } else {
        rt.model.group.rotation.copy(rt.initRot);
      }
      rt.glowSprite.position.set(snap.pos[0], snap.pos[1], snap.pos[2]);
      const pulse = calm ? 1 : 0.92 + Math.sin(t * 5.2 + i) * 0.12;
      const baseHalo = visionaryMode
        ? rt.item.hitsSatellite
          ? 0.36
          : 0.26
        : rt.item.hitsSatellite
          ? 0.15
          : 0.09;
      rt.glowSprite.scale.setScalar(baseHalo * pulse);

      if (visionaryMode) {
        rt.trailMat.opacity = rt.item.hitsSatellite
          ? snap.satHitActive
            ? 0.48
            : 0.92
          : 0.62;
      }
    }

    // Satellite collapse & explosion animation for t >= SAT_COLLAPSE_SEC
    const age = t - SAT_COLLAPSE_SEC;
    if (age < 0) {
      blastGroup.visible = false;
      return;
    }

    blastGroup.visible = true;

    // 1. Core hypervelocity flash (blinding spike, smooth decay)
    if (age < 1.15) {
      const fk = age / 1.15;
      flash.visible = true;
      const scale = 0.24 + Math.pow(fk, 0.34) * 0.95;
      flash.scale.setScalar(scale);
      flashMat.opacity = Math.pow(1 - fk, 2.35) * 0.98;
    } else {
      flash.visible = false;
    }

    // 1b. Lingering warm ember halo at epicenter
    if (age < 5.0) {
      const ek = age / 5.0;
      emberCore.visible = true;
      emberCore.scale.setScalar(0.26 + Math.pow(ek, 0.5) * 0.42);
      emberMat.opacity = Math.pow(1 - ek, 1.9) * 0.5;
    } else {
      emberCore.visible = false;
    }

    // 2. Soft feathered radial shockwave pulses (billboarded sprites)
    if (age < 1.95) {
      const sk = age / 1.95;
      shockOuter.visible = true;
      shockOuter.scale.setScalar(0.18 + Math.pow(sk, 0.58) * 1.48);
      shockOuterMat.opacity = Math.pow(1 - sk, 2.15) * 0.62;
    } else {
      shockOuter.visible = false;
    }

    if (age < 1.45) {
      const ik = age / 1.45;
      shockInner.visible = true;
      shockInner.scale.setScalar(0.12 + Math.pow(ik, 0.52) * 1.05);
      shockInnerMat.opacity = Math.pow(1 - ik, 2.0) * 0.72;
    } else {
      shockInner.visible = false;
    }

    // 3. Billowing organic fire & smoke puffs
    for (let i = 0; i < firePuffs.length; i++) {
      const pf = firePuffs[i];
      const pAge = age - pf.delay;
      if (pAge <= 0) {
        pf.sprite.visible = false;
        continue;
      }
      const maxDur = pf.isSmoke ? 7.2 : 3.8;
      if (pAge >= maxDur) {
        pf.sprite.visible = false;
        continue;
      }
      const k = pAge / maxDur;
      pf.sprite.visible = true;
      const drift = Math.pow(pAge, 0.76);
      pf.sprite.position
        .copy(impactOrigin)
        .addScaledVector(pf.vel, drift * 1.65);
      pf.sprite.scale.setScalar(pf.baseScale * (0.42 + Math.pow(k, 0.45) * 2.15));

      if (pf.isSmoke) {
        pf.mat.color.copy(_cSmoke);
        pf.mat.opacity = Math.sin(Math.min(1, k * 2.2) * Math.PI * 0.5) * Math.pow(1 - k, 1.3) * 0.48;
      } else {
        if (k < 0.16) pf.mat.color.lerpColors(_cWhite, _cYellow, k / 0.16);
        else if (k < 0.46) pf.mat.color.lerpColors(_cYellow, _cOrange, (k - 0.16) / 0.3);
        else pf.mat.color.lerpColors(_cOrange, _cCrimson, (k - 0.46) / 0.54);
        pf.mat.opacity = Math.pow(1 - k, 1.6) * 0.88;
      }
    }

    // 4. Radial hypervelocity spark/shrapnel shower
    const sparkDur = 5.2;
    if (age < sparkDur) {
      const sk = age / sparkDur;
      sparks.visible = true;
      const drag = Math.pow(age, 0.84);
      for (let i = 0; i < SPARK_COUNT; i++) {
        sparkPos[i * 3] = impactOrigin.x + sparkVel[i * 3] * drag * 1.35;
        sparkPos[i * 3 + 1] = impactOrigin.y + sparkVel[i * 3 + 1] * drag * 1.35;
        sparkPos[i * 3 + 2] = impactOrigin.z + sparkVel[i * 3 + 2] * drag * 1.35;
      }
      sparkPosAttr.needsUpdate = true;
      sparkMat.opacity = Math.pow(1 - sk, 1.45) * 0.96;
    } else {
      sparks.visible = false;
    }

    // 5. Collapsing detached Meghna-Sat 1 structural wreckage tumbling away cleanly
    // Keep camera position param acknowledged for API stability
    void camPos;
    for (let i = 0; i < wreckage.length; i++) {
      const wk = wreckage[i];
      wk.mesh.visible = true;
      wk.mesh.position
        .copy(impactOrigin)
        .add(wk.offset)
        .addScaledVector(wk.vel, age * 0.95);
      wk.mesh.rotation.set(
        wk.rotVel.x * age,
        wk.rotVel.y * age,
        wk.rotVel.z * age
      );
    }
  };

  return {
    group,
    update,
    dispose: () => {
      for (const rt of runtimes) rt.model.dispose();
      for (const d of disposables) d.dispose();
    },
  };
}
