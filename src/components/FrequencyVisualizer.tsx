import { useEffect, useRef } from 'react';
import type { ParticleFlowSceneHandle } from '../engine/particleFlowScene';
import {
  downsampleFrequencyBinsInto,
  smoothVisualizerBarsInto,
} from '../utils/audioBands';

interface FrequencyVisualizerProps {
  active: boolean;
  sceneHandleRef: React.RefObject<ParticleFlowSceneHandle | null>;
}

const BAR_COUNT = 28;
const CANVAS_WIDTH = 188;
const CANVAS_HEIGHT = 54;

export function FrequencyVisualizer({
  active,
  sceneHandleRef,
}: FrequencyVisualizerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const bassLabelRef = useRef<HTMLSpanElement | null>(null);
  const midLabelRef = useRef<HTMLSpanElement | null>(null);
  const highLabelRef = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    if (!active) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(CANVAS_WIDTH * dpr);
    canvas.height = Math.round(CANVAS_HEIGHT * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const rawBars = new Float32Array(BAR_COUNT);
    const smoothedBars = new Float32Array(BAR_COUNT);
    const peakCaps = new Float32Array(BAR_COUNT);

    let rafId = 0;
    let lastTime = performance.now();
    let lastLabelUpdate = 0;

    const draw = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      const handle = sceneHandleRef.current;
      const bins = handle ? handle.getFrequencyBins() : new Uint8Array(0);
      downsampleFrequencyBinsInto(bins, rawBars);
      smoothVisualizerBarsInto(smoothedBars, peakCaps, rawBars, dt);

      ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

      // Subtle hairline baseline
      ctx.fillStyle = '#2a2a2a';
      ctx.fillRect(0, CANVAS_HEIGHT - 1, CANVAS_WIDTH, 1);

      const gap = 3;
      const barWidth = (CANVAS_WIDTH - gap * (BAR_COUNT - 1)) / BAR_COUNT;
      const usableHeight = CANVAS_HEIGHT - 4;

      for (let i = 0; i < BAR_COUNT; i++) {
        const value = smoothedBars[i];
        const peak = peakCaps[i];
        const x = i * (barWidth + gap);
        const barHeight = Math.max(1.5, value * usableHeight);
        const y = CANVAS_HEIGHT - 1 - barHeight;

        // Blend crisp white-grey into Particle Flow accent lavender at higher amplitudes
        if (value > 0.55) {
          ctx.fillStyle = '#aa88ff';
        } else if (value > 0.28) {
          ctx.fillStyle = '#cfcfef';
        } else {
          ctx.fillStyle = '#8a8a8a';
        }
        ctx.fillRect(x, y, barWidth, barHeight);

        // 1px peak-hold cap
        if (peak > 0.06) {
          const peakY = Math.max(1, CANVAS_HEIGHT - 2 - peak * usableHeight);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(x, peakY, barWidth, 1);
        }
      }

      // Throttle numeric readout updates to ~10 Hz
      if (handle && now - lastLabelUpdate > 100) {
        lastLabelUpdate = now;
        const bands = handle.getAudioBands();
        if (bassLabelRef.current) {
          bassLabelRef.current.textContent = String(Math.round(bands.bass * 100)).padStart(2, '0');
        }
        if (midLabelRef.current) {
          midLabelRef.current.textContent = String(Math.round(bands.mid * 100)).padStart(2, '0');
        }
        if (highLabelRef.current) {
          highLabelRef.current.textContent = String(Math.round(bands.treble * 100)).padStart(2, '0');
        }
      }

      rafId = window.requestAnimationFrame(draw);
    };

    rafId = window.requestAnimationFrame(draw);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [active, sceneHandleRef]);

  if (!active) return null;

  return (
    <div
      className="pf-visualizer"
      data-testid="pf-visualizer"
      role="region"
      aria-label="Live microphone frequency spectrum"
    >
      <div className="pf-visualizer-header">
        <span className="text-[#aa88ff]">[spectrum]</span>
        <span className="tabular-nums text-[#8a8a8a]">
          L<span ref={bassLabelRef}>00</span> M<span ref={midLabelRef}>00</span> H
          <span ref={highLabelRef}>00</span>
        </span>
      </div>
      <canvas
        ref={canvasRef}
        className="block"
        style={{ width: `${CANVAS_WIDTH}px`, height: `${CANVAS_HEIGHT}px` }}
      />
    </div>
  );
}
