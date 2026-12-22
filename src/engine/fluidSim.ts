import * as THREE from 'three';
import { FLUID_SETTINGS, computeSplatParams } from '../utils/particleFlowMath';
import {
  ADVECTION_FRAGMENT,
  CLEAR_FRAGMENT,
  CURL_FRAGMENT,
  DIVERGENCE_FRAGMENT,
  FLUID_BASE_VERTEX,
  FLUID_DISPLAY_MASK_FRAGMENT,
  FULLSCREEN_VERTEX,
  GRADIENT_SUBTRACT_FRAGMENT,
  PRESSURE_FRAGMENT,
  SPLAT_FRAGMENT,
  VORTICITY_FRAGMENT,
} from './particleFlowShaders';

interface DoubleFBO {
  read: THREE.WebGLRenderTarget;
  write: THREE.WebGLRenderTarget;
  swap: () => void;
  dispose: () => void;
}

function createFBO(
  width: number,
  height: number,
  type: THREE.TextureDataType,
  filter: THREE.MagnificationTextureFilter,
): THREE.WebGLRenderTarget {
  return new THREE.WebGLRenderTarget(width, height, {
    type,
    format: THREE.RGBAFormat,
    minFilter: filter,
    magFilter: filter,
    wrapS: THREE.ClampToEdgeWrapping,
    wrapT: THREE.ClampToEdgeWrapping,
    depthBuffer: false,
    stencilBuffer: false,
  });
}

function createDoubleFBO(
  width: number,
  height: number,
  type: THREE.TextureDataType,
  filter: THREE.MagnificationTextureFilter,
): DoubleFBO {
  let fboA = createFBO(width, height, type, filter);
  let fboB = createFBO(width, height, type, filter);
  return {
    get read() {
      return fboA;
    },
    get write() {
      return fboB;
    },
    swap() {
      const tmp = fboA;
      fboA = fboB;
      fboB = tmp;
    },
    dispose() {
      fboA.dispose();
      fboB.dispose();
    },
  };
}

export class FluidSimulation {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.OrthographicCamera;
  private readonly quad: THREE.Mesh;
  private readonly quadGeo: THREE.PlaneGeometry;

  private readonly velocity: DoubleFBO;
  private readonly density: DoubleFBO;
  private readonly pressure: DoubleFBO;
  private readonly divergence: THREE.WebGLRenderTarget;
  private readonly curl: THREE.WebGLRenderTarget;
  private displayMask: THREE.WebGLRenderTarget;

  private readonly splatMat: THREE.ShaderMaterial;
  private readonly curlMat: THREE.ShaderMaterial;
  private readonly vorticityMat: THREE.ShaderMaterial;
  private readonly divergenceMat: THREE.ShaderMaterial;
  private readonly clearMat: THREE.ShaderMaterial;
  private readonly pressureMat: THREE.ShaderMaterial;
  private readonly gradSubMat: THREE.ShaderMaterial;
  private readonly advectionMat: THREE.ShaderMaterial;
  private readonly displayMat: THREE.ShaderMaterial;

  private readonly fboType: THREE.TextureDataType;
  private readonly fboFilter: THREE.MagnificationTextureFilter;

  private readonly simTexelSize: THREE.Vector2;
  private readonly dyeTexelSize: THREE.Vector2;
  private viewportWidth: number;
  private viewportHeight: number;
  private lastSplatTime = 0;

  constructor(
    renderer: THREE.WebGLRenderer,
    width: number,
    height: number,
    fboType: THREE.TextureDataType,
    linearFiltering: boolean,
  ) {
    this.renderer = renderer;
    this.viewportWidth = Math.max(1, width);
    this.viewportHeight = Math.max(1, height);
    this.fboType = fboType;
    this.fboFilter = linearFiltering ? THREE.LinearFilter : THREE.NearestFilter;

    this.scene = new THREE.Scene();
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quadGeo = new THREE.PlaneGeometry(2, 2);

    const simRes = FLUID_SETTINGS.simResolution;
    const dyeRes = FLUID_SETTINGS.dyeResolution;
    this.simTexelSize = new THREE.Vector2(1 / simRes, 1 / simRes);
    this.dyeTexelSize = new THREE.Vector2(1 / dyeRes, 1 / dyeRes);

    this.velocity = createDoubleFBO(simRes, simRes, this.fboType, this.fboFilter);
    this.density = createDoubleFBO(dyeRes, dyeRes, this.fboType, this.fboFilter);
    this.pressure = createDoubleFBO(simRes, simRes, this.fboType, THREE.NearestFilter);
    this.divergence = createFBO(simRes, simRes, this.fboType, THREE.NearestFilter);
    this.curl = createFBO(simRes, simRes, this.fboType, THREE.NearestFilter);
    this.displayMask = createFBO(
      Math.max(1, Math.floor(this.viewportWidth * 0.5)),
      Math.max(1, Math.floor(this.viewportHeight * 0.5)),
      this.fboType,
      this.fboFilter,
    );

    this.splatMat = new THREE.ShaderMaterial({
      vertexShader: FULLSCREEN_VERTEX,
      fragmentShader: SPLAT_FRAGMENT,
      uniforms: {
        uTarget: { value: null },
        uAspectRatio: { value: this.viewportWidth / this.viewportHeight },
        uColor: { value: new THREE.Vector3() },
        uPointA: { value: new THREE.Vector2() },
        uPointB: { value: new THREE.Vector2() },
        uRadius: { value: 0.05 },
        uAdditive: { value: 1 },
      },
      depthTest: false,
      depthWrite: false,
    });

    this.curlMat = new THREE.ShaderMaterial({
      vertexShader: FLUID_BASE_VERTEX,
      fragmentShader: CURL_FRAGMENT,
      uniforms: {
        uTexelSize: { value: this.simTexelSize },
        uVelocity: { value: null },
      },
      depthTest: false,
      depthWrite: false,
    });

    this.vorticityMat = new THREE.ShaderMaterial({
      vertexShader: FLUID_BASE_VERTEX,
      fragmentShader: VORTICITY_FRAGMENT,
      uniforms: {
        uTexelSize: { value: this.simTexelSize },
        uVelocity: { value: null },
        uCurl: { value: null },
        uCurlStrength: { value: FLUID_SETTINGS.curl },
        uDt: { value: FLUID_SETTINGS.dt },
      },
      depthTest: false,
      depthWrite: false,
    });

    this.divergenceMat = new THREE.ShaderMaterial({
      vertexShader: FLUID_BASE_VERTEX,
      fragmentShader: DIVERGENCE_FRAGMENT,
      uniforms: {
        uTexelSize: { value: this.simTexelSize },
        uVelocity: { value: null },
      },
      depthTest: false,
      depthWrite: false,
    });

    this.clearMat = new THREE.ShaderMaterial({
      vertexShader: FULLSCREEN_VERTEX,
      fragmentShader: CLEAR_FRAGMENT,
      uniforms: {
        uTexture: { value: null },
        uValue: { value: FLUID_SETTINGS.pressureDissipation },
      },
      depthTest: false,
      depthWrite: false,
    });

    this.pressureMat = new THREE.ShaderMaterial({
      vertexShader: FLUID_BASE_VERTEX,
      fragmentShader: PRESSURE_FRAGMENT,
      uniforms: {
        uTexelSize: { value: this.simTexelSize },
        uPressure: { value: null },
        uDivergence: { value: null },
      },
      depthTest: false,
      depthWrite: false,
    });

    this.gradSubMat = new THREE.ShaderMaterial({
      vertexShader: FLUID_BASE_VERTEX,
      fragmentShader: GRADIENT_SUBTRACT_FRAGMENT,
      uniforms: {
        uTexelSize: { value: this.simTexelSize },
        uPressure: { value: null },
        uVelocity: { value: null },
      },
      depthTest: false,
      depthWrite: false,
    });

    this.advectionMat = new THREE.ShaderMaterial({
      vertexShader: FULLSCREEN_VERTEX,
      fragmentShader: ADVECTION_FRAGMENT,
      uniforms: {
        uTexelSize: { value: this.simTexelSize },
        uVelocity: { value: null },
        uSource: { value: null },
        uDt: { value: FLUID_SETTINGS.dt },
        uDissipation: { value: FLUID_SETTINGS.velocityDissipation },
      },
      depthTest: false,
      depthWrite: false,
    });

    this.displayMat = new THREE.ShaderMaterial({
      vertexShader: FULLSCREEN_VERTEX,
      fragmentShader: FLUID_DISPLAY_MASK_FRAGMENT,
      uniforms: {
        uDensity: { value: null },
      },
      depthTest: false,
      depthWrite: false,
    });

    this.quad = new THREE.Mesh(this.quadGeo, this.splatMat);
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
  }

  get velocityTexture(): THREE.Texture {
    return this.velocity.read.texture;
  }

  get densityMaskTexture(): THREE.Texture {
    return this.displayMask.texture;
  }

  resize(width: number, height: number): void {
    this.viewportWidth = Math.max(1, width);
    this.viewportHeight = Math.max(1, height);
    this.splatMat.uniforms.uAspectRatio.value =
      this.viewportWidth / this.viewportHeight;

    this.displayMask.dispose();
    this.displayMask = createFBO(
      Math.max(1, Math.floor(this.viewportWidth * 0.5)),
      Math.max(1, Math.floor(this.viewportHeight * 0.5)),
      this.fboType,
      this.fboFilter,
    );
  }

  splatFromPointer(
    prevX: number,
    prevY: number,
    currX: number,
    currY: number,
    nowMs: number,
    isMobile: boolean,
  ): void {
    const dx = currX - prevX;
    const dy = currY - prevY;
    const len = Math.hypot(dx, dy);
    const params = computeSplatParams(len, isMobile);
    if (!params.shouldSplat) return;

    const restartLine = nowMs - this.lastSplatTime > 50;
    this.lastSplatTime = nowMs;

    const ax = (restartLine ? currX : prevX) / this.viewportWidth;
    const ay = 1 - (restartLine ? currY : prevY) / this.viewportHeight;
    const bx = currX / this.viewportWidth;
    const by = 1 - currY / this.viewportHeight;

    // Velocity splat (additive)
    this.splatMat.uniforms.uTarget.value = this.velocity.read.texture;
    this.splatMat.uniforms.uPointA.value.set(ax, ay);
    this.splatMat.uniforms.uPointB.value.set(bx, by);
    this.splatMat.uniforms.uRadius.value = params.radiusUv;
    this.splatMat.uniforms.uColor.value.set(
      dx * params.forceMultiplier,
      -dy * params.forceMultiplier,
      1.0,
    );
    this.splatMat.uniforms.uAdditive.value = 1.0;
    this.blit(this.splatMat, this.velocity.write);
    this.velocity.swap();

    // Density splat (white mask)
    this.splatMat.uniforms.uTarget.value = this.density.read.texture;
    this.splatMat.uniforms.uColor.value.set(1.0, 1.0, 1.0);
    this.splatMat.uniforms.uAdditive.value = 0.0;
    this.blit(this.splatMat, this.density.write);
    this.density.swap();
  }

  step(): void {
    // 1. Curl
    this.curlMat.uniforms.uVelocity.value = this.velocity.read.texture;
    this.blit(this.curlMat, this.curl);

    // 2. Vorticity confinement
    this.vorticityMat.uniforms.uVelocity.value = this.velocity.read.texture;
    this.vorticityMat.uniforms.uCurl.value = this.curl.texture;
    this.blit(this.vorticityMat, this.velocity.write);
    this.velocity.swap();

    // 3. Divergence
    this.divergenceMat.uniforms.uVelocity.value = this.velocity.read.texture;
    this.blit(this.divergenceMat, this.divergence);

    // 4. Clear pressure (dissipation)
    this.clearMat.uniforms.uTexture.value = this.pressure.read.texture;
    this.clearMat.uniforms.uValue.value = FLUID_SETTINGS.pressureDissipation;
    this.blit(this.clearMat, this.pressure.write);
    this.pressure.swap();

    // 5. Pressure Jacobi iterations
    this.pressureMat.uniforms.uDivergence.value = this.divergence.texture;
    for (let i = 0; i < FLUID_SETTINGS.pressureIterations; i++) {
      this.pressureMat.uniforms.uPressure.value = this.pressure.read.texture;
      this.blit(this.pressureMat, this.pressure.write);
      this.pressure.swap();
    }

    // 6. Gradient subtract
    this.gradSubMat.uniforms.uPressure.value = this.pressure.read.texture;
    this.gradSubMat.uniforms.uVelocity.value = this.velocity.read.texture;
    this.blit(this.gradSubMat, this.velocity.write);
    this.velocity.swap();

    // 7. Advect velocity
    this.advectionMat.uniforms.uTexelSize.value = this.simTexelSize;
    this.advectionMat.uniforms.uVelocity.value = this.velocity.read.texture;
    this.advectionMat.uniforms.uSource.value = this.velocity.read.texture;
    this.advectionMat.uniforms.uDissipation.value =
      FLUID_SETTINGS.velocityDissipation;
    this.blit(this.advectionMat, this.velocity.write);
    this.velocity.swap();

    // 8. Advect density
    this.advectionMat.uniforms.uTexelSize.value = this.dyeTexelSize;
    this.advectionMat.uniforms.uVelocity.value = this.velocity.read.texture;
    this.advectionMat.uniforms.uSource.value = this.density.read.texture;
    this.advectionMat.uniforms.uDissipation.value =
      FLUID_SETTINGS.densityDissipation;
    this.blit(this.advectionMat, this.density.write);
    this.density.swap();

    // 9. Display mask (alpha = max(r, g, b))
    this.displayMat.uniforms.uDensity.value = this.density.read.texture;
    this.blit(this.displayMat, this.displayMask);
  }

  private blit(
    material: THREE.ShaderMaterial,
    target: THREE.WebGLRenderTarget,
  ): void {
    this.quad.material = material;
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.scene, this.camera);
  }

  dispose(): void {
    this.velocity.dispose();
    this.density.dispose();
    this.pressure.dispose();
    this.divergence.dispose();
    this.curl.dispose();
    this.displayMask.dispose();
    this.quadGeo.dispose();
    this.splatMat.dispose();
    this.curlMat.dispose();
    this.vorticityMat.dispose();
    this.divergenceMat.dispose();
    this.clearMat.dispose();
    this.pressureMat.dispose();
    this.gradSubMat.dispose();
    this.advectionMat.dispose();
    this.displayMat.dispose();
  }
}
