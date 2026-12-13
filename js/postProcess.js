import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Lensflare, LensflareElement } from 'three/addons/objects/Lensflare.js';
import { createFlareTextures } from './textures.js?v=3.5';

// Custom Linear-Space ShaderPass: Radial High-Speed Motion Blur + Showroom/Peripheral DoF Softness + Nitro Fringe
const CoastalCinemaShader = {
  uniforms: {
    tDiffuse: { value: null },
    uMotionBlur: { value: 0.0 },
    uDofAmount: { value: 0.0 },
    uChromatic: { value: 0.0 },
    uWarmth: { value: 1.0 }
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uMotionBlur;
    uniform float uDofAmount;
    uniform float uChromatic;
    uniform float uWarmth;
    varying vec2 vUv;

    void main() {
      vec2 center = vec2(0.5, 0.52);
      vec2 dir = vUv - center;
      float dist = length(dir);

      // Keep car & center apex crystal-clear; streak periphery with speed
      float edgeMask = smoothstep(0.18, 0.88, dist);
      float blurStrength = uMotionBlur * edgeMask * 0.065;

      vec3 acc = vec3(0.0);
      const int SAMPLES = 6;
      for (int i = 0; i < SAMPLES; i++) {
        float f = float(i) / float(SAMPLES - 1);
        vec2 sampleUv = clamp(vUv - dir * (f * blurStrength), vec2(0.001), vec2(0.999));
        acc += texture2D(tDiffuse, sampleUv).rgb;
      }
      vec3 col = acc / float(SAMPLES);

      // Subtle Showroom / Cinematic DSLR Depth-of-Field peripheral bokeh softness
      if (uDofAmount > 0.001) {
        float dofMask = smoothstep(0.26, 0.78, dist) * uDofAmount;
        if (dofMask > 0.01) {
          vec2 off = vec2(0.0024, 0.0036) * dofMask;
          vec3 b1 = texture2D(tDiffuse, clamp(vUv + vec2(off.x, off.y), 0.001, 0.999)).rgb;
          vec3 b2 = texture2D(tDiffuse, clamp(vUv + vec2(-off.x, off.y), 0.001, 0.999)).rgb;
          vec3 b3 = texture2D(tDiffuse, clamp(vUv + vec2(off.x, -off.y), 0.001, 0.999)).rgb;
          vec3 b4 = texture2D(tDiffuse, clamp(vUv + vec2(-off.x, -off.y), 0.001, 0.999)).rgb;
          col = mix(col, (b1 + b2 + b3 + b4) * 0.25, clamp(dofMask * 0.65, 0.0, 0.68));
        }
      }

      // Subtle chromatic edge dispersion during DRS Nitro
      if (uChromatic > 0.001) {
        vec2 cOff = dir * edgeMask * uChromatic * 0.012;
        col.r = texture2D(tDiffuse, clamp(vUv + cOff, 0.001, 0.999)).r;
        col.b = texture2D(tDiffuse, clamp(vUv - cOff, 0.001, 0.999)).b;
      }

      // Subtle Golden-Hour Coastal Grading
      col *= mix(vec3(1.0), vec3(1.035, 1.005, 0.965), uWarmth * 0.45);

      gl_FragColor = vec4(col, 1.0);
    }
  `
};

export const COASTAL_LIGHTING_PRESETS = {
  golden: {
    label: '리비에라 골든아워',
    fogColor: 0x3b3332,
    fogDensity: 0.00072,
    hemiSky: 0xa7c5e8,
    hemiGround: 0x2e2722,
    hemiInt: 0.95,
    sunColor: 0xffcfa0,
    sunInt: 2.85,
    sunOffset: new THREE.Vector3(-145, 54, -75),
    skySunWorld: new THREE.Vector3(-820, 165, -360),
    oceanDeep: 0x072640,
    oceanShallow: 0x0d7f91,
    oceanHorizon: 0xf4a868,
    bloomStrength: 0.34,
    bloomThreshold: 0.78,
    warmth: 1.0,
    exposure: 1.08,
    isNight: false
  },
  miami: {
    label: '마이애미 선셋',
    fogColor: 0x36243b,
    fogDensity: 0.00080,
    hemiSky: 0xc095e8,
    hemiGround: 0x281c2b,
    hemiInt: 0.88,
    sunColor: 0xff9770,
    sunInt: 2.55,
    sunOffset: new THREE.Vector3(-150, 44, -70),
    skySunWorld: new THREE.Vector3(-820, 138, -355),
    oceanDeep: 0x0f1a3c,
    oceanShallow: 0x116b85,
    oceanHorizon: 0xff8a66,
    bloomStrength: 0.42,
    bloomThreshold: 0.72,
    warmth: 0.85,
    exposure: 1.10,
    isNight: false
  },
  night: {
    label: '모나코 나이트',
    fogColor: 0x050a16,
    fogDensity: 0.00145,
    hemiSky: 0x273c66,
    hemiGround: 0x070b12,
    hemiInt: 0.56,
    sunColor: 0x93c5fd,
    sunInt: 0.52,
    sunOffset: new THREE.Vector3(-95, 115, 85),
    skySunWorld: new THREE.Vector3(-680, 260, 280),
    oceanDeep: 0x030b18,
    oceanShallow: 0x082e42,
    oceanHorizon: 0x162b4a,
    bloomStrength: 0.52,
    bloomThreshold: 0.62,
    warmth: 0.0,
    exposure: 1.18,
    isNight: true
  }
};

export class CoastalPostPipeline {
  constructor(renderer, scene, camera) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.enabled = true;

    const size = new THREE.Vector2();
    renderer.getDrawingBufferSize(size);

    const rt = new THREE.WebGLRenderTarget(Math.max(1, size.x), Math.max(1, size.y), {
      type: THREE.HalfFloatType,
      samples: 2
    });

    this.composer = new EffectComposer(renderer, rt);
    this.renderPass = new RenderPass(scene, camera);
    this.composer.addPass(this.renderPass);

    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.max(1, size.x), Math.max(1, size.y)),
      0.34, // strength
      0.55, // radius
      0.78  // threshold
    );
    this.composer.addPass(this.bloomPass);

    this.cinemaPass = new ShaderPass(CoastalCinemaShader);
    this.composer.addPass(this.cinemaPass);

    this.outputPass = new OutputPass();
    this.composer.addPass(this.outputPass);

    // Build Optical Sun Lensflare & Volumetric Sunset Light Shafts
    this._buildLensFlareAndVolumetrics();
  }

  _buildLensFlareAndVolumetrics() {
    const { mainTex, streakTex, ghostTex } = createFlareTextures();

    this.flareAnchor = new THREE.PointLight(0xffd2a0, 0.05, 10);
    this.flareAnchor.position.set(-820, 165, -360);

    this.lensflare = new Lensflare();
    this.lensflare.addElement(new LensflareElement(mainTex, 360, 0.0, new THREE.Color(0xfff5e0)));
    this.lensflare.addElement(new LensflareElement(streakTex, 520, 0.0, new THREE.Color(0xffc880)));
    this.lensflare.addElement(new LensflareElement(ghostTex, 76, 0.35, new THREE.Color(0xffb86c)));
    this.lensflare.addElement(new LensflareElement(ghostTex, 118, 0.62, new THREE.Color(0x38bdf8)));
    this.lensflare.addElement(new LensflareElement(ghostTex, 58, 0.88, new THREE.Color(0xf59e0b)));
    this.flareAnchor.add(this.lensflare);
    this.scene.add(this.flareAnchor);

    // Volumetric Golden-Hour Sunset God-Ray Shafts radiating over the Ocean Bay
    this.volumetricGroup = new THREE.Group();
    const shaftCanvas = document.createElement('canvas');
    shaftCanvas.width = 64;
    shaftCanvas.height = 256;
    const sCtx = shaftCanvas.getContext('2d');
    const sg = sCtx.createLinearGradient(0, 0, 0, 256);
    sg.addColorStop(0.0, 'rgba(255, 224, 165, 0.24)');
    sg.addColorStop(0.45, 'rgba(255, 182, 105, 0.09)');
    sg.addColorStop(1.0, 'rgba(255, 150, 80, 0.0)');
    sCtx.fillStyle = sg;
    sCtx.fillRect(0, 0, 64, 256);
    const shaftTex = new THREE.CanvasTexture(shaftCanvas);
    shaftTex.colorSpace = THREE.SRGBColorSpace;

    this.shaftMat = new THREE.MeshBasicMaterial({
      map: shaftTex,
      transparent: true,
      opacity: 0.52,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false
    });

    const angles = [-0.24, -0.10, 0.06, 0.20];
    angles.forEach((ang, i) => {
      const cone = new THREE.Mesh(new THREE.PlaneGeometry(95 + i * 18, 520), this.shaftMat);
      cone.position.set(-540, 65, -240 + i * 55);
      cone.rotation.z = -0.72 + ang * 0.45;
      cone.rotation.y = 0.42;
      this.volumetricGroup.add(cone);
    });
    this.scene.add(this.volumetricGroup);
  }

  applyThemePreset(preset) {
    this.bloomPass.strength = preset.bloomStrength;
    this.bloomPass.threshold = preset.bloomThreshold;
    this.cinemaPass.uniforms.uWarmth.value = preset.warmth;

    this.flareAnchor.position.copy(preset.skySunWorld);
    this.lensflare.visible = !preset.isNight;
    this.volumetricGroup.visible = !preset.isNight;
    if (!preset.isNight) {
      this.shaftMat.color.setHex(preset.sunColor);
    }
  }

  updateDynamics({ kmh, nitroActive, showroomMode }) {
    if (!this.enabled) return;

    const speedRatio = Math.max(0, Math.min(1, (kmh - 85) / 235));
    const motionBlur = showroomMode ? 0.0 : (speedRatio * 0.72 + (nitroActive ? 0.35 : 0));
    const dofAmount = showroomMode ? 0.78 : (speedRatio * 0.25);
    const chromatic = nitroActive && !showroomMode ? 0.65 : (speedRatio * 0.15);

    this.cinemaPass.uniforms.uMotionBlur.value = motionBlur;
    this.cinemaPass.uniforms.uDofAmount.value = dofAmount;
    this.cinemaPass.uniforms.uChromatic.value = chromatic;
  }

  setSize(width, height) {
    const pixelRatio = this.renderer.getPixelRatio();
    this.composer.setPixelRatio(pixelRatio);
    this.composer.setSize(width, height);
    this.bloomPass.setSize(width * pixelRatio, height * pixelRatio);
  }

  render() {
    if (this.enabled) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }
}
