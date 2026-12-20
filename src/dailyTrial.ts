import * as THREE from 'three';
import type {
  DailyTrialForceField,
  DailyTrialPocketSnapshot,
  DailyTrialSnapshot,
  DailyTrialTierInfo,
  DailyWindProfile,
  GravityPocketKind,
} from './types';

/**
 * Evaluates the dynamic Daily Trial mastery tier earned from the run's score and duration.
 */
export function computeDailyTrialTier(score: number, duration: number): DailyTrialTierInfo {
  if (score >= 2800 || duration >= 60) {
    return {
      id: 'celestial',
      title: 'Celestial Grandmaster',
      subtitle: 'Supreme Harmony of the Upper Spire',
      colorHex: '#8ef8ff',
      accentHex: '#ffe994',
      nextHint: 'Peak Mastery Achieved',
    };
  }
  if (score >= 1400 || duration >= 36) {
    return {
      id: 'gold',
      title: 'Gold Master',
      subtitle: 'Radiant Command of Wind & Gravity',
      colorHex: '#ffd76a',
      accentHex: '#fff3be',
      nextHint: '2,800 pts or 60s for Celestial',
    };
  }
  if (score >= 500 || duration >= 18) {
    return {
      id: 'silver',
      title: 'Silver Adept',
      subtitle: 'Poised Resonance Amid Shifting Gales',
      colorHex: '#cfdbe8',
      accentHex: '#eef6ff',
      nextHint: '1,400 pts or 36s for Gold Master',
    };
  }
  return {
    id: 'bronze',
    title: 'Bronze Initiate',
    subtitle: 'First Steps on the Daily Vertical Path',
    colorHex: '#df9c62',
    accentHex: '#ffd1a3',
    nextHint: '500 pts or 18s for Silver Adept',
  };
}

export interface DailyTrialConfig {
  dateKey: string;
  trialName: string;
  tagline: string;
  windProfile: DailyWindProfile;
  windLabel: string;
  gravityLabel: string;
  scoreMultiplier: number;
  windStrength: number;
  gustPeriod: number;
  gustDuration: number;
  pocketSpecs: Array<{
    kind: GravityPocketKind;
    baseY: number;
    halfHeight: number;
    gravityMult: number;
    driftAmp: number;
    driftSpeed: number;
    phase: number;
  }>;
}

interface TrialArchetype {
  name: string;
  tagline: string;
  windProfile: DailyWindProfile;
  windLabel: string;
  gravityLabel: string;
  scoreMultiplier: number;
  windStrength: number;
  gustPeriod: number;
  gustDuration: number;
  pocketPreset: 'float_single' | 'zero_g_pair' | 'heavy_low_pair' | 'heavy_well' | 'twin_shift';
}

const TRIAL_ARCHETYPES: readonly TrialArchetype[] = [
  {
    name: 'Gale of the Jade Peak',
    tagline: 'Mountain crosswinds & a rising jade float band',
    windProfile: 'crosswind',
    windLabel: 'Mountain Crosswinds',
    gravityLabel: 'Jade Float Band',
    scoreMultiplier: 1.5,
    windStrength: 2.85,
    gustPeriod: 7.4,
    gustDuration: 3.3,
    pocketPreset: 'float_single',
  },
  {
    name: 'Zero-G Sanctuary',
    tagline: 'Swirling temple breezes & dual float-sink pockets',
    windProfile: 'swirling',
    windLabel: 'Swirling Zephyrs',
    gravityLabel: 'Zero-G & Heavy Bands',
    scoreMultiplier: 1.75,
    windStrength: 2.45,
    gustPeriod: 6.8,
    gustDuration: 3.6,
    pocketPreset: 'zero_g_pair',
  },
  {
    name: 'Crosswind Gauntlet',
    tagline: 'Brisk alternating gusts & shifting gravity pockets',
    windProfile: 'gust_bursts',
    windLabel: 'Alternating Gales',
    gravityLabel: 'Shifting Float & Sink',
    scoreMultiplier: 2.0,
    windStrength: 3.45,
    gustPeriod: 6.0,
    gustDuration: 2.9,
    pocketPreset: 'heavy_low_pair',
  },
  {
    name: 'Monsoon Vortex',
    tagline: 'Spiraling draft currents & a heavy amber gravity well',
    windProfile: 'swirling',
    windLabel: 'Vortex Gusts',
    gravityLabel: 'Amber Gravity Well',
    scoreMultiplier: 1.75,
    windStrength: 3.05,
    gustPeriod: 6.6,
    gustDuration: 3.4,
    pocketPreset: 'heavy_well',
  },
  {
    name: 'Celestial Undertow',
    tagline: 'Sweeping canyon gusts & counter-drifting altitude bands',
    windProfile: 'crosswind',
    windLabel: 'Canyon Gusts',
    gravityLabel: 'Twin Shifting Pockets',
    scoreMultiplier: 2.0,
    windStrength: 3.25,
    gustPeriod: 6.2,
    gustDuration: 3.1,
    pocketPreset: 'twin_shift',
  },
  {
    name: 'Jade Zephyr Ascent',
    tagline: 'Rhythmic summit gusts & buoyant cyan sanctuary zone',
    windProfile: 'gust_bursts',
    windLabel: 'Summit Gusts',
    gravityLabel: 'Buoyant Cyan Band',
    scoreMultiplier: 1.5,
    windStrength: 2.65,
    gustPeriod: 7.2,
    gustDuration: 3.2,
    pocketPreset: 'float_single',
  },
];

export function getUtcDateKey(date = new Date()): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function hashStringFNV1a(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

function createMulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateDailyTrialConfig(dateKey = getUtcDateKey()): DailyTrialConfig {
  const seed = hashStringFNV1a(`magnetic-melody-daily:${dateKey}`);
  const rng = createMulberry32(seed);

  const archetype = TRIAL_ARCHETYPES[Math.floor(rng() * TRIAL_ARCHETYPES.length)];
  const phaseA = rng() * Math.PI * 2;
  const phaseB = phaseA + Math.PI * (0.75 + rng() * 0.5);

  const pocketSpecs: DailyTrialConfig['pocketSpecs'] = [];
  if (archetype.pocketPreset === 'float_single') {
    pocketSpecs.push({
      kind: 'low',
      baseY: 7.4 + rng() * 1.4,
      halfHeight: 2.3,
      gravityMult: 0.44,
      driftAmp: 2.4,
      driftSpeed: 0.32 + rng() * 0.1,
      phase: phaseA,
    });
  } else if (archetype.pocketPreset === 'zero_g_pair') {
    pocketSpecs.push(
      {
        kind: 'low',
        baseY: 9.8 + rng() * 1.0,
        halfHeight: 2.25,
        gravityMult: 0.32,
        driftAmp: 1.85,
        driftSpeed: 0.28 + rng() * 0.08,
        phase: phaseA,
      },
      {
        kind: 'heavy',
        baseY: 4.9 + rng() * 0.8,
        halfHeight: 1.7,
        gravityMult: 1.48,
        driftAmp: 1.2,
        driftSpeed: 0.34 + rng() * 0.08,
        phase: phaseB,
      },
    );
  } else if (archetype.pocketPreset === 'heavy_well') {
    pocketSpecs.push(
      {
        kind: 'heavy',
        baseY: 7.2 + rng() * 1.2,
        halfHeight: 2.1,
        gravityMult: 1.56,
        driftAmp: 2.1,
        driftSpeed: 0.36 + rng() * 0.1,
        phase: phaseA,
      },
      {
        kind: 'low',
        baseY: 11.6 + rng() * 0.8,
        halfHeight: 1.85,
        gravityMult: 0.46,
        driftAmp: 1.4,
        driftSpeed: 0.3 + rng() * 0.08,
        phase: phaseB,
      },
    );
  } else {
    // heavy_low_pair or twin_shift
    pocketSpecs.push(
      {
        kind: 'low',
        baseY: 9.4 + rng() * 1.2,
        halfHeight: 2.05,
        gravityMult: 0.42,
        driftAmp: 2.1,
        driftSpeed: 0.36 + rng() * 0.1,
        phase: phaseA,
      },
      {
        kind: 'heavy',
        baseY: 5.2 + rng() * 0.9,
        halfHeight: 1.8,
        gravityMult: 1.54,
        driftAmp: 1.5,
        driftSpeed: 0.42 + rng() * 0.1,
        phase: phaseB,
      },
    );
  }

  return {
    dateKey,
    trialName: archetype.name,
    tagline: archetype.tagline,
    windProfile: archetype.windProfile,
    windLabel: archetype.windLabel,
    gravityLabel: archetype.gravityLabel,
    scoreMultiplier: archetype.scoreMultiplier,
    windStrength: archetype.windStrength * (0.94 + rng() * 0.12),
    gustPeriod: archetype.gustPeriod * (0.92 + rng() * 0.16),
    gustDuration: archetype.gustDuration,
    pocketSpecs,
  };
}

interface ActivePocketVisual {
  kind: GravityPocketKind;
  y: number;
  baseY: number;
  halfHeight: number;
  gravityMult: number;
  driftAmp: number;
  driftSpeed: number;
  phase: number;
  group: THREE.Group;
  bandMat: THREE.ShaderMaterial;
  topRing: THREE.Mesh<THREE.TorusGeometry, THREE.MeshBasicMaterial>;
  botRing: THREE.Mesh<THREE.TorusGeometry, THREE.MeshBasicMaterial>;
  motes: THREE.Points;
  moteBaseY: Float32Array;
  moteAngle: Float32Array;
  moteRadius: Float32Array;
}

export interface DailyTrialCallbacks {
  onGustStart?: (directionX: number, intensity: number) => void;
}

function createSoftMoteTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.4, 'rgba(255,255,255,0.55)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Manages the deterministic Daily Vertical Bell Trial:
 * - Periodic horizontal/swirling wind gusts with 3D wind-streak particles & directional whoosh callbacks
 * - Translucent glowing shifting gravity pockets (low-gravity cyan/jade float & heavy-gravity amber/violet sink)
 * - Zero dynamic PointLights so WebGL2 shaders never recompile when toggling Daily Trial mode.
 */
export class DailyTrialManager implements DailyTrialForceField {
  private readonly scene: THREE.Scene;
  private readonly root = new THREE.Group();
  private readonly callbacks: DailyTrialCallbacks;
  private readonly moteTex: THREE.CanvasTexture;

  private enabled = false;
  private config: DailyTrialConfig;

  // Wind simulation state
  private simTime = 0;
  private gustTimer = 1.6;
  private gustActiveTimer = 0;
  private gustIntensity = 0;
  private gustDirection = 1;
  private windX = 0;
  private windZ = 0;
  private swirlStrength = 0;
  private gustSeedStep = 0;

  // 3D Wind Streaks
  private readonly streakCount = 96;
  private readonly streakLines: THREE.LineSegments;
  private readonly streakMat: THREE.LineBasicMaterial;
  private readonly streakX: Float32Array;
  private readonly streakY: Float32Array;
  private readonly streakZ: Float32Array;
  private readonly streakSpeed: Float32Array;
  private readonly streakLen: Float32Array;

  // 3D Gravity Pockets
  private pockets: ActivePocketVisual[] = [];
  private readonly pocketsGroup = new THREE.Group();

  constructor(scene: THREE.Scene, callbacks: DailyTrialCallbacks = {}, initialDateKey?: string) {
    this.scene = scene;
    this.callbacks = callbacks;
    this.config = generateDailyTrialConfig(initialDateKey ?? getUtcDateKey());
    this.moteTex = createSoftMoteTexture();

    this.root.name = 'DailyTrialFX';
    this.root.visible = false;
    this.scene.add(this.root);

    // Build wind-streak LineSegments
    this.streakX = new Float32Array(this.streakCount);
    this.streakY = new Float32Array(this.streakCount);
    this.streakZ = new Float32Array(this.streakCount);
    this.streakSpeed = new Float32Array(this.streakCount);
    this.streakLen = new Float32Array(this.streakCount);

    const posArr = new Float32Array(this.streakCount * 6);
    for (let i = 0; i < this.streakCount; i++) {
      this.streakX[i] = (Math.random() - 0.5) * 14.0;
      this.streakY[i] = 1.6 + Math.random() * 14.4;
      this.streakZ[i] = (Math.random() - 0.5) * 8.0;
      this.streakSpeed[i] = 11.5 + (i % 6) * 2.2;
      this.streakLen[i] = 1.35 + (i % 5) * 0.42;
    }

    const streakGeo = new THREE.BufferGeometry();
    streakGeo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
    this.streakMat = new THREE.LineBasicMaterial({
      color: 0xaefce8,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.streakLines = new THREE.LineSegments(streakGeo, this.streakMat);
    this.streakLines.frustumCulled = false;
    this.root.add(this.streakLines);

    this.root.add(this.pocketsGroup);
    this.rebuildPocketVisuals();
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) {
      this.root.visible = false;
      this.gustIntensity = 0;
      this.windX = 0;
      this.windZ = 0;
      this.swirlStrength = 0;
    }
  }

  public setDateKey(dateKey: string): void {
    this.config = generateDailyTrialConfig(dateKey);
    this.rebuildPocketVisuals();
    this.resetRun();
  }

  public getConfig(): DailyTrialConfig {
    return this.config;
  }

  public getWindX(): number {
    return this.enabled ? this.windX : 0;
  }

  public resetRun(): void {
    this.simTime = 0;
    this.gustTimer = 2.0; // First gust arrives promptly so players feel the trial identity early
    this.gustActiveTimer = 0;
    this.gustIntensity = 0;
    this.gustDirection = 1;
    this.windX = 0;
    this.windZ = 0;
    this.swirlStrength = 0;
    this.gustSeedStep = 0;
    for (const p of this.pockets) {
      p.y = p.baseY;
      p.group.position.y = p.y;
    }
  }

  public triggerWindGustNow(): void {
    this.gustDirection = this.gustSeedStep % 2 === 0 ? 1 : -1;
    this.gustSeedStep++;
    this.gustActiveTimer = this.config.gustDuration;
    this.gustTimer = this.config.gustPeriod;
    this.gustIntensity = Math.max(this.gustIntensity, 0.72);
    this.callbacks.onGustStart?.(this.gustDirection, 1.0);
  }

  private rebuildPocketVisuals(): void {
    while (this.pocketsGroup.children.length > 0) {
      this.pocketsGroup.remove(this.pocketsGroup.children[0]);
    }
    this.pockets = [];

    for (const spec of this.config.pocketSpecs) {
      const isLow = spec.kind === 'low';
      const colorMain = isLow ? 0x48ffd4 : 0xff9838;
      const colorEdge = isLow ? 0x8ef4ff : 0xc05cff;

      const group = new THREE.Group();
      group.position.y = spec.baseY;

      // Translucent cylindrical altitude aura band
      const bandMat = new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uColorA: { value: new THREE.Color(colorMain) },
          uColorB: { value: new THREE.Color(colorEdge) },
          uDirection: { value: isLow ? 1.0 : -1.0 },
          uOpacity: { value: 0.24 },
        },
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uTime;
          uniform vec3 uColorA;
          uniform vec3 uColorB;
          uniform float uDirection;
          uniform float uOpacity;
          varying vec2 vUv;
          void main() {
            // Soft top/bottom feathered edges + subtle directional ripple bands
            float vFade = smoothstep(0.0, 0.22, vUv.y) * smoothstep(1.0, 0.78, vUv.y);
            float rimBand = smoothstep(0.18, 0.0, vUv.y) + smoothstep(0.82, 1.0, vUv.y);
            float scroll = vUv.y * 10.0 - uTime * 1.45 * uDirection;
            float wave = 0.55 + 0.45 * sin(scroll + sin(vUv.x * 12.566 + uTime * 0.8) * 0.8);
            vec3 col = mix(uColorA, uColorB, 0.35 + 0.45 * sin(vUv.x * 6.2831 + uTime * 0.65));
            col = mix(col, vec3(1.0, 0.98, 0.92), rimBand * 0.35);
            float alpha = (vFade * (0.45 + 0.55 * wave) + rimBand * 0.28) * uOpacity;
            gl_FragColor = vec4(col, alpha);
          }
        `,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      });

      const bandMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(7.9, 7.9, spec.halfHeight * 2, 48, 1, true),
        bandMat,
      );
      group.add(bandMesh);

      // Luminous top and bottom altitude boundary rings
      const ringGeo = new THREE.TorusGeometry(6.8, 0.042, 10, 64);
      const topMat = new THREE.MeshBasicMaterial({
        color: colorEdge,
        transparent: true,
        opacity: 0.48,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const botMat = new THREE.MeshBasicMaterial({
        color: colorMain,
        transparent: true,
        opacity: 0.48,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });

      const topRing = new THREE.Mesh(ringGeo, topMat);
      topRing.rotation.x = Math.PI / 2;
      topRing.position.y = spec.halfHeight;
      group.add(topRing);

      const botRing = new THREE.Mesh(ringGeo, botMat);
      botRing.rotation.x = Math.PI / 2;
      botRing.position.y = -spec.halfHeight;
      group.add(botRing);

      // Floating directional motes inside the pocket
      const moteCount = 56;
      const motePositions = new Float32Array(moteCount * 3);
      const moteBaseY = new Float32Array(moteCount);
      const moteAngle = new Float32Array(moteCount);
      const moteRadius = new Float32Array(moteCount);

      for (let i = 0; i < moteCount; i++) {
        const ang = (Math.PI * 2 * i) / moteCount + Math.random() * 0.2;
        const r = 2.4 + Math.random() * 4.9;
        const localY = (Math.random() * 2 - 1) * spec.halfHeight;
        moteAngle[i] = ang;
        moteRadius[i] = r;
        moteBaseY[i] = localY;
        motePositions[i * 3] = Math.cos(ang) * r;
        motePositions[i * 3 + 1] = localY;
        motePositions[i * 3 + 2] = Math.sin(ang) * r;
      }

      const moteGeo = new THREE.BufferGeometry();
      moteGeo.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
      const moteMat = new THREE.PointsMaterial({
        size: 0.34,
        map: this.moteTex,
        color: isLow ? 0x9effec : 0xffbe74,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const motes = new THREE.Points(moteGeo, moteMat);
      group.add(motes);

      this.pocketsGroup.add(group);
      this.pockets.push({
        kind: spec.kind,
        y: spec.baseY,
        baseY: spec.baseY,
        halfHeight: spec.halfHeight,
        gravityMult: spec.gravityMult,
        driftAmp: spec.driftAmp,
        driftSpeed: spec.driftSpeed,
        phase: spec.phase,
        group,
        bandMat,
        topRing,
        botRing,
        motes,
        moteBaseY,
        moteAngle,
        moteRadius,
      });
    }
  }

  public update(dt: number, activeGameplay: boolean): void {
    const showFx = this.enabled && activeGameplay;
    this.root.visible = showFx;
    if (!showFx) {
      this.gustIntensity = 0;
      this.windX = 0;
      this.windZ = 0;
      this.swirlStrength = 0;
      return;
    }

    this.simTime += dt;

    // 1. Periodic Wind Gust envelope
    if (this.gustActiveTimer > 0) {
      this.gustActiveTimer -= dt;
      const elapsedInGust = this.config.gustDuration - Math.max(0, this.gustActiveTimer);
      const u = THREE.MathUtils.clamp(elapsedInGust / Math.max(0.1, this.config.gustDuration), 0, 1);
      // Smooth bell-shaped gust curve (ramps cleanly in & tapers out)
      const targetIntensity = Math.sin(u * Math.PI);
      this.gustIntensity += (targetIntensity - this.gustIntensity) * Math.min(1, dt * 8);
    } else {
      this.gustIntensity = Math.max(0, this.gustIntensity - dt * 2.2);
      this.gustTimer -= dt;
      if (this.gustTimer <= 0) {
        this.gustSeedStep++;
        // Deterministic alternating / patterned gust direction
        if (this.config.windProfile === 'gust_bursts') {
          this.gustDirection = this.gustSeedStep % 2 === 0 ? 1 : -1;
        } else {
          this.gustDirection = (this.gustSeedStep % 3 === 0 ? -1 : 1) * (this.gustSeedStep % 2 === 0 ? 1 : -1);
        }
        this.gustActiveTimer = this.config.gustDuration;
        this.gustTimer = this.config.gustPeriod;
        this.callbacks.onGustStart?.(this.gustDirection, 1.0);
      }
    }

    // Compute active wind vector
    if (this.config.windProfile === 'swirling') {
      const ang = this.simTime * 0.85;
      this.windX = Math.cos(ang) * this.config.windStrength * (0.28 + this.gustIntensity * 0.72);
      this.windZ = Math.sin(ang) * this.config.windStrength * 0.45 * (0.28 + this.gustIntensity * 0.72);
      this.swirlStrength = this.config.windStrength * 0.42 * (0.25 + this.gustIntensity * 0.75);
      this.gustDirection = this.windX >= 0 ? 1 : -1;
    } else {
      const ambientBreeze = Math.sin(this.simTime * 0.7) * 0.14;
      this.windX =
        (this.gustDirection * this.gustIntensity + ambientBreeze) * this.config.windStrength;
      this.windZ = Math.sin(this.simTime * 1.15) * this.gustIntensity * 0.45;
      this.swirlStrength = 0;
    }

    // 2. Animate 3D Wind Streaks
    const streakVis = THREE.MathUtils.clamp(0.08 + this.gustIntensity * 0.62, 0, 0.72);
    this.streakMat.opacity = streakVis;
    const isSwirl = this.config.windProfile === 'swirling';
    this.streakMat.color.setHex(isSwirl ? 0x9cf4ff : 0xc8ffe8);

    const sAttr = this.streakLines.geometry.getAttribute('position') as THREE.BufferAttribute;
    const sArr = sAttr.array as Float32Array;
    const dirSign = this.windX >= 0 ? 1 : -1;
    const speedScale = 0.35 + this.gustIntensity * 1.15;

    for (let i = 0; i < this.streakCount; i++) {
      let x = this.streakX[i];
      let y = this.streakY[i];
      let z = this.streakZ[i];

      if (isSwirl) {
        const ang = Math.atan2(z, x) + dt * (1.25 + this.gustIntensity * 1.65);
        const r = Math.max(2.2, Math.min(8.2, Math.hypot(x, z)));
        x = Math.cos(ang) * r;
        z = Math.sin(ang) * r;
        y += Math.sin(this.simTime * 1.4 + i) * dt * 0.65;
        const tx = -Math.sin(ang) * this.streakLen[i] * (0.6 + this.gustIntensity * 0.7);
        const tz = Math.cos(ang) * this.streakLen[i] * (0.6 + this.gustIntensity * 0.7);
        const idx = i * 6;
        sArr[idx] = x;
        sArr[idx + 1] = y;
        sArr[idx + 2] = z;
        sArr[idx + 3] = x - tx;
        sArr[idx + 4] = y - 0.12;
        sArr[idx + 5] = z - tz;
      } else {
        x += dirSign * this.streakSpeed[i] * speedScale * dt;
        if (x > 7.5) x = -7.5;
        if (x < -7.5) x = 7.5;
        y += Math.sin(this.simTime * 1.6 + i * 0.7) * dt * 0.35;
        const len = this.streakLen[i] * (0.55 + this.gustIntensity * 1.15);
        const idx = i * 6;
        sArr[idx] = x;
        sArr[idx + 1] = y;
        sArr[idx + 2] = z;
        sArr[idx + 3] = x - dirSign * len;
        sArr[idx + 4] = y + Math.sin(this.simTime * 2.2 + i) * 0.14;
        sArr[idx + 5] = z;
      }

      this.streakX[i] = x;
      this.streakY[i] = y;
      this.streakZ[i] = z;
    }
    sAttr.needsUpdate = true;

    // 3. Animate Shifting Gravity Pockets
    for (const p of this.pockets) {
      p.y = THREE.MathUtils.clamp(
        p.baseY + Math.sin(this.simTime * p.driftSpeed + p.phase) * p.driftAmp,
        3.2,
        13.2,
      );
      p.group.position.y = p.y;
      p.bandMat.uniforms.uTime.value = this.simTime;
      const pulse = 0.85 + 0.15 * Math.sin(this.simTime * 2.1 + p.phase);
      p.bandMat.uniforms.uOpacity.value = (p.kind === 'low' ? 0.22 : 0.24) * pulse;

      p.topRing.rotation.z = this.simTime * (p.kind === 'low' ? 0.42 : -0.55);
      p.botRing.rotation.z = -this.simTime * (p.kind === 'low' ? 0.42 : -0.55);
      p.topRing.material.opacity = 0.36 + 0.16 * pulse;
      p.botRing.material.opacity = 0.36 + 0.16 * pulse;

      // Directional floating motes (rising in low-G cyan/jade, sinking in heavy-G amber/violet)
      const mAttr = p.motes.geometry.getAttribute('position') as THREE.BufferAttribute;
      const mArr = mAttr.array as Float32Array;
      const span = p.halfHeight * 2;
      const dir = p.kind === 'low' ? 1 : -1;
      for (let i = 0; i < p.moteBaseY.length; i++) {
        const rawY = p.moteBaseY[i] + this.simTime * dir * (0.95 + (i % 4) * 0.22);
        const wrapped = ((((rawY + p.halfHeight) % span) + span) % span) - p.halfHeight;
        const ang = p.moteAngle[i] + this.simTime * 0.22 * dir;
        const r = p.moteRadius[i];
        mArr[i * 3] = Math.cos(ang) * r;
        mArr[i * 3 + 1] = wrapped;
        mArr[i * 3 + 2] = Math.sin(ang) * r;
      }
      mAttr.needsUpdate = true;
    }
  }

  public sampleWindForce(x: number, _y: number, z: number): { fx: number; fz: number } {
    if (!this.enabled) return { fx: 0, fz: 0 };
    let fx = this.windX;
    let fz = this.windZ;
    if (this.swirlStrength > 0.01) {
      // Gentle tangential swirl around the shaft axis
      fx += -z * this.swirlStrength * 0.32;
      fz += x * this.swirlStrength * 0.24;
    }
    return { fx, fz };
  }

  public sampleGravityMultiplier(y: number): number {
    if (!this.enabled || this.pockets.length === 0) return 1.0;
    let mult = 1.0;
    for (const p of this.pockets) {
      const dist = Math.abs(y - p.y);
      if (dist < p.halfHeight + 0.85) {
        const t = 1 - THREE.MathUtils.smoothstep(dist, p.halfHeight * 0.55, p.halfHeight + 0.85);
        mult = THREE.MathUtils.lerp(mult, p.gravityMult, t);
      }
    }
    return THREE.MathUtils.clamp(mult, 0.28, 1.72);
  }

  public getSnapshot(todayBestDuration = 0, todayBestScore = 0): DailyTrialSnapshot {
    const pocketSnaps: DailyTrialPocketSnapshot[] = this.pockets.map((p) => ({
      kind: p.kind,
      y: Math.round(p.y * 10) / 10,
      halfHeight: p.halfHeight,
      gravityMult: p.gravityMult,
    }));
    return {
      enabled: this.enabled,
      dateKey: this.config.dateKey,
      trialName: this.config.trialName,
      tagline: this.config.tagline,
      windProfile: this.config.windProfile,
      windLabel: this.config.windLabel,
      gravityLabel: this.config.gravityLabel,
      scoreMultiplier: this.config.scoreMultiplier,
      windX: Math.round(this.windX * 100) / 100,
      windZ: Math.round(this.windZ * 100) / 100,
      gustIntensity: Math.round(this.gustIntensity * 100) / 100,
      gustDirection: this.gustDirection,
      pockets: pocketSnaps,
      todayBestDuration: Math.round(todayBestDuration * 10) / 10,
      todayBestScore: Math.round(todayBestScore),
    };
  }
}
