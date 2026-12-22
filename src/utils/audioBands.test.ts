import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampAudioTuning,
  computeAudioBands,
  createEmptyAudioBands,
  downsampleFrequencyBinsInto,
  smoothAudioBandsInto,
  smoothVisualizerBarsInto,
} from './audioBands';

test('clampAudioTuning bounds gain and smoothing safely', () => {
  assert.deepEqual(clampAudioTuning({ gain: 10, smoothing: 1.5 }), {
    gain: 3.0,
    smoothing: 0.95,
  });
  assert.deepEqual(clampAudioTuning({ gain: -1, smoothing: -0.2 }), {
    gain: 0.2,
    smoothing: 0.0,
  });
});

test('computeAudioBands handles empty FFT input safely', () => {
  const result = computeAudioBands(new Uint8Array(0));
  assert.deepEqual(result, { bass: 0, mid: 0, treble: 0, energy: 0 });
});

test('computeAudioBands separates bass, mid, and treble frequency ranges and applies gain', () => {
  const bins = new Uint8Array(128);
  // Bass range (0..11) at max
  for (let i = 0; i < 12; i++) bins[i] = 255;
  // Mid range (12..47) at half
  for (let i = 12; i < 48; i++) bins[i] = 127;
  // Treble range (48..107) at zero

  const bands = computeAudioBands(bins);
  assert.equal(bands.bass, 1);
  assert.ok(bands.mid > 0.45 && bands.mid < 0.55);
  assert.equal(bands.treble, 0);
  assert.ok(bands.energy > 0.6 && bands.energy < 0.7);

  const boosted = computeAudioBands(bins, 2.0);
  assert.ok(boosted.mid > 0.98);
});

test('smoothAudioBandsInto attacks faster than it releases and responds to smoothing slider', () => {
  const attack = createEmptyAudioBands();
  const peak = { bass: 1, mid: 1, treble: 1, energy: 1 };
  smoothAudioBandsInto(attack, peak, 1 / 60, 0.78);

  const release = { bass: 1, mid: 1, treble: 1, energy: 1 };
  const silence = createEmptyAudioBands();
  smoothAudioBandsInto(release, silence, 1 / 60, 0.78);

  assert.ok(attack.bass > 0.15);
  assert.ok(1 - release.bass < attack.bass);

  const snappy = createEmptyAudioBands();
  smoothAudioBandsInto(snappy, peak, 1 / 60, 0.1);
  assert.ok(snappy.bass > attack.bass);
});

test('downsampleFrequencyBinsInto maps FFT bins to normalized bars', () => {
  const emptyOut = new Float32Array(8).fill(0.5);
  downsampleFrequencyBinsInto(new Uint8Array(0), emptyOut);
  assert.equal(emptyOut[0], 0);

  const bins = new Uint8Array(128);
  bins[0] = 255;
  const out = new Float32Array(16);
  downsampleFrequencyBinsInto(bins, out);
  assert.equal(out[0], 1);
  assert.equal(out[15], 0);
});

test('smoothVisualizerBarsInto holds peaks above decaying bars', () => {
  const smoothed = new Float32Array([0.8]);
  const peaks = new Float32Array([0.8]);
  const silence = new Float32Array([0]);

  smoothVisualizerBarsInto(smoothed, peaks, silence, 0.05);
  assert.ok(peaks[0] >= smoothed[0]);
  assert.ok(peaks[0] < 0.8 && peaks[0] > 0.7);
});
