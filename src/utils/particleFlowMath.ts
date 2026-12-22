import { PARTICLE_FLOW_STUDIES, DEFAULT_ARCHIVE_COUNT, type ParticleFlowStudy, type ParticleFlowTag } from './particleFlowData';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface SplatParams {
  radiusPx: number;
  radiusUv: number;
  forceMultiplier: number;
  shouldSplat: boolean;
}

export const CAMERA_BASE_POS: Vec3 = { x: -1.17, y: 0, z: 6 };

export const FLUID_SETTINGS = {
  simResolution: 256,
  dyeResolution: 512,
  velocityDissipation: 0.98,
  densityDissipation: 0.97,
  pressureDissipation: 0.95,
  pressureIterations: 5,
  curl: 30,
  dt: 1 / 60,
} as const;

export const PARTICLE_SIM_SETTINGS = {
  desktopSize: 512, // 262,144 particles
  mobileSize: 128, // 16,384 particles
  curlNoiseScale: 1.0,
  curlTimeScale: 0.5,
  curlNoiseSpeed: 1.0,
  mouseStrength: 0.4,
  gazeLerp: 0.05,
} as const;

export function clamp(value: number, min: number, max: number): number {
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

export function clampMap(
  value: number,
  inMin: number,
  inMax: number,
  outMin: number,
  outMax: number,
): number {
  if (inMax === inMin) return outMin;
  const t = clamp((value - inMin) / (inMax - inMin), 0, 1);
  return outMin + (outMax - outMin) * t;
}

export function computeSplatParams(
  moveLengthPx: number,
  isMobile: boolean,
): SplatParams {
  const safeLen = Number.isFinite(moveLengthPx) ? Math.max(0, moveLengthPx) : 0;
  const baseRadius = clampMap(safeLen, 0, 5, 0, 60) * 0.6;
  const radiusPx = baseRadius * (isMobile ? 0.8 : 1.0);
  const forceMultiplier = clampMap(safeLen, 0, 15, 0, 10);
  return {
    radiusPx,
    radiusUv: radiusPx / 200,
    forceMultiplier,
    shouldSplat: safeLen > 0.01,
  };
}

export function computeGazeTarget(
  mouseX: number,
  mouseY: number,
  width: number,
  height: number,
  base: Vec3 = CAMERA_BASE_POS,
): Vec3 {
  const w = width > 0 ? width : 1;
  const h = height > 0 ? height : 1;
  const nx = clamp((mouseX / w) * 2 - 1, -1, 1);
  const ny = clamp((mouseY / h) * 2 - 1, -1, 1);
  return {
    x: base.x + nx * -1,
    y: base.y + ny * 2,
    z: base.z,
  };
}

export function filterStudies(
  activeTag: ParticleFlowTag,
  studies: readonly ParticleFlowStudy[] = PARTICLE_FLOW_STUDIES,
): ParticleFlowStudy[] {
  if (activeTag === 'All') return [...studies];
  return studies.filter((study) => study.tags.includes(activeTag));
}

export function formatCounter(
  activeTag: ParticleFlowTag,
  filteredCount: number,
  defaultCount: number = DEFAULT_ARCHIVE_COUNT,
): string {
  const value = activeTag === 'All' ? defaultCount : filteredCount;
  return String(Math.max(0, value)).padStart(2, '0');
}

export function createSeededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateParticleBuffers(texSize: number, seed = 42): {
  count: number;
  origins: Float32Array;
  uvPositions: Float32Array;
  randoms: Float32Array;
} {
  const count = texSize * texSize;
  const origins = new Float32Array(count * 4);
  const uvPositions = new Float32Array(count * 3);
  const randoms = new Float32Array(count * 4);
  const rng = createSeededRandom(seed);

  for (let y = 0; y < texSize; y++) {
    for (let x = 0; x < texSize; x++) {
      const i = y * texSize + x;
      const i3 = i * 3;
      const i4 = i * 4;

      // Initial random positions uniform in [-1, 1]^3
      origins[i4] = rng() * 2 - 1;
      origins[i4 + 1] = rng() * 2 - 1;
      origins[i4 + 2] = rng() * 2 - 1;
      origins[i4 + 3] = 1;

      // Texture lookup UV stored in position.xy
      uvPositions[i3] = (x + 0.5) / texSize;
      uvPositions[i3 + 1] = (y + 0.5) / texSize;
      uvPositions[i3 + 2] = 0;

      // Per-particle random vec4 in [0, 1]
      randoms[i4] = rng();
      randoms[i4 + 1] = rng();
      randoms[i4 + 2] = rng();
      randoms[i4 + 3] = rng();
    }
  }

  return { count, origins, uvPositions, randoms };
}

/**
 * Pure JS mirror of the sculpted hollow twisted ring SDF used in the GPU simulation.
 * Used for mathematical verification and unit testing.
 */
export function sdfShapeJS(px: number, py: number, pz: number): number {
  const len = Math.hypot(px, py, pz);
  if (len > 0.8) return len - 0.7;

  // Mirror depth axis for smooth front/back symmetry
  const mz = Math.sqrt(pz * pz + 0.0215) - Math.sqrt(0.012);

  // Rotate by normalized quaternion (0.5, 0.5, 0.5, 0.5): (x, y, z) -> (z, x, y)
  let x = mz;
  let y = px;
  let z = py;

  // Subtle organic twist around Y axis
  const twist = z * 1.6;
  const ct = Math.cos(twist);
  const st = Math.sin(twist);
  const tx = x * ct - y * st;
  const ty = x * st + y * ct;
  x = tx;
  y = ty;

  // Bent hollow ring with soft organic lobes
  const majorR = 0.25 + 0.032 * Math.sin(Math.atan2(y, x) * 2.0 + 0.4);
  const minorR = 0.088 + 0.022 * Math.cos(Math.atan2(y, x) * 3.0 - z * 4.0);
  const warpZ = z + 0.055 * Math.sin(x * 5.2) * Math.cos(y * 4.8);
  const qx = Math.hypot(x, y) - majorR;
  const ring = Math.hypot(qx, warpZ) - minorR;

  const lobes =
    0.015 * Math.sin(x * 9.5 + y * 6.0) * Math.cos(z * 8.0 - x * 4.0);
  return ring + lobes;
}

/**
 * Build a deterministic 64x64 soft spherical grey matcap PNG data URI.
 * Pure TypeScript PNG encoder (works in browser and Node if needed).
 */
export function createSoftMatcapDataUri(): string {
  const size = 64;
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#555555';
      ctx.fillRect(0, 0, size, size);

      // Soft outer spherical shading
      const base = ctx.createRadialGradient(
        size * 0.5,
        size * 0.5,
        size * 0.05,
        size * 0.5,
        size * 0.5,
        size * 0.5,
      );
      base.addColorStop(0, '#c8c8c8');
      base.addColorStop(0.55, '#8c8c8c');
      base.addColorStop(0.85, '#4c4c4c');
      base.addColorStop(1, '#262626');
      ctx.fillStyle = base;
      ctx.fillRect(0, 0, size, size);

      // Soft off-center specular highlight
      const spec = ctx.createRadialGradient(
        size * 0.34,
        size * 0.3,
        0,
        size * 0.34,
        size * 0.3,
        size * 0.42,
      );
      spec.addColorStop(0, 'rgba(255, 255, 255, 0.92)');
      spec.addColorStop(0.35, 'rgba(220, 220, 230, 0.42)');
      spec.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = spec;
      ctx.fillRect(0, 0, size, size);

      // Subtle rim bounce
      const rim = ctx.createRadialGradient(
        size * 0.68,
        size * 0.72,
        0,
        size * 0.68,
        size * 0.72,
        size * 0.36,
      );
      rim.addColorStop(0, 'rgba(180, 170, 210, 0.25)');
      rim.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = rim;
      ctx.fillRect(0, 0, size, size);

      return canvas.toDataURL('image/png');
    }
  }
  return '';
}

export function isSoftwareWebGL(): boolean {
  if (typeof document === 'undefined') return false;
  const probe = document.createElement('canvas');
  const gl = probe.getContext('webgl2') || probe.getContext('webgl');
  if (!gl) return true;
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
  const gpu = String(gl.getParameter(param) || '');
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
}
