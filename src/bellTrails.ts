import * as THREE from 'three';
import type { ActiveBell } from './bells';
import type { BellKind, StageThemeId } from './types';

interface BellTrailPalette {
  sparkPrimary: THREE.Color;
  sparkSecondary: THREE.Color;
  sparkCore: THREE.Color;
  smokeInner: THREE.Color;
  smokeOuter: THREE.Color;
  ribbonCore: THREE.Color;
  ribbonEdge: THREE.Color;
  isShadowSmoke: boolean;
  isPrismatic: boolean;
  hasWarmUndertone: boolean;
  ribbonWidth: number;
  ribbonMaxAge: number;
  sparkBoost: number;
}

const PALETTES: Record<BellKind, BellTrailPalette> = {
  // Standard Gold: warm golden sparks + soft amber-gold mist
  gold: {
    sparkPrimary: new THREE.Color(0xffda66),
    sparkSecondary: new THREE.Color(0xffab38),
    sparkCore: new THREE.Color(0xfff7d6),
    smokeInner: new THREE.Color(0xffcc6b),
    smokeOuter: new THREE.Color(0xd98628),
    ribbonCore: new THREE.Color(0xffe89e),
    ribbonEdge: new THREE.Color(0xe8942e),
    isShadowSmoke: false,
    isPrismatic: false,
    hasWarmUndertone: false,
    ribbonWidth: 0.92,
    ribbonMaxAge: 0.82,
    sparkBoost: 1.55,
  },
  // Inverted Polarity: cool cyan/ice-blue sparks + pale azure mist
  inverted: {
    sparkPrimary: new THREE.Color(0x70ecff),
    sparkSecondary: new THREE.Color(0x4ea8ff),
    sparkCore: new THREE.Color(0xe6fcff),
    smokeInner: new THREE.Color(0x88e0ff),
    smokeOuter: new THREE.Color(0x3f84dc),
    ribbonCore: new THREE.Color(0xb2f4ff),
    ribbonEdge: new THREE.Color(0x52a0ff),
    isShadowSmoke: false,
    isPrismatic: false,
    hasWarmUndertone: false,
    ribbonWidth: 0.95,
    ribbonMaxAge: 0.84,
    sparkBoost: 1.58,
  },
  // Heavy Bronze: deep burnished amber/copper sparks + warm smoky wisps
  bronze: {
    sparkPrimary: new THREE.Color(0xff923c),
    sparkSecondary: new THREE.Color(0xc95a1e),
    sparkCore: new THREE.Color(0xffd699),
    smokeInner: new THREE.Color(0xc96e2c),
    smokeOuter: new THREE.Color(0x6e391e),
    ribbonCore: new THREE.Color(0xffa654),
    ribbonEdge: new THREE.Color(0x8a3f1a),
    isShadowSmoke: false,
    isPrismatic: false,
    hasWarmUndertone: true,
    ribbonWidth: 1.12,
    ribbonMaxAge: 0.88,
    sparkBoost: 1.42,
  },
  // Crystal Chimes: prismatic/iridescent white-cyan sparks + shimmering mist
  crystal: {
    sparkPrimary: new THREE.Color(0xa6fcff),
    sparkSecondary: new THREE.Color(0xe8baff),
    sparkCore: new THREE.Color(0xffffff),
    smokeInner: new THREE.Color(0xdcfcff),
    smokeOuter: new THREE.Color(0xb89eff),
    ribbonCore: new THREE.Color(0xf5ffff),
    ribbonEdge: new THREE.Color(0x9eeeff),
    isShadowSmoke: false,
    isPrismatic: true,
    hasWarmUndertone: false,
    ribbonWidth: 0.88,
    ribbonMaxAge: 0.82,
    sparkBoost: 1.7,
  },
  // Cursed Iron: dark crimson-violet embers + shadowy smoke wisps
  cursed: {
    sparkPrimary: new THREE.Color(0xf02460),
    sparkSecondary: new THREE.Color(0x9c38ff),
    sparkCore: new THREE.Color(0xff6b96),
    smokeInner: new THREE.Color(0x4a1238),
    smokeOuter: new THREE.Color(0x160714),
    ribbonCore: new THREE.Color(0x7c1848),
    ribbonEdge: new THREE.Color(0x1a0718),
    isShadowSmoke: true,
    isPrismatic: false,
    hasWarmUndertone: false,
    ribbonWidth: 1.06,
    ribbonMaxAge: 0.86,
    sparkBoost: 1.62,
  },
};

const RIBBON_NODES = 32;
const RIBBON_POOL_SIZE = 16;
const SPEED_THRESHOLD = 1.25;
const SPEED_MAX = 10.5;

interface RibbonNode {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  maxAge: number;
  speedNorm: number;
  widthScale: number;
}

interface RibbonSlot {
  inUse: boolean;
  bellId: number;
  orphaned: boolean;
  kind: BellKind;
  sampleTimer: number;
  sparkAccum: number;
  smokeAccum: number;
  nodeCount: number;
  nodes: RibbonNode[];
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  posAttr: THREE.BufferAttribute;
  alphaAttr: THREE.BufferAttribute;
  isShadowMat: boolean;
}

interface TrailSpark {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  gravity: number;
  drag: number;
  swirlPhase: number;
  swirlAmp: number;
  age: number;
  maxAge: number;
  size: number;
  r: number;
  g: number;
  b: number;
  boost: number;
}

interface SmokeWisp {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  drag: number;
  age: number;
  maxAge: number;
  startSize: number;
  endSize: number;
  rotation: number;
  rotSpeed: number;
  baseAlpha: number;
  r0: number;
  g0: number;
  b0: number;
  r1: number;
  g1: number;
  b1: number;
  curlPhase: number;
}

function createRibbonSmokeTexture(): THREE.CanvasTexture {
  const w = 256;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, w, h);

    // Layered horizontal wispy smoke filaments that tile seamlessly along X
    for (let i = 0; i < 64; i++) {
      const cx = (i / 64) * w + (Math.random() - 0.5) * 18;
      const cy = h * (0.18 + Math.random() * 0.64);
      const rx = 28 + Math.random() * 44;
      const ry = 8 + Math.random() * 20;
      const alpha = 0.08 + Math.random() * 0.14;

      for (const offsetX of [-w, 0, w]) {
        ctx.save();
        ctx.translate(cx + offsetX, cy);
        ctx.scale(rx / ry, 1);
        const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, ry);
        grad.addColorStop(0, `rgba(255,255,255,${alpha.toFixed(3)})`);
        grad.addColorStop(0.55, `rgba(255,255,255,${(alpha * 0.45).toFixed(3)})`);
        grad.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, ry, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // Brighter silky core filament band down the center
    const coreGrad = ctx.createLinearGradient(0, 0, 0, h);
    coreGrad.addColorStop(0, 'rgba(255,255,255,0)');
    coreGrad.addColorStop(0.32, 'rgba(255,255,255,0.18)');
    coreGrad.addColorStop(0.5, 'rgba(255,255,255,0.52)');
    coreGrad.addColorStop(0.68, 'rgba(255,255,255,0.18)');
    coreGrad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = coreGrad;
    ctx.fillRect(0, 0, w, h);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSparkTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const c = size / 2;
    const grad = ctx.createRadialGradient(c, c, 0, c, c, c);
    grad.addColorStop(0.0, 'rgba(255,255,255,1.0)');
    grad.addColorStop(0.16, 'rgba(255,255,255,0.94)');
    grad.addColorStop(0.42, 'rgba(255,245,220,0.36)');
    grad.addColorStop(0.75, 'rgba(255,225,180,0.08)');
    grad.addColorStop(1.0, 'rgba(255,200,150,0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // Subtle crisp 4-point star glint for high-HDR bell sparks
    ctx.globalCompositeOperation = 'lighter';
    const drawRay = (rx: number, ry: number) => {
      ctx.save();
      ctx.translate(c, c);
      ctx.scale(rx / 16, ry / 16);
      const rg = ctx.createRadialGradient(0, 0, 0, 0, 0, 16);
      rg.addColorStop(0, 'rgba(255,255,255,0.72)');
      rg.addColorStop(0.4, 'rgba(255,255,255,0.18)');
      rg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(0, 0, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };
    drawRay(48, 5);
    drawRay(5, 48);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSmokeWispTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const c = size / 2;
    // Compose an organic, soft billowing smoke puff from offset lobes
    const lobes: Array<[number, number, number, number]> = [
      [0, 0, 74, 0.34],
      [-26, -14, 58, 0.24],
      [24, -18, 56, 0.24],
      [-18, 24, 54, 0.22],
      [28, 16, 52, 0.22],
      [4, -30, 46, 0.18],
      [-34, 8, 44, 0.18],
      [12, 30, 44, 0.16],
    ];
    for (const [ox, oy, rad, alpha] of lobes) {
      const grad = ctx.createRadialGradient(c + ox, c + oy, 0, c + ox, c + oy, rad);
      grad.addColorStop(0, `rgba(255,255,255,${alpha})`);
      grad.addColorStop(0.5, `rgba(255,255,255,${(alpha * 0.48).toFixed(3)})`);
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(c + ox, c + oy, rad, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const RIBBON_VERT = /* glsl */ `
  attribute float aAlpha;
  varying vec2 vUv;
  varying float vAlpha;

  void main() {
    vUv = uv;
    vAlpha = aAlpha;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const RIBBON_FRAG = /* glsl */ `
  uniform sampler2D uSmokeTex;
  uniform vec3 uColorCore;
  uniform vec3 uColorEdge;
  uniform float uTime;
  uniform float uPrismatic;
  uniform float uBoost;
  uniform float uIsShadow;
  varying vec2 vUv;
  varying float vAlpha;

  vec3 iridescentShift(float t) {
    return 0.58 + 0.42 * cos(6.28318 * (t + vec3(0.0, 0.33, 0.67)));
  }

  void main() {
    if (vAlpha <= 0.004) discard;

    // Gentle sinuous ripple along the smoke stream
    float wave = sin(vUv.x * 11.0 - uTime * 6.5) * 0.06 * vUv.x;
    float vWarped = clamp(vUv.y + wave, 0.0, 1.0);

    // Two scrolling smoke octaves for organic ethereal vapor motion
    vec2 uv1 = vec2(vUv.x * 2.1 - uTime * 1.45, vWarped);
    vec2 uv2 = vec2(vUv.x * 3.8 - uTime * 2.25, clamp(1.0 - vWarped + 0.08 * sin(uTime * 2.0 + vUv.x * 5.0), 0.0, 1.0));
    float s1 = texture2D(uSmokeTex, uv1).r;
    float s2 = texture2D(uSmokeTex, uv2).r;
    float smoke = mix(s1, s2, 0.45);

    // Soft cross-section fade so ribbon edges dissolve smoothly
    float across = smoothstep(0.0, 0.44, vWarped) * smoothstep(1.0, 0.56, vWarped);
    float coreMask = pow(across, 2.3) * (1.0 - vUv.x * 0.65);

    // Soft fade-in right behind the bell and graceful dissolve at the tail
    float headFade = smoothstep(0.0, 0.08, vUv.x);
    float tailFade = pow(1.0 - vUv.x, 1.35);

    float density = (across * (0.42 + 0.85 * smoke) + coreMask * 0.55) * headFade * tailFade * vAlpha;
    if (density <= 0.004) discard;

    vec3 col = mix(uColorEdge, uColorCore, clamp(coreMask * 1.35 + (1.0 - vUv.x) * 0.35, 0.0, 1.0));
    if (uPrismatic > 0.5) {
      vec3 prism = iridescentShift(vUv.x * 1.35 - uTime * 0.55);
      col = mix(col, mix(col, prism, 0.55), 0.72);
    }

    if (uIsShadow > 0.5) {
      // Shadowy cursed smoke with subtle crimson-violet inner glow
      float rim = coreMask * (0.55 + 0.45 * smoke);
      vec3 shadowCol = mix(uColorEdge, uColorCore * 1.45, rim);
      gl_FragColor = vec4(shadowCol, clamp(density * 0.82, 0.0, 0.78));
    } else {
      // Luminous HDR mist stream that catches selective bloom cleanly
      gl_FragColor = vec4(col * uBoost, clamp(density * 0.76, 0.0, 0.92));
    }
  }
`;

const SPARK_VERT = /* glsl */ `
  attribute vec3 aColor;
  attribute float aSize;
  attribute float aAlpha;
  uniform float uPixelRatio;
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vColor = aColor;
    vAlpha = aAlpha;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    float dist = max(-mvPos.z, 1.0);
    gl_PointSize = clamp(aSize * uPixelRatio * (340.0 / dist), 1.5, 68.0);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const SPARK_FRAG = /* glsl */ `
  uniform sampler2D uMap;
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    if (vAlpha <= 0.004) discard;
    vec4 tex = texture2D(uMap, gl_PointCoord);
    float a = tex.a * vAlpha;
    if (a <= 0.004) discard;
    gl_FragColor = vec4(vColor * tex.rgb, a);
  }
`;

const SMOKE_VERT = /* glsl */ `
  attribute vec3 aColor;
  attribute float aSize;
  attribute float aAlpha;
  attribute float aRotation;
  uniform float uPixelRatio;
  varying vec3 vColor;
  varying float vAlpha;
  varying float vRotation;

  void main() {
    vColor = aColor;
    vAlpha = aAlpha;
    vRotation = aRotation;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    float dist = max(-mvPos.z, 1.0);
    gl_PointSize = clamp(aSize * uPixelRatio * (340.0 / dist), 2.0, 180.0);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const SMOKE_FRAG = /* glsl */ `
  uniform sampler2D uMap;
  varying vec3 vColor;
  varying float vAlpha;
  varying float vRotation;

  void main() {
    if (vAlpha <= 0.004) discard;
    vec2 centered = gl_PointCoord - 0.5;
    float c = cos(vRotation);
    float s = sin(vRotation);
    vec2 rotUv = vec2(centered.x * c - centered.y * s, centered.x * s + centered.y * c) + 0.5;
    vec4 tex = texture2D(uMap, rotUv);
    float a = tex.a * vAlpha;
    if (a <= 0.004) discard;
    gl_FragColor = vec4(vColor * tex.rgb, a);
  }
`;

/**
 * Pooled 3D glowing particle trails and ethereal smoke streams for fast-moving temple bells.
 * Renders three cohesive layers per bell:
 *  1. Flowing camera-facing ethereal mist/smoke ribbons with scrolling noise shader.
 *  2. Soft expanding, rotating smoke/mist wisps (additive for sacred bells, shadowy normal-blend for cursed/bronze).
 *  3. High-HDR luminous trail sparks and embers scaled by bell velocity and color-coded by bell archetype.
 */
export class BellTrailSystem {
  private readonly group = new THREE.Group();
  private readonly ribbonSmokeTex: THREE.CanvasTexture;
  private readonly sparkTex: THREE.CanvasTexture;
  private readonly smokeWispTex: THREE.CanvasTexture;

  private readonly ribbons: RibbonSlot[] = [];
  private readonly bellToRibbon = new Map<number, RibbonSlot>();

  // Pooled luminous spark particles
  private readonly maxSparks = 1400;
  private readonly sparks: TrailSpark[] = [];
  private readonly sparkPos: Float32Array;
  private readonly sparkCol: Float32Array;
  private readonly sparkSize: Float32Array;
  private readonly sparkAlpha: Float32Array;
  private readonly sparkGeo: THREE.BufferGeometry;
  private readonly sparkMat: THREE.ShaderMaterial;

  // Pooled luminous mist/smoke wisps (AdditiveBlending)
  private readonly maxLumSmoke = 520;
  private readonly lumSmoke: SmokeWisp[] = [];
  private readonly lumSmokePos: Float32Array;
  private readonly lumSmokeCol: Float32Array;
  private readonly lumSmokeSize: Float32Array;
  private readonly lumSmokeAlpha: Float32Array;
  private readonly lumSmokeRot: Float32Array;
  private readonly lumSmokeGeo: THREE.BufferGeometry;
  private readonly lumSmokeMat: THREE.ShaderMaterial;

  // Pooled shadowy smoke wisps (NormalBlending for cursed iron & smoky bronze undertones)
  private readonly maxShadowSmoke = 360;
  private readonly shadowSmoke: SmokeWisp[] = [];
  private readonly shadowSmokePos: Float32Array;
  private readonly shadowSmokeCol: Float32Array;
  private readonly shadowSmokeSize: Float32Array;
  private readonly shadowSmokeAlpha: Float32Array;
  private readonly shadowSmokeRot: Float32Array;
  private readonly shadowSmokeGeo: THREE.BufferGeometry;
  private readonly shadowSmokeMat: THREE.ShaderMaterial;

  // Scratch vectors to avoid per-frame allocations
  private readonly tmpTangent = new THREE.Vector3();
  private readonly tmpView = new THREE.Vector3();
  private readonly tmpSide = new THREE.Vector3();
  private readonly seenBellIds = new Set<number>();

  private activeTrailCount = 0;

  constructor(scene: THREE.Scene) {
    this.group.name = 'BellTrails';
    scene.add(this.group);

    this.ribbonSmokeTex = createRibbonSmokeTexture();
    this.sparkTex = createSparkTexture();
    this.smokeWispTex = createSmokeWispTexture();

    // 1. Initialize pooled ribbons (12 additive for sacred bells + 4 normal-blend for cursed bells)
    for (let i = 0; i < RIBBON_POOL_SIZE; i++) {
      const isShadowMat = i >= RIBBON_POOL_SIZE - 4;
      this.ribbons.push(this.createRibbonSlot(isShadowMat));
    }

    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);

    // 2. Initialize luminous spark Points
    this.sparkPos = new Float32Array(this.maxSparks * 3);
    this.sparkCol = new Float32Array(this.maxSparks * 3);
    this.sparkSize = new Float32Array(this.maxSparks);
    this.sparkAlpha = new Float32Array(this.maxSparks);
    this.sparkGeo = new THREE.BufferGeometry();
    this.sparkGeo.setAttribute('position', new THREE.BufferAttribute(this.sparkPos, 3));
    this.sparkGeo.setAttribute('aColor', new THREE.BufferAttribute(this.sparkCol, 3));
    this.sparkGeo.setAttribute('aSize', new THREE.BufferAttribute(this.sparkSize, 1));
    this.sparkGeo.setAttribute('aAlpha', new THREE.BufferAttribute(this.sparkAlpha, 1));
    this.sparkGeo.setDrawRange(0, 0);

    this.sparkMat = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: this.sparkTex },
        uPixelRatio: { value: dpr },
      },
      vertexShader: SPARK_VERT,
      fragmentShader: SPARK_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const sparkPoints = new THREE.Points(this.sparkGeo, this.sparkMat);
    sparkPoints.frustumCulled = false;
    sparkPoints.renderOrder = 6;
    this.group.add(sparkPoints);

    // 3. Initialize luminous ethereal mist wisps
    this.lumSmokePos = new Float32Array(this.maxLumSmoke * 3);
    this.lumSmokeCol = new Float32Array(this.maxLumSmoke * 3);
    this.lumSmokeSize = new Float32Array(this.maxLumSmoke);
    this.lumSmokeAlpha = new Float32Array(this.maxLumSmoke);
    this.lumSmokeRot = new Float32Array(this.maxLumSmoke);
    this.lumSmokeGeo = new THREE.BufferGeometry();
    this.lumSmokeGeo.setAttribute('position', new THREE.BufferAttribute(this.lumSmokePos, 3));
    this.lumSmokeGeo.setAttribute('aColor', new THREE.BufferAttribute(this.lumSmokeCol, 3));
    this.lumSmokeGeo.setAttribute('aSize', new THREE.BufferAttribute(this.lumSmokeSize, 1));
    this.lumSmokeGeo.setAttribute('aAlpha', new THREE.BufferAttribute(this.lumSmokeAlpha, 1));
    this.lumSmokeGeo.setAttribute('aRotation', new THREE.BufferAttribute(this.lumSmokeRot, 1));
    this.lumSmokeGeo.setDrawRange(0, 0);

    this.lumSmokeMat = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: this.smokeWispTex },
        uPixelRatio: { value: dpr },
      },
      vertexShader: SMOKE_VERT,
      fragmentShader: SMOKE_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const lumSmokePoints = new THREE.Points(this.lumSmokeGeo, this.lumSmokeMat);
    lumSmokePoints.frustumCulled = false;
    lumSmokePoints.renderOrder = 4;
    this.group.add(lumSmokePoints);

    // 4. Initialize shadowy smoke wisps (NormalBlending)
    this.shadowSmokePos = new Float32Array(this.maxShadowSmoke * 3);
    this.shadowSmokeCol = new Float32Array(this.maxShadowSmoke * 3);
    this.shadowSmokeSize = new Float32Array(this.maxShadowSmoke);
    this.shadowSmokeAlpha = new Float32Array(this.maxShadowSmoke);
    this.shadowSmokeRot = new Float32Array(this.maxShadowSmoke);
    this.shadowSmokeGeo = new THREE.BufferGeometry();
    this.shadowSmokeGeo.setAttribute('position', new THREE.BufferAttribute(this.shadowSmokePos, 3));
    this.shadowSmokeGeo.setAttribute('aColor', new THREE.BufferAttribute(this.shadowSmokeCol, 3));
    this.shadowSmokeGeo.setAttribute('aSize', new THREE.BufferAttribute(this.shadowSmokeSize, 1));
    this.shadowSmokeGeo.setAttribute('aAlpha', new THREE.BufferAttribute(this.shadowSmokeAlpha, 1));
    this.shadowSmokeGeo.setAttribute('aRotation', new THREE.BufferAttribute(this.shadowSmokeRot, 1));
    this.shadowSmokeGeo.setDrawRange(0, 0);

    this.shadowSmokeMat = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: this.smokeWispTex },
        uPixelRatio: { value: dpr },
      },
      vertexShader: SMOKE_VERT,
      fragmentShader: SMOKE_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
    });
    const shadowSmokePoints = new THREE.Points(this.shadowSmokeGeo, this.shadowSmokeMat);
    shadowSmokePoints.frustumCulled = false;
    shadowSmokePoints.renderOrder = 3;
    this.group.add(shadowSmokePoints);
  }

  private createRibbonSlot(isShadowMat: boolean): RibbonSlot {
    const vertCount = RIBBON_NODES * 2;
    const positions = new Float32Array(vertCount * 3);
    const uvs = new Float32Array(vertCount * 2);
    const alphas = new Float32Array(vertCount);
    const indices: number[] = [];

    for (let i = 0; i < RIBBON_NODES; i++) {
      const u = i / (RIBBON_NODES - 1);
      uvs[i * 4] = u;
      uvs[i * 4 + 1] = 0;
      uvs[i * 4 + 2] = u;
      uvs[i * 4 + 3] = 1;
      if (i < RIBBON_NODES - 1) {
        const a = i * 2;
        const b = a + 1;
        const c = a + 2;
        const d = a + 3;
        indices.push(a, b, c, b, d, c);
      }
    }

    const geo = new THREE.BufferGeometry();
    const posAttr = new THREE.BufferAttribute(positions, 3);
    const alphaAttr = new THREE.BufferAttribute(alphas, 1);
    geo.setAttribute('position', posAttr);
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setAttribute('aAlpha', alphaAttr);
    geo.setIndex(indices);
    geo.setDrawRange(0, 0);

    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uSmokeTex: { value: this.ribbonSmokeTex },
        uColorCore: { value: new THREE.Color(0xffe89e) },
        uColorEdge: { value: new THREE.Color(0xe8942e) },
        uTime: { value: 0 },
        uPrismatic: { value: 0 },
        uBoost: { value: 1.35 },
        uIsShadow: { value: isShadowMat ? 1.0 : 0.0 },
      },
      vertexShader: RIBBON_VERT,
      fragmentShader: RIBBON_FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: isShadowMat ? THREE.NormalBlending : THREE.AdditiveBlending,
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.visible = false;
    mesh.frustumCulled = false;
    mesh.renderOrder = isShadowMat ? 3 : 5;
    this.group.add(mesh);

    const nodes: RibbonNode[] = [];
    for (let i = 0; i < RIBBON_NODES; i++) {
      nodes.push({
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        age: 1,
        maxAge: 0.5,
        speedNorm: 0,
        widthScale: 1,
      });
    }

    return {
      inUse: false,
      bellId: -1,
      orphaned: false,
      kind: 'gold',
      sampleTimer: 0,
      sparkAccum: 0,
      smokeAccum: 0,
      nodeCount: 0,
      nodes,
      mesh,
      posAttr,
      alphaAttr,
      isShadowMat,
    };
  }

  public setPixelRatio(dpr: number): void {
    this.sparkMat.uniforms.uPixelRatio.value = dpr;
    this.lumSmokeMat.uniforms.uPixelRatio.value = dpr;
    this.shadowSmokeMat.uniforms.uPixelRatio.value = dpr;
  }

  public clear(): void {
    this.bellToRibbon.clear();
    for (const slot of this.ribbons) {
      slot.inUse = false;
      slot.orphaned = false;
      slot.bellId = -1;
      slot.nodeCount = 0;
      slot.mesh.visible = false;
      slot.mesh.geometry.setDrawRange(0, 0);
    }
    this.sparks.length = 0;
    this.lumSmoke.length = 0;
    this.shadowSmoke.length = 0;
    this.sparkGeo.setDrawRange(0, 0);
    this.lumSmokeGeo.setDrawRange(0, 0);
    this.shadowSmokeGeo.setDrawRange(0, 0);
    this.activeTrailCount = 0;
  }

  public getActiveStats(): { ribbons: number; sparks: number; smokeWisps: number } {
    return {
      ribbons: this.activeTrailCount,
      sparks: this.sparks.length,
      smokeWisps: this.lumSmoke.length + this.shadowSmoke.length,
    };
  }

  private acquireRibbon(bell: ActiveBell): RibbonSlot | null {
    const wantShadow = PALETTES[bell.kind].isShadowSmoke;
    let candidate: RibbonSlot | null = null;
    for (const slot of this.ribbons) {
      if (!slot.inUse && slot.isShadowMat === wantShadow) {
        candidate = slot;
        break;
      }
    }
    if (!candidate) {
      // Reuse an orphaned slot of matching blend mode if pool is saturated
      for (const slot of this.ribbons) {
        if (slot.orphaned && slot.isShadowMat === wantShadow) {
          candidate = slot;
          break;
        }
      }
    }
    if (!candidate) return null;

    const pal = PALETTES[bell.kind];
    candidate.inUse = true;
    candidate.orphaned = false;
    candidate.bellId = bell.id;
    candidate.kind = bell.kind;
    candidate.nodeCount = 0;
    candidate.sampleTimer = 0;
    candidate.sparkAccum = 0;
    candidate.smokeAccum = 0;

    const u = candidate.mesh.material.uniforms;
    u.uColorCore.value.copy(pal.ribbonCore);
    u.uColorEdge.value.copy(pal.ribbonEdge);
    u.uPrismatic.value = pal.isPrismatic ? 1.0 : 0.0;
    u.uBoost.value = pal.sparkBoost * 0.92;
    u.uIsShadow.value = pal.isShadowSmoke ? 1.0 : 0.0;

    this.bellToRibbon.set(bell.id, candidate);
    return candidate;
  }

  public update(
    dt: number,
    time: number,
    bells: readonly ActiveBell[],
    camera: THREE.Camera,
    themeId: StageThemeId,
    multiplier: number,
  ): void {
    // Subtle theme-responsive atmospheric drift & visibility adaptation
    let windX = 0;
    let windY = 0.28;
    let themeBoost = 1.0;
    if (themeId === 'twilight') {
      windX = Math.sin(time * 0.7) * 0.22;
      windY = 0.55; // warm rising incense thermal
      themeBoost = 1.06;
    } else if (themeId === 'monsoon') {
      windX = 0.78 + Math.sin(time * 1.4) * 0.25; // gentle temple draft
      windY = -0.18;
      themeBoost = 1.14; // keep trails crisp through misty monsoon fog
    } else if (themeId === 'celestial') {
      windX = Math.cos(time * 0.6) * 0.24;
      windY = 0.42;
      themeBoost = 1.08;
    }

    const multBoost = 1 + Math.max(0, Math.min(4, multiplier - 1)) * 0.08;
    this.seenBellIds.clear();

    // 1. Update ribbons and emit speed-scaled sparks + ethereal smoke wisps for each bell
    for (const bell of bells) {
      this.seenBellIds.add(bell.id);
      let slot = this.bellToRibbon.get(bell.id) ?? null;
      if (!slot) {
        slot = this.acquireRibbon(bell);
      }
      if (!slot) continue;

      const pal = PALETTES[bell.kind];
      const speed = Math.hypot(bell.vx, bell.vy, bell.vz);
      const rawNorm = THREE.MathUtils.clamp((speed - SPEED_THRESHOLD) / (SPEED_MAX - SPEED_THRESHOLD), 0, 1);
      // Curved ramp so moderate speeds (3-5 u/s) are clearly visible and fast speeds blaze brightly
      const speedNorm = rawNorm > 0 ? Math.pow(rawNorm, 0.78) : 0;

      // Center of the bell body (slightly trailing behind the direction of motion)
      const invSpeed = speed > 0.05 ? 1 / speed : 0;
      const dirX = bell.vx * invSpeed;
      const dirY = bell.vy * invSpeed;
      const dirZ = bell.vz * invSpeed;
      const anchorX = bell.x - dirX * 0.22 * bell.scale;
      const anchorY = bell.y + 0.58 * bell.scale - dirY * 0.24 * bell.scale;
      const anchorZ = bell.z - dirZ * 0.22 * bell.scale;

      // Sample new ribbon node when bell moves or at regular intervals
      slot.sampleTimer += dt;
      const head = slot.nodes[0];
      const movedSq =
        slot.nodeCount > 0
          ? (anchorX - head.x) ** 2 + (anchorY - head.y) ** 2 + (anchorZ - head.z) ** 2
          : 999;

      if (slot.nodeCount === 0 || movedSq >= 0.012 || slot.sampleTimer >= 0.022) {
        slot.sampleTimer = 0;
        const limit = Math.min(slot.nodeCount, RIBBON_NODES - 1);
        for (let i = limit; i > 0; i--) {
          const dst = slot.nodes[i];
          const src = slot.nodes[i - 1];
          dst.x = src.x;
          dst.y = src.y;
          dst.z = src.z;
          dst.vx = src.vx;
          dst.vy = src.vy;
          dst.vz = src.vz;
          dst.age = src.age;
          dst.maxAge = src.maxAge;
          dst.speedNorm = src.speedNorm;
          dst.widthScale = src.widthScale;
        }
        if (slot.nodeCount < RIBBON_NODES) slot.nodeCount++;
        const n0 = slot.nodes[0];
        n0.x = anchorX;
        n0.y = anchorY;
        n0.z = anchorZ;
        // Trailing smoke inherits a gentle fraction of opposite velocity + soft sideways curl
        n0.vx = -bell.vx * 0.08 + windX * 0.35;
        n0.vy = -bell.vy * 0.06 + windY * 0.35;
        n0.vz = -bell.vz * 0.08;
        n0.age = 0;
        // Trail duration/length scales with bell speed
        n0.maxAge = pal.ribbonMaxAge * (0.48 + speedNorm * 0.72);
        n0.speedNorm = speedNorm;
        n0.widthScale = bell.scale * (0.65 + speedNorm * 0.72 + bell.glowFlash * 0.18);
      } else if (slot.nodeCount > 0) {
        // Keep head pinned smoothly to the bell between samples
        head.x = anchorX;
        head.y = anchorY;
        head.z = anchorZ;
        head.speedNorm = Math.max(head.speedNorm, speedNorm);
      }

      // Emit glowing sparks & billowing smoke wisps when speed exceeds threshold
      if (speedNorm > 0.02) {
        const sparkRate = (16 + speedNorm * 88) * multBoost;
        slot.sparkAccum += sparkRate * dt;
        const sparkCount = Math.min(8, Math.floor(slot.sparkAccum));
        if (sparkCount > 0) {
          slot.sparkAccum -= sparkCount;
          this.emitBellSparks(
            anchorX,
            anchorY,
            anchorZ,
            bell.vx,
            bell.vy,
            bell.vz,
            bell.scale,
            speedNorm,
            pal,
            time,
            themeBoost,
            sparkCount,
          );
        }

        const smokeRate = (9 + speedNorm * 34) * (pal.isShadowSmoke ? 1.15 : 1.0);
        slot.smokeAccum += smokeRate * dt;
        const smokeCount = Math.min(4, Math.floor(slot.smokeAccum));
        if (smokeCount > 0) {
          slot.smokeAccum -= smokeCount;
          this.emitBellSmokeWisps(
            anchorX,
            anchorY,
            anchorZ,
            bell.vx,
            bell.vy,
            bell.vz,
            bell.scale,
            speedNorm,
            pal,
            windX,
            windY,
            themeBoost,
            smokeCount,
          );
        }
      }
    }

    // Mark ribbons whose bells disappeared as orphaned so they dissolve cleanly
    for (const [bellId, slot] of this.bellToRibbon.entries()) {
      if (!this.seenBellIds.has(bellId)) {
        slot.orphaned = true;
        this.bellToRibbon.delete(bellId);
      }
    }

    // 2. Rebuild camera-facing ribbon geometry for all active & fading ribbons
    let visibleRibbons = 0;
    const camPos = camera.position;
    for (const slot of this.ribbons) {
      if (!slot.inUse) continue;
      const pal = PALETTES[slot.kind];
      let anyAlive = false;

      for (let i = 0; i < slot.nodeCount; i++) {
        const n = slot.nodes[i];
        n.age += dt;
        if (i > 0 || slot.orphaned) {
          // Gentle ethereal billowing drift for trailing nodes
          const curl = Math.sin(time * 4.2 + i * 0.55 + slot.bellId) * 0.28;
          n.x += (n.vx + curl + windX * 0.45) * dt;
          n.y += (n.vy + windY * 0.45) * dt;
          n.z += (n.vz + Math.cos(time * 3.6 + i * 0.5 + slot.bellId) * 0.22) * dt;
          const damp = Math.max(0, 1 - 1.8 * dt);
          n.vx *= damp;
          n.vy *= damp;
          n.vz *= damp;
        }
        if (n.age < n.maxAge && n.speedNorm > 0.015) {
          anyAlive = true;
        }
      }

      if (!anyAlive && slot.orphaned) {
        slot.inUse = false;
        slot.orphaned = false;
        slot.bellId = -1;
        slot.nodeCount = 0;
        slot.mesh.visible = false;
        slot.mesh.geometry.setDrawRange(0, 0);
        continue;
      }

      if (slot.nodeCount < 2 || !anyAlive) {
        slot.mesh.visible = false;
        continue;
      }

      visibleRibbons++;
      slot.mesh.visible = true;
      slot.mesh.material.uniforms.uTime.value = time;
      slot.mesh.material.uniforms.uBoost.value = pal.sparkBoost * 0.92 * themeBoost;

      const posArr = slot.posAttr.array as Float32Array;
      const alphaArr = slot.alphaAttr.array as Float32Array;
      const count = slot.nodeCount;

      for (let i = 0; i < count; i++) {
        const cur = slot.nodes[i];
        const prev = slot.nodes[Math.max(0, i - 1)];
        const next = slot.nodes[Math.min(count - 1, i + 1)];

        this.tmpTangent.set(next.x - prev.x, next.y - prev.y, next.z - prev.z);
        if (this.tmpTangent.lengthSq() < 1e-6) {
          this.tmpTangent.set(0, -1, 0);
        } else {
          this.tmpTangent.normalize();
        }

        this.tmpView.set(camPos.x - cur.x, camPos.y - cur.y, camPos.z - cur.z).normalize();
        this.tmpSide.crossVectors(this.tmpTangent, this.tmpView);
        if (this.tmpSide.lengthSq() < 1e-6) {
          this.tmpSide.set(1, 0, 0);
        } else {
          this.tmpSide.normalize();
        }

        const u = i / (count - 1);
        const lifeT = THREE.MathUtils.clamp(cur.age / Math.max(cur.maxAge, 0.05), 0, 1);
        const lifeFade = (1 - lifeT) * (1 - lifeT);
        // Ribbon puffs wider in the mid-smoke region and tapers softly at head and tail
        const profile = Math.sin(Math.min(1, u * 1.15) * Math.PI * 0.85) * (0.45 + 0.65 * (1 - u * 0.45));
        const halfW = pal.ribbonWidth * cur.widthScale * (0.38 + profile * 0.85) * (0.5 + 0.5 * (1 - lifeT * 0.35));

        const vIdx = i * 2;
        const pIdx = vIdx * 3;
        posArr[pIdx] = cur.x - this.tmpSide.x * halfW;
        posArr[pIdx + 1] = cur.y - this.tmpSide.y * halfW;
        posArr[pIdx + 2] = cur.z - this.tmpSide.z * halfW;

        posArr[pIdx + 3] = cur.x + this.tmpSide.x * halfW;
        posArr[pIdx + 4] = cur.y + this.tmpSide.y * halfW;
        posArr[pIdx + 5] = cur.z + this.tmpSide.z * halfW;

        const nodeAlpha = lifeFade * Math.min(1, cur.speedNorm * 1.25);
        alphaArr[vIdx] = nodeAlpha;
        alphaArr[vIdx + 1] = nodeAlpha;
      }

      slot.posAttr.needsUpdate = true;
      slot.alphaAttr.needsUpdate = true;
      slot.mesh.geometry.setDrawRange(0, (count - 1) * 6);
    }

    this.activeTrailCount = visibleRibbons;

    // 3. Update glowing trail sparks
    this.updateSparks(dt, time, windX, windY);

    // 4. Update luminous & shadowy ethereal smoke wisps
    this.updateSmokePool(
      this.lumSmoke,
      this.lumSmokePos,
      this.lumSmokeCol,
      this.lumSmokeSize,
      this.lumSmokeAlpha,
      this.lumSmokeRot,
      this.lumSmokeGeo,
      dt,
      time,
      windX,
      windY,
    );
    this.updateSmokePool(
      this.shadowSmoke,
      this.shadowSmokePos,
      this.shadowSmokeCol,
      this.shadowSmokeSize,
      this.shadowSmokeAlpha,
      this.shadowSmokeRot,
      this.shadowSmokeGeo,
      dt,
      time,
      windX,
      windY,
    );
  }

  private emitBellSparks(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    bellScale: number,
    speedNorm: number,
    pal: BellTrailPalette,
    time: number,
    themeBoost: number,
    count: number,
  ): void {
    for (let i = 0; i < count; i++) {
      if (this.sparks.length >= this.maxSparks) break;
      const ang = Math.random() * Math.PI * 2;
      const rad = (0.14 + Math.random() * 0.44) * bellScale;
      const roll = Math.random();

      let r: number;
      let g: number;
      let b: number;
      if (pal.isPrismatic) {
        const hue = (time * 0.45 + Math.random() * 0.45) % 1;
        const c = new THREE.Color().setHSL(hue, 0.72, 0.78);
        if (roll < 0.35) {
          r = pal.sparkCore.r;
          g = pal.sparkCore.g;
          b = pal.sparkCore.b;
        } else {
          r = THREE.MathUtils.lerp(pal.sparkPrimary.r, c.r, 0.55);
          g = THREE.MathUtils.lerp(pal.sparkPrimary.g, c.g, 0.55);
          b = THREE.MathUtils.lerp(pal.sparkPrimary.b, c.b, 0.55);
        }
      } else {
        const src = roll < 0.24 ? pal.sparkCore : roll < 0.68 ? pal.sparkPrimary : pal.sparkSecondary;
        r = src.r;
        g = src.g;
        b = src.b;
      }

      const scatter = 0.55 + speedNorm * 1.15;
      this.sparks.push({
        x: x + Math.cos(ang) * rad,
        y: y + (Math.random() - 0.5) * 0.28 * bellScale,
        z: z + Math.sin(ang) * rad,
        vx: -vx * 0.16 + Math.cos(ang) * scatter * (0.4 + Math.random() * 0.7),
        vy: -vy * 0.14 + (Math.random() - 0.5) * 0.9,
        vz: -vz * 0.16 + Math.sin(ang) * scatter * (0.4 + Math.random() * 0.7),
        gravity: pal.isShadowSmoke ? -0.45 : pal.isPrismatic ? 0.15 : 0.45,
        drag: 1.55 + Math.random() * 0.75,
        swirlPhase: Math.random() * Math.PI * 2,
        swirlAmp: 0.45 + speedNorm * 0.65,
        age: 0,
        maxAge: (0.46 + speedNorm * 0.5) * (0.75 + Math.random() * 0.5),
        size: (0.28 + Math.random() * 0.34) * (0.8 + speedNorm * 0.55) * Math.min(1.25, bellScale),
        r,
        g,
        b,
        boost: pal.sparkBoost * (0.9 + speedNorm * 0.58) * themeBoost,
      });
    }
  }

  private emitBellSmokeWisps(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    bellScale: number,
    speedNorm: number,
    pal: BellTrailPalette,
    windX: number,
    windY: number,
    themeBoost: number,
    count: number,
  ): void {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const rad = (0.1 + Math.random() * 0.34) * bellScale;
      const startSize = (0.78 + Math.random() * 0.46) * bellScale * (0.82 + speedNorm * 0.44);
      const endSize = startSize * (2.0 + Math.random() * 0.8);

      const useShadow = pal.isShadowSmoke || (pal.hasWarmUndertone && Math.random() < 0.42);
      const targetPool = useShadow ? this.shadowSmoke : this.lumSmoke;
      const maxCap = useShadow ? this.maxShadowSmoke : this.maxLumSmoke;
      if (targetPool.length >= maxCap) continue;

      const r0 = useShadow && pal.hasWarmUndertone ? 0.24 : pal.smokeInner.r;
      const g0 = useShadow && pal.hasWarmUndertone ? 0.13 : pal.smokeInner.g;
      const b0 = useShadow && pal.hasWarmUndertone ? 0.08 : pal.smokeInner.b;
      const r1 = useShadow && pal.hasWarmUndertone ? 0.1 : pal.smokeOuter.r;
      const g1 = useShadow && pal.hasWarmUndertone ? 0.06 : pal.smokeOuter.g;
      const b1 = useShadow && pal.hasWarmUndertone ? 0.04 : pal.smokeOuter.b;

      const baseAlpha = useShadow
        ? (pal.isShadowSmoke ? 0.58 : 0.34) * (0.58 + speedNorm * 0.65)
        : 0.34 * (0.56 + speedNorm * 0.72) * themeBoost;

      targetPool.push({
        x: x + Math.cos(ang) * rad,
        y: y + (Math.random() - 0.5) * 0.25 * bellScale,
        z: z + Math.sin(ang) * rad,
        vx: -vx * 0.1 + Math.cos(ang) * (0.35 + speedNorm * 0.45) + windX * 0.4,
        vy: -vy * 0.08 + windY * 0.45 + (Math.random() - 0.5) * 0.35,
        vz: -vz * 0.1 + Math.sin(ang) * (0.35 + speedNorm * 0.45),
        drag: 1.55,
        age: 0,
        maxAge: (0.64 + speedNorm * 0.56) * (0.8 + Math.random() * 0.4),
        startSize,
        endSize,
        rotation: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() > 0.5 ? 1 : -1) * (0.55 + Math.random() * 0.9),
        baseAlpha,
        r0,
        g0,
        b0,
        r1,
        g1,
        b1,
        curlPhase: Math.random() * Math.PI * 2,
      });
    }
  }

  private updateSparks(dt: number, time: number, windX: number, windY: number): void {
    let writeIdx = 0;
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const p = this.sparks[i];
      p.age += dt;
      if (p.age >= p.maxAge) {
        this.sparks.splice(i, 1);
        continue;
      }

      const t = p.age / p.maxAge;
      const fade = (1 - t) * (1 - t);
      const swirlX = Math.cos(time * 6.0 + p.swirlPhase) * p.swirlAmp;
      const swirlZ = Math.sin(time * 6.0 + p.swirlPhase) * p.swirlAmp;

      p.x += (p.vx + swirlX + windX * 0.25) * dt;
      p.y += (p.vy + windY * 0.2) * dt;
      p.z += (p.vz + swirlZ) * dt;

      const damp = Math.max(0, 1 - p.drag * dt);
      p.vx *= damp;
      p.vz *= damp;
      p.vy -= p.gravity * dt;

      const i3 = writeIdx * 3;
      this.sparkPos[i3] = p.x;
      this.sparkPos[i3 + 1] = p.y;
      this.sparkPos[i3 + 2] = p.z;

      // Subtle twinkle + HDR luminance boost
      const twinkle = 0.85 + 0.15 * Math.sin(time * 18.0 + p.swirlPhase);
      const lum = p.boost * twinkle;
      this.sparkCol[i3] = p.r * lum;
      this.sparkCol[i3 + 1] = p.g * lum;
      this.sparkCol[i3 + 2] = p.b * lum;

      this.sparkSize[writeIdx] = p.size * (0.45 + 0.55 * (1 - t));
      this.sparkAlpha[writeIdx] = fade;
      writeIdx++;
    }

    (this.sparkGeo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    (this.sparkGeo.getAttribute('aColor') as THREE.BufferAttribute).needsUpdate = true;
    (this.sparkGeo.getAttribute('aSize') as THREE.BufferAttribute).needsUpdate = true;
    (this.sparkGeo.getAttribute('aAlpha') as THREE.BufferAttribute).needsUpdate = true;
    this.sparkGeo.setDrawRange(0, writeIdx);
  }

  private updateSmokePool(
    pool: SmokeWisp[],
    posArr: Float32Array,
    colArr: Float32Array,
    sizeArr: Float32Array,
    alphaArr: Float32Array,
    rotArr: Float32Array,
    geo: THREE.BufferGeometry,
    dt: number,
    time: number,
    windX: number,
    windY: number,
  ): void {
    let writeIdx = 0;
    for (let i = pool.length - 1; i >= 0; i--) {
      const w = pool[i];
      w.age += dt;
      if (w.age >= w.maxAge) {
        pool.splice(i, 1);
        continue;
      }

      const t = w.age / w.maxAge;
      const curlX = Math.sin(time * 2.8 + w.curlPhase) * 0.32;
      const curlZ = Math.cos(time * 2.4 + w.curlPhase) * 0.32;

      w.x += (w.vx + curlX + windX * 0.5) * dt;
      w.y += (w.vy + windY * 0.5) * dt;
      w.z += (w.vz + curlZ) * dt;
      const damp = Math.max(0, 1 - w.drag * dt);
      w.vx *= damp;
      w.vy *= damp;
      w.vz *= damp;
      w.rotation += w.rotSpeed * dt;

      // Smooth fade-in then ethereal fade-out
      const env = t < 0.16 ? t / 0.16 : Math.pow(1 - (t - 0.16) / 0.84, 1.55);

      const i3 = writeIdx * 3;
      posArr[i3] = w.x;
      posArr[i3 + 1] = w.y;
      posArr[i3 + 2] = w.z;

      colArr[i3] = THREE.MathUtils.lerp(w.r0, w.r1, t);
      colArr[i3 + 1] = THREE.MathUtils.lerp(w.g0, w.g1, t);
      colArr[i3 + 2] = THREE.MathUtils.lerp(w.b0, w.b1, t);

      sizeArr[writeIdx] = THREE.MathUtils.lerp(w.startSize, w.endSize, Math.pow(t, 0.72));
      alphaArr[writeIdx] = w.baseAlpha * env;
      rotArr[writeIdx] = w.rotation;
      writeIdx++;
    }

    (geo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    (geo.getAttribute('aColor') as THREE.BufferAttribute).needsUpdate = true;
    (geo.getAttribute('aSize') as THREE.BufferAttribute).needsUpdate = true;
    (geo.getAttribute('aAlpha') as THREE.BufferAttribute).needsUpdate = true;
    (geo.getAttribute('aRotation') as THREE.BufferAttribute).needsUpdate = true;
    geo.setDrawRange(0, writeIdx);
  }
}
