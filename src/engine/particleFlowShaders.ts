export const FULLSCREEN_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

export const FLUID_BASE_VERTEX = /* glsl */ `
  varying vec2 vUv;
  varying vec2 vL;
  varying vec2 vR;
  varying vec2 vT;
  varying vec2 vB;
  uniform vec2 uTexelSize;

  void main() {
    vUv = uv;
    vL = uv - vec2(uTexelSize.x, 0.0);
    vR = uv + vec2(uTexelSize.x, 0.0);
    vT = uv + vec2(0.0, uTexelSize.y);
    vB = uv - vec2(0.0, uTexelSize.y);
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

export const SPLAT_FRAGMENT = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D uTarget;
  uniform float uAspectRatio;
  uniform vec3 uColor;
  uniform vec2 uPointA;
  uniform vec2 uPointB;
  uniform float uRadius;
  uniform float uAdditive;

  float distToSegment(vec2 p, vec2 a, vec2 b) {
    vec2 pa = p - a;
    vec2 ba = b - a;
    float denom = max(dot(ba, ba), 1e-8);
    float h = clamp(dot(pa, ba) / denom, 0.0, 1.0);
    vec2 diff = pa - ba * h;
    diff.x *= uAspectRatio;
    return dot(diff, diff);
  }

  void main() {
    float d2 = distToSegment(vUv, uPointA, uPointB);
    float splat = exp(-d2 / max(uRadius * uRadius, 1e-6));
    vec3 base = texture2D(uTarget, vUv).xyz;
    vec3 added = uAdditive > 0.5 ? base + uColor * splat : mix(base, uColor, clamp(splat, 0.0, 1.0));
    gl_FragColor = vec4(added, 1.0);
  }
`;

export const CURL_FRAGMENT = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  varying vec2 vL;
  varying vec2 vR;
  varying vec2 vT;
  varying vec2 vB;
  uniform sampler2D uVelocity;

  void main() {
    float L = texture2D(uVelocity, vL).y;
    float R = texture2D(uVelocity, vR).y;
    float T = texture2D(uVelocity, vT).x;
    float B = texture2D(uVelocity, vB).x;
    float vorticity = R - L - T + B;
    gl_FragColor = vec4(0.5 * vorticity, 0.0, 0.0, 1.0);
  }
`;

export const VORTICITY_FRAGMENT = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  varying vec2 vL;
  varying vec2 vR;
  varying vec2 vT;
  varying vec2 vB;
  uniform sampler2D uVelocity;
  uniform sampler2D uCurl;
  uniform float uCurlStrength;
  uniform float uDt;

  void main() {
    float L = texture2D(uCurl, vL).x;
    float R = texture2D(uCurl, vR).x;
    float T = texture2D(uCurl, vT).x;
    float B = texture2D(uCurl, vB).x;
    float C = texture2D(uCurl, vUv).x;

    vec2 force = 0.5 * vec2(abs(T) - abs(B), abs(R) - abs(L));
    force /= length(force) + 0.0001;
    force *= uCurlStrength * C;
    force.y *= -1.0;

    vec2 vel = texture2D(uVelocity, vUv).xy;
    vel += force * uDt;
    vel = clamp(vel, -1000.0, 1000.0);
    gl_FragColor = vec4(vel, 0.0, 1.0);
  }
`;

export const DIVERGENCE_FRAGMENT = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  varying vec2 vL;
  varying vec2 vR;
  varying vec2 vT;
  varying vec2 vB;
  uniform sampler2D uVelocity;

  void main() {
    float L = texture2D(uVelocity, vL).x;
    float R = texture2D(uVelocity, vR).x;
    float T = texture2D(uVelocity, vT).y;
    float B = texture2D(uVelocity, vB).y;

    vec2 C = texture2D(uVelocity, vUv).xy;
    if (vL.x < 0.0) L = -C.x;
    if (vR.x > 1.0) R = -C.x;
    if (vT.y > 1.0) T = -C.y;
    if (vB.y < 0.0) B = -C.y;

    float div = 0.5 * (R - L + T - B);
    gl_FragColor = vec4(div, 0.0, 0.0, 1.0);
  }
`;

export const CLEAR_FRAGMENT = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D uTexture;
  uniform float uValue;

  void main() {
    gl_FragColor = uValue * texture2D(uTexture, vUv);
  }
`;

export const PRESSURE_FRAGMENT = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  varying vec2 vL;
  varying vec2 vR;
  varying vec2 vT;
  varying vec2 vB;
  uniform sampler2D uPressure;
  uniform sampler2D uDivergence;

  void main() {
    float L = texture2D(uPressure, vL).x;
    float R = texture2D(uPressure, vR).x;
    float T = texture2D(uPressure, vT).x;
    float B = texture2D(uPressure, vB).x;
    float div = texture2D(uDivergence, vUv).x;
    float pressure = (L + R + B + T - div) * 0.25;
    gl_FragColor = vec4(pressure, 0.0, 0.0, 1.0);
  }
`;

export const GRADIENT_SUBTRACT_FRAGMENT = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  varying vec2 vL;
  varying vec2 vR;
  varying vec2 vT;
  varying vec2 vB;
  uniform sampler2D uPressure;
  uniform sampler2D uVelocity;

  void main() {
    float L = texture2D(uPressure, vL).x;
    float R = texture2D(uPressure, vR).x;
    float T = texture2D(uPressure, vT).x;
    float B = texture2D(uPressure, vB).x;
    vec2 vel = texture2D(uVelocity, vUv).xy;
    vel.xy -= vec2(R - L, T - B);
    gl_FragColor = vec4(vel, 0.0, 1.0);
  }
`;

export const ADVECTION_FRAGMENT = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D uVelocity;
  uniform sampler2D uSource;
  uniform vec2 uTexelSize;
  uniform float uDt;
  uniform float uDissipation;

  void main() {
    vec2 coord = vUv - uDt * texture2D(uVelocity, vUv).xy * uTexelSize;
    vec4 result = texture2D(uSource, clamp(coord, 0.0, 1.0));
    gl_FragColor = result * uDissipation;
  }
`;

export const FLUID_DISPLAY_MASK_FRAGMENT = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D uDensity;

  void main() {
    vec3 c = texture2D(uDensity, vUv).rgb;
    float a = max(c.r, max(c.g, c.b));
    gl_FragColor = vec4(c, a);
  }
`;

export const SIMULATION_FRAGMENT = /* glsl */ `
  precision highp float;
  varying vec2 vUv;

  uniform sampler2D uCurrentPos;
  uniform sampler2D uOriginPos;
  uniform sampler2D uRandomTex;
  uniform sampler2D uFluidVelocity;
  uniform sampler2D uFluidDensity;
  uniform float uTime;
  uniform float uHz;
  uniform float uAudioBass;
  uniform float uAudioMid;
  uniform float uAudioTreble;
  uniform float uAudioEnergy;
  uniform mat4 uProjViewMatrix;
  uniform mat4 uModelMatrix;
  uniform mat4 uCameraWorldRot;

  // Analytic Bridson-style curl noise from three sine-sum potentials
  vec3 sinePotential(vec3 p) {
    float a = sin(p.x * 1.7 + p.y * 2.3) + cos(p.y * 1.9 + p.z * 2.9) + sin(p.z * 2.1 - p.x * 1.5);
    float b = cos(p.x * 2.3 - p.z * 1.7) + sin(p.y * 2.7 + p.x * 1.9) + cos(p.z * 1.5 + p.y * 2.5);
    float c = sin(p.y * 2.1 + p.z * 1.6) + cos(p.x * 2.5 + p.z * 2.2) + sin(p.x * 1.8 - p.y * 2.4);
    return vec3(a, b, c);
  }

  vec3 curlNoise(vec3 p) {
    const float e = 0.05;
    vec3 px0 = sinePotential(p - vec3(e, 0.0, 0.0));
    vec3 px1 = sinePotential(p + vec3(e, 0.0, 0.0));
    vec3 py0 = sinePotential(p - vec3(0.0, e, 0.0));
    vec3 py1 = sinePotential(p + vec3(0.0, e, 0.0));
    vec3 pz0 = sinePotential(p - vec3(0.0, 0.0, e));
    vec3 pz1 = sinePotential(p + vec3(0.0, 0.0, e));

    float x = (py1.z - py0.z) - (pz1.y - pz0.y);
    float y = (pz1.x - pz0.x) - (px1.z - px0.z);
    float z = (px1.y - px0.y) - (py1.x - py0.x);
    vec3 v = vec3(x, y, z);
    float l = length(v);
    return l > 1e-6 ? v / l : vec3(0.0, 1.0, 0.0);
  }

  // Sculpted organic hollow twisted ring SDF
  float sdfShape(vec3 p) {
    float len = length(p);
    if (len > 0.8) {
      return len - 0.7;
    }

    // Mirror depth axis for front/back symmetry with soft seam
    p.z = sqrt(p.z * p.z + 0.0215) - sqrt(0.012);

    // Rotate by normalized quaternion (0.5, 0.5, 0.5, 0.5): (x,y,z) -> (z,x,y)
    vec3 q = vec3(p.z, p.x, p.y);

    // Gentle organic twist along ring axis
    float twist = q.z * 1.6;
    float ct = cos(twist);
    float st = sin(twist);
    q.xy = mat2(ct, -st, st, ct) * q.xy;

    float ang = atan(q.y, q.x);
    float majorR = 0.25 + 0.032 * sin(ang * 2.0 + 0.4);
    float minorR = 0.088 + 0.022 * cos(ang * 3.0 - q.z * 4.0);
    float warpZ = q.z + 0.055 * sin(q.x * 5.2) * cos(q.y * 4.8);
    vec2 ringCoord = vec2(length(q.xy) - majorR, warpZ);
    float ring = length(ringCoord) - minorR;

    float lobes = 0.015 * sin(q.x * 9.5 + q.y * 6.0) * cos(q.z * 8.0 - q.x * 4.0);
    return ring + lobes;
  }

  vec3 sdfNormal(vec3 p) {
    const float h = 0.001;
    vec3 g = vec3(
      sdfShape(p + vec3(h, 0.0, 0.0)) - sdfShape(p - vec3(h, 0.0, 0.0)),
      sdfShape(p + vec3(0.0, h, 0.0)) - sdfShape(p - vec3(0.0, h, 0.0)),
      sdfShape(p + vec3(0.0, 0.0, h)) - sdfShape(p - vec3(0.0, 0.0, h))
    );
    float l = length(g);
    return l > 1e-6 ? g / l : vec3(0.0, 1.0, 0.0);
  }

  void main() {
    vec3 pos = texture2D(uCurrentPos, vUv).xyz;
    vec3 origin = texture2D(uOriginPos, vUv).xyz;

    if (length(pos) > 0.7) {
      pos /= 2.0;
    }

    // uCurlNoiseScale 1, uCurlTimeScale 0.5, uCurlNoiseSpeed 1 — boosted by mid frequencies
    float curlBoost = 1.0 + uAudioMid * 10.0;
    pos += curlNoise(pos * 0.1 + uTime * 0.05) * 1.0 * 0.0002 * uHz * curlBoost;

    vec3 gradient = sdfNormal(pos);
    float sdf = sdfShape(pos);

    // Subtle treble surface ripple and bass radial breathing target
    float trebleRipple = sin(pos.x * 24.0 + uTime * 9.0) * cos(pos.y * 20.0 - uTime * 7.0) * uAudioTreble * 0.014;
    float reactiveSdf = sdf - uAudioBass * 0.045 + trebleRipple;

    vec3 posDir = length(pos) > 1e-6 ? normalize(pos) : vec3(0.0, 1.0, 0.0);
    pos += cross(posDir, gradient) * 0.0005 * (1.0 + uAudioMid * 3.5);
    pos += posDir * uAudioBass * 0.008 * uHz;
    pos += -gradient * reactiveSdf * 0.5;
    pos += (origin - pos) * 0.0002 * uHz;

    // Mouse fluid advection in screen UV space
    vec4 worldPos = uModelMatrix * vec4(pos, 1.0);
    vec4 clipPos = uProjViewMatrix * worldPos;
    vec2 screenUV = (clipPos.xy / max(abs(clipPos.w), 1e-5)) * 0.5 + 0.5;
    float inBounds =
      step(0.0, screenUV.x) * step(screenUV.x, 1.0) *
      step(0.0, screenUV.y) * step(screenUV.y, 1.0);
    vec2 clampedUV = clamp(screenUV, 0.0, 1.0);
    vec2 fluidVel = texture2D(uFluidVelocity, clampedUV).xy;
    float fluidMask = texture2D(uFluidDensity, clampedUV).r * inBounds;

    vec3 flow = (uCameraWorldRot * vec4(fluidVel, 0.0, 0.0)).xyz;
    pos += flow * 0.0001 * uHz * 0.4 * fluidMask;

    gl_FragColor = vec4(pos, 1.0);
  }
`;

export const PARTICLES_VERTEX = /* glsl */ `
  attribute vec4 aRandom;

  uniform sampler2D uPositionTex;
  uniform float uPixelRatio;
  uniform float uAudioBass;
  uniform float uAudioTreble;
  uniform float uAudioEnergy;

  varying vec4 vRandom;
  varying float vScale;

  void main() {
    vRandom = aRandom;

    vec3 pos = texture2D(uPositionTex, position.xy).xyz;
    float scatter = 1.5 + uAudioTreble * 0.35;
    pos *= mix(1.0, scatter, pow(aRandom.y, 150.0));
    pos *= 1.0 + uAudioBass * 0.08;

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    float distToCamera = length(mvPosition.xyz);
    float scale = smoothstep(3.0, 15.0, distToCamera) * mix(0.5, 1.0, aRandom.z);
    vScale = scale;

    float viewDist = max(-mvPosition.z, 0.2);
    float pulseSize = 1.0 + uAudioEnergy * 0.55 + uAudioBass * 0.35;
    float pointSize = 0.04 * uPixelRatio * 2.0 * scale * pulseSize * (1000.0 / viewDist);
    gl_PointSize = clamp(pointSize, 1.0, 28.0);
    gl_Position = projectionMatrix * mvPosition;
  }
`;

export const PARTICLES_FRAGMENT = /* glsl */ `
  precision highp float;

  uniform sampler2D uMatcap;
  uniform float uTime;
  uniform float uAudioTreble;
  uniform float uAudioEnergy;

  varying vec4 vRandom;
  varying float vScale;

  vec3 blendSoftLight(vec3 base, vec3 blend) {
    return mix(
      sqrt(max(base, 0.0)) * (2.0 * blend - 1.0) + 2.0 * base * (1.0 - blend),
      2.0 * base * blend + base * base * (1.0 - 2.0 * blend),
      step(blend, vec3(0.5))
    );
  }

  vec3 blendOverlay(vec3 base, vec3 blend) {
    return mix(
      1.0 - 2.0 * (1.0 - base) * (1.0 - blend),
      2.0 * base * blend,
      step(base, vec3(0.5))
    );
  }

  void main() {
    if (vScale < 0.1) discard;

    vec2 centered = gl_PointCoord - 0.5;
    float r = length(centered);
    if (r > 0.5) discard;

    float angle = sin(uTime + vRandom.z * 20.0) * 0.5 + 1.0;
    float ca = cos(angle);
    float sa = sin(angle);
    vec2 rotUv = mat2(ca, -sa, sa, ca) * centered + 0.5;
    vec3 matcapColor = texture2D(uMatcap, clamp(rotUv, 0.0, 1.0)).rgb;

    vec3 baseGrey = vec3(mix(0.0, 0.2, vRandom.x));
    vec3 lavender = vec3(0.6, 0.45, 1.0);
    float lavenderExp = mix(36.0, 8.0, clamp(uAudioTreble * 1.15, 0.0, 1.0));
    vec3 color = mix(baseGrey, lavender, pow(vRandom.z, lavenderExp));

    float sparkle = 0.5 + (0.4 + sin(uTime * 4.0 + vRandom.y * 20.0)) * pow(vRandom.z, 10.0) * (2.5 + uAudioTreble * 2.0);
    color *= sparkle * (1.0 + uAudioEnergy * 0.85);

    // Slight soft circular attenuation for velvety additive overlap
    float falloff = smoothstep(0.5, 0.05, r);
    color = mix(color, blendSoftLight(color, matcapColor), 0.8);
    color = mix(color, blendOverlay(color, matcapColor), 0.2);

    gl_FragColor = vec4(color * falloff, 1.0);
  }
`;
