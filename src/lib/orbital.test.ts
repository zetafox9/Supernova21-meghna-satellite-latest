import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CONJUNCTION_POINT,
  SAT_TANGENT,
  DEB_TANGENT,
  BASE_ORBIT_RADIUS,
  computeOrbitPoint,
  estimateCollisionProbability,
  evaluateDecision,
  formatElapsedClock,
  formatTimelineStatus,
  vecFromLonLat,
  buildTimelineMarks,
  sliderToSpeed,
  speedToSlider,
  formatSpeedLabel,
  parseHashRoute,
  routeToHash,
  getAlertBadgeCount,
  buildPcVsMissSeries,
  buildPcVsSigmaSeries,
} from './orbital';

test('vecFromLonLat matches Three.js SphereGeometry UV orientation', () => {
  const prime = vecFromLonLat(0, 0, 1);
  assert.ok(Math.abs(prime[0] - 1) < 1e-9);
  assert.ok(Math.abs(prime[1]) < 1e-9);
  assert.ok(Math.abs(prime[2]) < 1e-9);

  const east90 = vecFromLonLat(90, 0, 1);
  assert.ok(Math.abs(east90[0]) < 1e-9);
  assert.ok(Math.abs(east90[1]) < 1e-9);
  assert.ok(Math.abs(east90[2] - -1) < 1e-9);

  const northPole = vecFromLonLat(0, 90, 2);
  assert.ok(Math.abs(northPole[1] - 2) < 1e-9);
});

test('computeOrbitPoint preserves radius and converges at t = 26 hours', () => {
  const satAt26 = computeOrbitPoint(26, SAT_TANGENT, 1.59, BASE_ORBIT_RADIUS);
  const debAt26 = computeOrbitPoint(26, DEB_TANGENT, 1.62, BASE_ORBIT_RADIUS);

  for (let i = 0; i < 3; i++) {
    assert.ok(Math.abs(satAt26[i] - CONJUNCTION_POINT[i] * BASE_ORBIT_RADIUS) < 1e-9);
    assert.ok(Math.abs(debAt26[i] - CONJUNCTION_POINT[i] * BASE_ORBIT_RADIUS) < 1e-9);
  }

  const satMid = computeOrbitPoint(12.3, SAT_TANGENT, 1.59, BASE_ORBIT_RADIUS);
  const r = Math.hypot(satMid[0], satMid[1], satMid[2]);
  assert.ok(Math.abs(r - BASE_ORBIT_RADIUS) < 1e-9);
});

test('estimateCollisionProbability matches circular Gaussian formula and bounds', () => {
  const def = estimateCollisionProbability(420, 300);
  assert.equal(def.aboveThreshold, true);
  assert.ok(def.pc > 1.8e-4 && def.pc < 2.5e-4);
  assert.ok(def.hitsPerTenThousand >= 1 && def.hitsPerTenThousand <= 3);

  const cdm = estimateCollisionProbability(208, 150);
  assert.equal(cdm.aboveThreshold, true);
  assert.ok(cdm.pc > 8.3e-4 && cdm.pc < 8.7e-4);

  const far = estimateCollisionProbability(2000, 150);
  assert.equal(far.aboveThreshold, false);
  assert.ok(far.pc < 1e-6);

  const direct = estimateCollisionProbability(0, 2);
  assert.ok(direct.pc <= 1 && direct.pc > 0.99);
});

test('evaluateDecision covers all verdict states and flood warning', () => {
  const invalid = evaluateDecision({
    pcRaw: '1.5',
    radarHour: 5,
    deadlineHour: 14,
    currentHour: 0,
    floodMapping: true,
  });
  assert.equal(invalid.valid, false);
  assert.equal(invalid.key, 'invalid');
  assert.equal(invalid.verdict, 'Check the Pc');

  const stay = evaluateDecision({
    pcRaw: '0.00005',
    radarHour: 5,
    deadlineHour: 14,
    currentHour: 0,
    floodMapping: true,
  });
  assert.equal(stay.key, 'stay');
  assert.equal(stay.verdict, 'Stay');

  const wait = evaluateDecision({
    pcRaw: '0.00085',
    radarHour: 5,
    deadlineHour: 14,
    currentHour: 2,
    floodMapping: true,
  });
  assert.equal(wait.key, 'wait');
  assert.equal(wait.verdict, 'Wait for radar');

  const moveFlood = evaluateDecision({
    pcRaw: '0.00085',
    radarHour: 5,
    deadlineHour: 14,
    currentHour: 6,
    floodMapping: true,
  });
  assert.equal(moveFlood.key, 'move');
  assert.ok(moveFlood.reason.includes('Warn the flood mapping team.'));

  const moveNoBuffer = evaluateDecision({
    pcRaw: '0.00085',
    radarHour: 13,
    deadlineHour: 14,
    currentHour: 2,
    floodMapping: false,
  });
  assert.equal(moveNoBuffer.key, 'move');
  assert.ok(!moveNoBuffer.reason.includes('Warn the flood mapping team.'));

  const escalate = evaluateDecision({
    pcRaw: '0.00085',
    radarHour: 5,
    deadlineHour: 14,
    currentHour: 15,
    floodMapping: true,
  });
  assert.equal(escalate.key, 'escalate');
  assert.equal(escalate.verdict, 'Escalate now');
});

test('formatElapsedClock and timeline helpers format reliably', () => {
  assert.equal(formatElapsedClock(0), '0:00');
  assert.equal(formatElapsedClock(65.9), '1:05');
  assert.equal(formatElapsedClock(754), '12:34');

  const status = formatTimelineStatus(3, 5, 14);
  assert.ok(status.includes('Hour 3.0.'));
  assert.ok(status.includes('23.0 h to closest approach.'));
  assert.ok(status.includes('Waiting for fresh radar.'));

  const marks = buildTimelineMarks(5, 14);
  assert.equal(marks.length, 5);
  assert.equal(marks[0].pct, 0);
  assert.equal(marks[4].pct, 100);
});

test('logarithmic satellite speed helpers cover frozen, ultra-slow, normal, and fast rates', () => {
  assert.equal(sliderToSpeed(0), 0);
  assert.equal(speedToSlider(0), 0);
  assert.equal(sliderToSpeed(1), 0.001);
  assert.equal(sliderToSpeed(100), 4);
  assert.ok(sliderToSpeed(25) < 0.01 && sliderToSpeed(25) > 0.004);
  assert.ok(sliderToSpeed(55) > 0.04 && sliderToSpeed(55) < 0.15);

  const slider1x = speedToSlider(1);
  assert.ok(sliderToSpeed(slider1x) >= 0.9 && sliderToSpeed(slider1x) <= 1.1);

  assert.equal(formatSpeedLabel(0), '0× (paused)');
  assert.equal(formatSpeedLabel(0.0025), '0.0025×');
  assert.equal(formatSpeedLabel(0.05), '0.050×');
  assert.equal(formatSpeedLabel(0.5), '0.50×');
  assert.equal(formatSpeedLabel(1), '1×');
});

test('parseHashRoute and routeToHash map all 6 navigation destinations', () => {
  assert.deepEqual(parseHashRoute(''), { page: 'homepage', nav: 'homepage' });
  assert.deepEqual(parseHashRoute('#/'), { page: 'homepage', nav: 'homepage' });
  assert.deepEqual(parseHashRoute('#/homepage'), { page: 'homepage', nav: 'homepage' });
  assert.deepEqual(parseHashRoute('#/team'), { page: 'homepage', nav: 'homepage' });
  assert.deepEqual(parseHashRoute('#/dashboard'), { page: 'dashboard', nav: 'dashboard' });
  assert.deepEqual(parseHashRoute('#/satellites'), { page: 'satellites', nav: 'satellites' });
  assert.deepEqual(parseHashRoute('#/tracking'), { page: 'tracking', nav: 'tracking' });
  assert.deepEqual(parseHashRoute('#/live-tracking'), { page: 'tracking', nav: 'tracking' });
  assert.deepEqual(parseHashRoute('#/debris-sim'), { page: 'debris-sim', nav: 'debris-sim' });
  assert.deepEqual(parseHashRoute('#/debris-simulation'), { page: 'debris-sim', nav: 'debris-sim' });
  assert.deepEqual(parseHashRoute('#/analytics'), { page: 'analytics', nav: 'analytics' });
  assert.deepEqual(parseHashRoute('#/missions'), { page: 'homepage', nav: 'homepage' });
  assert.deepEqual(parseHashRoute('#/alerts'), { page: 'homepage', nav: 'homepage' });
  assert.deepEqual(parseHashRoute('#/unknown'), { page: 'homepage', nav: 'homepage' });

  assert.equal(routeToHash('homepage'), '#/team');
  assert.equal(routeToHash('dashboard'), '#/dashboard');
  assert.equal(routeToHash('satellites'), '#/satellites');
  assert.equal(routeToHash('tracking'), '#/tracking');
  assert.equal(routeToHash('debris-sim'), '#/debris-simulation');
  assert.equal(routeToHash('analytics'), '#/analytics');
});

test('getAlertBadgeCount returns 1 when Pc >= 1e-4 and 0 otherwise', () => {
  assert.equal(getAlertBadgeCount('0.00005'), 0);
  assert.equal(getAlertBadgeCount('0.000099'), 0);
  assert.equal(getAlertBadgeCount('0.0001'), 1);
  assert.equal(getAlertBadgeCount('0.00085'), 1);
  assert.equal(getAlertBadgeCount('abc'), 0);
  assert.equal(getAlertBadgeCount('2.0'), 0);
});

test('chart series builders use estimateCollisionProbability across expected ranges', () => {
  const missSeries = buildPcVsMissSeries(150, 20);
  assert.equal(missSeries.length, 21);
  assert.equal(missSeries[0].x, 0);
  assert.equal(missSeries[20].x, 2000);
  assert.ok(missSeries[0].pc > missSeries[20].pc);

  const sigmaSeries = buildPcVsSigmaSeries(208, 20);
  assert.equal(sigmaSeries.length, 21);
  assert.equal(sigmaSeries[0].x, 20);
  assert.equal(sigmaSeries[20].x, 1500);
  assert.equal(
    sigmaSeries[0].pc,
    estimateCollisionProbability(208, 20).pc
  );
});

