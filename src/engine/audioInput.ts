import {
  type AudioBands,
  type AudioTuning,
  DEFAULT_AUDIO_TUNING,
  clampAudioTuning,
  computeAudioBandsInto,
  createEmptyAudioBands,
  smoothAudioBandsInto,
} from '../utils/audioBands';

export class AudioInputController {
  private context: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private stream: MediaStream | null = null;
  private freqBins: Uint8Array<ArrayBuffer> = new Uint8Array(0);
  private readonly rawBands: AudioBands = createEmptyAudioBands();
  private readonly silentBands: AudioBands = createEmptyAudioBands();
  private tuning: AudioTuning = { ...DEFAULT_AUDIO_TUNING };
  private active = false;

  isActive(): boolean {
    return this.active;
  }

  getFrequencyBins(): Uint8Array {
    return this.freqBins;
  }

  setTuning(next: Partial<AudioTuning>): void {
    this.tuning = clampAudioTuning({ ...this.tuning, ...next });
    if (this.analyser) {
      this.analyser.smoothingTimeConstant = this.tuning.smoothing;
    }
  }

  getTuning(): AudioTuning {
    return { ...this.tuning };
  }

  async start(): Promise<void> {
    if (this.active) return;

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function'
    ) {
      throw new Error('Microphone input is not supported in this browser.');
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) {
      throw new Error('Web Audio API is unavailable in this browser.');
    }

    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
      },
    });

    try {
      const ctx = new AudioCtx();
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = this.tuning.smoothing;
      analyser.minDecibels = -85;
      analyser.maxDecibels = -18;

      const source = ctx.createMediaStreamSource(stream);
      source.connect(analyser);

      this.stream = stream;
      this.context = ctx;
      this.analyser = analyser;
      this.source = source;
      this.freqBins = new Uint8Array(analyser.frequencyBinCount);
      this.active = true;
    } catch (err) {
      stream.getTracks().forEach((track) => track.stop());
      throw err;
    }
  }

  sampleInto(out: AudioBands, dtSeconds: number): AudioBands {
    if (this.active && this.analyser && this.freqBins.length > 0) {
      this.analyser.getByteFrequencyData(this.freqBins);
      computeAudioBandsInto(this.freqBins, this.rawBands, this.tuning.gain);
      return smoothAudioBandsInto(out, this.rawBands, dtSeconds, this.tuning.smoothing);
    }
    return smoothAudioBandsInto(out, this.silentBands, dtSeconds, this.tuning.smoothing);
  }

  stop(): void {
    this.active = false;
    if (this.source) {
      this.source.disconnect();
      this.source = null;
    }
    if (this.analyser) {
      this.analyser.disconnect();
      this.analyser = null;
    }
    if (this.stream) {
      this.stream.getTracks().forEach((track) => track.stop());
      this.stream = null;
    }
    if (this.context) {
      void this.context.close().catch(() => {});
      this.context = null;
    }
    this.freqBins = new Uint8Array(0);
  }
}
