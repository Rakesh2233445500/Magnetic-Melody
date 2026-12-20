import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { BellKind, BellPolarity, BellSize, BellSnapshot, DailyTrialForceField, LevelConfig } from './types';

export interface ActiveBell {
  id: number;
  mesh: THREE.Group;
  clapper: THREE.Object3D | null;
  crystalCore: THREE.Mesh | null;
  cursedLight: THREE.PointLight | null;
  haloRing: THREE.Mesh<THREE.TorusGeometry, THREE.MeshBasicMaterial>;
  outerHaloRing: THREE.Mesh<THREE.TorusGeometry, THREE.MeshBasicMaterial> | null;
  dangerRing: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  bodyMaterials: THREE.MeshPhysicalMaterial[];
  kind: BellKind;
  polarity: BellPolarity;
  size: BellSize;
  laneIndex: number;
  mass: number;
  gravityScale: number;
  scale: number;
  noteFreq: number;
  noteName: string;
  // Physics state
  x: number;
  y: number;
  z: number;
  homeX: number;
  homeZ: number;
  vy: number;
  vx: number;
  vz: number;
  tiltAngle: number;
  tiltVel: number;
  clapperAngle: number;
  clapperVel: number;
  glowFlash: number;
  chimeCooldown: number;
  floorContactY: number;
  // Attract-mode phase
  attractPhase: number;
}

interface LaneDef {
  homeX: number;
  homeZ: number;
  defaultKind: BellKind;
  size: BellSize;
  noteName: string;
  noteFreq: number;
}

// 8 well-spaced 3D radial lanes tuned to a lush D minor pentatonic / Dorian temple scale
const LANE_DEFS: LaneDef[] = [
  { homeX: -2.15, homeZ:  0.45, defaultKind: 'gold',     size: 'medium', noteName: 'D4', noteFreq: 293.66 },
  { homeX:  2.15, homeZ:  0.45, defaultKind: 'crystal',  size: 'small',  noteName: 'A5', noteFreq: 880.00 },
  { homeX:  0.0,  homeZ: -1.75, defaultKind: 'bronze',   size: 'large',  noteName: 'D3', noteFreq: 146.83 },
  { homeX: -3.55, homeZ: -1.05, defaultKind: 'inverted', size: 'medium', noteName: 'F4', noteFreq: 349.23 },
  { homeX:  3.55, homeZ: -1.05, defaultKind: 'crystal',  size: 'small',  noteName: 'E5', noteFreq: 659.25 },
  { homeX:  0.0,  homeZ:  1.45, defaultKind: 'bronze',   size: 'large',  noteName: 'A2', noteFreq: 110.00 },
  { homeX: -3.95, homeZ:  1.15, defaultKind: 'inverted', size: 'medium', noteName: 'C5', noteFreq: 523.25 },
  { homeX:  3.95, homeZ:  1.15, defaultKind: 'gold',     size: 'small',  noteName: 'G5', noteFreq: 783.99 },
];

export interface BellCallbacks {
  onChime: (bell: ActiveBell, intensity: number, bonusPoints: number, countsForStreak: boolean) => void;
  onFloorHit: (bell: ActiveBell) => void;
  onCursedHit: (bell: ActiveBell) => void;
  onCursedPurified: (bell: ActiveBell) => void;
  onCursedSpawned: (bell: ActiveBell) => void;
  onCursedAvoided: (bell: ActiveBell) => void;
  onCursedEmber: (pos: THREE.Vector3, dt: number) => void;
  onBellTrail: (pos: THREE.Vector3, kind: BellKind, dt: number) => void;
  onSpecialSpawned: (kind: BellKind) => void;
}

export interface GameplayModifiers {
  hasShield: boolean;
  hasSlowMo: boolean;
  hasWideField: boolean;
  hasLotusBoost: boolean;
  lotusChain: number;
  hasMysticWard?: boolean;
  hasMysticDrift?: boolean;
  hasMysticResonance?: boolean;
  dailyField?: DailyTrialForceField | null;
}

function createChasedMetalMaps(): { bump: THREE.CanvasTexture; roughness: THREE.CanvasTexture } {
  const size = 1024;
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext('2d');

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rctx = roughCanvas.getContext('2d');

  if (bctx && rctx) {
    bctx.fillStyle = '#808080';
    bctx.fillRect(0, 0, size, size);
    rctx.fillStyle = '#323232';
    rctx.fillRect(0, 0, size, size);

    // Fine horizontal lathe-turned metallic micro-grooves
    for (let y = 0; y < size; y++) {
      const wave = Math.sin(y * 0.48) * 14 + Math.sin(y * 1.65) * 7 + Math.sin(y * 3.1) * 3;
      const bv = Math.max(40, Math.min(225, Math.round(128 + wave + (Math.random() - 0.5) * 8)));
      bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bctx.fillRect(0, y, size, 1);

      const rv = Math.max(18, Math.min(108, Math.round(44 - wave * 0.85 + (Math.random() - 0.5) * 10)));
      rctx.fillStyle = `rgb(${rv},${rv},${rv})`;
      rctx.fillRect(0, y, size, 1);
    }

    // Crisp engraved ornamental temple frieze bands
    bctx.strokeStyle = 'rgba(235,235,235,0.62)';
    bctx.lineWidth = 3.2;
    rctx.strokeStyle = 'rgba(138,138,138,0.48)';
    rctx.lineWidth = 4.0;
    for (const bandY of [192, 228, 512, 796, 832]) {
      bctx.beginPath();
      bctx.moveTo(0, bandY);
      bctx.lineTo(size, bandY);
      bctx.stroke();

      rctx.beginPath();
      rctx.moveTo(0, bandY);
      rctx.lineTo(size, bandY);
      rctx.stroke();
    }
    // Fine lotus-scallop chasing between top/bottom bands
    for (let i = 0; i < 24; i++) {
      const cx = (i + 0.5) * (size / 24);
      bctx.strokeStyle = 'rgba(218,218,218,0.48)';
      bctx.lineWidth = 2.4;
      bctx.beginPath();
      bctx.arc(cx, 210, 14, 0, Math.PI);
      bctx.stroke();
      bctx.beginPath();
      bctx.arc(cx, 814, 14, Math.PI, Math.PI * 2);
      bctx.stroke();
    }

    // Subtle hand-hammered artisanal dimples for sparkling specular breakup
    for (let i = 0; i < 520; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      const r = 5 + Math.random() * 14;
      const g = bctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(190,190,190,0.22)');
      g.addColorStop(1, 'rgba(128,128,128,0)');
      bctx.fillStyle = g;
      bctx.beginPath();
      bctx.arc(x, y, r, 0, Math.PI * 2);
      bctx.fill();

      const rg = rctx.createRadialGradient(x, y, 0, x, y, r);
      rg.addColorStop(0, 'rgba(88,88,88,0.2)');
      rg.addColorStop(1, 'rgba(50,50,50,0)');
      rctx.fillStyle = rg;
      rctx.beginPath();
      rctx.arc(x, y, r, 0, Math.PI * 2);
      rctx.fill();
    }
  }

  const bump = new THREE.CanvasTexture(bumpCanvas);
  bump.wrapS = THREE.RepeatWrapping;
  bump.wrapT = THREE.RepeatWrapping;
  bump.repeat.set(2, 2);
  bump.anisotropy = 16;
  bump.minFilter = THREE.LinearMipmapLinearFilter;

  const roughness = new THREE.CanvasTexture(roughCanvas);
  roughness.wrapS = THREE.RepeatWrapping;
  roughness.wrapT = THREE.RepeatWrapping;
  roughness.repeat.set(2, 2);
  roughness.anisotropy = 16;
  roughness.minFilter = THREE.LinearMipmapLinearFilter;

  return { bump, roughness };
}

function createCursedIronTextures(): { bump: THREE.CanvasTexture; runeEmissive: THREE.CanvasTexture } {
  const size = 1024;
  // 1. Hammered rough dark iron bump map
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext('2d');
  if (bctx) {
    bctx.fillStyle = '#707070';
    bctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 960; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      const r = 8 + Math.random() * 22;
      const shade = Math.random() > 0.5 ? 'rgba(232,232,232,0.38)' : 'rgba(22,22,22,0.44)';
      const g = bctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, shade);
      g.addColorStop(1, 'rgba(112,112,112,0)');
      bctx.fillStyle = g;
      bctx.beginPath();
      bctx.arc(x, y, r, 0, Math.PI * 2);
      bctx.fill();
    }
  }
  const bump = new THREE.CanvasTexture(bumpCanvas);
  bump.wrapS = THREE.RepeatWrapping;
  bump.wrapT = THREE.RepeatWrapping;
  bump.repeat.set(2, 2);
  bump.anisotropy = 16;
  bump.minFilter = THREE.LinearMipmapLinearFilter;

  // 2. Glowing crimson-violet etched rune emissive map
  const runeCanvas = document.createElement('canvas');
  runeCanvas.width = size;
  runeCanvas.height = size;
  const rctx = runeCanvas.getContext('2d');
  if (rctx) {
    rctx.fillStyle = '#080208';
    rctx.fillRect(0, 0, size, size);

    // Glowing arcane horizontal sigil bands
    rctx.strokeStyle = '#ff2a6d';
    rctx.shadowColor = '#c83cff';
    rctx.shadowBlur = 16;
    rctx.lineWidth = 7.5;
    for (const bandY of [256, 512, 768]) {
      rctx.beginPath();
      rctx.moveTo(0, bandY);
      rctx.lineTo(size, bandY);
      rctx.stroke();
    }

    // Angular cursed runes along the bell body
    rctx.lineWidth = 8.5;
    for (let col = 0; col < 8; col++) {
      const cx = col * 128 + 64;
      const cy = col % 2 === 0 ? 384 : 640;
      rctx.strokeStyle = col % 2 === 0 ? '#ff3370' : '#b24dff';
      rctx.beginPath();
      rctx.moveTo(cx, cy - 68);
      rctx.lineTo(cx, cy + 68);
      rctx.moveTo(cx - 36, cy - 32);
      rctx.lineTo(cx + 32, cy - 52);
      rctx.lineTo(cx - 28, cy + 24);
      rctx.lineTo(cx + 36, cy + 56);
      rctx.stroke();
    }
  }
  const runeEmissive = new THREE.CanvasTexture(runeCanvas);
  runeEmissive.wrapS = THREE.RepeatWrapping;
  runeEmissive.wrapT = THREE.RepeatWrapping;
  runeEmissive.colorSpace = THREE.SRGBColorSpace;
  runeEmissive.anisotropy = 16;
  runeEmissive.minFilter = THREE.LinearMipmapLinearFilter;
  return { bump, runeEmissive };
}

export class BellManager {
  private readonly scene: THREE.Scene;
  private readonly group = new THREE.Group();
  private templateModel: THREE.Group | null = null;
  private bells: ActiveBell[] = [];
  private nextId = 1;
  private announcedKinds = new Set<BellKind>();
  private callbacks: BellCallbacks;

  private readonly metalBumpTex: THREE.CanvasTexture;
  private readonly metalRoughTex: THREE.CanvasTexture;
  private readonly cursedBumpTex: THREE.CanvasTexture;
  private readonly cursedRuneTex: THREE.CanvasTexture;

  private sacredSpawnTimer = 0;
  private cursedSpawnTimer = 4.2;
  private cursedUnlocked = false;

  // Tuned physics constants for silky, responsive magnetic catching and juggling
  private readonly baseGravity = 7.15;
  private readonly maxHeight = 16.4;
  private readonly floorY = 0.04;

  constructor(scene: THREE.Scene, callbacks: BellCallbacks) {
    this.scene = scene;
    this.callbacks = callbacks;
    this.group.name = 'TempleBells';
    this.scene.add(this.group);

    const metalMaps = createChasedMetalMaps();
    this.metalBumpTex = metalMaps.bump;
    this.metalRoughTex = metalMaps.roughness;
    const cursedMaps = createCursedIronTextures();
    this.cursedBumpTex = cursedMaps.bump;
    this.cursedRuneTex = cursedMaps.runeEmissive;
  }

  public async load(loader: GLTFLoader): Promise<void> {
    const gltf = await loader.loadAsync('assets/models/temple_bell.glb');
    const model = gltf.scene;
    const box = new THREE.Box3().setFromObject(model);
    const h = box.max.y - box.min.y;
    const normScale = h > 0 ? 1.55 / h : 1;
    model.scale.setScalar(normScale);
    const scaledBox = new THREE.Box3().setFromObject(model);
    model.position.y = -scaledBox.min.y;

    const wrapper = new THREE.Group();
    wrapper.add(model);
    this.templateModel = wrapper;
  }

  public clear(): void {
    for (const b of this.bells) {
      this.group.remove(b.mesh);
      this.group.remove(b.dangerRing);
    }
    this.bells = [];
    this.announcedKinds.clear();
    this.sacredSpawnTimer = 0;
    this.cursedSpawnTimer = 4.2;
    this.cursedUnlocked = false;
  }

  private removeBellAt(index: number): void {
    const b = this.bells[index];
    this.group.remove(b.mesh);
    this.group.remove(b.dangerRing);
    this.bells.splice(index, 1);
  }

  /**
   * Title-screen attract preview: 6 iconic temple bells floating in a graceful harmonic pattern.
   */
  public startAttractPreview(): void {
    this.clear();
    for (let idx = 0; idx < 6; idx++) {
      const lane = LANE_DEFS[idx];
      const bell = this.createBell(
        lane.defaultKind,
        lane.defaultKind === 'inverted' ? 'inverted' : 'standard',
        lane.size,
        lane.noteName,
        lane.noteFreq,
        lane.homeX,
        lane.homeZ,
        idx,
        6.4 + (idx % 3) * 2.15,
      );
      bell.attractPhase = (Math.PI * 2 * idx) / 6;
      this.bells.push(bell);
    }
  }

  public startRun(): void {
    this.clear();
    // Spawn Bell 1 immediately so gameplay feels alive on frame 1
    const lane0 = LANE_DEFS[0];
    const first = this.createBell(
      'gold',
      'standard',
      lane0.size,
      lane0.noteName,
      lane0.noteFreq,
      lane0.homeX,
      lane0.homeZ,
      0,
      11.6,
    );
    first.vy = -0.7;
    this.bells.push(first);
    this.sacredSpawnTimer = 1.25;
    this.cursedSpawnTimer = 4.2;
    this.cursedUnlocked = false;
  }

  public spawnCursedBell(): void {
    const x = (Math.random() - 0.5) * 6.2;
    const z = -1.2 + Math.random() * 2.2;
    const bell = this.createBell(
      'cursed',
      'standard',
      'medium',
      'D#2',
      77.78,
      x,
      z,
      -1,
      15.4,
    );
    bell.vy = -1.6;
    this.bells.push(bell);
    this.callbacks.onCursedSpawned(bell);
    if (!this.announcedKinds.has('cursed')) {
      this.announcedKinds.add('cursed');
      this.callbacks.onSpecialSpawned('cursed');
    }
  }

  private pickSacredKindForLane(laneIndex: number, levelConfig: LevelConfig): BellKind {
    // Early iconic introduction sequence for the first 4 lanes
    if (levelConfig.level <= 4 && laneIndex < 4) {
      return LANE_DEFS[laneIndex].defaultKind;
    }
    const r = Math.random();
    if (r < levelConfig.invertedChance) return 'inverted';
    if (r < levelConfig.invertedChance + levelConfig.bronzeChance) return 'bronze';
    if (r < levelConfig.invertedChance + levelConfig.bronzeChance + levelConfig.crystalChance) {
      return 'crystal';
    }
    return 'gold';
  }

  private createBell(
    kind: BellKind,
    polarity: BellPolarity,
    size: BellSize,
    noteName: string,
    noteFreq: number,
    homeX: number,
    homeZ: number,
    laneIndex: number,
    startY: number,
  ): ActiveBell {
    const scale =
      kind === 'bronze'
        ? 1.32
        : kind === 'crystal'
          ? 0.84
          : kind === 'cursed'
            ? 1.08
            : size === 'small'
              ? 0.82
              : size === 'large'
                ? 1.24
                : 1.02;

    const mass =
      kind === 'bronze'
        ? 1.62
        : kind === 'crystal'
          ? 0.66
          : kind === 'cursed'
            ? 1.25
            : size === 'small'
              ? 0.78
              : size === 'large'
                ? 1.35
                : 1.0;

    const gravityScale =
      kind === 'crystal'
        ? 0.84
        : kind === 'bronze'
          ? 1.04
          : kind === 'cursed'
            ? 0.78 // steady ominous descent so players can read and avoid it
            : 1.0;

    const mesh = new THREE.Group();
    const cloned = this.templateModel ? this.templateModel.clone(true) : new THREE.Group();
    cloned.scale.setScalar(scale);

    const bodyMaterials: THREE.MeshPhysicalMaterial[] = [];

    cloned.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.castShadow = true;
        m.receiveShadow = true;

        const isBand =
          m.name.includes('Band') ||
          m.name.includes('Boss') ||
          m.name.includes('Loop') ||
          m.name.includes('ClapperBall');

        let mat: THREE.MeshPhysicalMaterial;
        if (kind === 'cursed') {
          // Dark forged obsidian-iron with glowing crimson-violet etched runes
          mat = new THREE.MeshPhysicalMaterial({
            color: isBand ? 0x461830 : 0x1e1a26,
            metalness: isBand ? 0.92 : 0.85,
            roughness: isBand ? 0.24 : 0.46,
            bumpMap: this.cursedBumpTex,
            bumpScale: 0.064,
            clearcoat: 0.44,
            clearcoatRoughness: 0.26,
            envMapIntensity: 1.78,
            emissive: new THREE.Color(isBand ? 0xff2868 : 0xc6246c),
            emissiveMap: isBand ? null : this.cursedRuneTex,
            emissiveIntensity: isBand ? 1.25 : 1.05,
          });
        } else if (kind === 'bronze') {
          // Deep weathered antique bronze with hammered copper-verdigris relief accents
          mat = new THREE.MeshPhysicalMaterial({
            color: isBand ? 0xd49654 : 0x805330,
            metalness: isBand ? 0.96 : 0.92,
            roughness: isBand ? 0.26 : 0.38,
            roughnessMap: this.metalRoughTex,
            bumpMap: this.metalBumpTex,
            bumpScale: 0.036,
            clearcoat: 0.6,
            clearcoatRoughness: 0.16,
            sheen: 0.36,
            sheenColor: new THREE.Color(0x529282),
            envMapIntensity: 2.18,
            emissive: new THREE.Color(isBand ? 0xc45e1c : 0x3b1a06),
            emissiveIntensity: isBand ? 0.3 : 0.1,
          });
        } else if (kind === 'crystal') {
          // Translucent, iridescent optical quartz with razor-sharp prismatic brilliance
          mat = new THREE.MeshPhysicalMaterial({
            color: isBand ? 0xf2feff : 0xd0f8ff,
            metalness: 0.06,
            roughness: 0.02,
            transmission: 0.82,
            ior: 1.62,
            thickness: 1.2,
            transparent: true,
            opacity: 0.94,
            iridescence: 1.0,
            iridescenceIOR: 1.48,
            iridescenceThicknessRange: [180, 620],
            clearcoat: 1.0,
            clearcoatRoughness: 0.015,
            envMapIntensity: 2.45,
            emissive: new THREE.Color(isBand ? 0x9ef6ff : 0x4bc8f0),
            emissiveIntensity: isBand ? 0.56 : 0.26,
          });
        } else if (kind === 'inverted') {
          // Mirror-chased sapphire-platinum inverted polarity bell
          mat = new THREE.MeshPhysicalMaterial({
            color: isBand ? 0xc8e8ff : 0x96b2e6,
            metalness: 1.0,
            roughness: isBand ? 0.18 : 0.24,
            roughnessMap: this.metalRoughTex,
            bumpMap: this.metalBumpTex,
            bumpScale: 0.026,
            clearcoat: 0.95,
            clearcoatRoughness: 0.05,
            iridescence: 0.38,
            iridescenceIOR: 1.38,
            envMapIntensity: 2.3,
            emissive: new THREE.Color(isBand ? 0x4b82ff : 0x22366e),
            emissiveIntensity: isBand ? 0.52 : 0.2,
          });
        } else {
          // Warm 24K temple gold bell with mirror-crisp chased filigree luster
          mat = new THREE.MeshPhysicalMaterial({
            color: isBand ? 0xffea9c : 0xf0b848,
            metalness: 1.0,
            roughness: isBand ? 0.16 : 0.23,
            roughnessMap: this.metalRoughTex,
            bumpMap: this.metalBumpTex,
            bumpScale: 0.028,
            clearcoat: 0.92,
            clearcoatRoughness: 0.06,
            envMapIntensity: 2.35,
            emissive: new THREE.Color(isBand ? 0xffae2e : 0x523108),
            emissiveIntensity: isBand ? 0.32 : 0.11,
          });
        }

        m.material = mat;
        bodyMaterials.push(mat);
      }
    });
    mesh.add(cloned);

    let crystalCore: THREE.Mesh | null = null;
    if (kind === 'crystal') {
      crystalCore = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.32 * scale, 0),
        new THREE.MeshBasicMaterial({
          color: 0xd8fcff,
          transparent: true,
          opacity: 0.85,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      crystalCore.position.y = 0.78 * scale;
      mesh.add(crystalCore);
    }

    let cursedLight: THREE.PointLight | null = null;
    if (kind === 'cursed') {
      cursedLight = new THREE.PointLight(0xe62968, 7.5, 8.5, 1.8);
      cursedLight.position.y = 0.7 * scale;
      mesh.add(cursedLight);
    }

    const haloColor =
      kind === 'cursed'
        ? 0xe62962
        : kind === 'bronze'
          ? 0xe88b3a
          : kind === 'crystal'
            ? 0x88f4ff
            : kind === 'inverted'
              ? 0x7ab8ff
              : 0xffd264;
    const haloTube =
      kind === 'cursed'
        ? 0.042
        : kind === 'bronze'
          ? 0.044
          : kind === 'inverted'
            ? 0.036
            : kind === 'crystal'
              ? 0.026
              : 0.024;
    const haloOpacity =
      kind === 'cursed'
        ? 0.78
        : kind === 'inverted'
          ? 0.72
          : kind === 'crystal'
            ? 0.68
            : kind === 'bronze'
              ? 0.48
              : 0.3;

    const haloRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.94 * scale, haloTube, 12, 48),
      new THREE.MeshBasicMaterial({
        color: haloColor,
        transparent: true,
        opacity: haloOpacity,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    haloRing.rotation.x = Math.PI / 2;
    haloRing.position.y = 0.66 * scale;
    mesh.add(haloRing);

    let outerHaloRing: THREE.Mesh<THREE.TorusGeometry, THREE.MeshBasicMaterial> | null = null;
    if (kind === 'bronze' || kind === 'crystal' || kind === 'cursed') {
      outerHaloRing = new THREE.Mesh(
        new THREE.TorusGeometry(
          (kind === 'bronze' ? 1.16 : kind === 'cursed' ? 1.12 : 1.08) * scale,
          kind === 'cursed' ? 0.024 : kind === 'bronze' ? 0.022 : 0.016,
          10,
          kind === 'cursed' ? 6 : 48, // hexagonal jagged rune halo for cursed iron bells!
        ),
        new THREE.MeshBasicMaterial({
          color: kind === 'cursed' ? 0x9b4dff : kind === 'bronze' ? 0xffb366 : 0xe4b8ff,
          transparent: true,
          opacity: kind === 'cursed' ? 0.65 : kind === 'crystal' ? 0.56 : 0.34,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      outerHaloRing.rotation.x = kind === 'bronze' ? Math.PI / 2 : Math.PI / 3;
      outerHaloRing.position.y = 0.66 * scale;
      mesh.add(outerHaloRing);
    }

    const dangerRing = new THREE.Mesh(
      new THREE.RingGeometry(0.55 * scale, 0.92 * scale, 36),
      new THREE.MeshBasicMaterial({
        color:
          kind === 'cursed'
            ? 0x9b28d9
            : kind === 'inverted'
              ? 0x6ea8ff
              : kind === 'crystal'
                ? 0x7cf0ff
                : 0xff6e3b,
        transparent: true,
        opacity: 0.0,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    dangerRing.rotation.x = -Math.PI / 2;
    dangerRing.position.set(homeX, 0.06, homeZ);
    this.group.add(dangerRing);

    mesh.position.set(homeX, startY, homeZ);
    this.group.add(mesh);

    const clapper = cloned.getObjectByName('Clapper') ?? null;

    return {
      id: this.nextId++,
      mesh,
      clapper,
      crystalCore,
      cursedLight,
      haloRing,
      outerHaloRing,
      dangerRing,
      bodyMaterials,
      kind,
      polarity,
      size,
      laneIndex,
      mass,
      gravityScale,
      scale,
      noteFreq,
      noteName,
      x: homeX,
      y: startY,
      z: homeZ,
      homeX,
      homeZ,
      vy: 0,
      vx: 0,
      vz: 0,
      tiltAngle: 0,
      tiltVel: 0,
      clapperAngle: 0,
      clapperVel: 0,
      glowFlash: 0.65,
      chimeCooldown: 0.15,
      floorContactY: this.floorY,
      attractPhase: 0,
    };
  }

  /**
   * Updates the 6-bell attract-mode looping pattern on the title screen.
   */
  public updateAttract(dt: number, time: number): void {
    for (const b of this.bells) {
      const cycle = time * 1.32 + b.attractPhase;
      const wave = Math.sin(cycle);
      const prevX = b.x;
      const prevY = b.y;
      const prevZ = b.z;
      b.y = 7.2 + wave * 3.6;
      b.x = b.homeX + Math.cos(time * 0.55 + b.attractPhase) * 0.42;
      b.z = b.homeZ + Math.sin(time * 0.55 + b.attractPhase) * 0.32;
      const invDt = 1 / Math.max(dt, 0.001);
      b.vx = (b.x - prevX) * invDt;
      b.vy = (b.y - prevY) * invDt;
      b.vz = (b.z - prevZ) * invDt;

      b.chimeCooldown = Math.max(0, b.chimeCooldown - dt);
      if (wave < -0.96 && b.chimeCooldown <= 0) {
        b.glowFlash = 0.85;
        b.clapperVel = (Math.random() > 0.5 ? 1 : -1) * 7.5;
        b.tiltVel = (Math.random() > 0.5 ? 1 : -1) * 1.4;
        b.chimeCooldown = 1.65;
        this.callbacks.onChime(b, 0.45, 0, false);
      }
      this.syncBellVisuals(b, dt, time, false, 0);
    }
  }

  /**
   * Applies the smooth, velocity-compensated release magnetic pulse to all active bells.
   */
  public applyReleasePulse(charge: number, mods: GameplayModifiers): void {
    const clamped = Math.max(0.22, Math.min(1.0, charge));
    const curved = Math.pow(clamped, 0.8);
    const chainTier = mods.hasLotusBoost ? Math.max(1, Math.min(5, mods.lotusChain)) : 0;
    const lotusLiftMult = chainTier > 0 ? 1.24 + (chainTier - 1) * 0.09 : 1.0;
    const lotusMaxVelMult = chainTier > 0 ? 1.08 + (chainTier - 1) * 0.035 : 1.0;
    const wideBoost = (mods.hasWideField ? 1.24 : 1.0) * (mods.hasMysticResonance ? 1.16 : 1.0) * lotusLiftMult;
    const hasExpandedRadius = mods.hasWideField || mods.hasLotusBoost || Boolean(mods.hasMysticResonance);

    for (let i = this.bells.length - 1; i >= 0; i--) {
      const b = this.bells[i];

      // Cursed Iron Bell interaction on magnetic pulse:
      // Catching/striking a cursed bell in the lower-mid pulse zone disrupts rhythm unless Ward Shield or Celestial Ward is active!
      if (b.kind === 'cursed') {
        if (b.y >= 0.7 && b.y <= 9.2 && clamped >= 0.34) {
          this.removeBellAt(i);
          if (mods.hasShield || mods.hasMysticWard) {
            this.callbacks.onCursedPurified(b);
          } else {
            this.callbacks.onCursedHit(b);
          }
        } else {
          // Light pulse or high altitude: gently nudges/repels it sideways without catching
          b.tiltVel += (Math.random() - 0.5) * 2.5;
        }
        continue;
      }

      const heightFactor = THREE.MathUtils.clamp(
        (hasExpandedRadius ? 1.46 : 1.32) - (b.y - 1.2) / (hasExpandedRadius ? 20.5 : 16.5),
        hasExpandedRadius ? 0.72 : 0.58,
        hasExpandedRadius ? 1.56 : 1.38,
      );

      if (b.polarity === 'standard') {
        const fallingSpeed = Math.max(0, -b.vy);
        const catchReflex = Math.min(2.6, fallingSpeed * 0.24);
        const massFactor = Math.pow(b.mass, 0.56);
        const baseLift = (6.8 + curved * 7.2) * heightFactor * wideBoost;
        const upwardBoost = (baseLift + catchReflex) / massFactor;

        const carryUp = b.vy > 0 ? b.vy * 0.32 : 0;
        const maxVel = (b.kind === 'bronze' ? 12.2 : b.kind === 'crystal' ? 13.8 : 13.4) * lotusMaxVelMult;
        b.vy = Math.min(maxVel, carryUp + upwardBoost);

        b.glowFlash = Math.min(1, 0.62 + curved * 0.58);
        const swayScale = b.kind === 'bronze' ? 0.62 : b.kind === 'crystal' ? 1.2 : 1.0;
        b.tiltVel += (Math.random() - 0.5) * (2.2 + curved * 3.0) * swayScale;
        b.clapperVel += (Math.random() > 0.5 ? 1 : -1) * (8.5 + curved * 9.0);

        if (b.chimeCooldown <= 0) {
          b.chimeCooldown = 0.2;
          const intensity = Math.min(1, 0.48 + curved * 0.52 + (fallingSpeed > 4.5 ? 0.18 : 0));
          const bonusPoints =
            b.kind === 'crystal' ? (fallingSpeed > 4.0 || curved > 0.72 ? 100 : 50) : 0;
          this.callbacks.onChime(b, intensity, bonusPoints, true);
        }
      } else {
        // Inverted bell: gentle, fair downward pull on release
        const fallDamp = b.vy < -2.0 ? 0.45 : 1.0;
        const pullDown = ((2.0 + curved * 2.8) * heightFactor * fallDamp) / Math.pow(b.mass, 0.58);
        b.vy = Math.max(-8.8, b.vy - pullDown);
        b.glowFlash = 0.48;
        b.tiltVel += (Math.random() - 0.5) * 1.6;
      }
    }
  }

  /**
   * Advances gameplay physics for all bells, handling 50+ level progressive spawning and cursed iron hazards.
   */
  public updateGameplay(
    dt: number,
    time: number,
    levelConfig: LevelConfig,
    isHolding: boolean,
    charge: number,
    mods: GameplayModifiers,
  ): void {
    // 1. Progressive sacred bell spawning up to levelConfig.targetSacredBells
    const sacredCount = this.getSacredCount();
    if (sacredCount < levelConfig.targetSacredBells) {
      this.sacredSpawnTimer -= dt;
      if (this.sacredSpawnTimer <= 0) {
        const occupied = new Set(
          this.bells.filter((b) => b.kind !== 'cursed').map((b) => b.laneIndex),
        );
        let freeLane = -1;
        for (let idx = 0; idx < LANE_DEFS.length; idx++) {
          if (!occupied.has(idx)) {
            freeLane = idx;
            break;
          }
        }
        if (freeLane >= 0) {
          const lane = LANE_DEFS[freeLane];
          const kind = this.pickSacredKindForLane(freeLane, levelConfig);
          const polarity: BellPolarity = kind === 'inverted' ? 'inverted' : 'standard';
          const spawned = this.createBell(
            kind,
            polarity,
            lane.size,
            lane.noteName,
            lane.noteFreq,
            lane.homeX,
            lane.homeZ,
            freeLane,
            14.8,
          );
          spawned.vy = -0.55;
          this.bells.push(spawned);
          this.callbacks.onChime(spawned, 0.68, 0, false);

          if (kind !== 'gold' && !this.announcedKinds.has(kind)) {
            this.announcedKinds.add(kind);
            this.callbacks.onSpecialSpawned(kind);
          }
        }
        this.sacredSpawnTimer = levelConfig.bellSpawnInterval;
      }
    }

    // 2. Periodic Cursed Iron Bell spawning (Level 2+)
    if (levelConfig.cursedSpawnInterval > 0) {
      if (!this.cursedUnlocked) {
        this.cursedUnlocked = true;
        this.cursedSpawnTimer = Math.min(this.cursedSpawnTimer, 3.8);
      }
      this.cursedSpawnTimer -= dt;
      if (this.cursedSpawnTimer <= 0) {
        if (this.getCursedCount() < levelConfig.maxCursedBells) {
          this.spawnCursedBell();
        }
        this.cursedSpawnTimer = levelConfig.cursedSpawnInterval * (0.85 + Math.random() * 0.3);
      }
    }

    const slowMoMult = mods.hasSlowMo ? 0.58 : 1.0;
    const mysticDriftMult = mods.hasMysticDrift ? 0.72 : 1.0;
    const gravityNow = this.baseGravity * levelConfig.gravityMult * slowMoMult * mysticDriftMult;
    const chainTier = mods.hasLotusBoost ? Math.max(1, Math.min(5, mods.lotusChain)) : 0;
    const lotusFieldMult = chainTier > 0 ? 1.26 + (chainTier - 1) * 0.09 : 1.0;
    const lotusCushionMult = chainTier > 0 ? 1.35 + (chainTier - 1) * 0.12 : 1.0;

    for (let i = this.bells.length - 1; i >= 0; i--) {
      const b = this.bells[i];
      b.chimeCooldown = Math.max(0, b.chimeCooldown - dt);

      if (b.kind === 'cursed') {
        // Celestial Ward passive aura purifies nearby Cursed Iron Bells automatically
        if (mods.hasMysticWard && b.y <= 9.6) {
          this.removeBellAt(i);
          this.callbacks.onCursedPurified(b);
          continue;
        }
        this.callbacks.onCursedEmber(new THREE.Vector3(b.x, b.y, b.z), dt);
      } else {
        this.callbacks.onBellTrail(new THREE.Vector3(b.x, b.y, b.z), b.kind, dt);
      }

      const pocketGravityMult = mods.dailyField ? mods.dailyField.sampleGravityMultiplier(b.y) : 1.0;
      let ay = -gravityNow * b.gravityScale * pocketGravityMult;

      if (isHolding) {
        const fieldBoost = (mods.hasWideField ? 1.24 : 1.0) * (mods.hasMysticResonance ? 1.15 : 1.0) * lotusFieldMult;
        const fieldStrength = (0.42 + Math.pow(charge, 0.85) * 0.92) * fieldBoost;
        if (b.kind === 'cursed') {
          // Holding attracts cursed iron bells slightly faster toward the monk
          if (b.y < 10.5) {
            ay -= 2.4 * fieldStrength;
          }
          // Pulling a cursed bell right into the monk's active magnetic core triggers a cursed clash
          if (b.y <= 4.1 && b.y >= 0.6 && charge >= 0.44) {
            this.removeBellAt(i);
            if (mods.hasShield || mods.hasMysticWard) {
              this.callbacks.onCursedPurified(b);
            } else {
              this.callbacks.onCursedHit(b);
            }
            continue;
          }
        } else if (b.polarity === 'standard') {
          const safePullFactor = THREE.MathUtils.smoothstep(b.y, 2.2, 6.2);
          ay -= (2.85 * fieldStrength * safePullFactor) / b.mass;

          if (b.vy < -3.6) {
            const excessFall = -b.vy - 3.6;
            const cushionBoost = (mods.hasWideField ? 1.4 : 1.0) * (mods.hasMysticResonance ? 1.18 : 1.0) * lotusCushionMult;
            ay += (excessFall * 2.15 * cushionBoost * (0.55 + charge * 0.65)) / Math.pow(b.mass, 0.5);
          }

          b.vx += -b.x * (chainTier > 0 ? 0.56 + (chainTier - 1) * 0.06 : 0.42) * dt;
        } else {
          // Inverted sapphire bell: smoothly REPELLED upward while holding!
          const rescueLift = b.vy < 0 ? Math.min(7.8, -b.vy * 1.48) : 0;
          const ceilingTaper = THREE.MathUtils.clamp(1.15 - (b.y - 10.5) / 8.0, 0.35, 1.15);
          ay += ((12.8 * fieldStrength + rescueLift) * ceilingTaper) / Math.pow(b.mass, 0.58);

          if (b.vy < -0.45 && b.chimeCooldown <= 0) {
            b.chimeCooldown = 0.52;
            b.glowFlash = 0.95;
            b.clapperVel = (Math.random() > 0.5 ? 1 : -1) * 9.5;
            b.tiltVel += (Math.random() - 0.5) * 2.4;
            this.callbacks.onChime(b, 0.74, 0, true);
          }
        }
      }

      if (b.y > 13.8 && b.vy > 0) {
        const apexFactor = (b.y - 13.8) / (this.maxHeight - 13.8);
        ay -= apexFactor * b.vy * 2.4;
      }

      const laneSpring = mods.dailyField ? 1.25 : 1.75;
      b.vx += (b.homeX - b.x) * laneSpring * dt;
      b.vz += (b.homeZ - b.z) * laneSpring * dt;

      if (mods.dailyField) {
        const wind = mods.dailyField.sampleWindForce(b.x, b.y, b.z);
        const invMassRoot = 1 / Math.sqrt(Math.max(0.5, b.mass));
        b.vx += wind.fx * invMassRoot * dt;
        b.vz += wind.fz * invMassRoot * dt;
        // Subtle wind sway on bell tilt so gusts feel tactile and readable
        b.tiltVel += -wind.fx * 0.18 * invMassRoot * dt;
      }

      const hDamp = Math.max(0, 1 - 2.0 * dt);
      b.vx *= hDamp;
      b.vz *= hDamp;

      b.vy += ay * dt;
      const maxFallBase =
        b.kind === 'crystal' ? -9.2 : b.kind === 'bronze' ? -11.2 : b.kind === 'cursed' ? -8.4 : -10.4;
      const maxFall =
        maxFallBase *
        (0.85 + levelConfig.gravityMult * 0.15) *
        (mods.hasSlowMo ? 0.65 : 1.0) *
        (mods.hasMysticDrift ? 0.76 : 1.0);
      b.vy = THREE.MathUtils.clamp(b.vy, maxFall, 14.2);

      b.x = THREE.MathUtils.clamp(b.x + b.vx * dt, -4.65, 4.65);
      b.y += b.vy * dt;
      b.z = THREE.MathUtils.clamp(b.z + b.vz * dt, -2.35, 2.35);

      if (b.y > this.maxHeight) {
        b.y = this.maxHeight;
        if (b.vy > 0) {
          b.vy = -b.vy * 0.32;
        }
      }

      // Floor contact check:
      // Cursed iron bells dissolve harmlessly at the floor (NO fail!).
      // Only sacred bells (gold, bronze, crystal, inverted) trigger Game Over!
      if (b.y <= b.floorContactY) {
        if (b.kind === 'cursed') {
          this.removeBellAt(i);
          this.callbacks.onCursedAvoided(b);
          continue;
        }
        b.y = b.floorContactY;
        b.vy = 0;
        this.syncBellVisuals(b, dt, time, isHolding, charge);
        this.callbacks.onFloorHit(b);
        return;
      }

      this.syncBellVisuals(b, dt, time, isHolding, charge);
    }
  }

  private syncBellVisuals(
    b: ActiveBell,
    dt: number,
    time: number,
    isHolding: boolean,
    charge: number,
  ): void {
    const springK = b.kind === 'bronze' ? 9.5 : b.kind === 'crystal' ? 18.0 : 14.0;
    const dampK = b.kind === 'bronze' ? 2.2 : 2.9;
    b.tiltVel += (-b.tiltAngle * springK - b.tiltVel * dampK) * dt;
    b.tiltAngle += b.tiltVel * dt;

    b.clapperVel += (-b.clapperAngle * 24.0 - b.clapperVel * 3.4) * dt;
    b.clapperAngle += b.clapperVel * dt;

    b.mesh.position.set(b.x, b.y, b.z);
    b.mesh.rotation.z = b.tiltAngle;
    b.mesh.rotation.y =
      Math.sin(time * (b.kind === 'crystal' ? 1.15 : b.kind === 'cursed' ? 1.65 : 0.62) + b.id) * 0.42;

    if (b.clapper) {
      b.clapper.rotation.z = b.clapperAngle;
    }

    if (b.crystalCore) {
      b.crystalCore.rotation.y = time * 2.2 + b.id;
      b.crystalCore.rotation.x = time * 1.1;
      const coreScale = 0.88 + Math.sin(time * 5.2 + b.id) * 0.14 + b.glowFlash * 0.55;
      b.crystalCore.scale.setScalar(coreScale);
    }
    if (b.cursedLight) {
      b.cursedLight.intensity = 6.2 + Math.sin(time * 8.5 + b.id) * 2.8 + (isHolding ? charge * 3.0 : 0);
    }

    b.glowFlash = Math.max(0, b.glowFlash - dt * (b.kind === 'bronze' ? 1.45 : 1.9));
    const baseEmissive =
      b.kind === 'cursed'
        ? 0.5 + 0.25 * Math.sin(time * 7.5 + b.id)
        : b.kind === 'crystal'
          ? 0.36
          : b.kind === 'inverted'
            ? 0.32
            : b.kind === 'bronze'
              ? 0.18
              : 0.16;
    const holdBoost = isHolding ? charge * 0.32 : 0;
    const emissiveVal = baseEmissive + b.glowFlash * 1.35 + holdBoost;
    for (const mat of b.bodyMaterials) {
      mat.emissiveIntensity = emissiveVal;
    }

    b.haloRing.rotation.z =
      time * (b.kind === 'cursed' ? -2.8 : b.polarity === 'inverted' ? -2.0 : b.kind === 'crystal' ? 2.1 : 1.15) +
      b.id;
    const haloScale =
      1.0 +
      b.glowFlash * 0.32 +
      (isHolding ? charge * 0.15 : 0) +
      (b.kind === 'cursed' ? Math.sin(time * 8) * 0.08 : 0);
    b.haloRing.scale.setScalar(haloScale);
    const baseHaloOpacity =
      b.kind === 'cursed'
        ? 0.72
        : b.kind === 'inverted'
          ? 0.6
          : b.kind === 'crystal'
            ? 0.56
            : b.kind === 'bronze'
              ? 0.38
              : 0.26;
    b.haloRing.material.opacity = Math.min(
      0.96,
      baseHaloOpacity + b.glowFlash * 0.55 + (isHolding ? charge * 0.24 : 0),
    );

    if (b.outerHaloRing) {
      b.outerHaloRing.rotation.z = -time * (b.kind === 'cursed' ? 2.2 : b.kind === 'crystal' ? 1.65 : 0.65) + b.id;
      if (b.kind === 'crystal' || b.kind === 'cursed') {
        b.outerHaloRing.rotation.y = time * 1.1;
      }
      b.outerHaloRing.scale.setScalar(1.0 + b.glowFlash * 0.25 + (isHolding ? charge * 0.12 : 0));
      b.outerHaloRing.material.opacity = Math.min(
        0.88,
        (b.kind === 'cursed' ? 0.58 : b.kind === 'crystal' ? 0.44 : 0.28) +
          b.glowFlash * 0.45 +
          (isHolding ? charge * 0.2 : 0),
      );
    }

    // Floor danger warning ring (cursed bells show subtle purple ring, sacred bells warn brightly below y=4.4)
    b.dangerRing.position.set(b.x, 0.06, b.z);
    if (b.kind === 'cursed') {
      const prox = THREE.MathUtils.clamp(1 - (b.y - 0.5) / 8.5, 0, 1);
      b.dangerRing.material.opacity = prox * 0.38 * (0.65 + 0.35 * Math.sin(time * 10));
      b.dangerRing.scale.setScalar(0.9 + prox * 0.35);
    } else {
      const dangerT = THREE.MathUtils.clamp(1 - (b.y - 0.3) / 4.4, 0, 1);
      b.dangerRing.material.opacity = dangerT * dangerT * (0.58 + 0.35 * Math.sin(time * 15));
      b.dangerRing.scale.setScalar(0.85 + dangerT * 0.58);
    }
  }

  public getSacredCount(): number {
    let count = 0;
    for (const b of this.bells) {
      if (b.kind !== 'cursed') count++;
    }
    return count;
  }

  /**
   * Restores the field after a rewarded Second Wind ad: removes cursed bells
   * and gently lifts all sacred bells high above the temple floor.
   */
  public rescueForSecondWind(): void {
    for (let i = this.bells.length - 1; i >= 0; i--) {
      if (this.bells[i].kind === 'cursed') {
        this.removeBellAt(i);
      }
    }
    let sacredIdx = 0;
    for (const b of this.bells) {
      b.y = Math.max(b.y, 9.2 + (sacredIdx % 3) * 1.4);
      b.vy = 2.4;
      b.mesh.position.set(b.x, b.y, b.z);
      b.dangerRing.visible = false;
      sacredIdx++;
    }
    if (sacredIdx === 0) {
      const lane0 = LANE_DEFS[0];
      const first = this.createBell(
        'gold',
        'standard',
        lane0.size,
        lane0.noteName,
        lane0.noteFreq,
        lane0.homeX,
        lane0.homeZ,
        0,
        11.2,
      );
      first.vy = 1.6;
      this.bells.push(first);
    }
    this.cursedSpawnTimer = Math.max(this.cursedSpawnTimer, 5.0);
  }

  public getCursedCount(): number {
    let count = 0;
    for (const b of this.bells) {
      if (b.kind === 'cursed') count++;
    }
    return count;
  }

  public getActiveCount(): number {
    return this.getSacredCount();
  }

  public getActiveBells(): readonly ActiveBell[] {
    return this.bells;
  }

  public getSnapshots(): BellSnapshot[] {
    return this.bells.map((b) => ({
      id: b.id,
      kind: b.kind,
      polarity: b.polarity,
      size: b.size,
      y: Math.round(b.y * 100) / 100,
      vy: Math.round(b.vy * 100) / 100,
      noteName: b.noteName,
    }));
  }
}
