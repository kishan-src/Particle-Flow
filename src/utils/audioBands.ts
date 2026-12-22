export interface AudioBands {
  bass: number;
  mid: number;
  treble: number;
  energy: number;
}

export interface AudioTuning {
  gain: number;
  smoothing: number;
}

export const DEFAULT_AUDIO_TUNING: AudioTuning = {
  gain: 1.0,
  smoothing: 0.78,
};

export function clampAudioTuning(
  tuning: Partial<AudioTuning>,
): AudioTuning {
  const rawGain =
    typeof tuning.gain === 'number' && Number.isFinite(tuning.gain)
      ? tuning.gain
      : DEFAULT_AUDIO_TUNING.gain;
  const rawSmoothing =
    typeof tuning.smoothing === 'number' && Number.isFinite(tuning.smoothing)
      ? tuning.smoothing
      : DEFAULT_AUDIO_TUNING.smoothing;
  return {
    gain: Math.min(3.0, Math.max(0.2, rawGain)),
    smoothing: Math.min(0.95, Math.max(0.0, rawSmoothing)),
  };
}

export function createEmptyAudioBands(): AudioBands {
  return { bass: 0, mid: 0, treble: 0, energy: 0 };
}

function clamp01(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  if (value >= 1) return 1;
  return value;
}

function averageRange(
  bins: Uint8Array,
  startIdx: number,
  endIdx: number,
): number {
  const safeStart = Math.max(0, Math.min(startIdx, bins.length));
  const safeEnd = Math.max(safeStart, Math.min(endIdx, bins.length));
  if (safeEnd <= safeStart) return 0;

  let sum = 0;
  for (let i = safeStart; i < safeEnd; i++) {
    sum += bins[i];
  }
  return clamp01(sum / ((safeEnd - safeStart) * 255));
}

/**
 * Splits FFT frequency byte data (0..255) into normalized bass, mid, treble, and overall energy.
 */
export function computeAudioBandsInto(
  bins: Uint8Array,
  out: AudioBands,
  gain = 1.0,
): AudioBands {
  const len = bins.length;
  if (len === 0) {
    out.bass = 0;
    out.mid = 0;
    out.treble = 0;
    out.energy = 0;
    return out;
  }

  const safeGain = Number.isFinite(gain) ? Math.max(0, gain) : 1.0;
  const bassEnd = Math.max(1, Math.floor(len * 0.1));
  const midEnd = Math.max(bassEnd + 1, Math.floor(len * 0.38));
  const trebleEnd = Math.max(midEnd + 1, Math.floor(len * 0.85));

  const bass = clamp01(averageRange(bins, 0, bassEnd) * safeGain);
  const mid = clamp01(averageRange(bins, bassEnd, midEnd) * safeGain);
  const treble = clamp01(averageRange(bins, midEnd, trebleEnd) * safeGain);
  const energy = clamp01(bass * 0.5 + mid * 0.32 + treble * 0.18);

  out.bass = bass;
  out.mid = mid;
  out.treble = treble;
  out.energy = energy;
  return out;
}

export function computeAudioBands(bins: Uint8Array, gain = 1.0): AudioBands {
  return computeAudioBandsInto(bins, createEmptyAudioBands(), gain);
}

function dampChannel(
  current: number,
  target: number,
  dtSeconds: number,
  attackRate = 18,
  releaseRate = 5.5,
): number {
  const safeDt = Number.isFinite(dtSeconds) ? Math.max(0, Math.min(dtSeconds, 0.1)) : 0;
  const rate = target > current ? attackRate : releaseRate;
  const alpha = 1 - Math.exp(-rate * safeDt);
  return clamp01(current + (target - current) * alpha);
}

/**
 * Smooths audio bands in place with fast attack and smooth release driven by user smoothing (0..0.95).
 */
export function smoothAudioBandsInto(
  current: AudioBands,
  target: AudioBands,
  dtSeconds: number,
  smoothing = DEFAULT_AUDIO_TUNING.smoothing,
): AudioBands {
  const s = Math.min(0.95, Math.max(0, Number.isFinite(smoothing) ? smoothing : 0.78));
  // Lower smoothing = snappier response; higher smoothing = slower fluid drift.
  const attackRate = 4 + (1 - s) * 38;
  const releaseRate = 1.5 + (1 - s) * 18;
  current.bass = dampChannel(current.bass, target.bass, dtSeconds, attackRate, releaseRate);
  current.mid = dampChannel(current.mid, target.mid, dtSeconds, attackRate, releaseRate);
  current.treble = dampChannel(current.treble, target.treble, dtSeconds, attackRate, releaseRate);
  current.energy = dampChannel(current.energy, target.energy, dtSeconds, attackRate, releaseRate);
  return current;
}

/**
 * Downsamples raw FFT byte bins (0..255) into perceptually spaced 0..1 display bars (zero allocations).
 */
export function downsampleFrequencyBinsInto(
  bins: Uint8Array,
  outBars: Float32Array,
): Float32Array {
  const barCount = outBars.length;
  const binCount = bins.length;
  if (barCount === 0) return outBars;
  if (binCount === 0) {
    outBars.fill(0);
    return outBars;
  }

  const maxBin = Math.max(1, Math.floor(binCount * 0.85));
  for (let i = 0; i < barCount; i++) {
    // Quadratic perceptual spacing gives low frequencies more visual resolution.
    const t0 = i / barCount;
    const t1 = (i + 1) / barCount;
    const start = Math.floor(Math.pow(t0, 1.65) * maxBin);
    const rawEnd = Math.floor(Math.pow(t1, 1.65) * maxBin);
    const end = Math.min(binCount, Math.max(start + 1, rawEnd));

    let peak = 0;
    for (let j = start; j < end; j++) {
      if (bins[j] > peak) peak = bins[j];
    }
    outBars[i] = clamp01(peak / 255);
  }
  return outBars;
}

/**
 * Smooths bar heights and decays peak-hold caps in place.
 */
export function smoothVisualizerBarsInto(
  smoothed: Float32Array,
  peaks: Float32Array,
  target: Float32Array,
  dtSeconds: number,
): void {
  const len = Math.min(smoothed.length, peaks.length, target.length);
  const safeDt = Number.isFinite(dtSeconds) ? Math.max(0, Math.min(dtSeconds, 0.1)) : 0;
  const peakFall = safeDt * 0.55;

  for (let i = 0; i < len; i++) {
    const val = dampChannel(smoothed[i], target[i], safeDt, 26, 9);
    smoothed[i] = val;
    if (val >= peaks[i]) {
      peaks[i] = val;
    } else {
      peaks[i] = Math.max(val, peaks[i] - peakFall);
    }
  }
}
