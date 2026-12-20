import * as THREE from 'three';
import type { BellKind, ConstellationSnapshot, ConstellationsStateSnapshot } from './types';

export interface ConstellationCallbacks {
  onIlluminate?: (
    constellationId: string,
    constellationName: string,
    triggerReason: string,
    worldPos: THREE.Vector3,
    pan: number,
    index: number,
  ) => void;
}

interface ConstellationDef {
  id: string;
  name: string;
  angleDeg: number; // Center azimuth along upper rear temple arc (270 = directly back-center)
  baseY: number;
  radius: number;
  /** Local 2D star node coordinates [u (horizontal span), v (vertical span)] */
  stars: ReadonlyArray<[number, number]>;
  /** Pairs of star indices forming connecting constellation lines */
  edges: ReadonlyArray<[number, number]>;
}

const CONSTELLATION_DEFS: readonly ConstellationDef[] = [
  {
    id: 'lotus_crown',
    name: 'The Lotus Crown',
    angleDeg: 270,
    baseY: 16.4,
    radius: 9.25,
    stars: [
      [0.0, 1.45],   // 0 apex
      [-1.15, 0.65], // 1 upper-left petal
      [1.15, 0.65],  // 2 upper-right petal
      [-2.15, -0.35], // 3 outer-left petal
      [2.15, -0.35],  // 4 outer-right petal
      [-0.95, -0.95], // 5 lower-left calyx
      [0.95, -0.95],  // 6 lower-right calyx
      [0.0, -0.1],   // 7 luminous heart
    ],
    edges: [
      [0, 1],
      [0, 2],
      [1, 3],
      [2, 4],
      [3, 5],
      [4, 6],
      [5, 6],
      [0, 7],
      [1, 7],
      [2, 7],
      [5, 7],
      [6, 7],
    ],
  },
  {
    id: 'celestial_bell',
    name: 'The Celestial Bell',
    angleDeg: 234,
    baseY: 15.6,
    radius: 9.35,
    stars: [
      [0.0, 1.55],   // 0 crown loop
      [-0.75, 0.85], // 1 left shoulder
      [0.75, 0.85],  // 2 right shoulder
      [-1.15, -0.35], // 3 left waist
      [1.15, -0.35],  // 4 right waist
      [-1.55, -1.1], // 5 left lip
      [1.55, -1.1],  // 6 right lip
      [0.0, -1.45],  // 7 clapper star
    ],
    edges: [
      [0, 1],
      [0, 2],
      [1, 3],
      [2, 4],
      [3, 5],
      [4, 6],
      [5, 6],
      [0, 7],
    ],
  },
  {
    id: 'pilgrim_lantern',
    name: "The Pilgrim's Lantern",
    angleDeg: 306,
    baseY: 15.6,
    radius: 9.35,
    stars: [
      [0.0, 1.75],   // 0 hanging hook
      [0.0, 1.05],   // 1 top cap
      [-1.05, 0.15], // 2 left facet
      [1.05, 0.15],  // 3 right facet
      [0.0, 0.15],   // 4 flame core
      [-0.75, -0.85], // 5 bottom-left
      [0.75, -0.85],  // 6 bottom-right
      [0.0, -1.4],   // 7 tassel star
    ],
    edges: [
      [0, 1],
      [1, 2],
      [1, 3],
      [2, 5],
      [3, 6],
      [5, 6],
      [5, 7],
      [6, 7],
      [1, 4],
      [4, 7],
    ],
  },
  {
    id: 'twin_polarity',
    name: 'The Twin Polarity',
    angleDeg: 251,
    baseY: 13.6,
    radius: 9.45,
    stars: [
      [-1.2, 0.95],  // 0 upper-left pole
      [0.0, 1.25],   // 1 bridge crest
      [1.2, 0.65],   // 2 right upper
      [1.05, -0.75], // 3 lower-right pole
      [-0.1, -1.1],  // 4 lower bridge
      [-1.15, -0.45], // 5 left lower
    ],
    edges: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 5],
      [5, 0],
      [0, 3],
    ],
  },
  {
    id: 'astral_harp',
    name: 'The Astral Harp',
    angleDeg: 289,
    baseY: 13.6,
    radius: 9.45,
    stars: [
      [-1.05, 1.2],  // 0 top pillar
      [-0.1, 1.35],  // 1 neck crest
      [0.95, 0.85],  // 2 curved horn
      [1.25, -0.25], // 3 soundbox top
      [0.45, -1.05], // 4 soundbox base
      [-0.85, -0.95], // 5 pillar foot
      [-0.2, 0.15],  // 6 inner string node
    ],
    edges: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 5],
      [5, 0],
      [1, 6],
      [6, 4],
    ],
  },
];

interface ConstellationInstance {
  def: ConstellationDef;
  index: number;
  centerWorld: THREE.Vector3;
  starPositions: THREE.Vector3[];
  starPoints: THREE.Points;
  starMat: THREE.PointsMaterial;
  haloPoints: THREE.Points;
  haloMat: THREE.PointsMaterial;
  lineMesh: THREE.LineSegments;
  lineMat: THREE.LineBasicMaterial;
  linePosAttr: THREE.BufferAttribute;
  edgeStarts: THREE.Vector3[];
  edgeEnds: THREE.Vector3[];
  lit: boolean;
  traceProgress: number; // 0..1 progressive trace animation
  bloomPulse: number; // 0..1 celebration bloom when newly lit
  triggerReason: string;
}

interface UpperChordChime {
  bellId: number;
  kind: BellKind;
  freq: number;
  y: number;
  time: number;
}

function createStarSpriteTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const c = size / 2;
    ctx.clearRect(0, 0, size, size);

    // Soft golden-indigo outer aura
    const g = ctx.createRadialGradient(c, c, 2, c, c, c);
    g.addColorStop(0, 'rgba(255, 252, 236, 1.0)');
    g.addColorStop(0.22, 'rgba(255, 230, 152, 0.92)');
    g.addColorStop(0.5, 'rgba(136, 162, 255, 0.34)');
    g.addColorStop(1, 'rgba(84, 108, 220, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);

    // Crisp 4-point celestial star flare
    ctx.fillStyle = 'rgba(255, 250, 224, 0.94)';
    ctx.beginPath();
    ctx.moveTo(c, 6);
    ctx.quadraticCurveTo(c + 5, c - 5, size - 6, c);
    ctx.quadraticCurveTo(c + 5, c + 5, c, size - 6);
    ctx.quadraticCurveTo(c - 5, c + 5, 6, c);
    ctx.quadraticCurveTo(c - 5, c - 5, c, 6);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSoftHaloTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(32, 32, 1, 32, 32, 32);
    g.addColorStop(0, 'rgba(255, 240, 184, 0.95)');
    g.addColorStop(0.42, 'rgba(128, 152, 255, 0.45)');
    g.addColorStop(1, 'rgba(72, 92, 210, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Manages the Night-Sky Mystic Constellations in the upper temple shaft / sky vault:
 * - Subtle ambient night-sky star veil in the upper dome
 * - 5 mystic constellations that trace luminous star nodes and connecting golden-indigo
 *   lines when players hit rare musical chord progressions or high-altitude harmonic resonances
 * - Zero dynamic PointLights so WebGL2 shaders never recompile.
 */
export class ConstellationManager {
  private readonly scene: THREE.Scene;
  private readonly callbacks: ConstellationCallbacks;
  private readonly root = new THREE.Group();
  private readonly starTex: THREE.CanvasTexture;
  private readonly haloTex: THREE.CanvasTexture;
  private readonly constellations: ConstellationInstance[] = [];

  // Subtle ambient background night-sky stars across the upper vault
  private readonly ambientStars: THREE.Points;
  private readonly ambientStarsMat: THREE.PointsMaterial;

  // Chord progression detection state
  private recentUpperChimes: UpperChordChime[] = [];
  private progressionCooldown = 0;
  private lastTriggeredName = '';

  constructor(scene: THREE.Scene, callbacks: ConstellationCallbacks = {}) {
    this.scene = scene;
    this.callbacks = callbacks;
    this.starTex = createStarSpriteTexture();
    this.haloTex = createSoftHaloTexture();

    this.root.name = 'NightSkyConstellations';
    this.scene.add(this.root);

    // 1. Subtle ambient upper-shaft night-sky starfield veil
    const ambCount = 90;
    const ambPos = new Float32Array(ambCount * 3);
    const ambCol = new Float32Array(ambCount * 3);
    const cGold = new THREE.Color(0xffe6a6);
    const cIndigo = new THREE.Color(0x96b4ff);
    const cWhite = new THREE.Color(0xf6f8ff);
    for (let i = 0; i < ambCount; i++) {
      const ang = THREE.MathUtils.degToRad(202 + (i / ambCount) * 136 + ((i * 37) % 11) * 0.4);
      const r = 9.75 + (i % 3) * 0.15;
      const y = 11.8 + ((i * 53) % 100) * 0.082;
      ambPos[i * 3] = Math.cos(ang) * r;
      ambPos[i * 3 + 1] = y;
      ambPos[i * 3 + 2] = Math.sin(ang) * r;
      const pick = i % 3 === 0 ? cGold : i % 3 === 1 ? cIndigo : cWhite;
      ambCol[i * 3] = pick.r;
      ambCol[i * 3 + 1] = pick.g;
      ambCol[i * 3 + 2] = pick.b;
    }
    const ambGeo = new THREE.BufferGeometry();
    ambGeo.setAttribute('position', new THREE.BufferAttribute(ambPos, 3));
    ambGeo.setAttribute('color', new THREE.BufferAttribute(ambCol, 3));
    this.ambientStarsMat = new THREE.PointsMaterial({
      size: 0.28,
      map: this.haloTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.22,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.ambientStars = new THREE.Points(ambGeo, this.ambientStarsMat);
    this.root.add(this.ambientStars);

    // 2. Build the 5 mystic constellations along the upper rear vault arc
    const goldColor = new THREE.Color(0xffe288);
    const indigoColor = new THREE.Color(0x7c96ff);

    CONSTELLATION_DEFS.forEach((def, index) => {
      const centerAngle = THREE.MathUtils.degToRad(def.angleDeg);
      const centerWorld = new THREE.Vector3(
        Math.cos(centerAngle) * def.radius,
        def.baseY,
        Math.sin(centerAngle) * def.radius,
      );

      // Local tangent axes along the curved temple vault facing inward toward the camera
      const radialOut = new THREE.Vector3(Math.cos(centerAngle), 0, Math.sin(centerAngle));
      const tangentRight = new THREE.Vector3(-radialOut.z, 0, radialOut.x).normalize();

      const starPositions: THREE.Vector3[] = def.stars.map(([u, v]) => {
        // Curve gently along the cylindrical shaft arc
        const p = centerWorld
          .clone()
          .addScaledVector(tangentRight, u)
          .add(new THREE.Vector3(0, v, 0));
        // Project onto cylinder radius so stars hug the upper vault gracefully
        const horizLen = Math.hypot(p.x, p.z);
        if (horizLen > 0.01) {
          p.x = (p.x / horizLen) * def.radius;
          p.z = (p.z / horizLen) * def.radius;
        }
        return p;
      });

      const starArr = new Float32Array(starPositions.length * 3);
      const starColors = new Float32Array(starPositions.length * 3);
      starPositions.forEach((pos, si) => {
        starArr[si * 3] = pos.x;
        starArr[si * 3 + 1] = pos.y;
        starArr[si * 3 + 2] = pos.z;
        const c = si % 2 === 0 ? goldColor : indigoColor;
        starColors[si * 3] = c.r;
        starColors[si * 3 + 1] = c.g;
        starColors[si * 3 + 2] = c.b;
      });

      const starGeo = new THREE.BufferGeometry();
      starGeo.setAttribute('position', new THREE.BufferAttribute(starArr, 3));
      starGeo.setAttribute('color', new THREE.BufferAttribute(starColors, 3));

      const starMat = new THREE.PointsMaterial({
        size: 0.72,
        map: this.starTex,
        vertexColors: true,
        transparent: true,
        opacity: 0.08,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const starPoints = new THREE.Points(starGeo, starMat);
      this.root.add(starPoints);

      const haloGeo = new THREE.BufferGeometry();
      haloGeo.setAttribute('position', new THREE.BufferAttribute(starArr.slice(), 3));
      const haloMat = new THREE.PointsMaterial({
        size: 1.55,
        map: this.haloTex,
        color: 0x9cb4ff,
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const haloPoints = new THREE.Points(haloGeo, haloMat);
      this.root.add(haloPoints);

      // Connecting golden-indigo constellation lines (animated progressively from start->end)
      const edgeStarts: THREE.Vector3[] = [];
      const edgeEnds: THREE.Vector3[] = [];
      const linePosArr = new Float32Array(def.edges.length * 6);
      const lineColArr = new Float32Array(def.edges.length * 6);

      def.edges.forEach(([aIdx, bIdx], ei) => {
        const pA = starPositions[aIdx];
        const pB = starPositions[bIdx];
        edgeStarts.push(pA);
        edgeEnds.push(pB);

        const base = ei * 6;
        linePosArr[base] = pA.x;
        linePosArr[base + 1] = pA.y;
        linePosArr[base + 2] = pA.z;
        linePosArr[base + 3] = pA.x;
        linePosArr[base + 4] = pA.y;
        linePosArr[base + 5] = pA.z;

        // Golden start -> Mystic indigo end gradient on each constellation filament
        lineColArr[base] = goldColor.r;
        lineColArr[base + 1] = goldColor.g;
        lineColArr[base + 2] = goldColor.b;
        lineColArr[base + 3] = indigoColor.r;
        lineColArr[base + 4] = indigoColor.g;
        lineColArr[base + 5] = indigoColor.b;
      });

      const lineGeo = new THREE.BufferGeometry();
      const linePosAttr = new THREE.BufferAttribute(linePosArr, 3);
      lineGeo.setAttribute('position', linePosAttr);
      lineGeo.setAttribute('color', new THREE.BufferAttribute(lineColArr, 3));
      const lineMat = new THREE.LineBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const lineMesh = new THREE.LineSegments(lineGeo, lineMat);
      lineMesh.visible = false;
      this.root.add(lineMesh);

      this.constellations.push({
        def,
        index,
        centerWorld,
        starPositions,
        starPoints,
        starMat,
        haloPoints,
        haloMat,
        lineMesh,
        lineMat,
        linePosAttr,
        edgeStarts,
        edgeEnds,
        lit: false,
        traceProgress: 0,
        bloomPulse: 0,
        triggerReason: '',
      });
    });
  }

  public reset(): void {
    this.recentUpperChimes = [];
    this.progressionCooldown = 0;
    this.lastTriggeredName = '';
    for (const c of this.constellations) {
      c.lit = false;
      c.traceProgress = 0;
      c.bloomPulse = 0;
      c.triggerReason = '';
      c.starMat.opacity = 0.08;
      c.haloMat.opacity = 0.0;
      c.lineMat.opacity = 0.0;
      c.lineMesh.visible = false;
    }
  }

  /**
   * Tracks high-altitude chimes to detect rare musical chord progressions:
   * - Ascending Celestial Triad (3 rising-pitch sacred chimes in upper shaft within 2.5s)
   * - Twin Polarity Chord (Inverted + Standard bell chiming together in upper shaft)
   * - Prismatic Harmonic Triad (3 distinct bell kinds chiming in upper shaft within 2.8s)
   */
  public onBellChime(bellId: number, kind: BellKind, freq: number, y: number, time: number): void {
    if (kind === 'cursed' || y < 7.2) return;

    const windowSec = 2.6;
    this.recentUpperChimes = this.recentUpperChimes.filter((c) => time - c.time <= windowSec);
    this.recentUpperChimes.push({ bellId, kind, freq, y, time });

    if (this.progressionCooldown > 0) return;

    // 1. Check Twin Polarity Chord (Inverted + Standard within 0.85s)
    const recentShort = this.recentUpperChimes.filter((c) => time - c.time <= 0.85);
    const hasInverted = recentShort.some((c) => c.kind === 'inverted');
    const hasStandard = recentShort.some((c) => c.kind !== 'inverted');
    if (hasInverted && hasStandard) {
      if (this.illuminateById('twin_polarity', 'Polarity Harmonic Chord')) {
        this.recentUpperChimes = [];
        return;
      }
    }

    // 2. Check Prismatic 3-Kind Triad (3 distinct sacred bell kinds in upper shaft)
    const distinctKinds = new Set(this.recentUpperChimes.map((c) => c.kind));
    if (distinctKinds.size >= 3) {
      if (this.illuminateById('astral_harp', 'Prismatic Bell Triad')) {
        this.recentUpperChimes = [];
        return;
      }
    }

    // 3. Check Ascending Musical Progression (3 consecutive rising-pitch chimes)
    if (this.recentUpperChimes.length >= 3) {
      const last3 = this.recentUpperChimes.slice(-3);
      const uniqueBells = new Set(last3.map((c) => c.bellId)).size >= 2;
      if (uniqueBells && last3[0].freq < last3[1].freq * 0.98 && last3[1].freq < last3[2].freq * 0.98) {
        if (this.illuminateById('pilgrim_lantern', 'Ascending Celestial Triad')) {
          this.recentUpperChimes = [];
          return;
        }
      }
    }
  }

  /**
   * Called when players trigger a High-Altitude Harmonic Resonance in the upper temple shaft.
   */
  public onHarmonicResonance(bellCount: number): void {
    if (this.progressionCooldown > 0) return;
    if (bellCount >= 3) {
      if (this.illuminateById('lotus_crown', `${bellCount}-Bell Harmonic Chord`)) return;
    }
    this.illuminateNextUnlit(
      bellCount >= 3 ? `${bellCount}-Bell Harmonic Chord` : 'Upper-Shaft Harmonic Resonance',
    );
  }

  /**
   * Called when a Rhythmic Mantra sequence completes — can illuminate an unlit constellation.
   */
  public onMantraComplete(): void {
    if (this.progressionCooldown > 0) return;
    this.illuminateNextUnlit('Sacred Mantra Progression');
  }

  /**
   * Manually triggers a specific constellation by index (or next unlit) for testing/verification.
   */
  public triggerConstellation(index?: number, reason = 'Celestial Chord Progression'): boolean {
    if (typeof index === 'number' && index >= 0 && index < this.constellations.length) {
      return this.illuminateInstance(this.constellations[index], reason, true);
    }
    return this.illuminateNextUnlit(reason, true);
  }

  private illuminateById(id: string, reason: string): boolean {
    const target = this.constellations.find((c) => c.def.id === id);
    if (target && !target.lit) {
      return this.illuminateInstance(target, reason, false);
    }
    return this.illuminateNextUnlit(reason, false);
  }

  private illuminateNextUnlit(reason: string, allowRelight = false): boolean {
    const unlit = this.constellations.find((c) => !c.lit);
    if (unlit) {
      return this.illuminateInstance(unlit, reason, false);
    }
    if (allowRelight && this.constellations.length > 0) {
      // Pulse all lit constellations with a celestial resonance shimmer
      const first = this.constellations[0];
      return this.illuminateInstance(first, reason, true);
    }
    // If all 5 constellations are already lit, softly re-bloom them together on rare chords!
    if (this.constellations.length > 0) {
      for (const c of this.constellations) {
        c.bloomPulse = Math.max(c.bloomPulse, 0.72);
      }
      this.progressionCooldown = 2.4;
      return false;
    }
    return false;
  }

  private illuminateInstance(c: ConstellationInstance, reason: string, forceRelight: boolean): boolean {
    if (c.lit && !forceRelight) return false;
    c.lit = true;
    c.traceProgress = 0.02;
    c.bloomPulse = 1.0;
    c.triggerReason = reason;
    c.lineMesh.visible = true;
    this.lastTriggeredName = c.def.name;
    this.progressionCooldown = 2.0;

    const pan = THREE.MathUtils.clamp(c.centerWorld.x / 6.5, -0.75, 0.75);
    this.callbacks.onIlluminate?.(c.def.id, c.def.name, reason, c.centerWorld.clone(), pan, c.index);
    return true;
  }

  public update(dt: number, globalTime: number, playing: boolean): void {
    if (this.progressionCooldown > 0) {
      this.progressionCooldown = Math.max(0, this.progressionCooldown - dt);
    }

    const litCount = this.constellations.reduce((acc, c) => acc + (c.lit ? 1 : 0), 0);
    const skyIntensity = playing ? 0.16 + litCount * 0.075 : 0.12;
    this.ambientStarsMat.opacity = skyIntensity * (0.85 + 0.15 * Math.sin(globalTime * 1.6));

    for (const c of this.constellations) {
      if (!c.lit) {
        // Very faint dormant star hints in the upper vault
        c.starMat.opacity = 0.06 + 0.03 * Math.sin(globalTime * 1.4 + c.index);
        c.haloMat.opacity = 0;
        c.lineMesh.visible = false;
        continue;
      }

      if (c.traceProgress < 1.0) {
        c.traceProgress = Math.min(1.0, c.traceProgress + dt * 0.82);
      }
      if (c.bloomPulse > 0) {
        c.bloomPulse = Math.max(0, c.bloomPulse - dt * 0.34);
      }

      const twinkle = 0.88 + 0.12 * Math.sin(globalTime * 2.8 + c.index * 1.7);
      const starOp = (0.76 + c.bloomPulse * 0.24) * twinkle;
      c.starMat.opacity = Math.min(1.0, starOp);
      c.starMat.size = 0.78 + c.bloomPulse * 0.38;

      c.haloMat.opacity = (0.34 + c.bloomPulse * 0.42) * twinkle;
      c.haloMat.size = 1.65 + c.bloomPulse * 0.65;

      // Progressively trace each golden-indigo constellation edge in sequence
      c.lineMesh.visible = true;
      c.lineMat.opacity = (0.58 + c.bloomPulse * 0.38) * twinkle;

      const arr = c.linePosAttr.array as Float32Array;
      const totalEdges = c.edgeStarts.length;
      for (let ei = 0; ei < totalEdges; ei++) {
        const edgeStartT = (ei / totalEdges) * 0.72;
        const edgeDur = 0.28;
        const u = THREE.MathUtils.clamp((c.traceProgress - edgeStartT) / edgeDur, 0, 1);
        const s = c.edgeStarts[ei];
        const e = c.edgeEnds[ei];
        const base = ei * 6;
        arr[base] = s.x;
        arr[base + 1] = s.y;
        arr[base + 2] = s.z;
        arr[base + 3] = THREE.MathUtils.lerp(s.x, e.x, u);
        arr[base + 4] = THREE.MathUtils.lerp(s.y, e.y, u);
        arr[base + 5] = THREE.MathUtils.lerp(s.z, e.z, u);
      }
      c.linePosAttr.needsUpdate = true;
    }
  }

  public getSnapshot(): ConstellationsStateSnapshot {
    const items: ConstellationSnapshot[] = this.constellations.map((c) => ({
      id: c.def.id,
      name: c.def.name,
      lit: c.lit,
      traceProgress: Math.round(c.traceProgress * 100) / 100,
      triggerReason: c.triggerReason,
    }));
    return {
      litCount: items.filter((i) => i.lit).length,
      totalCount: items.length,
      lastTriggeredName: this.lastTriggeredName,
      items,
    };
  }
}
