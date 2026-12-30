import {
  BASE_ORBIT_RADIUS,
  CONJUNCTION_HOUR,
  EARTH_RADIUS,
  SAT_PERIOD_HOURS,
  SAT_TANGENT,
  Vec3Tuple,
  computeOrbitPoint,
  vecFromLonLat,
} from './orbital';

export const SIM_EARTH_RADIUS = EARTH_RADIUS;
export const SIM_ATMOSPHERE_RADIUS = 1.13;
export const SIM_TOTAL_DURATION_SEC = 14.5;
export const SIM_HOURS_PER_SEC = 0.026;
export const SIM_SAT_START_HOUR = CONJUNCTION_HOUR - 0.14;
export const SAT_COLLAPSE_SEC = 5.2;

export const SIM_SPEED_PRESETS = [0, 0.5, 1, 2, 3] as const;

export interface DebrisSimItem {
  id: string;
  label: string;
  hitsSatellite: boolean;
  satHitSec: number | null;
  closestSec: number;
  startPos: Vec3Tuple;
  controlPos: Vec3Tuple;
  exitPos: Vec3Tuple;
  closestApproachRadius: number;
  passRegion: string;
  trajectoryType: string;
  missReason: string;
  trajectorySummary: string;
  colorHex: number;
  baseSpeedKms: number;
  postImpactSpeedKms: number | null;
  deltaVLossKms: number;
  massKg: number;
}

export interface DebrisSpeedTelemetry {
  preImpactSpeedKms: number;
  currentSpeedKms: number;
  currentSpeedKmh: number;
  deltaVLossKms: number;
  postImpactSpeedKms: number | null;
  impactOccurred: boolean;
  massKg: number;
}

export type DebrisPhase = 'approaching' | 'closest' | 'departing' | 'impacted_sat';

export interface DebrisSimSnapshot {
  pos: Vec3Tuple;
  radius: number;
  phase: DebrisPhase;
  satHitActive: boolean;
  satHitAge: number;
  passedClosest: boolean;
}

function add3(a: Vec3Tuple, b: Vec3Tuple): Vec3Tuple {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

function scale3(a: Vec3Tuple, s: number): Vec3Tuple {
  return [a[0] * s, a[1] * s, a[2] * s];
}

function sub3(a: Vec3Tuple, b: Vec3Tuple): Vec3Tuple {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function norm3(a: Vec3Tuple): Vec3Tuple {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
}

function quadBezier(p0: Vec3Tuple, p1: Vec3Tuple, p2: Vec3Tuple, u: number): Vec3Tuple {
  const m = 1 - u;
  return [
    m * m * p0[0] + 2 * m * u * p1[0] + u * u * p2[0],
    m * m * p0[1] + 2 * m * u * p1[1] + u * u * p2[1],
    m * m * p0[2] + 2 * m * u * p1[2] + u * u * p2[2],
  ];
}

export function dist3(a: Vec3Tuple, b: Vec3Tuple): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

export function len3(a: Vec3Tuple): number {
  return Math.hypot(a[0], a[1], a[2]);
}

/**
 * Computes Meghna-Sat 1's position in Debris Simulation mode using the exact
 * same orbital law, radius, and period as Live Tracking.
 */
export function getSimSatellitePos(simSec: number): Vec3Tuple {
  const clamped = Math.max(0, Math.min(SAT_COLLAPSE_SEC, simSec));
  const tHours = SIM_SAT_START_HOUR + clamped * SIM_HOURS_PER_SEC;
  return computeOrbitPoint(tHours, SAT_TANGENT, SAT_PERIOD_HOURS, BASE_ORBIT_RADIUS);
}

/**
 * Computes Meghna-Sat 1's forward look-target point along the same orbit.
 */
export function getSimSatelliteNextPos(simSec: number): Vec3Tuple {
  const clamped = Math.max(0, Math.min(SAT_COLLAPSE_SEC, simSec));
  const tHours = SIM_SAT_START_HOUR + clamped * SIM_HOURS_PER_SEC + 0.015;
  return computeOrbitPoint(tHours, SAT_TANGENT, SAT_PERIOD_HOURS, BASE_ORBIT_RADIUS);
}

/**
 * Unit tangent velocity direction of Meghna-Sat 1 at the exact moment of impact.
 */
export function getSimImpactVelocityDir(): Vec3Tuple {
  const p0 = getSimSatellitePos(SAT_COLLAPSE_SEC - 0.05);
  const p1 = getSimSatellitePos(SAT_COLLAPSE_SEC);
  return norm3(sub3(p1, p0));
}

const SAT_HIT_POS: Vec3Tuple = getSimSatellitePos(SAT_COLLAPSE_SEC);

interface RawFlybySpec {
  id: string;
  label: string;
  hitsSatellite: boolean;
  satHitSec: number | null;
  closestSec: number;
  startLon: number;
  startLat: number;
  startRadius: number;
  closestLon: number;
  closestLat: number;
  closestRadius: number;
  exitLon: number;
  exitLat: number;
  exitRadius: number;
  passRegion: string;
  trajectoryType: string;
  missReason: string;
  trajectorySummary: string;
  colorHex: number;
  baseSpeedKms: number;
  massKg: number;
}

/**
 * 7 incoming orbital debris objects:
 * - ZERO hit Earth (every trajectory stays cleanly above 1.13 R⊕ atmosphere boundary).
 * - ONLY DEB-02 intersects Meghna-Sat 1 directly at t = 5.2 s, destroying the satellite.
 * - The remaining 6 fly past Earth and Meghna-Sat 1 into deep space.
 */
const RAW_DEBRIS_SPECS: RawFlybySpec[] = [
  {
    id: 'DEB-01',
    label: 'Upper-stage fairing shard',
    hitsSatellite: false,
    satHitSec: null,
    closestSec: 4.1,
    startLon: 32,
    startLat: 36,
    startRadius: 3.15,
    closestLon: 62,
    closestLat: 26,
    closestRadius: 1.56,
    exitLon: 112,
    exitLat: 4,
    exitRadius: 3.25,
    passRegion: 'Arabian Sea → Bay of Bengal',
    trajectoryType: 'High western flyby',
    missReason: 'Passed above and west of Meghna-Sat 1 before continuing east over the Indian Ocean.',
    trajectorySummary: 'Curved west-to-east hyperbolic flyby staying comfortably above Earth’s atmosphere.',
    colorHex: 0xf2805c,
    baseSpeedKms: 9.4,
    massKg: 6.2,
  },
  {
    id: 'DEB-02',
    label: 'SL-16 bracket fragment',
    hitsSatellite: true,
    satHitSec: SAT_COLLAPSE_SEC,
    closestSec: SAT_COLLAPSE_SEC,
    startLon: 132,
    startLat: 18,
    startRadius: 3.05,
    closestLon: 90,
    closestLat: 24,
    closestRadius: BASE_ORBIT_RADIUS,
    exitLon: 48,
    exitLat: 30,
    exitRadius: 3.1,
    passRegion: 'South Asia (Direct Impact)',
    trajectoryType: 'Hypervelocity intercept',
    missReason: 'Direct collision with Meghna-Sat 1 at t = 5.2 s, causing catastrophic structural collapse.',
    trajectorySummary: 'Converged directly onto Meghna-Sat 1’s exact orbital coordinates, shattering the bus into drifting wreckage.',
    colorHex: 0xffd275,
    baseSpeedKms: 12.8,
    massKg: 14.5,
  },
  {
    id: 'DEB-03',
    label: 'Spent nozzle collar',
    hitsSatellite: false,
    satHitSec: null,
    closestSec: 6.4,
    startLon: 146,
    startLat: 48,
    startRadius: 3.28,
    closestLon: 114,
    closestLat: 36,
    closestRadius: 1.68,
    exitLon: 72,
    exitLat: 62,
    exitRadius: 3.35,
    passRegion: 'Northern Asia Arc',
    trajectoryType: 'High-latitude northern flyby',
    missReason: 'Steeper northern inclination kept it well clear of both Meghna-Sat 1 and the atmosphere.',
    trajectorySummary: 'High-inclination sweep curving north of the Himalayas and escaping back into high orbit.',
    colorHex: 0xf2805c,
    baseSpeedKms: 11.2,
    massKg: 4.8,
  },
  {
    id: 'DEB-04',
    label: 'Avionics panel shard',
    hitsSatellite: false,
    satHitSec: null,
    closestSec: 7.5,
    startLon: 40,
    startLat: -28,
    startRadius: 3.12,
    closestLon: 74,
    closestLat: -20,
    closestRadius: 1.64,
    exitLon: 126,
    exitLat: -34,
    exitRadius: 3.25,
    passRegion: 'Southern Indian Ocean',
    trajectoryType: 'Equatorial southern pass',
    missReason: 'Crossed the southern hemisphere far below Meghna-Sat 1’s latitude and orbital plane.',
    trajectorySummary: 'Wide southern arc passing safely past Earth’s sunlit limb without entering the atmosphere.',
    colorHex: 0xf2805c,
    baseSpeedKms: 8.6,
    massKg: 3.1,
  },
  {
    id: 'DEB-05',
    label: 'Thermal MLI canister',
    hitsSatellite: false,
    satHitSec: null,
    closestSec: 8.6,
    startLon: 52,
    startLat: 62,
    startRadius: 3.35,
    closestLon: 98,
    closestLat: 54,
    closestRadius: 1.82,
    exitLon: 148,
    exitLat: 40,
    exitRadius: 3.4,
    passRegion: 'Central Siberia → Pacific',
    trajectoryType: 'High-altitude polar skirt',
    missReason: 'Altitude separation of +0.50 R⊕ placed it far above Meghna-Sat 1’s orbital shell.',
    trajectorySummary: 'Fast elevated pass sweeping high above the northern hemisphere and out toward the Pacific.',
    colorHex: 0xf2805c,
    baseSpeedKms: 10.5,
    massKg: 2.4,
  },
  {
    id: 'DEB-06',
    label: 'Composite strut piece',
    hitsSatellite: false,
    satHitSec: null,
    closestSec: 9.8,
    startLon: 148,
    startLat: -18,
    startRadius: 3.22,
    closestLon: 124,
    closestLat: -2,
    closestRadius: 1.72,
    exitLon: 102,
    exitLat: -42,
    exitRadius: 3.3,
    passRegion: 'Maritime Southeast Asia',
    trajectoryType: 'Eastern oblique flyby',
    missReason: 'Eastern lead-angle offset carried it safely past Earth’s limb after the satellite breakup.',
    trajectorySummary: 'Curved oblique trajectory skimming high east of Indonesia before slingshotting south.',
    colorHex: 0xf2805c,
    baseSpeedKms: 13.4,
    massKg: 5.5,
  },
  {
    id: 'DEB-07',
    label: 'Propellant baffle scrap',
    hitsSatellite: false,
    satHitSec: null,
    closestSec: 11.1,
    startLon: 64,
    startLat: -42,
    startRadius: 3.38,
    closestLon: 98,
    closestLat: -36,
    closestRadius: 1.92,
    exitLon: 142,
    exitLat: -12,
    exitRadius: 3.42,
    passRegion: 'Eastern Indian Ocean',
    trajectoryType: 'Outer retrograde flyby',
    missReason: 'Large cross-track and altitude clearance kept it completely away from Earth and the satellite.',
    trajectorySummary: 'Outer deep-space curve passing smoothly past Australia’s horizon.',
    colorHex: 0xf2805c,
    baseSpeedKms: 7.9,
    massKg: 3.9,
  },
];

/**
 * Computes the quadratic Bezier control point so the curve passes through `midPoint` at u = 0.5.
 */
function controlPointForMid(start: Vec3Tuple, mid: Vec3Tuple, end: Vec3Tuple): Vec3Tuple {
  return [
    2 * mid[0] - 0.5 * (start[0] + end[0]),
    2 * mid[1] - 0.5 * (start[1] + end[1]),
    2 * mid[2] - 0.5 * (start[2] + end[2]),
  ];
}

export const DEBRIS_SIM_ITEMS: DebrisSimItem[] = RAW_DEBRIS_SPECS.map((spec) => {
  const startPos = vecFromLonLat(spec.startLon, spec.startLat, spec.startRadius);
  const midTarget: Vec3Tuple = spec.hitsSatellite
    ? SAT_HIT_POS
    : vecFromLonLat(spec.closestLon, spec.closestLat, spec.closestRadius);
  const exitPos = vecFromLonLat(spec.exitLon, spec.exitLat, spec.exitRadius);
  const controlPos = controlPointForMid(startPos, midTarget, exitPos);

  // Realistic partially inelastic momentum & structural-breakup speed loss for impacting debris
  // Using satellite bus mass ~145 kg and effective restitution/fragmentation drag factor
  const postImpactSpeedKms = spec.hitsSatellite
    ? Number((spec.baseSpeedKms * 0.655).toFixed(2))
    : null;
  const deltaVLossKms =
    postImpactSpeedKms !== null
      ? Number((spec.baseSpeedKms - postImpactSpeedKms).toFixed(2))
      : 0;

  return {
    id: spec.id,
    label: spec.label,
    hitsSatellite: spec.hitsSatellite,
    satHitSec: spec.satHitSec,
    closestSec: spec.closestSec,
    startPos,
    controlPos,
    exitPos,
    closestApproachRadius: spec.closestRadius,
    passRegion: spec.passRegion,
    trajectoryType: spec.trajectoryType,
    missReason: spec.missReason,
    trajectorySummary: spec.trajectorySummary,
    colorHex: spec.colorHex,
    baseSpeedKms: spec.baseSpeedKms,
    postImpactSpeedKms,
    deltaVLossKms,
    massKg: spec.massKg,
  };
});

/**
 * Computes real-time LEO velocity telemetry for a debris fragment at `simSec`,
 * including mild gravitational speed-up near perigee and realistic impact Δv loss
 * for DEB-02 upon colliding with Meghna-Sat 1 at `t = SAT_COLLAPSE_SEC`.
 */
export function computeDebrisSpeedTelemetry(
  item: DebrisSimItem,
  simSec: number
): DebrisSpeedTelemetry {
  const t = Math.max(0, Math.min(SIM_TOTAL_DURATION_SEC, simSec));
  const preImpact = item.baseSpeedKms;

  // Mild orbital gravity-assist bump peaking around closest approach (+0.45 km/s max)
  const distFromClosest = Math.abs(t - item.closestSec);
  const perigeeBoost = 0.35 * Math.exp(-(distFromClosest * distFromClosest) / 5.5);

  if (item.hitsSatellite && item.satHitSec !== null && item.postImpactSpeedKms !== null) {
    if (t < item.satHitSec) {
      const curr = Number((preImpact + perigeeBoost * 0.6).toFixed(2));
      return {
        preImpactSpeedKms: preImpact,
        currentSpeedKms: curr,
        currentSpeedKmh: Math.round(curr * 3600),
        deltaVLossKms: 0,
        postImpactSpeedKms: item.postImpactSpeedKms,
        impactOccurred: false,
        massKg: item.massKg,
      };
    }
    // Smooth momentum impulse deceleration over 0.38 s after collision
    const age = t - item.satHitSec;
    const decelRatio = 1 - Math.exp(-age / 0.14);
    const curr = Number(
      (preImpact - (preImpact - item.postImpactSpeedKms) * decelRatio).toFixed(2)
    );
    const lostSoFar = Number((preImpact - curr).toFixed(2));
    return {
      preImpactSpeedKms: preImpact,
      currentSpeedKms: curr,
      currentSpeedKmh: Math.round(curr * 3600),
      deltaVLossKms: lostSoFar > 0.05 ? lostSoFar : item.deltaVLossKms,
      postImpactSpeedKms: item.postImpactSpeedKms,
      impactOccurred: true,
      massKg: item.massKg,
    };
  }

  const curr = Number((preImpact + perigeeBoost).toFixed(2));
  return {
    preImpactSpeedKms: preImpact,
    currentSpeedKms: curr,
    currentSpeedKmh: Math.round(curr * 3600),
    deltaVLossKms: 0,
    postImpactSpeedKms: null,
    impactOccurred: false,
    massKg: item.massKg,
  };
}

/**
 * Evaluates a debris fragment's exact 3D position at `simSec`:
 * - Non-hitting debris smoothly fly from `startPos` past Earth (`mid` near `u = 0.5`) to `exitPos`.
 * - DEB-02 hits Meghna-Sat 1 precisely at `t = SAT_COLLAPSE_SEC`, then deflects outward away from Earth.
 */
export function getDebrisPositionAt(item: DebrisSimItem, simSec: number): Vec3Tuple {
  const t = Math.max(0, Math.min(SIM_TOTAL_DURATION_SEC, simSec));

  if (item.hitsSatellite && item.satHitSec !== null) {
    if (t <= item.satHitSec) {
      const u = t / item.satHitSec;
      const mid = scale3(add3(item.startPos, SAT_HIT_POS), 0.5);
      const midLen = len3(mid) || 1;
      const ctrl = scale3(mid, ((len3(item.startPos) + BASE_ORBIT_RADIUS) * 0.53) / midLen);
      return quadBezier(item.startPos, ctrl, SAT_HIT_POS, u);
    }
    const postDur = Math.max(0.1, SIM_TOTAL_DURATION_SEC - item.satHitSec);
    const u = (t - item.satHitSec) / postDur;
    // Deflect outward away from Earth so the ricochet never hits Earth
    const mid = scale3(add3(SAT_HIT_POS, item.exitPos), 0.5);
    const midLen = len3(mid) || 1;
    const ctrl = scale3(mid, Math.max(2.15, midLen * 1.15) / midLen);
    return quadBezier(SAT_HIT_POS, ctrl, item.exitPos, u);
  }

  const u = t / SIM_TOTAL_DURATION_SEC;
  return quadBezier(item.startPos, item.controlPos, item.exitPos, u);
}

export function evaluateDebrisSnapshot(item: DebrisSimItem, simSec: number): DebrisSimSnapshot {
  const t = Math.max(0, simSec);
  const pos = getDebrisPositionAt(item, t);
  const radius = len3(pos);
  const satHitActive = item.hitsSatellite && item.satHitSec !== null && t >= item.satHitSec;
  const satHitAge = satHitActive && item.satHitSec !== null ? t - item.satHitSec : -1;
  const passedClosest = t >= item.closestSec;

  const phase: DebrisPhase = satHitActive
    ? 'impacted_sat'
    : Math.abs(t - item.closestSec) <= 0.65
      ? 'closest'
      : passedClosest
        ? 'departing'
        : 'approaching';

  return {
    pos,
    radius,
    phase,
    satHitActive,
    satHitAge,
    passedClosest,
  };
}
