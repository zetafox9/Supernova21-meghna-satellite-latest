import * as THREE from 'three';

function hash(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

/**
 * Generates a realistic procedural lunar cratered surface map.
 */
function createMoonTexture(): THREE.CanvasTexture {
  const w = 256;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#9a968f';
  ctx.fillRect(0, 0, w, h);

  // Dark basaltic maria patches
  for (let i = 0; i < 18; i++) {
    const x = hash(i * 3.1) * w;
    const y = (0.18 + hash(i * 5.7) * 0.64) * h;
    const r = 10 + hash(i * 7.3) * 26;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    g.addColorStop(0, 'rgba(72, 70, 68, 0.55)');
    g.addColorStop(1, 'rgba(72, 70, 68, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Impact craters with bright ejecta rims
  for (let i = 0; i < 95; i++) {
    const x = hash(i * 11.3 + 40) * w;
    const y = hash(i * 13.7 + 40) * h;
    const r = 1.5 + hash(i * 17.1) * 7.5;
    ctx.fillStyle = 'rgba(60, 58, 56, 0.42)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(218, 214, 206, 0.32)';
    ctx.lineWidth = 0.8;
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

/**
 * Generates banded gas-giant or dusty terrestrial planet texture.
 */
function createPlanetTexture(
  palette: string[],
  turbulence: number,
  options?: { spot?: boolean; polarCaps?: boolean }
): THREE.CanvasTexture {
  const w = 256;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  palette.forEach((col, i) => {
    grad.addColorStop(i / Math.max(1, palette.length - 1), col);
  });
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Atmospheric cloud / surface banding streaks
  for (let y = 0; y < h; y += 3) {
    const n = hash(y * 2.17);
    ctx.fillStyle =
      n > 0.5 ? `rgba(255,248,236,${0.04 + n * turbulence})` : `rgba(38,24,18,${0.04 + (1 - n) * turbulence})`;
    ctx.fillRect(0, y, w, 2 + n * 3);
  }

  // Subtle swirling storm clouds / craters
  for (let i = 0; i < 42; i++) {
    const x = hash(i * 4.3 + palette.length) * w;
    const y = (0.1 + hash(i * 6.9) * 0.8) * h;
    const rx = 8 + hash(i * 8.1) * 28;
    const ry = 2 + hash(i * 9.7) * 6;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,242,224,0.08)' : 'rgba(65,38,28,0.12)';
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  if (options?.spot) {
    // Jupiter-style anticyclonic storm oval
    const sg = ctx.createRadialGradient(w * 0.56, h * 0.62, 1, w * 0.56, h * 0.62, 14);
    sg.addColorStop(0, 'rgba(182, 86, 56, 0.85)');
    sg.addColorStop(0.65, 'rgba(210, 128, 88, 0.45)');
    sg.addColorStop(1, 'rgba(210, 128, 88, 0)');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.ellipse(w * 0.56, h * 0.62, 15, 8, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  if (options?.polarCaps) {
    const north = ctx.createLinearGradient(0, 0, 0, h * 0.14);
    north.addColorStop(0, 'rgba(244, 238, 228, 0.85)');
    north.addColorStop(1, 'rgba(244, 238, 228, 0)');
    ctx.fillStyle = north;
    ctx.fillRect(0, 0, w, h * 0.14);

    const south = ctx.createLinearGradient(0, h, 0, h * 0.88);
    south.addColorStop(0, 'rgba(244, 238, 228, 0.72)');
    south.addColorStop(1, 'rgba(244, 238, 228, 0)');
    ctx.fillStyle = south;
    ctx.fillRect(0, h * 0.88, w, h * 0.12);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

/**
 * Generates radial translucent Saturn planetary rings texture with Cassini Division.
 */
function createSaturnRingTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = 1;
  const ctx = canvas.getContext('2d')!;

  for (let x = 0; x < size; x++) {
    const t = x / size;
    let alpha = 0;
    let r = 228;
    let g = 204;
    let b = 166;
    if (t > 0.1 && t < 0.96) {
      const fine = 0.65 + 0.35 * Math.sin(t * 110) * Math.cos(t * 37);
      alpha = 0.78 * fine * Math.sin(((t - 0.1) / 0.86) * Math.PI);
      // Cassini Division gap
      if (t > 0.61 && t < 0.67) alpha *= 0.12;
      // Inner C ring slightly cooler/fainter
      if (t < 0.32) {
        alpha *= 0.55;
        r = 185;
        g = 172;
        b = 152;
      }
      // Subtle tint variation
      if (t > 0.72) {
        r = 212;
        g = 188;
        b = 158;
      }
    }
    ctx.fillStyle = `rgba(${r},${g},${b},${Math.max(0, Math.min(1, alpha)).toFixed(3)})`;
    ctx.fillRect(x, 0, 1, 1);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Creates a Fresnel atmospheric halo shader material matching each planet's atmosphere.
 */
function createAtmosphereShellMaterial(
  colorHex: number,
  sunDir: THREE.Vector3,
  intensity = 0.85,
  power = 3.0
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uSunDir: { value: sunDir.clone().normalize() },
      uIntensity: { value: intensity },
      uPower: { value: power },
    },
    vertexShader: `
      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vNormalW = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform vec3 uSunDir;
      uniform float uIntensity;
      uniform float uPower;
      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      void main() {
        vec3 N = normalize(vNormalW);
        vec3 V = normalize(cameraPosition - vWorldPos);
        float ndotl = dot(N, normalize(uSunDir));
        float daySide = smoothstep(-0.45, 0.55, ndotl);
        float rim = pow(clamp(0.68 - dot(N, V), 0.0, 1.0), uPower);
        float alpha = rim * (0.28 + 0.72 * daySide) * uIntensity;
        gl_FragColor = vec4(uColor * alpha * 1.15, alpha);
      }
    `,
    side: THREE.BackSide,
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
  });
}

interface MeteorItem {
  line: THREE.Line;
  head: THREE.Sprite;
  pos: THREE.Vector3;
  dir: THREE.Vector3;
  speed: number;
  length: number;
  age: number;
  life: number;
  delay: number;
  color: THREE.Color;
}

export interface SolarSystemAssembly {
  group: THREE.Group;
  setPlanetsVisible: (visible: boolean) => void;
  update: (elapsedSec: number, dt: number, reducedMotion: boolean, cameraPos?: THREE.Vector3) => void;
  dispose: () => void;
}

/**
 * Builds the surrounding solar system backdrop:
 * - Sun with animated atmospheric plasma corona
 * - Earth's Moon orbiting Earth cleanly
 * - Distant Mars, Venus, Jupiter, Saturn (with rings), and Neptune each wrapped
 *   in a custom GLSL atmospheric Fresnel scattering shell
 * - Subtle tilted Milky Way dust band
 * - 14 realistic 3D meteors / shooting bolides with glowing heads & ionized vapor tails
 */
export function createSolarSystemEnvironment(
  sunDir: THREE.Vector3,
  glowTexture: THREE.Texture
): SolarSystemAssembly {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const normSun = sunDir.clone().normalize();

  // 1. Distant glowing Sun with animated atmospheric corona
  const sunGroup = new THREE.Group();
  sunGroup.position.copy(normSun).multiplyScalar(38);
  group.add(sunGroup);

  const sunCoreGeo = new THREE.SphereGeometry(2.1, 32, 24);
  const sunCoreMat = new THREE.MeshBasicMaterial({ color: 0xfff5dc });
  sunGroup.add(new THREE.Mesh(sunCoreGeo, sunCoreMat));
  disposables.push(sunCoreGeo, sunCoreMat);

  const coronaMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        vec2 p = vUv - 0.5;
        float d = length(p) * 2.0;
        float ang = atan(p.y, p.x);
        float rays = 0.85 + 0.15 * sin(ang * 9.0 + uTime * 0.45) * cos(ang * 5.0 - uTime * 0.3);
        float glow = exp(-d * 3.1) * 1.15 + exp(-d * 1.45) * 0.28 * rays;
        float fade = smoothstep(1.0, 0.25, d);
        vec3 col = mix(vec3(1.0, 0.62, 0.24), vec3(1.0, 0.96, 0.86), exp(-d * 4.0));
        gl_FragColor = vec4(col * glow * fade, glow * fade);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const coronaPlaneGeo = new THREE.PlaneGeometry(17, 17);
  const coronaSprite = new THREE.Mesh(coronaPlaneGeo, coronaMat);
  coronaSprite.lookAt(0, 0, 0);
  sunGroup.add(coronaSprite);
  disposables.push(coronaPlaneGeo, coronaMat);

  // 2. Earth's Moon orbiting safely at r = 5.4
  const moonTex = createMoonTexture();
  const moonGeo = new THREE.SphereGeometry(0.24, 28, 20);
  const moonMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: moonTex,
    roughness: 0.95,
    metalness: 0.04,
  });
  const moonMesh = new THREE.Mesh(moonGeo, moonMat);
  group.add(moonMesh);
  disposables.push(moonTex, moonGeo, moonMat);

  // Subtle lunar atmospheric dust sheen (very faint silver rim)
  const moonHaloGeo = new THREE.SphereGeometry(0.258, 20, 14);
  const moonHaloMat = createAtmosphereShellMaterial(0xcbd6e6, normSun, 0.22, 3.8);
  moonMesh.add(new THREE.Mesh(moonHaloGeo, moonHaloMat));
  disposables.push(moonHaloGeo, moonHaloMat);

  // 3. Distant Solar System Planets with distinct atmospheres (all strictly on -X/+Z/-Z far sky, away from Encounter scene at +X=36!)
  const planetDefs: Array<{
    name: string;
    radius: number;
    orbitPos: [number, number, number];
    palette: string[];
    turbulence: number;
    atmoColor: number;
    atmoIntensity: number;
    atmoPower: number;
    spin: number;
    spot?: boolean;
    polarCaps?: boolean;
    rings?: boolean;
  }> = [
    {
      name: 'Mars',
      radius: 0.34,
      orbitPos: [-5.8, 1.35, 16.5],
      palette: ['#c88255', '#a95836', '#d18e62', '#8f472d', '#b86c45'],
      turbulence: 0.14,
      atmoColor: 0xffa06b,
      atmoIntensity: 0.95,
      atmoPower: 2.35,
      spin: 0.06,
      polarCaps: true,
    },
    {
      name: 'Venus',
      radius: 0.36,
      orbitPos: [7.6, -1.6, 17.2],
      palette: ['#f2dfba', '#e5c690', '#d8b074', '#ebd2a4'],
      turbulence: 0.12,
      atmoColor: 0xffe0a3,
      atmoIntensity: 1.05,
      atmoPower: 2.25,
      spin: 0.03,
    },
    {
      name: 'Jupiter',
      radius: 0.72,
      orbitPos: [10.8, 2.35, 22.0],
      palette: ['#d8c5a8', '#b88c66', '#e6d8be', '#9f6a48', '#d5be9c', '#8c5f43', '#cfbfa4'],
      turbulence: 0.18,
      atmoColor: 0xffe8cc,
      atmoIntensity: 0.88,
      atmoPower: 2.5,
      spin: 0.11,
      spot: true,
    },
    {
      name: 'Saturn',
      radius: 0.46,
      orbitPos: [-4.9, 1.8, 22.5],
      palette: ['#e9d6ae', '#cbb389', '#efe0be', '#bfa278', '#e3cea2'],
      turbulence: 0.1,
      atmoColor: 0xf7e0ad,
      atmoIntensity: 0.92,
      atmoPower: 2.4,
      spin: 0.09,
      rings: true,
    },
    {
      name: 'Neptune',
      radius: 0.48,
      orbitPos: [-12.5, 3.2, -10.8],
      palette: ['#3d76d6', '#2552b0', '#4f8ee6', '#1e4294', '#396ec7'],
      turbulence: 0.14,
      atmoColor: 0x67b5ff,
      atmoIntensity: 1.05,
      atmoPower: 2.35,
      spin: 0.08,
    },
  ];

  const planetsGroup = new THREE.Group();
  planetsGroup.name = 'distant-planets-group';
  group.add(planetsGroup);

  const rotatingPlanets: Array<{ mesh: THREE.Object3D; spin: number }> = [];

  for (const def of planetDefs) {
    const pGroup = new THREE.Group();
    pGroup.position.set(def.orbitPos[0], def.orbitPos[1], def.orbitPos[2]);
    planetsGroup.add(pGroup);

    const tex = createPlanetTexture(def.palette, def.turbulence, {
      spot: def.spot,
      polarCaps: def.polarCaps,
    });
    const pGeo = new THREE.SphereGeometry(def.radius, 32, 22);
    const pMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex,
      roughness: 0.82,
      metalness: 0.05,
    });
    const planetMesh = new THREE.Mesh(pGeo, pMat);
    pGroup.add(planetMesh);
    rotatingPlanets.push({ mesh: planetMesh, spin: def.spin });
    disposables.push(tex, pGeo, pMat);

    // Realistic planetary atmospheric Fresnel glow shell
    const atmoGeo = new THREE.SphereGeometry(def.radius * 1.14, 28, 20);
    const atmoMat = createAtmosphereShellMaterial(
      def.atmoColor,
      normSun,
      def.atmoIntensity,
      def.atmoPower
    );
    pGroup.add(new THREE.Mesh(atmoGeo, atmoMat));
    disposables.push(atmoGeo, atmoMat);

    if (def.rings) {
      const ringTex = createSaturnRingTexture();
      const ringGeo = new THREE.RingGeometry(def.radius * 1.38, def.radius * 2.48, 64);
      // Map UVs radially so our 1D Cassini Division texture stretches cleanly across the ring
      const posAttr = ringGeo.attributes.position as THREE.BufferAttribute;
      const uvAttr = ringGeo.attributes.uv as THREE.BufferAttribute;
      const innerR = def.radius * 1.38;
      const outerR = def.radius * 2.48;
      for (let i = 0; i < posAttr.count; i++) {
        const vx = posAttr.getX(i);
        const vy = posAttr.getY(i);
        const rad = Math.hypot(vx, vy);
        uvAttr.setXY(i, (rad - innerR) / (outerR - innerR), 0.5);
      }
      const ringMat = new THREE.MeshBasicMaterial({
        map: ringTex,
        transparent: true,
        side: THREE.DoubleSide,
        depthWrite: false,
        opacity: 0.9,
      });
      const ringMesh = new THREE.Mesh(ringGeo, ringMat);
      ringMesh.rotation.set(Math.PI * 0.42, 0.25, 0.2);
      pGroup.add(ringMesh);
      disposables.push(ringTex, ringGeo, ringMat);
    }
  }

  // 4. Subtle tilted Milky Way / Zodiacal dust nebula band
  const dustCount = 900;
  const dustPos = new Float32Array(dustCount * 3);
  const dustCol = new Float32Array(dustCount * 3);
  const cAmber = new THREE.Color(0x9e7d5a);
  const cBlue = new THREE.Color(0x5277a8);
  const cMix = new THREE.Color();
  for (let i = 0; i < dustCount; i++) {
    const a = hash(i * 7.1) * Math.PI * 2;
    const spread = (hash(i * 11.7) - 0.5) * 0.42;
    const r = 24 + hash(i * 13.3) * 18;
    dustPos[i * 3] = Math.cos(a) * r;
    dustPos[i * 3 + 1] = Math.sin(spread) * r * 0.48 + Math.sin(a * 2) * 2.1;
    dustPos[i * 3 + 2] = Math.sin(a) * r;
    cMix.copy(cBlue).lerp(cAmber, hash(i * 19.3));
    const bright = 0.28 + hash(i * 5.9) * 0.55;
    dustCol[i * 3] = cMix.r * bright;
    dustCol[i * 3 + 1] = cMix.g * bright;
    dustCol[i * 3 + 2] = cMix.b * bright;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  dustGeo.setAttribute('color', new THREE.BufferAttribute(dustCol, 3));
  const dustMat = new THREE.PointsMaterial({
    size: 0.72,
    map: glowTexture,
    vertexColors: true,
    transparent: true,
    opacity: 0.22,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const dustBand = new THREE.Points(dustGeo, dustMat);
  dustBand.rotation.set(0.32, 0.4, 0.52);
  group.add(dustBand);
  disposables.push(dustGeo, dustMat);

  // 5. Realistic 3D Meteors / Shooting Bolides (14 staggered plasma-tail streaks)
  const meteorColors = [0xffdf9e, 0x9ef0df, 0xfff5e0, 0xffb37a, 0xbfe3ff];
  const meteors: MeteorItem[] = [];
  const METEOR_COUNT = 14;

  const respawnMeteor = (m: MeteorItem, seed: number) => {
    const u = hash(seed * 3.7);
    const v = hash(seed * 5.9);
    const w = hash(seed * 7.3);
    // Keep meteors on an atmospheric sky shell around Earth (r = 5.5 .. 16), avoiding Encounter at x=36
    const ang = u * Math.PI * 2;
    const elev = (v - 0.5) * 1.1;
    const r = 5.8 + w * 10.5;
    m.pos.set(Math.cos(ang) * Math.cos(elev) * r, Math.sin(elev) * r, Math.sin(ang) * Math.cos(elev) * r);
    // Tangential / sweeping meteor trajectory across the viewer's sky
    m.dir
      .set(
        -Math.sin(ang) * 0.8 + (hash(seed * 11.1) - 0.5) * 0.5,
        -0.35 - hash(seed * 13.7) * 0.5,
        Math.cos(ang) * 0.8 + (hash(seed * 17.3) - 0.5) * 0.5
      )
      .normalize();
    m.speed = 6.5 + hash(seed * 19.1) * 7.5;
    m.length = 1.4 + hash(seed * 23.3) * 2.2;
    m.life = 1.2 + hash(seed * 29.7) * 1.4;
    m.age = 0;
    m.delay = hash(seed * 31.1) * 2.2;
    m.color.setHex(meteorColors[Math.floor(hash(seed * 37.3) * meteorColors.length)]);
  };

  for (let i = 0; i < METEOR_COUNT; i++) {
    const tailGeo = new THREE.BufferGeometry();
    const verts = new Float32Array(9); // head + glowing plasma mid + transparent tail
    const cols = new Float32Array(9);
    tailGeo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
    tailGeo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    const tailMat = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const line = new THREE.Line(tailGeo, tailMat);
    line.frustumCulled = false;

    const headMat = new THREE.SpriteMaterial({
      map: glowTexture,
      color: 0xffffff,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const head = new THREE.Sprite(headMat);
    head.scale.setScalar(0.32);

    group.add(line, head);
    disposables.push(tailGeo, tailMat, headMat);

    const item: MeteorItem = {
      line,
      head,
      pos: new THREE.Vector3(),
      dir: new THREE.Vector3(1, 0, 0),
      speed: 8,
      length: 2,
      age: 0,
      life: 1.8,
      delay: 0,
      color: new THREE.Color(0xffe4b0),
    };
    respawnMeteor(item, i + 1);
    // Stagger initial progress so several meteors are already mid-flight at first paint
    item.delay = i < 5 ? 0 : item.delay;
    item.age = i < 5 ? (i / 5) * item.life * 0.72 : 0;
    meteors.push(item);
  }

  let respawnSeed = 100;

  return {
    group,
    setPlanetsVisible: (visible: boolean) => {
      planetsGroup.visible = visible;
    },
    update: (elapsedSec: number, dt: number, reducedMotion: boolean, cameraPos?: THREE.Vector3) => {
      // Animate Sun corona plasma rays & billboard toward camera from any angle
      coronaMat.uniforms.uTime.value = reducedMotion ? 0 : elapsedSec;
      if (cameraPos) coronaSprite.lookAt(cameraPos);

      // Smooth Moon orbit around Earth
      const moonAngle = 2.35 + (reducedMotion ? 0 : elapsedSec * 0.045);
      moonMesh.position.set(
        Math.cos(moonAngle) * 5.6,
        Math.sin(moonAngle * 0.7) * 1.4,
        Math.sin(moonAngle) * 5.6
      );
      moonMesh.rotation.y = moonAngle;

      // Gentle planetary axial rotation
      if (!reducedMotion) {
        for (const p of rotatingPlanets) {
          p.mesh.rotation.y += p.spin * dt;
        }
        dustBand.rotation.y += 0.002 * dt;
      }

      // Advance meteors smoothly along ablating atmospheric trajectories
      for (const m of meteors) {
        if (m.delay > 0) {
          if (!reducedMotion) m.delay -= dt;
          m.head.visible = false;
          m.line.visible = false;
          continue;
        }

        if (!reducedMotion) {
          m.age += dt;
          m.pos.addScaledVector(m.dir, m.speed * dt);
        }

        if (m.age >= m.life) {
          respawnSeed += 1;
          respawnMeteor(m, respawnSeed);
          continue;
        }

        const p = m.age / m.life;
        // Bright flash curve: quick fade in, blazing peak, graceful ionized fade out
        const fade = Math.sin(Math.min(1, p) * Math.PI) ** 0.72;
        const posAttr = m.line.geometry.attributes.position as THREE.BufferAttribute;
        const colAttr = m.line.geometry.attributes.color as THREE.BufferAttribute;
        const fullLen = m.length * (0.65 + fade * 0.65);

        posAttr.setXYZ(0, m.pos.x, m.pos.y, m.pos.z);
        posAttr.setXYZ(
          1,
          m.pos.x - m.dir.x * fullLen * 0.34,
          m.pos.y - m.dir.y * fullLen * 0.34,
          m.pos.z - m.dir.z * fullLen * 0.34
        );
        posAttr.setXYZ(
          2,
          m.pos.x - m.dir.x * fullLen,
          m.pos.y - m.dir.y * fullLen,
          m.pos.z - m.dir.z * fullLen
        );
        posAttr.needsUpdate = true;

        colAttr.setXYZ(0, 1.0 * fade, 0.96 * fade, 0.9 * fade);
        colAttr.setXYZ(1, m.color.r * fade * 0.78, m.color.g * fade * 0.78, m.color.b * fade * 0.78);
        colAttr.setXYZ(2, 0, 0, 0);
        colAttr.needsUpdate = true;

        (m.line.material as THREE.LineBasicMaterial).opacity = fade * 0.95;
        m.line.visible = true;

        m.head.position.copy(m.pos);
        m.head.scale.setScalar(0.2 + fade * 0.38);
        const hMat = m.head.material as THREE.SpriteMaterial;
        hMat.color.copy(m.color).lerp(new THREE.Color(0xffffff), 0.65);
        hMat.opacity = fade * 0.95;
        m.head.visible = true;
      }
    },
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
