export type Vec3Tuple = [number, number, number];

export type CameraMode = 'orbit' | 'satellite' | 'topdown';

export const TEAM_INFO = {
  teamName: 'Supernova-21',
  authors: ['Rahib', 'Niloy', 'Salman'] as const,
  coAuthors: ['Ifty', 'Tanvir', 'Yousuf'] as const,
} as const;

export const ACTION_PC_THRESHOLD = 1e-4;
export const COMBINED_RADIUS_SQ = 100; // 10 m combined collision radius squared (illustration)
export const CONJUNCTION_HOUR = 26;
export const MIN_RADAR_DEADLINE_BUFFER_HOURS = 2;
export const DEFAULT_FLOOD_HOUR = 18;
export const EARTH_RADIUS = 1.0;
export const BASE_ORBIT_RADIUS = 1.32;
export const BURN_ORBIT_RADIUS = 1.44;
export const SAT_PERIOD_HOURS = 1.59;
export const DEB_PERIOD_HOURS = 1.62;

/**
 * Converts geographic longitude/latitude (degrees) to Cartesian coordinates
 * matching Three.js SphereGeometry UV mapping (prime meridian at u = 0.5 -> +X).
 */
export function vecFromLonLat(lonDeg: number, latDeg: number, radius = 1): Vec3Tuple {
  const phi = ((lonDeg + 180) * Math.PI) / 180;
  const theta = ((90 - latDeg) * Math.PI) / 180;
  return [
    -radius * Math.sin(theta) * Math.cos(phi),
    radius * Math.cos(theta),
    radius * Math.sin(theta) * Math.sin(phi),
  ];
}

export function dot3(a: Vec3Tuple, b: Vec3Tuple): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

export function projectTangentUnit(anchor: Vec3Tuple, direction: Vec3Tuple): Vec3Tuple {
  const k = dot3(direction, anchor);
  const ox = direction[0] - k * anchor[0];
  const oy = direction[1] - k * anchor[1];
  const oz = direction[2] - k * anchor[2];
  const len = Math.hypot(ox, oy, oz) || 1;
  return [ox / len, oy / len, oz / len];
}

/**
 * Predicted closest-approach anchor point directly over Bangladesh / Meghna delta (90°E, 24°N).
 */
export const CONJUNCTION_POINT: Vec3Tuple = vecFromLonLat(90, 24, 1);

/**
 * Tangent unit direction vectors for Meghna-Sat 1 and the debris fragment so they
 * intersect at CONJUNCTION_POINT when t = 26 hours.
 */
export const SAT_TANGENT: Vec3Tuple = projectTangentUnit(CONJUNCTION_POINT, [0.24, 0.9, -0.14]);
export const DEB_TANGENT: Vec3Tuple = projectTangentUnit(CONJUNCTION_POINT, [0.82, 0.25, 0.22]);

export function computeOrbitPoint(
  tHours: number,
  tangentDir: Vec3Tuple,
  periodHours: number,
  radius: number,
  anchor: Vec3Tuple = CONJUNCTION_POINT
): Vec3Tuple {
  const angle = (2 * Math.PI * (tHours - CONJUNCTION_HOUR)) / periodHours;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return [
    radius * (anchor[0] * c + tangentDir[0] * s),
    radius * (anchor[1] * c + tangentDir[1] * s),
    radius * (anchor[2] * c + tangentDir[2] * s),
  ];
}

export interface PcEstimate {
  pc: number;
  hitsPerTenThousand: number;
  aboveThreshold: boolean;
}

/**
 * Illustration model: circular isotropic 2D Gaussian error with 10 m combined radius.
 */
export function estimateCollisionProbability(missDistanceM: number, sigmaM: number): PcEstimate {
  const safeSigma = Math.max(1, sigmaM);
  const safeMiss = Math.max(0, missDistanceM);
  const raw = (COMBINED_RADIUS_SQ / (2 * safeSigma * safeSigma)) * Math.exp(-(safeMiss * safeMiss) / (2 * safeSigma * safeSigma));
  const pc = Math.min(1, Math.max(0, Number.isFinite(raw) ? raw : 0));
  return {
    pc,
    hitsPerTenThousand: Math.round(pc * 10000),
    aboveThreshold: pc >= ACTION_PC_THRESHOLD,
  };
}

export type VerdictKey = 'invalid' | 'stay' | 'wait' | 'move' | 'escalate';

export interface DecisionInput {
  pcRaw: string;
  radarHour: number;
  deadlineHour: number;
  currentHour: number;
  floodMapping: boolean;
}

export interface DecisionCheck {
  label: string;
  detail: string;
  tone: 'ok' | 'warn' | 'alert' | 'neutral';
}

export interface DecisionResult {
  key: VerdictKey;
  verdict: string;
  reason: string;
  checks: DecisionCheck[];
  valid: boolean;
}

export function evaluateDecision(input: DecisionInput): DecisionResult {
  const pc = parseFloat(input.pcRaw);
  const radar = Number.isFinite(input.radarHour) ? input.radarHour : 0;
  const deadline = Number.isFinite(input.deadlineHour) ? input.deadlineHour : 0;
  const t = input.currentHour;
  const flood = input.floodMapping;

  if (!Number.isFinite(pc) || pc < 0 || pc > 1) {
    return {
      key: 'invalid',
      verdict: 'Check the Pc',
      reason: 'Enter a number from 0 to 1.',
      checks: [],
      valid: false,
    };
  }

  const highRisk = pc >= ACTION_PC_THRESHOLD;
  const windowOpen = t <= deadline;
  const roomToWait = deadline - radar >= MIN_RADAR_DEADLINE_BUFFER_HOURS;
  const canWaitForRadar = t < radar && roomToWait;

  const checks: DecisionCheck[] = [
    {
      label: 'Risk',
      detail: highRisk
        ? `Pc (${pc.toExponential(1)}) is at or above 10⁻⁴ threshold`
        : `Pc (${pc.toExponential(1)}) is below 10⁻⁴ threshold`,
      tone: highRisk ? 'alert' : 'ok',
    },
    {
      label: 'Time',
      detail: windowOpen
        ? `Burn upload window is open (${Math.max(0, deadline - t).toFixed(1)} h left)`
        : 'Burn upload window is closed',
      tone: windowOpen ? 'ok' : 'alert',
    },
    {
      label: 'Radar',
      detail:
        t >= radar
          ? `Fresh radar update has arrived (hour ${radar})`
          : roomToWait
            ? `Update at hour ${radar} leaves ${(deadline - radar).toFixed(1)} h before deadline`
            : `Update at hour ${radar} comes too late to wait for`,
      tone: t >= radar ? 'ok' : roomToWait ? 'warn' : 'alert',
    },
    {
      label: 'Mission',
      detail: flood
        ? `Flood mapping at hour ${DEFAULT_FLOOD_HOUR} may be affected by a burn`
        : 'No scheduled mapping conflict',
      tone: flood ? 'warn' : 'neutral',
    },
  ];

  if (!highRisk) {
    return {
      key: 'stay',
      verdict: 'Stay',
      reason: 'Risk is below the threshold. Keep watching for new conjunction messages.',
      checks,
      valid: true,
    };
  }

  if (!windowOpen) {
    return {
      key: 'escalate',
      verdict: 'Escalate now',
      reason: 'Risk is high and the planned upload deadline has passed. Notify flight operations immediately.',
      checks,
      valid: true,
    };
  }

  if (canWaitForRadar) {
    return {
      key: 'wait',
      verdict: 'Wait for radar',
      reason: `Check again at hour ${radar}. At least ${MIN_RADAR_DEADLINE_BUFFER_HOURS} hours remain to upload before hour ${deadline}.`,
      checks,
      valid: true,
    };
  }

  return {
    key: 'move',
    verdict: 'Move',
    reason: `Upload the avoidance burn before hour ${deadline}.${flood ? ' Warn the flood mapping team.' : ''}`,
    checks,
    valid: true,
  };
}

export function formatTimelineStatus(tHours: number, radarHour: number, deadlineHour: number): string {
  const remaining = Math.max(0, CONJUNCTION_HOUR - tHours).toFixed(1);
  const phase =
    tHours < radarHour
      ? 'Waiting for fresh radar.'
      : tHours <= deadlineHour
        ? 'Radar is in; a burn can still be uploaded.'
        : 'The upload deadline has passed.';
  return `Hour ${tHours.toFixed(1)}. ${remaining} h to closest approach. ${phase}`;
}

export function formatElapsedClock(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export interface TimelineMark {
  hour: number;
  label: string;
  pct: number;
}

export function buildTimelineMarks(radarHour: number, deadlineHour: number): TimelineMark[] {
  const clampHour = (h: number) => Math.max(0, Math.min(CONJUNCTION_HOUR, h));
  return [
    { hour: 0, label: 'Alert', pct: 0 },
    { hour: clampHour(radarHour), label: 'Radar', pct: (clampHour(radarHour) / CONJUNCTION_HOUR) * 100 },
    { hour: clampHour(deadlineHour), label: 'Upload deadline', pct: (clampHour(deadlineHour) / CONJUNCTION_HOUR) * 100 },
    { hour: DEFAULT_FLOOD_HOUR, label: 'Flood mapping', pct: (DEFAULT_FLOOD_HOUR / CONJUNCTION_HOUR) * 100 },
    { hour: CONJUNCTION_HOUR, label: 'Closest approach', pct: 100 },
  ];
}

export function clampPitch(pitch: number, min = -1.35, max = 1.35): number {
  return Math.max(min, Math.min(max, pitch));
}

export function clampZoom(zoom: number, min = 0.52, max = 2.1): number {
  return Math.max(min, Math.min(max, zoom));
}

export const SPEED_MIN_NONZERO = 0.001;
export const SPEED_MAX = 4;

export const SPEED_PRESETS = [
  { label: '0.005×', value: 0.005 },
  { label: '0.02×', value: 0.02 },
  { label: '0.1×', value: 0.1 },
  { label: '0.5×', value: 0.5 },
  { label: '1×', value: 1 },
  { label: '3×', value: 3 },
] as const;

/**
 * Maps linear slider position [0..100] to logarithmic speed multiplier:
 * 0 -> 0 (frozen), 1 -> 0.001x (ultra-slow), ~83 -> 1.0x, 100 -> 4.0x.
 */
export function sliderToSpeed(sliderPos: number): number {
  const clamped = Math.max(0, Math.min(100, sliderPos));
  if (clamped <= 0) return 0;
  const t = (clamped - 1) / 99;
  const logMin = Math.log10(SPEED_MIN_NONZERO);
  const logMax = Math.log10(SPEED_MAX);
  const raw = Math.pow(10, logMin + t * (logMax - logMin));
  if (raw < 0.01) return Number(raw.toFixed(4));
  if (raw < 0.1) return Number(raw.toFixed(3));
  return Number(raw.toFixed(2));
}

export function speedToSlider(speed: number): number {
  if (!Number.isFinite(speed) || speed <= 0) return 0;
  const clamped = Math.max(SPEED_MIN_NONZERO, Math.min(SPEED_MAX, speed));
  const logMin = Math.log10(SPEED_MIN_NONZERO);
  const logMax = Math.log10(SPEED_MAX);
  const t = (Math.log10(clamped) - logMin) / (logMax - logMin);
  return Math.round(1 + t * 99);
}

export function formatSpeedLabel(speed: number): string {
  if (!Number.isFinite(speed) || speed <= 0) return '0× (paused)';
  if (speed < 0.01) return `${speed.toFixed(4)}×`;
  if (speed < 0.1) return `${speed.toFixed(3)}×`;
  if (speed < 1) return `${speed.toFixed(2)}×`;
  return `${speed.toFixed(speed % 1 === 0 ? 0 : 1)}×`;
}

export type AppPage =
  | 'homepage'
  | 'dashboard'
  | 'satellites'
  | 'tracking'
  | 'debris-sim'
  | 'analytics';

export type NavTarget = AppPage;

export interface ParsedRoute {
  page: AppPage;
  nav: NavTarget;
}

export function parseHashRoute(hash: string): ParsedRoute {
  const cleaned = hash.replace(/^#\/?/, '').trim().toLowerCase();
  switch (cleaned) {
    case 'dashboard':
      return { page: 'dashboard', nav: 'dashboard' };
    case 'satellites':
      return { page: 'satellites', nav: 'satellites' };
    case 'tracking':
    case 'live-tracking':
      return { page: 'tracking', nav: 'tracking' };
    case 'debris-sim':
    case 'debris-simulation':
      return { page: 'debris-sim', nav: 'debris-sim' };
    case 'analytics':
    case 'data-analytics':
      return { page: 'analytics', nav: 'analytics' };
    case 'team':
    case 'homepage':
    default:
      return { page: 'homepage', nav: 'homepage' };
  }
}

export function routeToHash(nav: NavTarget): string {
  switch (nav) {
    case 'homepage':
      return '#/team';
    case 'dashboard':
      return '#/dashboard';
    case 'satellites':
      return '#/satellites';
    case 'tracking':
      return '#/tracking';
    case 'debris-sim':
      return '#/debris-simulation';
    case 'analytics':
      return '#/analytics';
  }
}

/**
 * Returns 1 when Pc is valid and at or above the 10^-4 action threshold, otherwise 0.
 */
export function getAlertBadgeCount(pcRaw: string): number {
  const pc = parseFloat(pcRaw);
  if (!Number.isFinite(pc) || pc < 0 || pc > 1) return 0;
  return pc >= ACTION_PC_THRESHOLD ? 1 : 0;
}

export interface ChartPoint {
  x: number;
  pc: number;
}

export function buildPcVsMissSeries(sigmaM: number, steps = 40): ChartPoint[] {
  const pts: ChartPoint[] = [];
  const maxMiss = 2000;
  for (let i = 0; i <= steps; i++) {
    const x = (i / steps) * maxMiss;
    pts.push({ x, pc: estimateCollisionProbability(x, sigmaM).pc });
  }
  return pts;
}

export function buildPcVsSigmaSeries(missDistanceM: number, steps = 40): ChartPoint[] {
  const pts: ChartPoint[] = [];
  const minSigma = 20;
  const maxSigma = 1500;
  for (let i = 0; i <= steps; i++) {
    const x = minSigma + (i / steps) * (maxSigma - minSigma);
    pts.push({ x, pc: estimateCollisionProbability(missDistanceM, x).pc });
  }
  return pts;
}

export interface MissionRecord {
  id: string;
  name: string;
  date: string;
  notes: string;
}

