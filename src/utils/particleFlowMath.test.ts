import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clamp,
  clampMap,
  computeGazeTarget,
  computeSplatParams,
  filterStudies,
  formatCounter,
  generateParticleBuffers,
  sdfShapeJS,
} from './particleFlowMath';

test('clamp and clampMap bound outputs cleanly', () => {
  assert.equal(clamp(-5, 0, 10), 0);
  assert.equal(clamp(15, 0, 10), 10);
  assert.equal(clamp(4, 0, 10), 4);
  assert.equal(clampMap(2.5, 0, 5, 0, 60), 30);
  assert.equal(clampMap(100, 0, 5, 0, 60), 60);
  assert.equal(clampMap(-10, 0, 5, 0, 60), 0);
});

test('computeSplatParams follows desktop and mobile formulas', () => {
  const idle = computeSplatParams(0.005, false);
  assert.equal(idle.shouldSplat, false);

  const desktop = computeSplatParams(5, false);
  assert.equal(desktop.shouldSplat, true);
  assert.equal(desktop.radiusPx, 36);
  assert.equal(desktop.radiusUv, 36 / 200);
  assert.ok(Math.abs(desktop.forceMultiplier - 10 / 3) < 1e-6);

  const mobile = computeSplatParams(5, true);
  assert.ok(Math.abs(mobile.radiusPx - 36 * 0.8) < 1e-6);
});

test('computeGazeTarget maps cursor position relative to base camera', () => {
  const center = computeGazeTarget(500, 400, 1000, 800);
  assert.ok(Math.abs(center.x - -1.17) < 1e-6);
  assert.ok(Math.abs(center.y - 0) < 1e-6);
  assert.equal(center.z, 6);

  const rightBottom = computeGazeTarget(1000, 800, 1000, 800);
  assert.ok(Math.abs(rightBottom.x - -2.17) < 1e-6);
  assert.ok(Math.abs(rightBottom.y - 2) < 1e-6);
});

test('filterStudies and formatCounter behave accurately', () => {
  const sampleStudies = [
    {
      id: 'sample-fluid',
      titleLines: 'Sample\nfluid',
      subtitleLines: 'Test\nstudy',
      titleFlat: 'Sample / fluid',
      subtitleFlat: 'Test / study',
      videoUrl: 'https://example.com/fluid.mp4',
      tags: ['Fluids' as const, 'Particles' as const],
      notes: 'Test study',
    },
    {
      id: 'sample-light',
      titleLines: 'Sample\nlight',
      subtitleLines: 'Test\nstudy',
      titleFlat: 'Sample / light',
      subtitleFlat: 'Test / study',
      videoUrl: 'https://example.com/light.mp4',
      tags: ['Light' as const],
      notes: 'Test study',
    },
  ];

  assert.equal(filterStudies('All').length, 0);
  assert.equal(formatCounter('All', 0), '00');

  const all = filterStudies('All', sampleStudies);
  assert.equal(all.length, 2);
  assert.equal(formatCounter('All', all.length, sampleStudies.length), '02');

  const fluids = filterStudies('Fluids', sampleStudies);
  assert.equal(fluids.length, 1);
  assert.equal(fluids[0].id, 'sample-fluid');
  assert.equal(formatCounter('Fluids', fluids.length), '01');

  const audio = filterStudies('Audio', sampleStudies);
  assert.equal(audio.length, 0);
  assert.equal(formatCounter('Audio', audio.length), '00');
});

test('generateParticleBuffers creates deterministic unit-cube origins and UV grid', () => {
  const a = generateParticleBuffers(8, 123);
  const b = generateParticleBuffers(8, 123);
  assert.equal(a.count, 64);
  assert.deepEqual(a.origins, b.origins);
  assert.deepEqual(a.randoms, b.randoms);

  for (let i = 0; i < a.count; i++) {
    assert.ok(a.origins[i * 4] >= -1 && a.origins[i * 4] <= 1);
    assert.ok(a.origins[i * 4 + 1] >= -1 && a.origins[i * 4 + 1] <= 1);
    assert.ok(a.origins[i * 4 + 2] >= -1 && a.origins[i * 4 + 2] <= 1);
    assert.ok(a.uvPositions[i * 3] > 0 && a.uvPositions[i * 3] < 1);
    assert.ok(a.uvPositions[i * 3 + 1] > 0 && a.uvPositions[i * 3 + 1] < 1);
  }
});

test('sdfShapeJS returns positive outside sphere bound and symmetric across z', () => {
  assert.ok(sdfShapeJS(1.2, 0, 0) > 0.4);
  const front = sdfShapeJS(0.2, 0.3, 0.25);
  const back = sdfShapeJS(0.2, 0.3, -0.25);
  assert.ok(Math.abs(front - back) < 1e-6);
});
