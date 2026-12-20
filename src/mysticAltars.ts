import * as THREE from 'three';
import type { ActiveBell } from './bells';
import type {
  ActiveMysticBlessing,
  BellKind,
  MysticAltarSnapshot,
  MysticAltarState,
  MysticBlessingKind,
} from './types';

export interface MysticAltarCallbacks {
  onAwaken: (
    blessing: ActiveMysticBlessing,
    altarName: string,
    pos: THREE.Vector3,
    pan: number,
    heightNorm: number,
    colorHexNum: number,
  ) => void;
}

interface MysticAltarPlacement {
  id: number;
  name: string;
  angleDeg: number;
  radius: number;
  y: number;
  blessing: MysticBlessingKind;
  blessingLabel: string;
  description: string;
  colorHex: string;
  colorNum: number;
  accentNum: number;
  chordHint: string;
}

const MYSTIC_ALTAR_PLACEMENTS: readonly MysticAltarPlacement[] = [
  {
    id: 1,
    name: 'Altar of the Obsidian Ward',
    angleDeg: 216,
    radius: 8.15,
    y: 10.4,
    blessing: 'celestial_ward',
    blessingLabel: 'Celestial Ward',
    description: 'Purifies nearby Cursed Iron Bells into Bonus Points',
    colorHex: '#c78dff',
    colorNum: 0xc78dff,
    accentNum: 0xffe494,
    chordHint: '2-Bell Upper Chord',
  },
  {
    id: 2,
    name: 'Apex Altar of Golden Resonance',
    angleDeg: 270,
    radius: 8.35,
    y: 13.0,
    blessing: 'golden_resonance',
    blessingLabel: 'Golden Resonance',
    description: '+50% Chime Score & Expanded Magnetic Reach',
    colorHex: '#ffd966',
    colorNum: 0xffd966,
    accentNum: 0xfff4c4,
    chordHint: 'Summit Harmonic Chord',
  },
  {
    id: 3,
    name: 'Altar of Harmonic Drift',
    angleDeg: 324,
    radius: 8.15,
    y: 10.8,
    blessing: 'harmonic_drift',
    blessingLabel: 'Harmonic Drift',
    description: 'Gently Slows Bell Descent for Serene Control',
    colorHex: '#6ce8ff',
    colorNum: 0x6ce8ff,
    accentNum: 0xb8fff4,
    chordHint: '2-Bell Upper Chord',
  },
];

interface MysticAltarInstance {
  cfg: MysticAltarPlacement;
  root: THREE.Group;
  runeRingOuter: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  runeRingInner: THREE.Mesh<THREE.TorusGeometry, THREE.MeshBasicMaterial>;
  verticalHalo: THREE.Mesh<THREE.TorusGeometry, THREE.MeshBasicMaterial>;
  crystalCore: THREE.Mesh<THREE.OctahedronGeometry, THREE.MeshPhysicalMaterial>;
  chordOrbs: THREE.Mesh<THREE.OctahedronGeometry, THREE.MeshBasicMaterial>[];
  x: number;
  y: number;
  z: number;
  state: MysticAltarState;
  stateTimer: number;
  activeDuration: number;
  cooldownDuration: number;
  chordCharge: number; // 0..1 visual buildup when 1 bell chimes near altitude
  phase: number;
}

interface RecentChordChime {
  bellId: number;
  kind: BellKind;
  x: number;
  y: number;
  z: number;
  time: number;
}

/**
 * Generates a crisp procedural ancient rune-ring texture with geometric temple sigils
 * for the floating mystic altar rings and monk passive aura halo.
 */
function createRuneRingTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const c = size / 2;
    ctx.clearRect(0, 0, size, size);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
    ctx.shadowColor = 'rgba(255, 255, 255, 0.75)';
    ctx.shadowBlur = 8;

    // Outer & inner concentric sigil borders
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(c, c, 232, 0, Math.PI * 2);
    ctx.stroke();

    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(c, c, 178, 0, Math.PI * 2);
    ctx.stroke();

    // 16 carved geometric mystic glyphs around the band
    const glyphCount = 16;
    for (let i = 0; i < glyphCount; i++) {
      const ang = (Math.PI * 2 * i) / glyphCount;
      ctx.save();
      ctx.translate(c + Math.cos(ang) * 205, c + Math.sin(ang) * 205);
      ctx.rotate(ang + Math.PI / 2);

      ctx.lineWidth = 3;
      ctx.beginPath();
      if (i % 3 === 0) {
        // Diamond resonance sigil
        ctx.moveTo(0, -14);
        ctx.lineTo(10, 0);
        ctx.lineTo(0, 14);
        ctx.lineTo(-10, 0);
        ctx.closePath();
      } else if (i % 3 === 1) {
        // Ascending chevron & bar
        ctx.moveTo(-10, 10);
        ctx.lineTo(0, -12);
        ctx.lineTo(10, 10);
        ctx.moveTo(-8, 2);
        ctx.lineTo(8, 2);
      } else {
        // Sacred tuning fork / chime glyph
        ctx.moveTo(0, 14);
        ctx.lineTo(0, -12);
        ctx.moveTo(-9, -6);
        ctx.lineTo(0, -14);
        ctx.lineTo(9, -6);
        ctx.moveTo(-7, 6);
        ctx.lineTo(7, 6);
      }
      ctx.stroke();

      // Tiny accent dot between glyphs
      ctx.beginPath();
      ctx.arc(0, 0, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Manages 3 Ancient Mystic Altar Shrines mounted along the upper tiers of the temple shaft.
 * Visually distinct from the jade-gold Lotus Shrines: carved obsidian & sandstone monoliths
 * with brushed gold trim, counter-rotating rune rings, and floating chord sigil orbs.
 * Awakened by upper-shaft bell chords (2+ bells chiming within a short chord window near
 * an altar's altitude or during upper Harmonic Resonance), granting temporary passive
 * aura blessings with a luminous rune aura ring around the monk & temple shaft.
 * Uses zero dynamic PointLights so WebGL2 shaders never recompile.
 */
export class MysticAltarManager {
  private readonly scene: THREE.Scene;
  private readonly group = new THREE.Group();
  private readonly callbacks: MysticAltarCallbacks;
  private readonly altars: MysticAltarInstance[] = [];
  private readonly runeTex: THREE.CanvasTexture;

  private readonly obsidianMat: THREE.MeshPhysicalMaterial;
  private readonly sandstoneMat: THREE.MeshPhysicalMaterial;
  private readonly goldTrimMat: THREE.MeshPhysicalMaterial;

  // Monk & Shaft passive blessing aura rings (always in scene, opacity/scale driven by active blessing)
  private readonly auraGroup = new THREE.Group();
  private readonly daisRuneAura: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  private readonly daisOuterRing: THREE.Mesh<THREE.TorusGeometry, THREE.MeshBasicMaterial>;
  private readonly shaftHaloRing: THREE.Mesh<THREE.TorusGeometry, THREE.MeshBasicMaterial>;

  private recentChimes: RecentChordChime[] = [];
  private awakenSpacingTimer = 0;

  constructor(scene: THREE.Scene, callbacks: MysticAltarCallbacks) {
    this.scene = scene;
    this.callbacks = callbacks;
    this.group.name = 'MysticAltarShrines';
    this.scene.add(this.group);

    this.runeTex = createRuneRingTexture();

    this.obsidianMat = new THREE.MeshPhysicalMaterial({
      color: 0x26212e,
      roughness: 0.34,
      metalness: 0.32,
      clearcoat: 0.65,
      clearcoatRoughness: 0.22,
      envMapIntensity: 1.35,
    });

    this.sandstoneMat = new THREE.MeshPhysicalMaterial({
      color: 0x876c52,
      roughness: 0.68,
      metalness: 0.14,
      clearcoat: 0.15,
      envMapIntensity: 1.05,
    });

    this.goldTrimMat = new THREE.MeshPhysicalMaterial({
      color: 0xf0c25c,
      metalness: 0.94,
      roughness: 0.2,
      clearcoat: 0.6,
      envMapIntensity: 1.7,
    });

    this.buildAltars();

    // Passive Blessing Aura Rings around the monk's dais & shaft
    this.auraGroup.name = 'MysticBlessingAura';
    this.auraGroup.visible = false;

    this.daisRuneAura = new THREE.Mesh(
      new THREE.RingGeometry(2.05, 3.35, 64),
      new THREE.MeshBasicMaterial({
        color: 0xffd966,
        map: this.runeTex,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    this.daisRuneAura.rotation.x = -Math.PI / 2;
    this.daisRuneAura.position.y = 0.88;
    this.auraGroup.add(this.daisRuneAura);

    this.daisOuterRing = new THREE.Mesh(
      new THREE.TorusGeometry(3.45, 0.048, 12, 64),
      new THREE.MeshBasicMaterial({
        color: 0xffe8a0,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    this.daisOuterRing.rotation.x = Math.PI / 2;
    this.daisOuterRing.position.y = 1.02;
    this.auraGroup.add(this.daisOuterRing);

    this.shaftHaloRing = new THREE.Mesh(
      new THREE.TorusGeometry(6.85, 0.042, 10, 64),
      new THREE.MeshBasicMaterial({
        color: 0xffd966,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    this.shaftHaloRing.rotation.x = Math.PI / 2;
    this.shaftHaloRing.position.y = 6.2;
    this.auraGroup.add(this.shaftHaloRing);

    this.scene.add(this.auraGroup);
  }

  private buildAltars(): void {
    const shaftRadius = 11.2;

    MYSTIC_ALTAR_PLACEMENTS.forEach((cfg, idx) => {
      const ang = THREE.MathUtils.degToRad(cfg.angleDeg);
      const x = Math.cos(ang) * cfg.radius;
      const z = Math.sin(ang) * cfg.radius;

      const root = new THREE.Group();
      root.position.set(x, cfg.y, z);
      root.lookAt(0, cfg.y, 0);

      // 1. Heavy carved sandstone & obsidian cantilevered wall bridge
      const wallDist = Math.max(1.4, shaftRadius - cfg.radius + 0.55);
      const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.42, wallDist), this.sandstoneMat);
      bridge.position.set(0, -0.58, -wallDist * 0.5);
      root.add(bridge);

      const bridgeInlay = new THREE.Mesh(
        new THREE.BoxGeometry(0.36, 0.12, wallDist * 0.94),
        this.goldTrimMat,
      );
      bridgeInlay.position.set(0, -0.35, -wallDist * 0.48);
      root.add(bridgeInlay);

      // 2. Stepped Obsidian & Sandstone Monolith Pedestal
      const baseSlab = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.28, 1.24), this.sandstoneMat);
      baseSlab.position.set(0, -0.44, 0);
      root.add(baseSlab);

      const obsidianPlinth = new THREE.Mesh(
        new THREE.CylinderGeometry(0.66, 0.84, 0.52, 8),
        this.obsidianMat,
      );
      obsidianPlinth.position.set(0, -0.06, 0);
      root.add(obsidianPlinth);

      const goldCollar = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.055, 10, 8), this.goldTrimMat);
      goldCollar.rotation.x = Math.PI / 2;
      goldCollar.position.set(0, 0.2, 0);
      root.add(goldCollar);

      // Twin obsidian shrine obelisk pillars framing the mystic crystal
      for (const side of [-1, 1]) {
        const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.48, 0.24), this.obsidianMat);
        pillar.position.set(side * 0.64, 0.54, -0.22);
        root.add(pillar);

        const cap = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.32, 4), this.goldTrimMat);
        cap.position.set(side * 0.64, 1.44, -0.22);
        cap.rotation.y = Math.PI / 4;
        root.add(cap);
      }

      // Stepped sandstone & gold arch lintel
      const lintel = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.2, 0.3), this.sandstoneMat);
      lintel.position.set(0, 1.38, -0.22);
      root.add(lintel);

      const lintelGold = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.07, 0.34), this.goldTrimMat);
      lintelGold.position.set(0, 1.5, -0.22);
      root.add(lintelGold);

      // 3. Central Levitating Mystic Crystal Core
      const crystalMat = new THREE.MeshPhysicalMaterial({
        color: cfg.accentNum,
        emissive: new THREE.Color(cfg.colorNum),
        emissiveIntensity: 0.95,
        roughness: 0.1,
        metalness: 0.18,
        clearcoat: 1.0,
        clearcoatRoughness: 0.08,
      });
      const crystalCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 0), crystalMat);
      crystalCore.scale.set(0.85, 1.35, 0.85);
      crystalCore.position.set(0, 0.78, 0.08);
      root.add(crystalCore);

      // 4. Floating Concentric Rune Rings
      const runeRingOuter = new THREE.Mesh(
        new THREE.RingGeometry(0.95, 1.48, 48),
        new THREE.MeshBasicMaterial({
          color: cfg.colorNum,
          map: this.runeTex,
          transparent: true,
          opacity: 0.62,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        }),
      );
      runeRingOuter.position.set(0, 0.78, 0.12);
      root.add(runeRingOuter);

      const runeRingInner = new THREE.Mesh(
        new THREE.TorusGeometry(0.82, 0.032, 10, 48),
        new THREE.MeshBasicMaterial({
          color: cfg.accentNum,
          transparent: true,
          opacity: 0.65,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      runeRingInner.rotation.x = Math.PI / 2;
      runeRingInner.position.set(0, 0.78, 0.08);
      root.add(runeRingInner);

      const verticalHalo = new THREE.Mesh(
        new THREE.TorusGeometry(1.14, 0.024, 10, 48),
        new THREE.MeshBasicMaterial({
          color: cfg.colorNum,
          transparent: true,
          opacity: 0.42,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      verticalHalo.position.set(0, 0.78, 0.08);
      root.add(verticalHalo);

      // 5. Twin Glowing Chord Indicator Orbs (show 2-bell chord charge progress)
      const chordOrbs: THREE.Mesh<THREE.OctahedronGeometry, THREE.MeshBasicMaterial>[] = [];
      for (const side of [-1, 1]) {
        const orb = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.14, 0),
          new THREE.MeshBasicMaterial({
            color: cfg.accentNum,
            transparent: true,
            opacity: 0.5,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          }),
        );
        orb.position.set(side * 0.92, 0.42, 0.28);
        root.add(orb);
        chordOrbs.push(orb);
      }

      this.group.add(root);

      this.altars.push({
        cfg,
        root,
        runeRingOuter,
        runeRingInner,
        verticalHalo,
        crystalCore,
        chordOrbs,
        x,
        y: cfg.y,
        z,
        state: 'ready',
        stateTimer: 0,
        activeDuration: 12.0,
        cooldownDuration: 16.0,
        chordCharge: 0,
        phase: idx * 1.9 + 0.4,
      });
    });
  }

  public reset(): void {
    this.recentChimes = [];
    this.awakenSpacingTimer = 0;
    this.auraGroup.visible = false;
    for (const a of this.altars) {
      a.state = 'ready';
      a.stateTimer = 0;
      a.chordCharge = 0;
    }
  }

  private awakenAltar(a: MysticAltarInstance): void {
    if (a.state !== 'ready') return;
    a.state = 'active';
    a.stateTimer = a.activeDuration;
    a.chordCharge = 1.0;
    this.awakenSpacingTimer = 1.4;

    const blessing: ActiveMysticBlessing = {
      kind: a.cfg.blessing,
      label: a.cfg.blessingLabel,
      description: a.cfg.description,
      remaining: a.activeDuration,
      duration: a.activeDuration,
      colorHex: a.cfg.colorHex,
      altarId: a.cfg.id,
    };

    const worldPos = new THREE.Vector3(a.x, a.y + 0.78, a.z);
    const pan = THREE.MathUtils.clamp(a.x / 8.5, -0.78, 0.78);
    const heightNorm = THREE.MathUtils.clamp((a.y - 0.5) / 15.5, 0, 1);
    this.callbacks.onAwaken(blessing, a.cfg.name, worldPos, pan, heightNorm, a.cfg.colorNum);
  }

  /**
   * Records a sacred bell chime and checks whether a 2+ bell chord has resonated near
   * any ready upper-tier Ancient Mystic Altar Shrine.
   */
  public onBellChime(bell: ActiveBell, nowTime: number): void {
    if (bell.kind === 'cursed') return;

    const chordWindowSec = 1.15;
    this.recentChimes = this.recentChimes.filter(
      (c) => nowTime - c.time <= chordWindowSec && c.bellId !== bell.id,
    );
    this.recentChimes.push({
      bellId: bell.id,
      kind: bell.kind,
      x: bell.x,
      y: bell.y,
      z: bell.z,
      time: nowTime,
    });

    // Visually pulse chord indicator orbs on any ready altar near this bell's altitude
    for (const a of this.altars) {
      if (a.state !== 'ready') continue;
      if (Math.abs(bell.y - a.y) <= 3.8) {
        a.chordCharge = Math.min(1, Math.max(a.chordCharge, 0.55));
      }
    }

    if (this.awakenSpacingTimer > 0 || this.recentChimes.length < 2) return;

    // Find the closest ready altar whose altitude band matches at least one chime in the chord
    let bestAltar: MysticAltarInstance | null = null;
    let bestDist = Infinity;

    for (const a of this.altars) {
      if (a.state !== 'ready') continue;
      let matchingNearCount = 0;
      let minDy = Infinity;
      for (const c of this.recentChimes) {
        const dy = Math.abs(c.y - a.y);
        if (dy < minDy) minDy = dy;
        if (dy <= 3.8) {
          matchingNearCount++;
        }
      }
      // Require 2+ bells in chord, with at least 1 near the upper altar altitude (or 2+ bells >= y 7.4)
      const upperBellCount = this.recentChimes.filter((c) => c.y >= 7.4).length;
      if (matchingNearCount >= 1 && upperBellCount >= 2 && minDy < bestDist) {
        bestDist = minDy;
        bestAltar = a;
      }
    }

    if (bestAltar) {
      this.recentChimes = [];
      this.awakenAltar(bestAltar);
    }
  }

  /**
   * When a high-altitude Harmonic Resonance chord triggers, resonate with the closest ready Mystic Altar.
   */
  public onHarmonicResonance(centroid: THREE.Vector3): void {
    if (this.awakenSpacingTimer > 0 || centroid.y < 7.8) return;
    let closest: MysticAltarInstance | null = null;
    let closestDist = Infinity;
    for (const a of this.altars) {
      if (a.state !== 'ready') continue;
      const d = Math.abs(a.y - centroid.y) + Math.abs(a.x - centroid.x) * 0.25;
      if (d < closestDist) {
        closestDist = d;
        closest = a;
      }
    }
    if (closest) {
      this.awakenAltar(closest);
    }
  }

  /**
   * Deterministic helper for automated tests & playtest verification.
   */
  public triggerAltar(index?: number): boolean {
    if (index !== undefined && index >= 0 && index < this.altars.length) {
      const target = this.altars[index];
      target.state = 'ready';
      this.awakenAltar(target);
      return true;
    }
    const ready = this.altars.find((a) => a.state === 'ready') ?? this.altars[0];
    if (!ready) return false;
    ready.state = 'ready';
    this.awakenAltar(ready);
    return true;
  }

  public update(
    dt: number,
    time: number,
    isPlaying: boolean,
    activeBlessing: ActiveMysticBlessing | null,
  ): void {
    if (this.awakenSpacingTimer > 0) {
      this.awakenSpacingTimer = Math.max(0, this.awakenSpacingTimer - dt);
    }

    for (const a of this.altars) {
      if (isPlaying) {
        if (a.state === 'active') {
          a.stateTimer -= dt;
          if (a.stateTimer <= 0) {
            a.state = 'cooldown';
            a.stateTimer = a.cooldownDuration;
            a.chordCharge = 0;
          }
        } else if (a.state === 'cooldown') {
          a.stateTimer -= dt;
          a.chordCharge = 0;
          if (a.stateTimer <= 0) {
            a.state = 'ready';
            a.stateTimer = 0;
          }
        } else {
          a.chordCharge = Math.max(0, a.chordCharge - dt * 0.42);
        }
      }

      const isActive = a.state === 'active';
      const isReady = a.state === 'ready';
      const recharge =
        a.state === 'cooldown' ? 1 - Math.max(0, a.stateTimer / a.cooldownDuration) : 1;
      const pulse = 0.5 + 0.5 * Math.sin(time * (isActive ? 5.2 : 2.3) + a.phase);

      // Levitate & rotate central mystic crystal
      a.crystalCore.position.y = 0.78 + Math.sin(time * (isActive ? 3.8 : 1.9) + a.phase) * 0.1;
      a.crystalCore.rotation.y = time * (isActive ? 2.4 : 0.85) + a.phase;
      a.crystalCore.scale.set(
        0.85 + (isActive ? 0.25 : a.chordCharge * 0.12),
        1.35 + (isActive ? 0.35 : a.chordCharge * 0.16),
        0.85 + (isActive ? 0.25 : a.chordCharge * 0.12),
      );
      a.crystalCore.material.emissiveIntensity = isActive
        ? 2.4 + pulse * 0.65
        : isReady
          ? 0.82 + a.chordCharge * 0.75 + pulse * 0.36
          : 0.14 + recharge * 0.45;

      // Spin floating rune rings
      a.runeRingOuter.rotation.z = time * (isActive ? 1.4 : 0.38) + a.phase;
      a.runeRingOuter.scale.setScalar(isActive ? 1.18 + pulse * 0.12 : 0.96 + a.chordCharge * 0.14 + pulse * 0.05);
      a.runeRingOuter.material.opacity = isActive
        ? 0.92
        : isReady
          ? 0.46 + a.chordCharge * 0.32 + pulse * 0.18
          : 0.12 + recharge * 0.22;

      a.runeRingInner.rotation.z = -time * (isActive ? 2.1 : 0.68) + a.phase;
      a.runeRingInner.rotation.x = Math.PI / 2 + Math.sin(time * 1.2 + a.phase) * 0.24;
      a.runeRingInner.material.opacity = isActive
        ? 0.9
        : isReady
          ? 0.48 + a.chordCharge * 0.28 + pulse * 0.18
          : 0.1 + recharge * 0.2;

      a.verticalHalo.rotation.y = time * (isActive ? 1.8 : 0.55) + a.phase;
      a.verticalHalo.rotation.x = Math.cos(time * 0.9 + a.phase) * 0.32;
      a.verticalHalo.material.opacity = isActive ? 0.76 : isReady ? 0.32 + pulse * 0.18 : 0.08;

      // Chord indicator orbs
      a.chordOrbs.forEach((orb, orbIdx) => {
        const lit = isActive || (orbIdx === 0 && a.chordCharge > 0.25) || (orbIdx === 1 && a.chordCharge > 0.75);
        orb.rotation.y = time * (lit ? 3.2 : 1.1) + orbIdx;
        orb.position.y = 0.42 + Math.sin(time * 2.8 + a.phase + orbIdx * 1.4) * 0.06;
        orb.scale.setScalar(lit ? 1.38 + pulse * 0.2 : 0.85 + pulse * 0.12);
        orb.material.opacity = isActive ? 0.95 : lit ? 0.88 : isReady ? 0.36 + pulse * 0.16 : 0.1;
      });
    }

    // Update Monk & Shaft Passive Blessing Aura Ring
    if (isPlaying && activeBlessing && activeBlessing.remaining > 0) {
      this.auraGroup.visible = true;
      const colorNum = parseInt(activeBlessing.colorHex.replace('#', ''), 16);
      const fadeOut = Math.min(1, activeBlessing.remaining / 1.8);
      const breath = 0.84 + 0.16 * Math.sin(time * 3.4);

      this.daisRuneAura.material.color.setHex(colorNum);
      this.daisRuneAura.material.opacity = 0.52 * fadeOut * breath;
      this.daisRuneAura.rotation.z = time * 0.55;
      this.daisRuneAura.scale.setScalar(1.0 + Math.sin(time * 2.2) * 0.04);

      this.daisOuterRing.material.color.setHex(colorNum);
      this.daisOuterRing.material.opacity = 0.62 * fadeOut * breath;
      this.daisOuterRing.rotation.z = -time * 0.72;

      this.shaftHaloRing.material.color.setHex(colorNum);
      this.shaftHaloRing.material.opacity = 0.34 * fadeOut * breath;
      this.shaftHaloRing.position.y = 5.4 + Math.sin(time * 1.35) * 1.8;
      this.shaftHaloRing.rotation.z = time * 0.42;
    } else {
      this.auraGroup.visible = false;
    }
  }

  public getSnapshots(): MysticAltarSnapshot[] {
    return this.altars.map((a) => ({
      id: a.cfg.id,
      name: a.cfg.name,
      blessing: a.cfg.blessing,
      blessingLabel: a.cfg.blessingLabel,
      x: Math.round(a.x * 100) / 100,
      y: Math.round(a.y * 100) / 100,
      z: Math.round(a.z * 100) / 100,
      state: a.state,
      cooldownRemaining: a.state === 'cooldown' ? Math.round(a.stateTimer * 10) / 10 : 0,
      chordCharge: Math.round(a.chordCharge * 100) / 100,
    }));
  }
}
