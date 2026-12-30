import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEBRIS_SIM_ITEMS,
  SAT_COLLAPSE_SEC,
  SIM_ATMOSPHERE_RADIUS,
  SIM_TOTAL_DURATION_SEC,
  computeDebrisSpeedTelemetry,
  dist3,
  evaluateDebrisSnapshot,
  getDebrisPositionAt,
  getSimSatellitePos,
  len3,
} from './debrisSimulation';
import { BASE_ORBIT_RADIUS } from './orbital';

test('Debris simulation defines 7 debris pieces with 1 satellite hit and 6 flyby misses', () => {
  assert.equal(DEBRIS_SIM_ITEMS.length, 7);
  const hits = DEBRIS_SIM_ITEMS.filter((d) => d.hitsSatellite);
  const misses = DEBRIS_SIM_ITEMS.filter((d) => !d.hitsSatellite);
  assert.equal(hits.length, 1);
  assert.equal(misses.length, 6);
  assert.equal(hits[0].satHitSec, SAT_COLLAPSE_SEC);
});

test('Zero debris hit Earth — all 7 stay safely above the atmosphere boundary throughout', () => {
  for (const item of DEBRIS_SIM_ITEMS) {
    let minR = Infinity;
    for (let t = 0; t <= SIM_TOTAL_DURATION_SEC; t += 0.05) {
      const r = len3(getDebrisPositionAt(item, t));
      if (r < minR) minR = r;
    }
    assert.ok(
      minR > SIM_ATMOSPHERE_RADIUS,
      `${item.id} must stay above atmosphere (${SIM_ATMOSPHERE_RADIUS} R⊕), got minR=${minR.toFixed(3)}`
    );
  }
});

test('Only DEB-02 intersects Meghna-Sat 1 exactly and all 6 other fragments miss clearly', () => {
  for (const item of DEBRIS_SIM_ITEMS) {
    if (item.hitsSatellite && item.satHitSec !== null) {
      const satPos = getSimSatellitePos(item.satHitSec);
      const debPos = getDebrisPositionAt(item, item.satHitSec);
      assert.ok(
        Math.abs(len3(satPos) - BASE_ORBIT_RADIUS) < 1e-6,
        'Satellite stays on Live Tracking orbit radius'
      );
      assert.ok(
        dist3(satPos, debPos) < 1e-5,
        `${item.id} must intersect Meghna-Sat 1 precisely at satHitSec=${item.satHitSec}`
      );
    } else {
      let minDist = Infinity;
      for (let t = 0; t <= SAT_COLLAPSE_SEC; t += 0.05) {
        const d = dist3(getDebrisPositionAt(item, t), getSimSatellitePos(t));
        if (d < minDist) minDist = d;
      }
      assert.ok(
        minDist > 0.25,
        `${item.id} must visibly miss the satellite (minDist=${minDist.toFixed(3)})`
      );
    }
  }
});

test('evaluateDebrisSnapshot transitions cleanly into impacted_sat at SAT_COLLAPSE_SEC', () => {
  const hitter = DEBRIS_SIM_ITEMS.find((d) => d.hitsSatellite)!;
  const early = evaluateDebrisSnapshot(hitter, 0.2);
  assert.equal(early.phase, 'approaching');
  assert.equal(early.satHitActive, false);

  const postSat = evaluateDebrisSnapshot(hitter, SAT_COLLAPSE_SEC + 0.35);
  assert.equal(postSat.satHitActive, true);
  assert.equal(postSat.phase, 'impacted_sat');
  assert.ok(postSat.satHitAge >= 0.34);
});

test('computeDebrisSpeedTelemetry reports LEO velocities and impact Δv loss for DEB-02', () => {
  const hitter = DEBRIS_SIM_ITEMS.find((d) => d.hitsSatellite)!;
  const misser = DEBRIS_SIM_ITEMS.find((d) => !d.hitsSatellite)!;

  const pre = computeDebrisSpeedTelemetry(hitter, 1.0);
  assert.equal(pre.impactOccurred, false);
  assert.equal(pre.deltaVLossKms, 0);
  assert.ok(pre.currentSpeedKms >= 12.0 && pre.currentSpeedKms <= 14.0);
  assert.equal(pre.currentSpeedKmh, Math.round(pre.currentSpeedKms * 3600));

  const post = computeDebrisSpeedTelemetry(hitter, SAT_COLLAPSE_SEC + 1.5);
  assert.equal(post.impactOccurred, true);
  assert.ok(post.deltaVLossKms > 3.5);
  assert.ok(post.currentSpeedKms < post.preImpactSpeedKms);
  assert.ok(Math.abs(post.currentSpeedKms - (post.postImpactSpeedKms ?? 0)) < 0.05);

  const flyby = computeDebrisSpeedTelemetry(misser, 4.1);
  assert.equal(flyby.impactOccurred, false);
  assert.equal(flyby.postImpactSpeedKms, null);
  assert.ok(flyby.currentSpeedKms >= 7.5 && flyby.currentSpeedKms <= 14.5);
});
