import * as THREE from 'three';
import type { ActiveBell } from './bells';
import type {
  BellKind,
  DailyGhostRecording,
  PilgrimGhostBellSample,
  PilgrimGhostChimeEvent,
  PilgrimGhostFrame,
  PilgrimGhostPulseEvent,
  PilgrimGhostSnapshot,
} from './types';

const SAMPLE_INTERVAL = 0.2; // 5 Hz sampled trajectory, smoothly interpolated at 60 FPS
const MAX_FRAMES = 480; // Up to 96s of sampled ghost trajectory (compact < 28 KB)
const MAX_PULSES = 220;
const MAX_CHIMES = 240;
const MAX_GHOST_BELLS = 6;

const BELL_KIND_GHOST_COLOR: Record<BellKind, number> = {
  gold: 0xffe4a8,
  bronze: 0xf4c28c,
  crystal: 0x9cf8ff,
  inverted: 0xb6b8ff,
  cursed: 0xc298c8,
};

/**
 * Records the player's Daily Trial run trajectory (monk charge/hold state, magnetic release
 * pulse timings, active sacred bell positions/types, and bell chime events) into a compact
 * structure suitable for persistent storage.
 */
export class PilgrimGhostRecorder {
  private active = false;
  private dateKey = '';
  private trialName = '';
  private sampleAccum = 0;
  private lastChimeRecordTime = -1;
  private frames: PilgrimGhostFrame[] = [];
  private pulses: PilgrimGhostPulseEvent[] = [];
  private chimes: PilgrimGhostChimeEvent[] = [];

  public start(dateKey: string, trialName: string): void {
    this.active = true;
    this.dateKey = dateKey;
    this.trialName = trialName;
    this.sampleAccum = SAMPLE_INTERVAL; // Capture t=0 frame immediately
    this.lastChimeRecordTime = -1;
    this.frames = [];
    this.pulses = [];
    this.chimes = [];
  }

  public stop(): void {
    this.active = false;
  }

  public isActive(): boolean {
    return this.active;
  }

  public sample(
    dt: number,
    runTime: number,
    charge: number,
    holding: boolean,
    activeBells: readonly ActiveBell[],
  ): void {
    if (!this.active || this.frames.length >= MAX_FRAMES) return;
    this.sampleAccum += dt;
    if (this.sampleAccum < SAMPLE_INTERVAL) return;
    this.sampleAccum -= SAMPLE_INTERVAL;

    const bells: PilgrimGhostBellSample[] = [];
    for (let i = 0; i < activeBells.length && bells.length < MAX_GHOST_BELLS; i++) {
      const b = activeBells[i];
      if (b.kind === 'cursed') continue;
      bells.push({
        kind: b.kind,
        x: Math.round(b.x * 10) / 10,
        y: Math.round(b.y * 10) / 10,
        z: Math.round(b.z * 10) / 10,
      });
    }

    this.frames.push({
      t: Math.round(runTime * 20) / 20,
      charge: Math.round(charge * 100) / 100,
      holding,
      bells,
    });
  }

  public recordPulse(runTime: number, charge: number): void {
    if (!this.active || this.pulses.length >= MAX_PULSES) return;
    this.pulses.push({
      t: Math.round(runTime * 50) / 50,
      charge: Math.round(charge * 100) / 100,
    });
  }

  public recordChime(runTime: number, kind: BellKind, x: number, y: number, freq: number): void {
    if (!this.active || kind === 'cursed' || this.chimes.length >= MAX_CHIMES) return;
    // Lightly throttle dense simultaneous chimes to keep storage compact and ghost audio airy
    if (runTime - this.lastChimeRecordTime < 0.09) return;
    this.lastChimeRecordTime = runTime;
    this.chimes.push({
      t: Math.round(runTime * 50) / 50,
      kind,
      x: Math.round(x * 10) / 10,
      y: Math.round(y * 10) / 10,
      freq: Math.round(freq),
    });
  }

  public finalize(duration: number, score: number): DailyGhostRecording | null {
    this.active = false;
    if (this.frames.length < 2 || duration < 0.5) return null;
    return {
      dateKey: this.dateKey,
      trialName: this.trialName,
      score: Math.round(score),
      duration: Math.round(duration * 10) / 10,
      sampleInterval: SAMPLE_INTERVAL,
      frames: this.frames,
      pulses: this.pulses,
      chimes: this.chimes,
    };
  }
}

interface GhostBellEcho {
  group: THREE.Group;
  bodyMat: THREE.ShaderMaterial;
  haloRing: THREE.Mesh<THREE.TorusGeometry, THREE.MeshBasicMaterial>;
  pulseRing: THREE.Mesh<THREE.TorusGeometry, THREE.MeshBasicMaterial>;
  chimeFlash: number;
  targetPos: THREE.Vector3;
  active: boolean;
}

export interface PilgrimGhostCallbacks {
  onGhostChime?: (freq: number, kind: BellKind, pan: number, heightNorm: number) => void;
  onGhostSurpassed?: (ghostDuration: number, ghostScore: number) => void;
}

/**
 * Renders and replays a translucent, luminous "Pilgrim Ghost" echo of the player's
 * personal best Daily Trial run:
 * - Semi-transparent holographic meditating monk silhouette offset gently beside/behind the dais
 * - Faint ghostly aura rings & rising magnetic pulse echo
 * - Pooled translucent bell silhouettes smoothly retracing the personal best bell trajectories
 * - Soft muted ghost chimes (via callback) so players can race their best run without clutter
 *
 * Uses zero dynamic PointLights so WebGL2 shaders never recompile when toggling Daily Trials.
 */
export class PilgrimGhostSystem {
  private readonly scene: THREE.Scene;
  private readonly callbacks: PilgrimGhostCallbacks;
  private readonly root = new THREE.Group();

  // Translucent ghost monk silhouette & aura rings
  private readonly monkAnchor = new THREE.Group();
  private monkSilhouette: THREE.Object3D | null = null;
  private readonly monkShaderMat: THREE.ShaderMaterial;
  private readonly auraRings: THREE.Mesh<THREE.TorusGeometry, THREE.MeshBasicMaterial>[] = [];
  private readonly pulseWaveRing: THREE.Mesh<THREE.TorusGeometry, THREE.MeshBasicMaterial>;

  // Pooled ghostly bell echoes
  private readonly ghostBells: GhostBellEcho[] = [];
  private readonly bellGeo: THREE.LatheGeometry;

  // Replay state
  private recording: DailyGhostRecording | null = null;
  private active = false;
  private elapsed = 0;
  private pulseCursor = 0;
  private chimeCursor = 0;
  private replayedPulses = 0;
  private replayedChimes = 0;
  private activeGhostBellCount = 0;
  private surpassed = false;
  private fadeOut = 1.0;
  private ghostPulseFlash = 0;
  private pulseWaveProgress = 1.0;

  constructor(scene: THREE.Scene, callbacks: PilgrimGhostCallbacks = {}) {
    this.scene = scene;
    this.callbacks = callbacks;

    this.root.name = 'PilgrimGhostEcho';
    this.root.visible = false;
    this.scene.add(this.root);

    // Ethereal Fresnel translucent shader for the meditating Pilgrim Ghost silhouette
    this.monkShaderMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uColorCore: { value: new THREE.Color(0x52c8ff) },
        uColorRim: { value: new THREE.Color(0xcffef4) },
        uOpacity: { value: 0.28 },
        uPulse: { value: 0 },
      },
      vertexShader: /* glsl */ `
        varying vec3 vNormal;
        varying vec3 vViewDir;
        varying float vLocalY;
        void main() {
          vLocalY = position.y;
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          vNormal = normalize(normalMatrix * normal);
          vViewDir = normalize(-mvPos.xyz);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform vec3 uColorCore;
        uniform vec3 uColorRim;
        uniform float uOpacity;
        uniform float uPulse;
        varying vec3 vNormal;
        varying vec3 vViewDir;
        varying float vLocalY;
        void main() {
          float ndotv = abs(dot(normalize(vNormal), normalize(vViewDir)));
          float fresnel = pow(1.0 - clamp(ndotv, 0.0, 1.0), 1.85);
          float scan = 0.86 + 0.14 * sin(vLocalY * 14.0 - uTime * 3.2);
          vec3 col = mix(uColorCore, uColorRim, fresnel * 0.82 + uPulse * 0.35);
          float alpha = (0.12 + fresnel * 0.88) * scan * (uOpacity + uPulse * 0.16);
          gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.62));
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.FrontSide,
    });

    // Offset slightly right-back of the dais so the ghost never obscures the player's monk
    this.monkAnchor.position.set(1.75, 1.18, -1.25);
    this.monkAnchor.rotation.y = -0.26;
    this.root.add(this.monkAnchor);

    // Subtle ghostly aura rings orbiting the Pilgrim Ghost monk
    const ringSpecs = [
      { r: 1.05, tube: 0.018, y: 0.78, color: 0x7ef4ff },
      { r: 1.48, tube: 0.014, y: 1.08, color: 0x9eb8ff },
    ];
    for (const spec of ringSpecs) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(spec.r, spec.tube, 10, 64),
        new THREE.MeshBasicMaterial({
          color: spec.color,
          transparent: true,
          opacity: 0.2,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = spec.y;
      this.monkAnchor.add(ring);
      this.auraRings.push(ring);
    }

    // Rising ghost magnetic release pulse wave ring
    this.pulseWaveRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.3, 0.032, 10, 64),
      new THREE.MeshBasicMaterial({
        color: 0xa6fff0,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    this.pulseWaveRing.rotation.x = Math.PI / 2;
    this.pulseWaveRing.position.set(1.75, 1.6, -1.25);
    this.pulseWaveRing.visible = false;
    this.root.add(this.pulseWaveRing);

    // Lightweight lathe silhouette geometry matching a temple bell for faint ghost bell echoes
    const profile = [
      new THREE.Vector2(0.02, 0.72),
      new THREE.Vector2(0.14, 0.68),
      new THREE.Vector2(0.24, 0.52),
      new THREE.Vector2(0.32, 0.24),
      new THREE.Vector2(0.42, 0.02),
      new THREE.Vector2(0.38, 0.0),
    ];
    this.bellGeo = new THREE.LatheGeometry(profile, 20);

    const haloGeo = new THREE.TorusGeometry(0.46, 0.014, 8, 36);
    const pulseRingGeo = new THREE.TorusGeometry(0.55, 0.018, 8, 36);

    for (let i = 0; i < MAX_GHOST_BELLS; i++) {
      const group = new THREE.Group();
      group.visible = false;

      const bodyMat = new THREE.ShaderMaterial({
        uniforms: {
          uColor: { value: new THREE.Color(0x9cf8ff) },
          uOpacity: { value: 0.16 },
        },
        vertexShader: /* glsl */ `
          varying vec3 vNormal;
          varying vec3 vViewDir;
          void main() {
            vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
            vNormal = normalize(normalMatrix * normal);
            vViewDir = normalize(-mvPos.xyz);
            gl_Position = projectionMatrix * mvPos;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform vec3 uColor;
          uniform float uOpacity;
          varying vec3 vNormal;
          varying vec3 vViewDir;
          void main() {
            float ndotv = abs(dot(normalize(vNormal), normalize(vViewDir)));
            float rim = pow(1.0 - clamp(ndotv, 0.0, 1.0), 1.6);
            float alpha = (0.14 + rim * 0.86) * uOpacity;
            gl_FragColor = vec4(mix(uColor, vec3(1.0), rim * 0.45), clamp(alpha, 0.0, 0.42));
          }
        `,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      });

      const bellMesh = new THREE.Mesh(this.bellGeo, bodyMat);
      bellMesh.scale.setScalar(1.35);
      group.add(bellMesh);

      const haloRing = new THREE.Mesh(
        haloGeo,
        new THREE.MeshBasicMaterial({
          color: 0x9cf8ff,
          transparent: true,
          opacity: 0.14,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      haloRing.rotation.x = Math.PI / 2;
      haloRing.position.y = 0.22;
      group.add(haloRing);

      const pulseRing = new THREE.Mesh(
        pulseRingGeo,
        new THREE.MeshBasicMaterial({
          color: 0xd6fff8,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      pulseRing.rotation.x = Math.PI / 2;
      pulseRing.position.y = 0.25;
      pulseRing.visible = false;
      group.add(pulseRing);

      this.root.add(group);
      this.ghostBells.push({
        group,
        bodyMat,
        haloRing,
        pulseRing,
        chimeFlash: 0,
        targetPos: new THREE.Vector3(),
        active: false,
      });
    }
  }

  /**
   * Attaches a cloned translucent silhouette of the loaded meditating monk model.
   */
  public setMonkTemplate(monkScene: THREE.Object3D): void {
    if (this.monkSilhouette) {
      this.monkAnchor.remove(this.monkSilhouette);
    }
    const clone = monkScene.clone(true);
    clone.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.castShadow = false;
        m.receiveShadow = false;
        m.material = this.monkShaderMat;
      }
    });
    clone.scale.multiplyScalar(0.92);
    this.monkSilhouette = clone;
    this.monkAnchor.add(clone);
  }

  public startReplay(recording: DailyGhostRecording | null): void {
    this.recording = recording && recording.frames.length >= 2 ? recording : null;
    this.active = Boolean(this.recording);
    this.elapsed = 0;
    this.pulseCursor = 0;
    this.chimeCursor = 0;
    this.replayedPulses = 0;
    this.replayedChimes = 0;
    this.activeGhostBellCount = 0;
    this.surpassed = false;
    this.fadeOut = 1.0;
    this.ghostPulseFlash = 0;
    this.pulseWaveProgress = 1.0;
    this.pulseWaveRing.visible = false;
    this.root.visible = this.active;

    for (const gb of this.ghostBells) {
      gb.active = false;
      gb.group.visible = false;
      gb.chimeFlash = 0;
      gb.pulseRing.visible = false;
    }
  }

  public stop(): void {
    this.active = false;
    this.root.visible = false;
    this.pulseWaveRing.visible = false;
    for (const gb of this.ghostBells) {
      gb.group.visible = false;
      gb.active = false;
    }
  }

  public update(dt: number, runTime: number, globalTime: number, dailyPlaying: boolean): void {
    if (!dailyPlaying || !this.active || !this.recording) {
      this.root.visible = false;
      return;
    }

    this.elapsed = runTime;
    const rec = this.recording;

    if (runTime >= rec.duration) {
      if (!this.surpassed) {
        this.surpassed = true;
        this.callbacks.onGhostSurpassed?.(rec.duration, rec.score);
      }
      this.fadeOut = Math.max(0, this.fadeOut - dt * 0.55);
      if (this.fadeOut <= 0.01) {
        this.root.visible = false;
        this.activeGhostBellCount = 0;
        return;
      }
    }

    this.root.visible = true;

    // 1. Trigger recorded magnetic release pulses
    while (this.pulseCursor < rec.pulses.length && rec.pulses[this.pulseCursor].t <= runTime) {
      const p = rec.pulses[this.pulseCursor];
      this.pulseCursor++;
      this.replayedPulses++;
      this.ghostPulseFlash = Math.min(1.0, 0.55 + p.charge * 0.45);
      this.pulseWaveProgress = 0.0;
      this.pulseWaveRing.visible = true;
    }

    // 2. Trigger recorded soft ghost bell chimes
    while (this.chimeCursor < rec.chimes.length && rec.chimes[this.chimeCursor].t <= runTime) {
      const ch = rec.chimes[this.chimeCursor];
      this.chimeCursor++;
      this.replayedChimes++;
      const pan = THREE.MathUtils.clamp(ch.x / 5.2, -0.78, 0.78);
      const heightNorm = THREE.MathUtils.clamp((ch.y - 0.5) / 15.5, 0, 1);
      this.callbacks.onGhostChime?.(ch.freq, ch.kind, pan, heightNorm);

      // Briefly pulse the closest ghost bell echo
      let closest: GhostBellEcho | null = null;
      let bestDist = Infinity;
      for (const gb of this.ghostBells) {
        if (!gb.active) continue;
        const d = Math.hypot(gb.group.position.x - ch.x, gb.group.position.y - ch.y);
        if (d < bestDist) {
          bestDist = d;
          closest = gb;
        }
      }
      if (closest) {
        closest.chimeFlash = 1.0;
      }
    }

    // 3. Interpolate sampled frames for smooth 60 FPS ghost trajectory
    const frames = rec.frames;
    let idxA = 0;
    while (idxA + 1 < frames.length && frames[idxA + 1].t <= runTime) {
      idxA++;
    }
    const idxB = Math.min(frames.length - 1, idxA + 1);
    const frameA = frames[idxA];
    const frameB = frames[idxB];
    const span = Math.max(0.001, frameB.t - frameA.t);
    const alpha = idxA === idxB ? 0 : THREE.MathUtils.clamp((runTime - frameA.t) / span, 0, 1);

    const ghostCharge = THREE.MathUtils.lerp(frameA.charge, frameB.charge, alpha);
    this.ghostPulseFlash = Math.max(0, this.ghostPulseFlash - dt * 2.4);

    // 4. Animate translucent Pilgrim Ghost monk silhouette
    const ascendLift = this.surpassed ? (1 - this.fadeOut) * 2.8 : 0;
    const hoverY = 1.18 + Math.sin(globalTime * 1.7 + 0.9) * 0.1 + ghostCharge * 0.28 + this.ghostPulseFlash * 0.2 + ascendLift;
    this.monkAnchor.position.set(1.75, hoverY, -1.25);
    this.monkAnchor.rotation.y = -0.26 + Math.sin(globalTime * 0.65) * 0.05;

    this.monkShaderMat.uniforms.uTime.value = globalTime;
    this.monkShaderMat.uniforms.uOpacity.value = (0.24 + ghostCharge * 0.16) * this.fadeOut;
    this.monkShaderMat.uniforms.uPulse.value = this.ghostPulseFlash;

    this.auraRings.forEach((ring, idx) => {
      const dir = idx === 0 ? 1 : -1;
      ring.rotation.z = globalTime * (0.55 + idx * 0.25 + ghostCharge * 1.4) * dir;
      ring.scale.setScalar(0.95 + ghostCharge * 0.22 + this.ghostPulseFlash * 0.2);
      ring.material.opacity = (0.14 + ghostCharge * 0.18 + this.ghostPulseFlash * 0.18) * this.fadeOut;
    });

    if (this.pulseWaveProgress < 1.0) {
      this.pulseWaveProgress = Math.min(1.0, this.pulseWaveProgress + dt * 1.35);
      const p = this.pulseWaveProgress;
      this.pulseWaveRing.position.set(1.75, 1.5 + p * 8.5, -1.25);
      this.pulseWaveRing.scale.setScalar(1.0 + p * 2.2);
      this.pulseWaveRing.material.opacity = (1 - p) * 0.26 * this.fadeOut;
      if (p >= 1.0) {
        this.pulseWaveRing.visible = false;
      }
    }

    // 5. Update pooled ghostly bell echoes
    const count = Math.min(MAX_GHOST_BELLS, Math.max(frameA.bells.length, frameB.bells.length));
    this.activeGhostBellCount = 0;

    for (let i = 0; i < MAX_GHOST_BELLS; i++) {
      const gb = this.ghostBells[i];
      if (i < count) {
        const bA = frameA.bells[i] ?? frameB.bells[i];
        const bB = frameB.bells[i] ?? frameA.bells[i];
        if (!bA || !bB) {
          gb.active = false;
          gb.group.visible = false;
          continue;
        }
        gb.active = true;
        this.activeGhostBellCount++;
        gb.group.visible = true;

        const gx = THREE.MathUtils.lerp(bA.x, bB.x, alpha);
        const gy = THREE.MathUtils.lerp(bA.y, bB.y, alpha);
        const gz = THREE.MathUtils.lerp(bA.z, bB.z, alpha) - 0.35; // Slight depth offset behind active bells

        gb.group.position.set(gx, gy, gz);
        gb.group.rotation.z = Math.sin(globalTime * 2.4 + i * 1.3) * 0.08;

        gb.chimeFlash = Math.max(0, gb.chimeFlash - dt * 2.4);
        const tintHex = BELL_KIND_GHOST_COLOR[bA.kind] ?? 0x9cf8ff;
        (gb.bodyMat.uniforms.uColor.value as THREE.Color).setHex(tintHex);
        gb.bodyMat.uniforms.uOpacity.value = (0.14 + gb.chimeFlash * 0.18) * this.fadeOut;
        gb.haloRing.material.color.setHex(tintHex);
        gb.haloRing.material.opacity = (0.11 + gb.chimeFlash * 0.2) * this.fadeOut;
        gb.haloRing.scale.setScalar(1.0 + gb.chimeFlash * 0.28);

        if (gb.chimeFlash > 0.03) {
          gb.pulseRing.visible = true;
          const expand = 1.0 + (1.0 - gb.chimeFlash) * 1.85;
          gb.pulseRing.scale.setScalar(expand);
          gb.pulseRing.material.color.setHex(tintHex);
          gb.pulseRing.material.opacity = gb.chimeFlash * 0.28 * this.fadeOut;
        } else {
          gb.pulseRing.visible = false;
        }
      } else {
        gb.active = false;
        gb.group.visible = false;
        gb.pulseRing.visible = false;
      }
    }
  }

  public getSnapshot(): PilgrimGhostSnapshot {
    const dur = this.recording?.duration ?? 0;
    const progress = dur > 0 ? Math.min(1, Math.round((this.elapsed / dur) * 100) / 100) : 0;
    return {
      active: this.active && this.root.visible,
      hasRecording: Boolean(this.recording),
      ghostDuration: dur,
      ghostScore: this.recording?.score ?? 0,
      progress,
      surpassed: this.surpassed,
      activeGhostBells: this.activeGhostBellCount,
      replayedChimes: this.replayedChimes,
      replayedPulses: this.replayedPulses,
    };
  }
}

/**
 * Generates a realistic synthetic Daily Trial ghost recording for demo/verification purposes.
 */
export function createDemoGhostRecording(dateKey: string, trialName: string): DailyGhostRecording {
  const duration = 18.0;
  const frames: PilgrimGhostFrame[] = [];
  const pulses: PilgrimGhostPulseEvent[] = [];
  const chimes: PilgrimGhostChimeEvent[] = [];

  const steps = Math.floor(duration / SAMPLE_INTERVAL);
  for (let i = 0; i <= steps; i++) {
    const t = Math.round(i * SAMPLE_INTERVAL * 20) / 20;
    const cycle = (t % 2.4) / 2.4;
    const holding = cycle < 0.42;
    const charge = holding ? Math.min(0.95, cycle / 0.42) : 0;

    const b1y = 6.2 + Math.sin(t * 1.85) * 3.8 + 1.4;
    const b2y = 7.6 + Math.cos(t * 1.65 + 0.8) * 3.6 + 1.2;
    const bells: PilgrimGhostBellSample[] = [
      { kind: 'gold', x: -2.15 + Math.sin(t * 0.9) * 0.45, y: Math.round(b1y * 10) / 10, z: 0.45 },
      { kind: 'crystal', x: 2.15 + Math.cos(t * 0.85) * 0.45, y: Math.round(b2y * 10) / 10, z: 0.45 },
    ];
    if (t >= 3.2) {
      const b3y = 5.4 + Math.sin(t * 1.45 + 1.7) * 3.2 + 1.1;
      bells.push({ kind: 'bronze', x: Math.sin(t * 0.7) * 0.5, y: Math.round(b3y * 10) / 10, z: -1.65 });
    }
    frames.push({ t, charge: Math.round(charge * 100) / 100, holding, bells });
  }

  for (let t = 1.0; t < duration; t += 2.4) {
    pulses.push({ t: Math.round(t * 50) / 50, charge: 0.76 });
    chimes.push({ t: Math.round((t + 0.14) * 50) / 50, kind: 'gold', x: -2.1, y: 8.8, freq: 293.66 });
    chimes.push({ t: Math.round((t + 0.48) * 50) / 50, kind: 'crystal', x: 2.1, y: 10.6, freq: 880.0 });
  }

  return {
    dateKey,
    trialName,
    score: 640,
    duration,
    sampleInterval: SAMPLE_INTERVAL,
    frames,
    pulses,
    chimes,
  };
}
