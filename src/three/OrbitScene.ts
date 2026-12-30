import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  BASE_ORBIT_RADIUS,
  BURN_ORBIT_RADIUS,
  CONJUNCTION_POINT,
  DEB_PERIOD_HOURS,
  DEB_TANGENT,
  SAT_PERIOD_HOURS,
  SAT_TANGENT,
  CameraMode,
  clampPitch,
  clampZoom,
  computeOrbitPoint,
  estimateCollisionProbability,
} from '../lib/orbital';
import { createDebrisModel, createEarthAssembly, createSatelliteModel } from './models';
import { createDebrisSimAssembly, DebrisSimAssembly } from './debrisSimVisuals';
import {
  DEBRIS_SIM_ITEMS,
  SAT_COLLAPSE_SEC,
  SIM_TOTAL_DURATION_SEC,
  getDebrisPositionAt,
  getSimSatelliteNextPos,
  getSimSatellitePos,
} from '../lib/debrisSimulation';
import { createSolarSystemEnvironment, SolarSystemAssembly } from './solarAtmospheres';
import {
  createCleanedCloudTexture,
  createEarthPbrMaps,
  createSoftGlowTexture,
} from './proceduralTextures';

import DAY_MAP_URL from '../assets/images/earth_day_map_1798455685188.jpg';
import CLOUD_MAP_URL from '../assets/images/earth_clouds_map_1798455685200.jpg';
import NIGHT_MAP_URL from '../assets/images/earth_night_map_1798455685214.jpg';

export interface ProjectedDebrisItem {
  id: string;
  x: number;
  y: number;
  visible: boolean;
  simSec: number;
}

export interface SceneState {
  mode: CameraMode;
  timeHours: number;
  burnPreview: boolean;
  radarHour: number;
  deadlineHour: number;
  missDistanceM: number;
  sigmaM: number;
  sectionIndex: number; // 0 = tracking/orbit, 1 = uncertainty encounter, 2 = decision console, 3 = dashboard hero, 5 = homepage, 6 = debris simulation
  reducedMotion: boolean;
  satelliteSpeed: number;
  debrisSimSpeed?: number;
  visionaryMode?: boolean;
  speedCheckMode?: boolean;
  isPlaying?: boolean;
  sidebarOffsetPx?: number;
}

// Reusable scratch objects to guarantee zero GC allocations inside the render loop
const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _vNext = new THREE.Vector3();
const _vUp = new THREE.Vector3();
const _vRight = new THREE.Vector3();
const _vForward = new THREE.Vector3();
const _vDesiredPos = new THREE.Vector3();
const _vDesiredLook = new THREE.Vector3();
const _vDesiredUp = new THREE.Vector3(0, 1, 0);
const _vLocalOff = new THREE.Vector3();
const _vWorldOff = new THREE.Vector3();
const _vRiskTarget = new THREE.Vector3();
const _vTmp = new THREE.Vector3();
const _vNadir = new THREE.Vector3();
const _vAxis = new THREE.Vector3();
const _vSwathPos = new THREE.Vector3();
const _vUpZero = new THREE.Vector3(0, 1, 0);
const _vProj = new THREE.Vector3();
const _qTilt = new THREE.Quaternion();
const _qStarStream = new THREE.Quaternion();
const _qNebulaStream = new THREE.Quaternion();
const _sunPos = new THREE.Vector3(-2.6, 1.35, -3.1);

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class OrbitSceneController {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;
  private state: SceneState;
  private disposed = false;
  private contextLost = false;
  private tabHidden = typeof document !== 'undefined' && document.hidden;
  private pausedByOverlay = false;
  private frameId = 0;
  private isRafId = false;
  private lastPerfMs = performance.now();
  private elapsedSec = 0;

  // Adaptive pixel ratio state (capped at 2.0 on GPU; never drops below native 1.0)
  private currentPixelRatio = 1;
  private readonly maxPixelRatio = 2.0;
  private readonly minPixelRatio = 1.0;
  private emaFrameMs = 16.7;
  private slowFrameStreak = 0;
  private fastFrameStreak = 0;

  // Decoupled playback time & dirty-checking caches to avoid per-frame React re-renders and GPU uploads
  private simTimeHours = 0;
  private debrisSimSec = 0;
  private lastHitKey = '';
  private lastDatasetWriteMs = 0;
  private lastViewOffsetKey = '';
  private viewportW = typeof window !== 'undefined' ? window.innerWidth : 1280;
  private viewportH = typeof window !== 'undefined' ? window.innerHeight : 720;

  // Interactive camera controls (smoothly damped)
  private orbitYaw = 0.24;
  private orbitPitch = 0.2;
  private orbitZoom = 1.0;
  private satYaw = 0.56;
  private satPitch = 0.28;
  private satZoom = 1.24;
  private satPanX = 0;
  private satPanY = 0;
  private encYaw = 0.22;
  private encPitch = 0.24;
  private encZoom = 1.0;
  private encPanX = 0;
  private encPanY = 0;
  private camInitialized = false;
  private camTransitionBoost = 0;
  private currentClearColor = 0x030916;
  private currentFov = 42;

  private currentLook = new THREE.Vector3(0, 0, 0);
  private currentUp = new THREE.Vector3(0, 1, 0);
  private pointerDrag: { x: number; y: number; mode: 'rotate' | 'pan' } | null = null;
  private activePointers = new Map<number, { x: number; y: number }>();
  private lastPinchDist = 0;
  private lastPinchMid: { x: number; y: number } | null = null;

  // Scene objects
  private earth: ReturnType<typeof createEarthAssembly>;
  private solarSystem: SolarSystemAssembly;
  private sat: ReturnType<typeof createSatelliteModel>;
  private deb: ReturnType<typeof createDebrisModel>;
  private encounterSat: ReturnType<typeof createSatelliteModel>;
  private encounterDeb: ReturnType<typeof createDebrisModel>;
  private stars: THREE.Points;
  private nebulaMesh: THREE.Mesh;
  private satPovGroup: THREE.Group;
  private nadirLine: THREE.Line;
  private nadirLineAttr: THREE.BufferAttribute;
  private nadirRing: THREE.Mesh;
  private velChevron: THREE.Group;
  private swathMarkers: THREE.Mesh[] = [];
  private satTrail: THREE.Mesh;
  private burnTrail: THREE.Mesh;
  private debTrail: THREE.Mesh;
  private fireParticles: THREE.Points;
  private conjunctionWave: THREE.Mesh;
  private conjunctionLine: THREE.Line;
  private riskGroup: THREE.Group;
  private uncertaintyShells: THREE.Mesh[] = [];
  private hitPoints: THREE.Points;
  private debrisSim: DebrisSimAssembly;
  private disposables: Array<{ dispose: () => void }> = [];

  private onTextureReady?: () => void;
  private speedOverlayCb?: (items: ProjectedDebrisItem[]) => void;
  private speedOverlayBuffer: ProjectedDebrisItem[] = DEBRIS_SIM_ITEMS.map((item) => ({
    id: item.id,
    x: 0,
    y: 0,
    visible: false,
    simSec: 0,
  }));

  constructor(container: HTMLElement, initialState: SceneState, onTextureReady?: () => void) {
    this.container = container;
    this.state = { ...initialState };
    this.onTextureReady = onTextureReady;
    this.isSoftwareGl = detectSoftwareGl();

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.simTimeHours = initialState.timeHours;
    this.viewportW = window.innerWidth;
    this.viewportH = window.innerHeight;
    this.currentPixelRatio = this.isSoftwareGl
      ? 1.0
      : Math.min(window.devicePixelRatio || 1, this.maxPixelRatio);
    this.renderer.setPixelRatio(this.currentPixelRatio);
    this.renderer.setClearColor(0x030916, 1);

    const canvas = this.renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.touchAction = 'none';
    canvas.setAttribute('role', 'img');
    canvas.setAttribute(
      'aria-label',
      'Interactive 3D view of Earth, Meghna-Sat 1 satellite, debris fragment, and uncertainty shells'
    );
    canvas.setAttribute('data-testid', 'orbitguard-canvas');
    container.appendChild(canvas);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(42, 1, 0.01, 220);

    // Studio environment map so gold MLI foil, solar cells, and metals reflect richly
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = envTex;
    this.disposables.push(envTex);
    pmrem.dispose();

    // Bright sunlit key light + subtle cool-violet space fill + crisp blue-white rim light for metallic PBR glints
    const hemi = new THREE.HemisphereLight(0xa8c8ff, 0x3b243c, 0.92);
    const sunLight = new THREE.DirectionalLight(0xfff1d8, 3.05);
    sunLight.position.copy(_sunPos);
    const rimLight = new THREE.DirectionalLight(0x8a9eff, 1.05);
    rimLight.position.set(2.8, -1.2, 2.6);
    this.scene.add(hemi, sunLight, rimLight);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();

    // Deep-space Milky Way nebula shell & starfield with soft circular glow sprites
    const glowTex = createSoftGlowTexture();
    this.disposables.push(glowTex);
    this.nebulaMesh = this.createNebulaSkybox();
    this.scene.add(this.nebulaMesh);
    this.stars = this.createStarfield(glowTex);
    this.scene.add(this.stars);

    // Realistic 3D Earth assembly
    this.earth = createEarthAssembly(_sunPos);
    this.scene.add(this.earth.group);
    this.loadEarthTextures(maxAniso);

    // Solar system environment: glowing Sun corona, Moon, Mars/Venus/Jupiter/Saturn/Neptune with atmospheres, and 3D meteors
    this.solarSystem = createSolarSystemEnvironment(_sunPos, glowTex);
    this.scene.add(this.solarSystem.group);

    // Hero composite Meghna-Sat 1 & spent rocket debris fragment
    this.sat = createSatelliteModel(maxAniso, 1.0);
    this.deb = createDebrisModel(maxAniso);
    this.scene.add(this.sat.group, this.deb.group);

    // Smooth, solid, closed 360° orbital rings (depth-tested so portions behind Earth stay hidden)
    this.satTrail = this.createOrbitTube(SAT_TANGENT, SAT_PERIOD_HOURS, BASE_ORBIT_RADIUS, 0x7fd1bd, 0.92);
    this.burnTrail = this.createOrbitTube(SAT_TANGENT, SAT_PERIOD_HOURS, BURN_ORBIT_RADIUS, 0xe8b15a, 0.85);
    this.debTrail = this.createOrbitTube(DEB_TANGENT, DEB_PERIOD_HOURS, BASE_ORBIT_RADIUS, 0xf2805c, 0.88);
    this.burnTrail.visible = initialState.burnPreview;
    this.scene.add(this.satTrail, this.burnTrail, this.debTrail);

    // Dedicated Debris Simulation assembly (visible only on sectionIndex === 6)
    this.debrisSim = createDebrisSimAssembly(maxAniso, glowTex);
    this.scene.add(this.debrisSim.group);

    // Satellite POV ego-motion assembly: nadir laser, ground-track swath ring, scrolling track ticks, forward chevron
    this.satPovGroup = new THREE.Group();
    this.satPovGroup.visible = false;

    const nadirPos = new Float32Array(6);
    const povNadirGeo = new THREE.BufferGeometry();
    this.nadirLineAttr = new THREE.BufferAttribute(nadirPos, 3);
    povNadirGeo.setAttribute('position', this.nadirLineAttr);
    const nadirBeamMat = new THREE.LineBasicMaterial({
      color: 0x45caff,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    });
    this.nadirLine = new THREE.Line(povNadirGeo, nadirBeamMat);
    this.nadirLine.frustumCulled = false;
    this.satPovGroup.add(this.nadirLine);
    this.disposables.push(povNadirGeo, nadirBeamMat);

    const ringGeo = new THREE.RingGeometry(0.022, 0.027, 48);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x52ccff,
      transparent: true,
      opacity: 0.68,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.nadirRing = new THREE.Mesh(ringGeo, ringMat);
    this.satPovGroup.add(this.nadirRing);
    this.disposables.push(ringGeo, ringMat);

    // Sleek hairline scrolling ground-track swath ticks along the sub-satellite path
    const tickGeo = new THREE.BoxGeometry(0.036, 0.0018, 0.0045);
    const tickMat = new THREE.MeshBasicMaterial({
      color: 0x45b8ff,
      transparent: true,
      opacity: 0.46,
      depthWrite: false,
    });
    this.disposables.push(tickGeo, tickMat);
    for (let i = 0; i < 14; i++) {
      const m = new THREE.Mesh(tickGeo, tickMat);
      this.satPovGroup.add(m);
      this.swathMarkers.push(m);
    }

    // Forward velocity vector chevron ahead of Meghna-Sat 1
    this.velChevron = new THREE.Group();
    const chevMat = new THREE.MeshBasicMaterial({
      color: 0x62f2c8,
      transparent: true,
      opacity: 0.86,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const chevShape = new THREE.Shape();
    chevShape.moveTo(0, 0.038);
    chevShape.lineTo(0.028, -0.022);
    chevShape.lineTo(0, -0.006);
    chevShape.lineTo(-0.028, -0.022);
    chevShape.closePath();
    const chevGeo = new THREE.ShapeGeometry(chevShape);
    const chevMesh = new THREE.Mesh(chevGeo, chevMat);
    chevMesh.rotation.x = Math.PI * 0.5;
    this.velChevron.add(chevMesh);
    this.satPovGroup.add(this.velChevron);
    this.disposables.push(chevGeo, chevMat);

    this.scene.add(this.satPovGroup);

    // Thruster burn exhaust particle stream
    this.fireParticles = this.createParticlePoints(110, 0xffc26b, 0.036, glowTex);
    this.scene.add(this.fireParticles);

    // Conjunction pulse ring & radial line above Bangladesh / Meghna delta
    const waveGeo = new THREE.RingGeometry(0.044, 0.052, 64);
    const waveMat = new THREE.MeshBasicMaterial({
      color: 0xf2805c,
      transparent: true,
      opacity: 0.56,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.conjunctionWave = new THREE.Mesh(waveGeo, waveMat);
    const pAnchor = new THREE.Vector3(...CONJUNCTION_POINT).multiplyScalar(BASE_ORBIT_RADIUS);
    this.conjunctionWave.position.copy(pAnchor);
    this.conjunctionWave.lookAt(0, 0, 0);
    this.scene.add(this.conjunctionWave);
    this.disposables.push(waveGeo, waveMat);

    const nadirGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(...CONJUNCTION_POINT).multiplyScalar(1.005),
      pAnchor,
    ]);
    const nadirMat = new THREE.LineBasicMaterial({
      color: 0xe8b15a,
      transparent: true,
      opacity: 0.45,
    });
    this.conjunctionLine = new THREE.Line(nadirGeo, nadirMat);
    this.scene.add(this.conjunctionLine);
    this.disposables.push(nadirGeo, nadirMat);

    // Section 1 dedicated Encounter & Uncertainty scene (offset at x = 36)
    const encGroup = new THREE.Group();
    encGroup.position.set(36, 0, 0);
    this.scene.add(encGroup);

    this.encounterSat = createSatelliteModel(maxAniso, 3.2);
    encGroup.add(this.encounterSat.group);

    this.riskGroup = new THREE.Group();
    encGroup.add(this.riskGroup);
    this.encounterDeb = createDebrisModel(maxAniso);
    this.encounterDeb.group.scale.setScalar(2.4);
    this.riskGroup.add(this.encounterDeb.group);

    // 1σ, 2σ, 3σ concentric uncertainty shells
    for (const n of [1, 2, 3]) {
      const sGeo = new THREE.SphereGeometry(1, 28, 18);
      const sMat = new THREE.MeshBasicMaterial({
        color: 0xf2805c,
        transparent: true,
        opacity: n === 1 ? 0.19 : 0.1 / n,
        wireframe: n > 1,
        depthWrite: false,
      });
      const shell = new THREE.Mesh(sGeo, sMat);
      shell.userData.sigmaMul = n;
      this.riskGroup.add(shell);
      this.uncertaintyShells.push(shell);
      this.disposables.push(sGeo, sMat);
    }

    // 10,000-pass reference plane
    const gridPos = new Float32Array(3000);
    for (let i = 0; i < 1000; i++) {
      const ix = i % 40;
      const iz = Math.floor(i / 40);
      gridPos[i * 3] = (ix - 20) * 0.068;
      gridPos[i * 3 + 1] = -0.82;
      gridPos[i * 3 + 2] = (iz - 12.5) * 0.095;
    }
    const gridGeo = new THREE.BufferGeometry();
    gridGeo.setAttribute('position', new THREE.BufferAttribute(gridPos, 3));
    const gridMat = new THREE.PointsMaterial({
      color: 0x9e7556,
      size: 0.028,
      map: glowTex,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });
    const gridPts = new THREE.Points(gridGeo, gridMat);
    encGroup.add(gridPts);
    this.disposables.push(gridGeo, gridMat);

    // Highlighted collision trajectories inside the Monte Carlo cloud
    this.hitPoints = this.createParticlePoints(200, 0xff5e3a, 0.11, glowTex);
    this.hitPoints.frustumCulled = false;
    encGroup.add(this.hitPoints);

    // Wire events
    this.bindEvents();
    this.resize();
    this.updateSceneDataAttributes();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Render initial frame immediately and start paced loop
    this.stepFrame(0.016);
    this.scheduleNext();
  }

  private createStarfield(glowTex: THREE.Texture): THREE.Points {
    const count = 2200;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const cWarm = new THREE.Color(0xffe9c7);
    const cCool = new THREE.Color(0xcce2ff);
    const cWhite = new THREE.Color(0xf4eee6);
    const tmp = new THREE.Color();

    for (let i = 0; i < count; i++) {
      // Deterministic pseudo-random distribution so screenshots are consistent
      const s1 = Math.sin(i * 12.9898) * 43758.5453;
      const s2 = Math.sin(i * 78.233) * 43758.5453;
      const s3 = Math.sin(i * 39.425) * 43758.5453;
      const u = s1 - Math.floor(s1);
      const v = s2 - Math.floor(s2);
      const w = s3 - Math.floor(s3);

      const theta = u * Math.PI * 2;
      const phi = Math.acos(2 * v - 1);
      const r = 42 + w * 46;

      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.cos(phi);
      positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

      if (w < 0.28) tmp.copy(cWarm);
      else if (w > 0.72) tmp.copy(cCool);
      else tmp.copy(cWhite);
      const dim = 0.45 + 0.55 * (1 - w * 0.5);
      colors[i * 3] = tmp.r * dim;
      colors[i * 3 + 1] = tmp.g * dim;
      colors[i * 3 + 2] = tmp.b * dim;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const mat = new THREE.ShaderMaterial({
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uScale: { value: this.currentPixelRatio },
      },
      vertexShader: `
        varying vec3 vColor;
        uniform float uScale;
        void main() {
          vColor = color;
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = clamp((130.0 / max(1.0, -mvPos.z)) * max(1.0, uScale), 1.4, 4.2);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        varying vec3 vColor;
        void main() {
          vec2 c = gl_PointCoord - vec2(0.5);
          float d = length(c);
          if (d > 0.5) discard;
          float a = smoothstep(0.5, 0.08, d);
          gl_FragColor = vec4(vColor, a * a * 0.95);
        }
      `,
    });
    void glowTex;
    this.disposables.push(geo, mat);
    return new THREE.Points(geo, mat);
  }

  private createNebulaSkybox(): THREE.Mesh {
    const w = 1024;
    const h = 512;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = '#03030d';
    ctx.fillRect(0, 0, w, h);

    // Subtle deep electric blue -> royal purple -> neon magenta cosmic dust wisps
    const wisps: Array<{ x: number; y: number; rx: number; ry: number; color: string; rot: number }> = [
      { x: 0.2, y: 0.72, rx: 0.38, ry: 0.14, color: 'rgba(0, 82, 255, 0.26)', rot: -0.36 },
      { x: 0.44, y: 0.56, rx: 0.44, ry: 0.17, color: 'rgba(75, 0, 130, 0.24)', rot: -0.32 },
      { x: 0.76, y: 0.32, rx: 0.4, ry: 0.15, color: 'rgba(122, 0, 184, 0.24)', rot: -0.36 },
      { x: 0.88, y: 0.68, rx: 0.3, ry: 0.12, color: 'rgba(255, 0, 85, 0.14)', rot: -0.25 },
      { x: 0.14, y: 0.26, rx: 0.26, ry: 0.12, color: 'rgba(0, 82, 255, 0.18)', rot: 0.22 },
      { x: 0.62, y: 0.44, rx: 0.28, ry: 0.08, color: 'rgba(196, 20, 148, 0.15)', rot: -0.34 },
    ];
    for (const wp of wisps) {
      ctx.save();
      ctx.translate(wp.x * w, wp.y * h);
      ctx.rotate(wp.rot);
      ctx.scale(wp.rx * w, wp.ry * h);
      const grad = ctx.createRadialGradient(0, 0, 0.02, 0, 0, 1);
      grad.addColorStop(0, wp.color);
      grad.addColorStop(0.55, wp.color.replace(/[\d.]+\)$/, '0.07)'));
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, 1, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;
    const geo = new THREE.SphereGeometry(125, 48, 32);
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    this.disposables.push(tex, geo, mat);
    return new THREE.Mesh(geo, mat);
  }

  private createOrbitTube(
    tangentDir: [number, number, number],
    periodHours: number,
    orbitRadius: number,
    color: number,
    opacity: number
  ): THREE.Mesh {
    const sampleCount = 256;
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i < sampleCount; i++) {
      const t = (i / sampleCount) * periodHours;
      const p = computeOrbitPoint(t, tangentDir, periodHours, orbitRadius);
      pts.push(new THREE.Vector3(p[0], p[1], p[2]));
    }
    const curve = new THREE.CatmullRomCurve3(pts, true, 'catmullrom', 0.5);
    const geo = new THREE.TubeGeometry(curve, 256, 0.004, 8, true);
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity,
      depthTest: true,
      depthWrite: false,
    });
    this.disposables.push(geo, mat);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    return mesh;
  }

  private createParticlePoints(
    count: number,
    color: number,
    size: number,
    map: THREE.Texture
  ): THREE.Points {
    const arr = new Float32Array(count * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    const mat = new THREE.PointsMaterial({
      color,
      size,
      map,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.disposables.push(geo, mat);
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    return pts;
  }

  private loadEarthTextures(maxAniso: number): void {
    const loader = new THREE.TextureLoader();
    let dayMap: THREE.Texture | null = null;
    let nightMap: THREE.Texture | null = null;
    let oceanMask: THREE.Texture | null = null;
    let normalMap: THREE.Texture | null = null;
    let cloudMap: THREE.Texture | null = null;
    let loadedCount = 0;

    const tryApply = () => {
      loadedCount += 1;
      if (loadedCount === 3 && !this.disposed && dayMap && nightMap && oceanMask && normalMap && cloudMap) {
        this.earth.setTextures({ dayMap, nightMap, oceanMask, normalMap, cloudMap });
        this.onTextureReady?.();
      }
    };

    loader.load(
      DAY_MAP_URL,
      (tex) => {
        if (this.disposed) {
          tex.dispose();
          return;
        }
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = maxAniso;
        tex.generateMipmaps = true;
        tex.minFilter = THREE.LinearMipmapLinearFilter;
        tex.magFilter = THREE.LinearFilter;
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.ClampToEdgeWrapping;
        dayMap = tex;
        const img = tex.image as HTMLImageElement;
        if (img.naturalWidth > 0 && img.naturalHeight > 0) {
          this.earth.earthMaterial.uniforms.texelSize.value.set(
            1 / img.naturalWidth,
            1 / img.naturalHeight
          );
        }
        const pbr = createEarthPbrMaps(img, maxAniso);
        oceanMask = pbr.oceanMask;
        normalMap = pbr.normalMap;
        this.disposables.push(tex, oceanMask, normalMap);
        tryApply();
      },
      undefined,
      () => tryApply()
    );

    loader.load(
      NIGHT_MAP_URL,
      (tex) => {
        if (this.disposed) {
          tex.dispose();
          return;
        }
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = maxAniso;
        tex.generateMipmaps = true;
        tex.minFilter = THREE.LinearMipmapLinearFilter;
        tex.magFilter = THREE.LinearFilter;
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.ClampToEdgeWrapping;
        nightMap = tex;
        this.disposables.push(tex);
        tryApply();
      },
      undefined,
      () => tryApply()
    );

    loader.load(
      CLOUD_MAP_URL,
      (tex) => {
        if (this.disposed) {
          tex.dispose();
          return;
        }
        const cleaned = createCleanedCloudTexture(tex.image as HTMLImageElement, maxAniso);
        cloudMap = cleaned;
        this.disposables.push(cleaned);
        tex.dispose();
        tryApply();
      },
      undefined,
      () => tryApply()
    );
  }

  public updateState(next: Partial<SceneState>): void {
    const prevMode = this.state.mode;
    const prevSection = this.state.sectionIndex;
    const prevSidebar = this.state.sidebarOffsetPx;
    this.state = { ...this.state, ...next };
    if (typeof next.timeHours === 'number' && Math.abs(next.timeHours - this.simTimeHours) > 0.002) {
      this.simTimeHours = next.timeHours;
    }
    if (
      (next.mode && next.mode !== prevMode) ||
      (typeof next.sectionIndex === 'number' && next.sectionIndex !== prevSection) ||
      (typeof next.sidebarOffsetPx === 'number' && next.sidebarOffsetPx !== prevSidebar)
    ) {
      if (typeof next.sectionIndex === 'number' && next.sectionIndex !== prevSection) {
        const jumpingAcrossEnc = prevSection === 1 || next.sectionIndex === 1;
        if (jumpingAcrossEnc) {
          // Encounter scene lives at x = 36, so cut cleanly to avoid flying through Earth
          this.camInitialized = false;
        } else {
          // Smoothly interpolate camera position, target, up-vector & FOV across Overview <-> Satellite POV
          this.camTransitionBoost = 1.1;
        }
        if (next.sectionIndex === 6) {
          this.debrisSimSec = 0;
          this.orbitYaw = 0.08;
          this.orbitPitch = 0.22;
          this.orbitZoom = 1.04;
        }
      } else if (next.mode && next.mode !== prevMode) {
        if (next.mode === 'satellite' || prevMode === 'satellite') {
          this.camInitialized = false;
        } else {
          this.camTransitionBoost = 1.1;
        }
      }
      this.lastViewOffsetKey = '';
      this.updateSceneDataAttributes(true);
    }
  }

  public setTimeHours(t: number): void {
    this.simTimeHours = t;
    this.state.timeHours = t;
  }

  public getTimeHours(): number {
    return this.simTimeHours;
  }

  public getDebrisSimSec(): number {
    return this.debrisSimSec;
  }

  public resetDebrisSim(): void {
    this.debrisSimSec = 0;
    this.debrisSim.update(
      0,
      this.state.reducedMotion,
      this.camera.position,
      Boolean(this.state.visionaryMode)
    );
  }

  public setSpeedOverlayCallback(cb?: (items: ProjectedDebrisItem[]) => void): void {
    this.speedOverlayCb = cb;
  }

  public setDebrisSimSec(sec: number): void {
    this.debrisSimSec = Math.max(0, Math.min(SIM_TOTAL_DURATION_SEC, sec));
    if (this.state.sectionIndex === 6) {
      this.debrisSim.update(
        this.debrisSimSec,
        this.state.reducedMotion,
        this.camera.position,
        Boolean(this.state.visionaryMode)
      );
      if (!this.contextLost) {
        this.stepFrame(0);
      }
    }
  }

  public setOverlayPaused(paused: boolean): void {
    if (this.pausedByOverlay === paused) return;
    this.pausedByOverlay = paused;
    if (!paused && !this.tabHidden && !this.disposed) {
      this.lastPerfMs = performance.now();
      if (!this.frameId) this.scheduleNext();
    }
  }

  public resetCamera(): void {
    this.orbitYaw = 0.24;
    this.orbitPitch = 0.2;
    this.orbitZoom = 1.0;
    this.satYaw = 0.56;
    this.satPitch = 0.28;
    this.satZoom = 1.24;
    this.satPanX = 0;
    this.satPanY = 0;
    this.encYaw = 0.22;
    this.encPitch = 0.24;
    this.encZoom = 1.0;
    this.encPanX = 0;
    this.encPanY = 0;
    this.updateSceneDataAttributes(true);
  }

  public zoomBy(deltaFactor: number): void {
    if (this.state.sectionIndex === 1) {
      this.encZoom = clampZoom(this.encZoom * deltaFactor, 0.42, 2.4);
    } else if (this.state.mode === 'satellite') {
      this.satZoom = clampZoom(this.satZoom * deltaFactor, 0.45, 2.4);
    } else {
      this.orbitZoom = clampZoom(this.orbitZoom * deltaFactor, 0.58, 1.9);
    }
    this.updateSceneDataAttributes(true);
  }

  public panBy(dxPx: number, dyPx: number): void {
    if (this.state.sectionIndex === 1) {
      const s = 0.0085 * this.encZoom;
      this.encPanX = Math.max(-4.5, Math.min(4.5, this.encPanX - dxPx * s));
      this.encPanY = Math.max(-3.0, Math.min(3.0, this.encPanY + dyPx * s));
    } else if (this.state.mode === 'satellite') {
      const s = 0.0012 * this.satZoom;
      this.satPanX = Math.max(-0.9, Math.min(0.9, this.satPanX - dxPx * s));
      this.satPanY = Math.max(-0.7, Math.min(0.7, this.satPanY + dyPx * s));
    }
    this.updateSceneDataAttributes();
  }

  public rotateEarthBy(dx: number, dy: number): void {
    this.orbitYaw -= dx;
    this.orbitPitch = clampPitch(this.orbitPitch + dy, -1.25, 1.25);
    this.updateSceneDataAttributes();
  }

  public rotateSatelliteBy(dx: number, dy: number): void {
    this.satYaw -= dx;
    this.satPitch = clampPitch(this.satPitch + dy, -1.35, 1.35);
    this.updateSceneDataAttributes();
  }

  private updateSceneDataAttributes(force = false): void {
    const now = performance.now();
    if (!force && now - this.lastDatasetWriteMs < 120) return;
    this.lastDatasetWriteMs = now;
    this.container.dataset.cameraMode = this.state.mode;
    this.container.dataset.orbitYaw = this.orbitYaw.toFixed(2);
    this.container.dataset.orbitPitch = this.orbitPitch.toFixed(2);
    this.container.dataset.satYaw = this.satYaw.toFixed(2);
    this.container.dataset.satPitch = this.satPitch.toFixed(2);
    this.container.dataset.encYaw = this.encYaw.toFixed(2);
    this.container.dataset.encPitch = this.encPitch.toFixed(2);
    this.container.dataset.panX = (
      this.state.sectionIndex === 1 ? this.encPanX : this.satPanX
    ).toFixed(2);
    this.container.dataset.panY = (
      this.state.sectionIndex === 1 ? this.encPanY : this.satPanY
    ).toFixed(2);
    this.container.dataset.zoom = (
      this.state.sectionIndex === 1
        ? this.encZoom
        : this.state.mode === 'satellite'
          ? this.satZoom
          : this.orbitZoom
    ).toFixed(2);
  }

  private shouldIgnorePointerTarget(target: EventTarget | null): boolean {
    if (!(target instanceof Element)) return false;
    return Boolean(target.closest('button, input, label, select, textarea, a, [data-ui-panel]'));
  }

  private isInsideFreeViewZone(target: EventTarget | null): boolean {
    if (!(target instanceof Element)) return false;
    return Boolean(target.closest('[data-free-view-zone]'));
  }

  private handleContextMenu = (e: MouseEvent) => {
    if (this.isInsideFreeViewZone(e.target) && (this.state.sectionIndex === 1 || this.state.mode === 'satellite')) {
      e.preventDefault();
    }
  };

  private handlePointerDown = (e: PointerEvent) => {
    if (this.shouldIgnorePointerTarget(e.target)) return;
    const isFreeViewPage = this.state.sectionIndex === 1 || this.state.mode === 'satellite';
    if (isFreeViewPage && !this.isInsideFreeViewZone(e.target) && e.target !== this.renderer.domElement) {
      return;
    }
    this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.activePointers.size === 1) {
      const wantPan = isFreeViewPage && (e.button === 1 || e.button === 2 || e.shiftKey);
      this.pointerDrag = { x: e.clientX, y: e.clientY, mode: wantPan ? 'pan' : 'rotate' };
      this.renderer.domElement.style.cursor = 'grabbing';
    } else if (this.activePointers.size === 2) {
      const pts = [...this.activePointers.values()];
      this.lastPinchDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      this.lastPinchMid = { x: (pts[0].x + pts[1].x) * 0.5, y: (pts[0].y + pts[1].y) * 0.5 };
    }
  };

  private handlePointerMove = (e: PointerEvent) => {
    if (!this.activePointers.has(e.pointerId)) return;
    this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (this.activePointers.size === 2) {
      const pts = [...this.activePointers.values()];
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const mid = { x: (pts[0].x + pts[1].x) * 0.5, y: (pts[0].y + pts[1].y) * 0.5 };
      if (this.lastPinchDist > 8 && dist > 8) {
        this.zoomBy(this.lastPinchDist / dist);
      }
      if (this.lastPinchMid && (this.state.sectionIndex === 1 || this.state.mode === 'satellite')) {
        this.panBy(mid.x - this.lastPinchMid.x, mid.y - this.lastPinchMid.y);
      }
      this.lastPinchDist = dist;
      this.lastPinchMid = mid;
      return;
    }

    if (!this.pointerDrag) return;
    const dx = e.clientX - this.pointerDrag.x;
    const dy = e.clientY - this.pointerDrag.y;
    this.pointerDrag.x = e.clientX;
    this.pointerDrag.y = e.clientY;

    if (this.pointerDrag.mode === 'pan') {
      this.panBy(dx, dy);
      return;
    }

    const sens = 0.0068;
    if (this.state.sectionIndex === 1) {
      this.encYaw -= dx * sens * 1.1;
      this.encPitch = clampPitch(this.encPitch + dy * sens, -1.25, 1.25);
    } else if (this.state.mode === 'satellite') {
      // Full 360° free horizontal orbit & generous vertical pitch around Meghna-Sat 1
      this.satYaw -= dx * sens * 1.15;
      this.satPitch = clampPitch(this.satPitch + dy * sens, -1.35, 1.35);
    } else {
      this.orbitYaw -= dx * sens;
      this.orbitPitch = clampPitch(this.orbitPitch + dy * sens, -1.25, 1.25);
    }
    this.updateSceneDataAttributes();
  };

  private handlePointerUp = (e: PointerEvent) => {
    this.activePointers.delete(e.pointerId);
    if (this.activePointers.size === 0) {
      this.pointerDrag = null;
      this.lastPinchDist = 0;
      this.lastPinchMid = null;
      this.renderer.domElement.style.cursor = 'grab';
    } else {
      const remaining = [...this.activePointers.values()][0];
      this.pointerDrag = { x: remaining.x, y: remaining.y, mode: 'rotate' };
    }
  };

  private handleWheel = (e: WheelEvent) => {
    if (Math.abs(e.deltaY) < 1) return;
    if (this.shouldIgnorePointerTarget(e.target)) return;
    const inFreeView = this.isInsideFreeViewZone(e.target);
    if (this.state.sectionIndex === 1 || this.state.mode === 'satellite') {
      if (!inFreeView) return;
      e.preventDefault();
      this.zoomBy(e.deltaY > 0 ? 1.09 : 0.91);
      return;
    }
    if (this.state.sectionIndex === 6) {
      if (!inFreeView) return;
      e.preventDefault();
      this.zoomBy(e.deltaY > 0 ? 1.09 : 0.91);
      return;
    }
    if (this.state.sectionIndex > 0) return; // Allow normal page scrolling on lower sections
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      this.zoomBy(e.deltaY > 0 ? 1.08 : 0.92);
    }
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    const step = 0.14;
    if (e.key === 'ArrowLeft') {
      if (this.state.mode === 'satellite') this.satYaw += step;
      else this.orbitYaw += step;
      this.updateSceneDataAttributes();
    } else if (e.key === 'ArrowRight') {
      if (this.state.mode === 'satellite') this.satYaw -= step;
      else this.orbitYaw -= step;
      this.updateSceneDataAttributes();
    } else if (e.key === 'ArrowUp') {
      if (this.state.mode === 'satellite') this.satPitch = clampPitch(this.satPitch + step);
      else this.orbitPitch = clampPitch(this.orbitPitch + step);
      this.updateSceneDataAttributes();
    } else if (e.key === 'ArrowDown') {
      if (this.state.mode === 'satellite') this.satPitch = clampPitch(this.satPitch - step);
      else this.orbitPitch = clampPitch(this.orbitPitch - step);
      this.updateSceneDataAttributes();
    }
  };

  private handleResize = () => this.resize();

  private handleContextLost = (e: Event) => {
    e.preventDefault();
    this.contextLost = true;
  };

  private handleContextRestored = () => {
    this.contextLost = false;
  };

  private handleVisibilityChange = () => {
    this.tabHidden = document.hidden;
    if (this.tabHidden) {
      this.cancelScheduled();
    } else if (!this.disposed && !this.pausedByOverlay) {
      this.lastPerfMs = performance.now();
      this.scheduleNext();
    }
  };

  private bindEvents(): void {
    const c = this.renderer.domElement;
    window.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerUp);
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('wheel', this.handleWheel, { passive: false });
    window.addEventListener('contextmenu', this.handleContextMenu);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
    c.addEventListener('webglcontextlost', this.handleContextLost);
    c.addEventListener('webglcontextrestored', this.handleContextRestored);
    c.style.cursor = 'grab';
  }

  public resize(): void {
    if (this.disposed) return;
    this.viewportW = window.innerWidth;
    this.viewportH = window.innerHeight;
    const width = Math.max(1, this.container.clientWidth || this.viewportW);
    const height = Math.max(1, this.container.clientHeight || this.viewportH);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.lastViewOffsetKey = '';
  }

  private cancelScheduled(): void {
    if (!this.frameId) return;
    if (this.isRafId) cancelAnimationFrame(this.frameId);
    else window.clearTimeout(this.frameId);
    this.frameId = 0;
  }

  private scheduleNext(): void {
    if (this.disposed || this.tabHidden || this.pausedByOverlay) return;
    this.isRafId = true;
    this.frameId = requestAnimationFrame(() => this.tick());
  }

  private adaptPixelRatio(frameMs: number): void {
    this.emaFrameMs = this.emaFrameMs * 0.9 + frameMs * 0.1;
    const targetCap = this.isSoftwareGl
      ? 1.0
      : Math.min(window.devicePixelRatio || 1, this.maxPixelRatio);
    const minRatio = this.minPixelRatio;

    if (this.emaFrameMs > 24 && this.currentPixelRatio > minRatio) {
      this.slowFrameStreak += 1;
      this.fastFrameStreak = 0;
      if (this.slowFrameStreak >= 18) {
        this.slowFrameStreak = 0;
        const nextRatio = Math.max(minRatio, Number((this.currentPixelRatio - 0.15).toFixed(2)));
        if (nextRatio !== this.currentPixelRatio) {
          this.currentPixelRatio = nextRatio;
          this.renderer.setPixelRatio(nextRatio);
          this.resize();
        }
      }
    } else if (this.emaFrameMs < 13 && this.currentPixelRatio < targetCap) {
      this.fastFrameStreak += 1;
      this.slowFrameStreak = 0;
      if (this.fastFrameStreak >= 60) {
        this.fastFrameStreak = 0;
        const nextRatio = Math.min(targetCap, Number((this.currentPixelRatio + 0.15).toFixed(2)));
        if (nextRatio !== this.currentPixelRatio) {
          this.currentPixelRatio = nextRatio;
          this.renderer.setPixelRatio(nextRatio);
          this.resize();
        }
      }
    } else {
      this.slowFrameStreak = 0;
      this.fastFrameStreak = 0;
    }
  }

  private tick(): void {
    this.frameId = 0;
    if (this.disposed || this.tabHidden || this.pausedByOverlay) return;
    const now = performance.now();
    const rawMs = Math.max(1, now - this.lastPerfMs);
    const dt = Math.min(0.05, rawMs / 1000);
    this.lastPerfMs = now;
    this.elapsedSec += dt;

    // Advance orbital clock inside Three.js loop (zero React re-renders per frame)
    if (this.state.sectionIndex === 6) {
      const simSpeed = Math.max(0, Math.min(3, this.state.debrisSimSpeed ?? 1));
      if (simSpeed > 0) {
        this.debrisSimSec = Math.min(SIM_TOTAL_DURATION_SEC, this.debrisSimSec + dt * simSpeed);
      }
    } else if (this.state.isPlaying && this.state.satelliteSpeed > 0) {
      this.simTimeHours = (this.simTimeHours + (dt / 2.4) * this.state.satelliteSpeed) % 26;
    }

    if (!this.contextLost) {
      const renderStart = performance.now();
      this.stepFrame(dt);
      const renderMs = performance.now() - renderStart;
      this.adaptPixelRatio(Math.max(rawMs, renderMs));
    }
    this.scheduleNext();
  }

  private stepFrame(dt: number): void {
    const s = this.elapsedSec;
    const st = this.state;
    const calm = st.reducedMotion;
    const t = this.simTimeHours;
    const isDebrisSim = st.sectionIndex === 6;
    const burning = !isDebrisSim && st.burnPreview && t >= st.deadlineHour;
    const satRadius = burning ? BURN_ORBIT_RADIUS : BASE_ORBIT_RADIUS;

    // Deep space dark-indigo background matching the global gradient theme
    const targetClear = isDebrisSim ? 0x03030d : 0x040412;
    if (this.currentClearColor !== targetClear) {
      this.currentClearColor = targetClear;
      this.renderer.setClearColor(targetClear, 1);
    }

    // Remove extra distant planets from both 3D Earth views and Debris Simulation
    this.solarSystem.setPlanetsVisible(st.sectionIndex === 1);

    // Toggle isolated Debris Simulation visibility: Earth, Meghna-Sat 1, stars, nebula & debris
    this.debrisSim.group.visible = isDebrisSim;
    this.stars.visible = true;
    this.nebulaMesh.visible = true;
    this.solarSystem.group.visible = !isDebrisSim;
    this.satTrail.visible = !isDebrisSim;
    this.deb.group.visible = !isDebrisSim;
    this.debTrail.visible = !isDebrisSim;
    this.conjunctionWave.visible = !isDebrisSim;
    this.conjunctionLine.visible = !isDebrisSim;
    this.earth.markerPulse.visible = !isDebrisSim;

    // Realistic Earth rotation: locked to slow baseline sidereal drift (NEVER spins wildly under parked satellite POV)
    const earthDrift = isDebrisSim ? 0 : calm ? 0 : t * 0.012 + s * 0.002;
    const cloudExtra = isDebrisSim || calm ? 0 : s * 0.0045;
    this.earth.earthMesh.rotation.y = earthDrift;
    this.earth.cloudMesh.rotation.y = earthDrift + cloudExtra;
    this.earth.setCloudOffset(cloudExtra / (Math.PI * 2));
    if (!isDebrisSim) {
      this.solarSystem.update(s, dt, calm, this.camera.position);
    }

    // Meghna-Sat 1 & debris orbital positions (reuses exact same orbit law & models)
    const satPosArr = isDebrisSim
      ? getSimSatellitePos(this.debrisSimSec)
      : computeOrbitPoint(t, SAT_TANGENT, SAT_PERIOD_HOURS, satRadius);
    const satNextArr = isDebrisSim
      ? getSimSatelliteNextPos(this.debrisSimSec)
      : computeOrbitPoint(t + 0.015, SAT_TANGENT, SAT_PERIOD_HOURS, satRadius);
    const debPosArr = computeOrbitPoint(t, DEB_TANGENT, DEB_PERIOD_HOURS, BASE_ORBIT_RADIUS);

    _vA.set(satPosArr[0], satPosArr[1], satPosArr[2]);
    _vNext.set(satNextArr[0], satNextArr[1], satNextArr[2]);
    _vB.set(debPosArr[0], debPosArr[1], debPosArr[2]);

    // Build orthonormal satellite frame: +Z forward, +Y radial zenith, +X cross right
    _vUp.copy(_vA).normalize();
    _vForward.copy(_vNext).sub(_vA).normalize();
    _vRight.crossVectors(_vUp, _vForward).normalize();
    _vUp.crossVectors(_vForward, _vRight).normalize();

    // Parallax starfield & Milky Way nebula skybox streaming opposite to satellite velocity vector in Satellite POV
    const isSatPov = st.mode === 'satellite' && !isDebrisSim && st.sectionIndex !== 1;
    if (isSatPov) {
      const orbitAngle = (2 * Math.PI * (t - 26)) / SAT_PERIOD_HOURS;
      // Rotate skybox opposite orbital motion around orbit-normal (_vRight) so stars flow cleanly past spacecraft
      _vAxis.copy(_vRight).normalize();
      _qStarStream.setFromAxisAngle(_vAxis, -orbitAngle * 1.18 - (calm ? 0 : s * 0.018));
      _qNebulaStream.setFromAxisAngle(_vAxis, -orbitAngle * 0.72 - (calm ? 0 : s * 0.009));
      this.stars.quaternion.copy(_qStarStream);
      this.nebulaMesh.quaternion.copy(_qNebulaStream);
    } else {
      this.stars.rotation.set(0, calm ? 0 : s * 0.0028, 0);
      this.nebulaMesh.rotation.set(0, calm ? 0 : s * 0.0014, 0);
    }

    const satCollapsed = isDebrisSim && this.debrisSimSec >= SAT_COLLAPSE_SEC;
    this.sat.group.visible = !satCollapsed;
    this.sat.group.position.copy(_vA);
    this.sat.group.up.copy(_vUp);
    this.sat.group.lookAt(_vNext);

    // Update Satellite POV ego-motion indicators (nadir laser, ground-track swath markers, forward velocity chevron)
    this.satPovGroup.visible = isSatPov;
    if (isSatPov) {
      _vNadir.copy(_vA).normalize().multiplyScalar(1.005);
      this.nadirLineAttr.setXYZ(0, _vA.x, _vA.y, _vA.z);
      this.nadirLineAttr.setXYZ(1, _vNadir.x, _vNadir.y, _vNadir.z);
      this.nadirLineAttr.needsUpdate = true;

      this.nadirRing.position.copy(_vNadir);
      this.nadirRing.lookAt(0, 0, 0);
      const pulse = calm ? 1 : 0.94 + Math.sin(s * 4.2) * 0.1;
      this.nadirRing.scale.setScalar(pulse);

      // Scrolling swath markers along the satellite's exact ground track curving beneath the spacecraft
      const markerCount = this.swathMarkers.length;
      const stepHours = 0.022;
      const phaseOffset = ((t / stepHours) % 1 + 1) % 1;
      for (let i = 0; i < markerCount; i++) {
        const mHours = t + (i - 5 - phaseOffset) * stepHours;
        const p = computeOrbitPoint(mHours, SAT_TANGENT, SAT_PERIOD_HOURS, 1.006);
        const m = this.swathMarkers[i];
        _vSwathPos.set(p[0], p[1], p[2]);
        m.position.copy(_vSwathPos);
        _vTmp.copy(_vSwathPos).normalize();
        _qTilt.setFromUnitVectors(_vUpZero, _vTmp);
        m.quaternion.copy(_qTilt);
        // Align swath bar perpendicular to forward track
        const pAhead = computeOrbitPoint(mHours + 0.008, SAT_TANGENT, SAT_PERIOD_HOURS, 1.006);
        m.lookAt(pAhead[0], pAhead[1], pAhead[2]);
      }

      // Forward velocity vector chevron ahead of the spacecraft
      this.velChevron.position.copy(_vA).addScaledVector(_vForward, 0.24).addScaledVector(_vUp, -0.02);
      this.velChevron.up.copy(_vUp);
      _vTmp.copy(this.velChevron.position).add(_vForward);
      this.velChevron.lookAt(_vTmp);
      const chevScale = calm ? 1 : 0.95 + Math.sin(s * 5.0) * 0.09;
      this.velChevron.scale.setScalar(chevScale);
    }

    // Subtle burn plume animation
    this.sat.plumeGroup.visible = burning;
    if (burning) {
      const flick = calm ? 1 : 0.88 + Math.sin(s * 34) * 0.14;
      this.sat.plumeGroup.scale.set(1, 1, flick);
    }

    // Subtle navigation beacon brightness modulation
    const beaconMat = this.sat.beacon.material as THREE.MeshBasicMaterial;
    beaconMat.color.setHex(burning ? 0xffc26b : 0x7fd1bd);

    // Debris tumbling rotation (slows cleanly down with satellite speed)
    this.deb.group.position.copy(_vB);
    if (!calm && !isDebrisSim) {
      const rate = Math.max(0, Math.min(2, st.satelliteSpeed));
      this.deb.group.rotation.set(s * 0.85 * rate, s * 1.15 * rate, s * 0.4 * rate);
    }

    // Closed 360° orbit tubes are stationary great circles; soften satTrail slightly in close Satellite POV
    this.burnTrail.visible = !isDebrisSim && st.burnPreview;
    (this.satTrail.material as THREE.MeshBasicMaterial).opacity = isSatPov ? 0.32 : 0.9;

    if (isDebrisSim) {
      this.debrisSim.update(
        this.debrisSimSec,
        calm,
        this.camera.position,
        Boolean(st.visionaryMode)
      );
    }

    // Burn exhaust particle wake (smooth trailing plume along thrust vector)
    this.fireParticles.visible = burning;
    if (burning) {
      const fAttr = this.fireParticles.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < 110; i++) {
        const k = calm ? (i / 110) * 0.055 : ((i / 110 + s * 1.45) % 1) * 0.075;
        const p = computeOrbitPoint(t - k, SAT_TANGENT, SAT_PERIOD_HOURS, satRadius);
        const spread = k * 0.16;
        const jx = calm ? 0 : Math.sin(i * 17.1 + s * 5) * spread;
        const jy = calm ? 0 : Math.cos(i * 13.7 + s * 4) * spread;
        fAttr.setXYZ(i, p[0] + jx, p[1] + jy, p[2] + jx * 0.5);
      }
      fAttr.needsUpdate = true;
    }

    // Conjunction wave pulse ring & surface marker pulse
    const wavePhase = calm ? 0.45 : (s * 0.5) % 1;
    this.conjunctionWave.scale.setScalar(1 + wavePhase * 2.1);
    (this.conjunctionWave.material as THREE.MeshBasicMaterial).opacity = (1 - wavePhase) * 0.52;
    this.earth.markerPulse.scale.setScalar(1 + wavePhase * 1.9);
    (this.earth.markerPulse.material as THREE.MeshBasicMaterial).opacity = (1 - wavePhase) * 0.62;

    // Update Encounter & Uncertainty shells scene only when Data & Analytics view is active
    if (st.sectionIndex === 1) {
      const effMiss = st.missDistanceM + (st.burnPreview ? 650 : 0);
      const effSigma = st.sigmaM * (t < st.radarHour ? 1 : 0.6);
      // Animate Meghna-Sat 1 and debris+uncertainty shells directly along their intersecting orbital tracks
      const satA = calm ? -0.18 : Math.sin(s * 0.36) * 0.36 - 0.18;
      const debA = calm ? 0.12 : Math.sin(s * 0.36 + 0.55) * 0.42 + 0.12;
      this.encounterSat.group.position.set(
        Math.sin(satA) * 3.8,
        Math.sin(satA * 0.65) * 0.38,
        -Math.cos(satA) * 1.65 + 1.65
      );
      _vRiskTarget.set(
        Math.sin(debA) * 3.1 + 0.5 + (effMiss - 420) / 900,
        -Math.sin(debA * 1.15) * 0.95 + 0.25,
        Math.sin(debA * 0.7) * 2.1
      );
      this.riskGroup.position.lerp(_vRiskTarget, calm ? 1 : Math.min(1, dt * 8));
      const hitKey = `${effMiss.toFixed(0)}:${effSigma.toFixed(0)}:${calm ? 1 : 0}`;
      if (hitKey !== this.lastHitKey) {
        this.lastHitKey = hitKey;
        for (const shell of this.uncertaintyShells) {
          const mul = shell.userData.sigmaMul as number;
          shell.scale.setScalar(Math.max(0.08, (effSigma * mul) / 760));
        }
      }
      if (!calm) {
        this.encounterSat.group.rotation.y = s * 0.32;
        this.encounterDeb.group.rotation.set(s * 0.9, s * 1.1, s * 0.35);
        this.riskGroup.rotation.y = s * 0.2;
      }

      const est = estimateCollisionProbability(effMiss, effSigma);
      const hits = Math.min(200, est.hitsPerTenThousand);
      const hAttr = this.hitPoints.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < 200; i++) {
        if (i < hits) {
          const j = (i * 7919 + 4242) % 1000;
          const ix = j % 40;
          const iz = Math.floor(j / 40);
          const k = calm ? 0.5 : (s * 0.45 + i * 0.137) % 1;
          hAttr.setXYZ(i, (ix - 20) * 0.068, -0.82 + k * 0.85, (iz - 12.5) * 0.095);
        } else {
          hAttr.setXYZ(i, 0, -25, 0);
        }
      }
      hAttr.needsUpdate = true;
    }

    // Camera choreography across sections & modes
    const aspectScale = Math.max(1, 1.28 / this.camera.aspect);
    _vDesiredUp.set(0, 1, 0);
    _vDesiredLook.set(0, 0, 0);

    if (st.sectionIndex === 1) {
      // Data & Analytics large free view: full drag-rotate, pan, and zoom around encounter corridor
      const midX = 36 + _vRiskTarget.x * 0.32 + this.encPanX;
      const midY = 0.08 + this.encPanY;
      _vDesiredLook.set(midX, midY, 0);
      const baseDist = 6.2 * aspectScale * this.encZoom;
      const cosP = Math.cos(this.encPitch);
      _vDesiredPos.set(
        midX + Math.sin(this.encYaw) * cosP * baseDist,
        midY + Math.sin(this.encPitch) * baseDist,
        Math.cos(this.encYaw) * cosP * baseDist
      );
    } else if (st.mode === 'topdown') {
      // 2D Top-Down overhead view directly above Bangladesh / Meghna conjunction point
      _vDesiredPos
        .set(CONJUNCTION_POINT[0], CONJUNCTION_POINT[1], CONJUNCTION_POINT[2])
        .multiplyScalar(4.45 * aspectScale * this.orbitZoom);
      _vDesiredUp.set(SAT_TANGENT[0], SAT_TANGENT[1], SAT_TANGENT[2]).normalize();
    } else if (st.mode === 'satellite') {
      // ONBOARD CHASE / SATELLITE POV moving along orbital spline with banking/roll, foreground spacecraft & micro-vibration
      const activeSpeed = st.isPlaying ? Math.max(0, st.satelliteSpeed) : 0;
      const vibAmt = calm ? 0 : (burning ? 0.0085 : activeSpeed > 0 ? 0.0022 : 0.0005);
      const vibX = Math.sin(s * 37.3) * vibAmt;
      const vibY = Math.cos(s * 43.7) * vibAmt;

      // Look slightly ahead along the satellite's velocity vector so spacecraft sits in foreground over Earth's limb
      _vDesiredLook
        .copy(_vA)
        .addScaledVector(_vForward, 0.14)
        .addScaledVector(_vRight, this.satPanX)
        .addScaledVector(_vUp, this.satPanY - 0.04);

      const dist = 0.54 * this.satZoom;
      const cosP = Math.cos(this.satPitch);
      _vLocalOff.set(
        Math.sin(this.satYaw) * cosP * dist,
        Math.sin(this.satPitch) * dist,
        -Math.cos(this.satYaw) * cosP * dist
      );
      _vWorldOff
        .set(0, 0, 0)
        .addScaledVector(_vRight, _vLocalOff.x + vibX)
        .addScaledVector(_vUp, _vLocalOff.y + vibY)
        .addScaledVector(_vForward, _vLocalOff.z);
      _vDesiredPos.copy(_vA).add(_vWorldOff);

      // Subtle banking/roll into the orbital plane curvature & maneuvers
      const bankAngle = calm
        ? 0
        : Math.sin(s * 0.52) * 0.048 * Math.min(1.5, activeSpeed + 0.35) +
          (burning ? Math.sin(s * 5.8) * 0.032 : 0);
      _vDesiredUp
        .copy(_vUp)
        .applyAxisAngle(_vForward, bankAngle)
        .normalize();
    } else {
      // 3D Earth Orbit view centered on Asia / Bangladesh (-Z hemisphere at t=0)
      const baseAz = Math.PI + this.orbitYaw + (calm || st.sectionIndex > 0 ? 0 : s * 0.018);
      const baseEl = this.orbitPitch;
      const baseDist =
        (st.sectionIndex === 2
          ? 5.65
          : st.sectionIndex === 3
            ? 5.6
            : st.sectionIndex === 6
              ? 7.05
              : 6.9) *
        aspectScale *
        this.orbitZoom;
      _vDesiredPos.set(
        Math.sin(baseAz) * Math.cos(baseEl) * baseDist,
        Math.sin(baseEl) * baseDist,
        Math.cos(baseAz) * Math.cos(baseEl) * baseDist
      );
    }

    // Dynamic FOV kick in Satellite POV when passing close to debris or burning
    const distToDeb = _vA.distanceTo(_vB);
    const debProximity = Math.max(0, 1 - distToDeb / 0.85);
    const targetFov = isSatPov
      ? 42 + debProximity * 5.5 + (burning ? 3.2 : 0) + (st.isPlaying ? Math.min(2.2, st.satelliteSpeed * 1.1) : 0)
      : 42;
    const fovAlpha = calm || !this.camInitialized ? 1 : 1 - Math.exp(-5.0 * dt);
    const nextFov = this.currentFov + (targetFov - this.currentFov) * fovAlpha;
    if (Math.abs(nextFov - this.currentFov) > 0.02) {
      this.currentFov = nextFov;
      this.camera.fov = nextFov;
      this.camera.updateProjectionMatrix();
    }

    if (this.camTransitionBoost > 0) {
      this.camTransitionBoost = Math.max(0, this.camTransitionBoost - dt);
    }

    if (!this.camInitialized || calm) {
      this.camera.position.copy(_vDesiredPos);
      this.currentLook.copy(_vDesiredLook);
      this.currentUp.copy(_vDesiredUp);
      this.camInitialized = true;
    } else {
      // Smooth damped transition between Overview and Satellite POV without snapping
      const lambda =
        this.camTransitionBoost > 0
          ? 4.4
          : st.mode === 'satellite' || st.sectionIndex === 1
            ? 9.5
            : 4.5;
      const k = 1 - Math.exp(-lambda * dt);
      this.camera.position.lerp(_vDesiredPos, k);
      this.currentLook.lerp(_vDesiredLook, k);
      this.currentUp.lerp(_vDesiredUp, k).normalize();
    }

    this.camera.up.copy(this.currentUp);
    if (isDebrisSim && !calm) {
      const hitAge = this.debrisSimSec - SAT_COLLAPSE_SEC;
      if (hitAge >= 0 && hitAge < 0.85) {
        const mag = Math.pow(1 - hitAge / 0.85, 2.0) * 0.09;
        this.camera.position.x += Math.sin(s * 61.3) * mag;
        this.camera.position.y += Math.cos(s * 53.7) * mag;
      }
    }
    this.camera.lookAt(this.currentLook);

    // Keep Earth and orbital rings strictly in open corridors away from the sidebar and UI panels
    const vw = this.viewportW;
    const vh = this.viewportH;
    const sidebarPx = st.sidebarOffsetPx ?? 0;
    const sidebarShiftX = -sidebarPx * 0.5;
    let ox = 0;
    let oy = 0;
    let useOffset = true;
    if (st.mode === 'satellite') {
      // Satellites page free view: dead-center beside the sidebar
      ox = vw >= 1024 ? sidebarShiftX : 0;
      oy = 0;
    } else if (vw >= 1024 && st.sectionIndex === 1) {
      // Data & Analytics free view: dead-center beside the sidebar
      ox = sidebarShiftX;
      oy = 0;
    } else if (vw >= 1024 && st.sectionIndex === 2) {
      ox = sidebarShiftX;
      oy = -vh * 0.04;
    } else if (st.mode === 'orbit' && st.sectionIndex === 0) {
      ox = vw >= 1024 ? sidebarShiftX : 0;
      oy = vh * 0.145;
    } else if (isDebrisSim) {
      // Debris Simulation view: dead-center Earth + high-altitude incoming arcs beside Explore sidebar
      ox = vw >= 1024 ? sidebarShiftX : 0;
      oy = 0;
    } else if (vw >= 1024 && st.sectionIndex === 4) {
      ox = sidebarShiftX - (vw - sidebarPx) * 0.24;
      oy = 0;
    } else if (vw >= 1024 && st.sectionIndex === 3) {
      ox = sidebarShiftX;
      oy = 0;
    } else if (vw >= 1024 && sidebarPx > 0) {
      ox = sidebarShiftX;
      oy = 0;
    } else {
      useOffset = false;
    }
    const viewKey = useOffset ? `${vw}:${vh}:${ox.toFixed(1)}:${oy.toFixed(1)}` : 'clear';
    if (viewKey !== this.lastViewOffsetKey) {
      this.lastViewOffsetKey = viewKey;
      if (useOffset) this.camera.setViewOffset(vw, vh, ox, oy, vw, vh);
      else this.camera.clearViewOffset();
    }

    // Keep Earth shader Sun direction slightly leading camera for rich sunlit ocean glint
    _vTmp.copy(_sunPos).normalize();
    this.earth.updateSunDirection(_vTmp);

    this.renderer.render(this.scene, this.camera);

    // Zero-React-setState 3D-to-2D projection for Check Speed debris overlays
    if (this.speedOverlayCb) {
      if (isDebrisSim && st.speedCheckMode) {
        const w = this.container.clientWidth || this.viewportW;
        const h = this.container.clientHeight || this.viewportH;
        for (let i = 0; i < DEBRIS_SIM_ITEMS.length; i++) {
          const item = DEBRIS_SIM_ITEMS[i];
          const p = getDebrisPositionAt(item, this.debrisSimSec);
          _vProj.set(p[0], p[1], p[2]);
          _vProj.project(this.camera);
          const inFront = _vProj.z >= -1 && _vProj.z <= 1;
          const sx = (_vProj.x * 0.5 + 0.5) * w;
          const sy = (-_vProj.y * 0.5 + 0.5) * h;
          const entry = this.speedOverlayBuffer[i];
          entry.x = sx;
          entry.y = sy;
          entry.visible = inFront && sx >= -40 && sx <= w + 40 && sy >= -40 && sy <= h + 40;
          entry.simSec = this.debrisSimSec;
        }
        this.speedOverlayCb(this.speedOverlayBuffer);
      } else {
        let anyVisible = false;
        for (let i = 0; i < this.speedOverlayBuffer.length; i++) {
          if (this.speedOverlayBuffer[i].visible) {
            this.speedOverlayBuffer[i].visible = false;
            anyVisible = true;
          }
        }
        if (anyVisible) {
          this.speedOverlayCb(this.speedOverlayBuffer);
        }
      }
    }
  }

  public dispose(): void {
    this.disposed = true;
    this.cancelScheduled();

    const c = this.renderer.domElement;
    window.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerUp);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('wheel', this.handleWheel);
    window.removeEventListener('contextmenu', this.handleContextMenu);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    c.removeEventListener('webglcontextlost', this.handleContextLost);
    c.removeEventListener('webglcontextrestored', this.handleContextRestored);

    this.earth.dispose();
    this.solarSystem.dispose();
    this.sat.dispose();
    this.deb.dispose();
    this.encounterSat.dispose();
    this.encounterDeb.dispose();
    this.debrisSim.dispose();
    for (const d of this.disposables) d.dispose();

    this.renderer.dispose();
    if (c.parentElement === this.container) {
      this.container.removeChild(c);
    }
  }
}
