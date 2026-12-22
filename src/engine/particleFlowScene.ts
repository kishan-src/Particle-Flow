import * as THREE from 'three';
import {
  CAMERA_BASE_POS,
  PARTICLE_SIM_SETTINGS,
  computeGazeTarget,
  createSoftMatcapDataUri,
  generateParticleBuffers,
  isSoftwareWebGL,
} from '../utils/particleFlowMath';
import {
  FULLSCREEN_VERTEX,
  PARTICLES_FRAGMENT,
  PARTICLES_VERTEX,
  SIMULATION_FRAGMENT,
} from './particleFlowShaders';
import { AudioInputController } from './audioInput';
import { FluidSimulation } from './fluidSim';
import {
  type AudioBands,
  type AudioTuning,
  createEmptyAudioBands,
} from '../utils/audioBands';

const _origin = new THREE.Vector3(0, 0, 0);
const _projView = new THREE.Matrix4();
const _camWorldRot = new THREE.Matrix4();
const _camInvWorld = new THREE.Matrix4();

export interface ParticleFlowSceneHandle {
  dispose: () => void;
  getParticleCount: () => number;
  toggleAudio: () => Promise<boolean>;
  stopAudio: () => void;
  isAudioActive: () => boolean;
  getFrequencyBins: () => Uint8Array;
  getAudioBands: () => AudioBands;
  setAudioTuning: (tuning: Partial<AudioTuning>) => void;
}

export function mountParticleFlowScene(canvas: HTMLCanvasElement): ParticleFlowSceneHandle {
  const isSoft = isSoftwareWebGL();
  const isMobile = window.innerWidth <= 760;

  let width = Math.max(1, window.innerWidth);
  let height = Math.max(1, window.innerHeight);

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: !isSoft,
    alpha: false,
    powerPreference: 'high-performance',
  });
  const pixelRatio = isSoft ? 1 : Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(pixelRatio);
  renderer.setSize(width, height, false);
  renderer.setClearColor(0x000000, 1);

  const gl = renderer.getContext();
  const isWebGL2 = renderer.capabilities.isWebGL2;
  const hasFloatFBO = isWebGL2 && !!gl.getExtension('EXT_color_buffer_float');
  const hasHalfFloatFBO =
    isWebGL2
      ? hasFloatFBO || !!gl.getExtension('EXT_color_buffer_half_float')
      : !!gl.getExtension('OES_texture_half_float');
  const hasHalfFloatLinear = !!gl.getExtension('OES_texture_half_float_linear');

  const simType: THREE.TextureDataType = hasFloatFBO
    ? THREE.FloatType
    : hasHalfFloatFBO
      ? THREE.HalfFloatType
      : THREE.UnsignedByteType;
  const fluidType: THREE.TextureDataType = hasHalfFloatFBO
    ? THREE.HalfFloatType
    : hasFloatFBO
      ? THREE.FloatType
      : THREE.UnsignedByteType;

  // Main scene & camera
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, width / height, 0.1, 1000);
  camera.position.set(CAMERA_BASE_POS.x, CAMERA_BASE_POS.y, CAMERA_BASE_POS.z);
  camera.lookAt(_origin);
  camera.updateMatrixWorld();

  // Particle group transform per brief
  const particleGroup = new THREE.Group();
  particleGroup.position.set(0.343, 0.16, -1);
  particleGroup.rotation.set(
    THREE.MathUtils.degToRad(-28.4),
    THREE.MathUtils.degToRad(390),
    THREE.MathUtils.degToRad(4.92),
  );
  particleGroup.scale.set(5, 5, 6);
  particleGroup.updateMatrixWorld(true);
  scene.add(particleGroup);

  // Build particle data textures
  const texSize = isMobile
    ? PARTICLE_SIM_SETTINGS.mobileSize
    : PARTICLE_SIM_SETTINGS.desktopSize;
  const { count, origins, uvPositions, randoms } =
    generateParticleBuffers(texSize);

  const originTexture = new THREE.DataTexture(
    origins,
    texSize,
    texSize,
    THREE.RGBAFormat,
    THREE.FloatType,
  );
  originTexture.minFilter = THREE.NearestFilter;
  originTexture.magFilter = THREE.NearestFilter;
  originTexture.wrapS = THREE.ClampToEdgeWrapping;
  originTexture.wrapT = THREE.ClampToEdgeWrapping;
  originTexture.needsUpdate = true;

  const randomTexture = new THREE.DataTexture(
    randoms,
    texSize,
    texSize,
    THREE.RGBAFormat,
    THREE.FloatType,
  );
  randomTexture.minFilter = THREE.NearestFilter;
  randomTexture.magFilter = THREE.NearestFilter;
  randomTexture.wrapS = THREE.ClampToEdgeWrapping;
  randomTexture.wrapT = THREE.ClampToEdgeWrapping;
  randomTexture.needsUpdate = true;

  const createPosTarget = () =>
    new THREE.WebGLRenderTarget(texSize, texSize, {
      type: simType,
      format: THREE.RGBAFormat,
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      wrapS: THREE.ClampToEdgeWrapping,
      wrapT: THREE.ClampToEdgeWrapping,
      depthBuffer: false,
      stencilBuffer: false,
    });

  let posRead = createPosTarget();
  let posWrite = createPosTarget();

  // Fluid simulation
  const fluid = new FluidSimulation(
    renderer,
    width,
    height,
    fluidType,
    hasHalfFloatLinear,
  );

  // Simulation fullscreen scene
  const simScene = new THREE.Scene();
  const simCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const simQuadGeo = new THREE.PlaneGeometry(2, 2);

  // Copy initial random origin into posRead
  const initMat = new THREE.ShaderMaterial({
    vertexShader: FULLSCREEN_VERTEX,
    fragmentShader: /* glsl */ `
      precision highp float;
      varying vec2 vUv;
      uniform sampler2D uTex;
      void main() {
        gl_FragColor = texture2D(uTex, vUv);
      }
    `,
    uniforms: { uTex: { value: originTexture } },
    depthTest: false,
    depthWrite: false,
  });
  const simQuad = new THREE.Mesh(simQuadGeo, initMat);
  simQuad.frustumCulled = false;
  simScene.add(simQuad);

  renderer.setRenderTarget(posRead);
  renderer.render(simScene, simCamera);
  renderer.setRenderTarget(posWrite);
  renderer.render(simScene, simCamera);
  renderer.setRenderTarget(null);

  const simMat = new THREE.ShaderMaterial({
    vertexShader: FULLSCREEN_VERTEX,
    fragmentShader: SIMULATION_FRAGMENT,
    uniforms: {
      uCurrentPos: { value: posRead.texture },
      uOriginPos: { value: originTexture },
      uRandomTex: { value: randomTexture },
      uFluidVelocity: { value: fluid.velocityTexture },
      uFluidDensity: { value: fluid.densityMaskTexture },
      uTime: { value: 0 },
      uHz: { value: 1 },
      uAudioBass: { value: 0 },
      uAudioMid: { value: 0 },
      uAudioTreble: { value: 0 },
      uAudioEnergy: { value: 0 },
      uProjViewMatrix: { value: new THREE.Matrix4() },
      uModelMatrix: { value: particleGroup.matrixWorld },
      uCameraWorldRot: { value: new THREE.Matrix4() },
    },
    depthTest: false,
    depthWrite: false,
  });
  simQuad.material = simMat;

  // Embedded 64x64 soft sphere matcap data URI
  const matcapUri = createSoftMatcapDataUri();
  const matcapImg = new Image();
  const matcapTexture = new THREE.Texture(matcapImg);
  matcapTexture.minFilter = THREE.LinearFilter;
  matcapTexture.magFilter = THREE.LinearFilter;
  matcapImg.onload = () => {
    matcapTexture.needsUpdate = true;
  };
  if (matcapUri) {
    matcapImg.src = matcapUri;
  }

  // Particle Points mesh
  const pointsGeo = new THREE.BufferGeometry();
  pointsGeo.setAttribute('position', new THREE.BufferAttribute(uvPositions, 3));
  pointsGeo.setAttribute('aRandom', new THREE.BufferAttribute(randoms, 4));
  // Ensure particles are never frustum-culled incorrectly
  pointsGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 20);

  const pointsMat = new THREE.ShaderMaterial({
    vertexShader: PARTICLES_VERTEX,
    fragmentShader: PARTICLES_FRAGMENT,
    uniforms: {
      uPositionTex: { value: posRead.texture },
      uPixelRatio: { value: pixelRatio },
      uMatcap: { value: matcapTexture },
      uTime: { value: 0 },
      uAudioBass: { value: 0 },
      uAudioTreble: { value: 0 },
      uAudioEnergy: { value: 0 },
    },
    transparent: true,
    depthTest: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const points = new THREE.Points(pointsGeo, pointsMat);
  points.frustumCulled = false;
  particleGroup.add(points);

  // Warm the first 6 simulation steps so the sculpted form is readable quickly
  // while still visibly breathing and converging over the opening moments.
  if (isSoft) {
    for (let i = 0; i < 6; i++) {
      _camInvWorld.copy(camera.matrixWorld).invert();
      _projView.multiplyMatrices(camera.projectionMatrix, _camInvWorld);
      _camWorldRot.extractRotation(camera.matrixWorld);
      simMat.uniforms.uCurrentPos.value = posRead.texture;
      simMat.uniforms.uFluidVelocity.value = fluid.velocityTexture;
      simMat.uniforms.uFluidDensity.value = fluid.densityMaskTexture;
      simMat.uniforms.uProjViewMatrix.value.copy(_projView);
      simMat.uniforms.uCameraWorldRot.value.copy(_camWorldRot);
      simMat.uniforms.uHz.value = 1.0;
      renderer.setRenderTarget(posWrite);
      renderer.render(simScene, simCamera);
      const tmp = posRead;
      posRead = posWrite;
      posWrite = tmp;
    }
    renderer.setRenderTarget(null);
  }

  // Audio reactivity state (zero allocations in loop)
  const audioInput = new AudioInputController();
  const audioBands = createEmptyAudioBands();

  // Pointer & gaze state
  let pointerX = width * 0.5;
  let pointerY = height * 0.5;
  let prevPointerX = pointerX;
  let prevPointerY = pointerY;
  let hasMoved = false;
  let contextLost = false;

  const onPointerMove = (e: PointerEvent) => {
    pointerX = e.clientX;
    pointerY = e.clientY;
    hasMoved = true;
  };

  const onTouchMove = (e: TouchEvent) => {
    if (e.touches.length > 0) {
      pointerX = e.touches[0].clientX;
      pointerY = e.touches[0].clientY;
      hasMoved = true;
    }
  };

  const onResize = () => {
    width = Math.max(1, window.innerWidth);
    height = Math.max(1, window.innerHeight);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    const pr = isSoft ? 1 : Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(pr);
    renderer.setSize(width, height, false);
    pointsMat.uniforms.uPixelRatio.value = pr;
    fluid.resize(width, height);
  };

  const onContextLost = (e: Event) => {
    e.preventDefault();
    contextLost = true;
  };

  const onContextRestored = () => {
    contextLost = false;
  };

  window.addEventListener('pointermove', onPointerMove, { passive: true });
  window.addEventListener('touchstart', onTouchMove, { passive: true });
  window.addEventListener('touchmove', onTouchMove, { passive: true });
  window.addEventListener('resize', onResize, { passive: true });
  canvas.addEventListener('webglcontextlost', onContextLost, false);
  canvas.addEventListener('webglcontextrestored', onContextRestored, false);

  let frameId = 0;
  let disposed = false;
  let lastTime = performance.now();
  let elapsed = 0;

  function afterDraw(cb: () => void) {
    if (disposed) return;
    if (isWebGL2) {
      const gl2 = gl as WebGL2RenderingContext;
      const sync = gl2.fenceSync(gl2.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl2.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl2.deleteSync(sync);
          return;
        }
        const status = sync && gl2.getSyncParameter(sync, gl2.SYNC_STATUS);
        if (status === gl2.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl2.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    } else {
      frameId = window.setTimeout(cb, 120);
    }
  }

  function tick() {
    if (disposed) return;
    const now = performance.now();
    const dt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;
    elapsed += dt;
    const hz = Math.max(0.25, dt * 60);

    if (!contextLost) {
      // 1. Update gaze camera with exponential smoothing
      const gaze = computeGazeTarget(pointerX, pointerY, width, height);
      const alpha = 1 - Math.pow(1 - PARTICLE_SIM_SETTINGS.gazeLerp, hz);
      camera.position.x += (gaze.x - camera.position.x) * alpha;
      camera.position.y += (gaze.y - camera.position.y) * alpha;
      camera.position.z += (gaze.z - camera.position.z) * alpha;
      camera.lookAt(_origin);
      camera.updateMatrixWorld();

      // 2. Fluid splat from pointer movement + simulation step
      if (hasMoved) {
        fluid.splatFromPointer(
          prevPointerX,
          prevPointerY,
          pointerX,
          pointerY,
          now,
          isMobile,
        );
        prevPointerX = pointerX;
        prevPointerY = pointerY;
      }
      fluid.step();

      // 2b. Sample microphone audio frequencies into reusable band struct
      audioInput.sampleInto(audioBands, dt);

      // 3. Particle ping-pong simulation pass
      _camInvWorld.copy(camera.matrixWorld).invert();
      _projView.multiplyMatrices(camera.projectionMatrix, _camInvWorld);
      _camWorldRot.extractRotation(camera.matrixWorld);

      simMat.uniforms.uCurrentPos.value = posRead.texture;
      simMat.uniforms.uFluidVelocity.value = fluid.velocityTexture;
      simMat.uniforms.uFluidDensity.value = fluid.densityMaskTexture;
      simMat.uniforms.uTime.value = elapsed;
      simMat.uniforms.uHz.value = hz;
      simMat.uniforms.uAudioBass.value = audioBands.bass;
      simMat.uniforms.uAudioMid.value = audioBands.mid;
      simMat.uniforms.uAudioTreble.value = audioBands.treble;
      simMat.uniforms.uAudioEnergy.value = audioBands.energy;
      simMat.uniforms.uProjViewMatrix.value.copy(_projView);
      simMat.uniforms.uModelMatrix.value.copy(particleGroup.matrixWorld);
      simMat.uniforms.uCameraWorldRot.value.copy(_camWorldRot);

      renderer.setRenderTarget(posWrite);
      renderer.render(simScene, simCamera);

      const swap = posRead;
      posRead = posWrite;
      posWrite = swap;

      // 4. Render particles to screen
      pointsMat.uniforms.uPositionTex.value = posRead.texture;
      pointsMat.uniforms.uTime.value = elapsed;
      pointsMat.uniforms.uAudioBass.value = audioBands.bass;
      pointsMat.uniforms.uAudioTreble.value = audioBands.treble;
      pointsMat.uniforms.uAudioEnergy.value = audioBands.energy;

      renderer.setRenderTarget(null);
      renderer.render(scene, camera);
    }

    if (isSoft) {
      afterDraw(tick);
    } else {
      frameId = window.requestAnimationFrame(tick);
    }
  }

  // Expose lightweight testable attributes without visible debug UI
  canvas.dataset.particleCount = String(count);
  canvas.dataset.webglMode = isSoft ? 'software' : 'hardware';
  canvas.dataset.audioActive = 'false';

  tick();

  return {
    getParticleCount: () => count,
    isAudioActive: () => audioInput.isActive(),
    getFrequencyBins: () => audioInput.getFrequencyBins(),
    getAudioBands: () => audioBands,
    setAudioTuning: (tuning: Partial<AudioTuning>) => {
      audioInput.setTuning(tuning);
    },
    toggleAudio: async () => {
      if (audioInput.isActive()) {
        audioInput.stop();
        canvas.dataset.audioActive = 'false';
        return false;
      }
      await audioInput.start();
      canvas.dataset.audioActive = 'true';
      return true;
    },
    stopAudio: () => {
      audioInput.stop();
      canvas.dataset.audioActive = 'false';
    },
    dispose: () => {
      disposed = true;
      audioInput.stop();
      canvas.dataset.audioActive = 'false';
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('touchstart', onTouchMove);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('resize', onResize);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      canvas.removeEventListener('webglcontextrestored', onContextRestored);

      fluid.dispose();
      posRead.dispose();
      posWrite.dispose();
      originTexture.dispose();
      randomTexture.dispose();
      matcapTexture.dispose();
      pointsGeo.dispose();
      pointsMat.dispose();
      simQuadGeo.dispose();
      initMat.dispose();
      simMat.dispose();
      renderer.dispose();
    },
  };
}
