import * as THREE from 'three';
import type { ActiveBell } from './bells';
import type { LotusShrineSnapshot, LotusShrineState } from './types';

export interface LotusShrineCallbacks {
  onBloom: (shrineId: number, pos: THREE.Vector3, pan: number, heightNorm: number) => void;
}

interface LotusPetalPivot {
  pivot: THREE.Group;
  closedAngle: number;
  openAngle: number;
  layer: 'outer' | 'inner';
  index: number;
}

interface LotusShrineInstance {
  id: number;
  root: THREE.Group;
  flowerGroup: THREE.Group;
  petals: LotusPetalPivot[];
  outerPetalMat: THREE.MeshPhysicalMaterial;
  innerPetalMat: THREE.MeshPhysicalMaterial;
  coreJewel: THREE.Mesh;
  coreMat: THREE.MeshPhysicalMaterial;
  auraRing: THREE.Mesh<THREE.TorusGeometry, THREE.MeshBasicMaterial>;
  outerAuraRing: THREE.Mesh<THREE.TorusGeometry, THREE.MeshBasicMaterial>;
  x: number;
  y: number;
  z: number;
  state: LotusShrineState;
  bloom: number; // 0 = closed bud, 1 = full radiant bloom
  stateTimer: number;
  cooldownDuration: number;
  bloomHoldDuration: number;
  phase: number;
}

interface ShrinePlacement {
  angleDeg: number;
  radius: number;
  y: number;
}

/**
 * 6 sculpted wall-mounted lotus shrines placed at reachable heights along the
 * visible rear & side walls of the temple shaft, flanking the bell lanes.
 */
const SHRINE_PLACEMENTS: readonly ShrinePlacement[] = [
  { angleDeg: 205, radius: 8.15, y: 5.2 },  // Left-lower
  { angleDeg: 335, radius: 8.15, y: 5.8 },  // Right-lower
  { angleDeg: 226, radius: 8.35, y: 8.5 },  // Rear-left mid
  { angleDeg: 314, radius: 8.35, y: 9.1 },  // Rear-right mid
  { angleDeg: 248, radius: 8.45, y: 11.8 }, // Upper rear-left
  { angleDeg: 292, radius: 8.45, y: 12.2 }, // Upper rear-right
];

/**
 * Builds a gracefully curved, tapered 3D lotus petal geometry with its origin
 * at the base hinge so rotating around X unfurls the blossom organically.
 */
function createLotusPetalGeometry(length: number, width: number, cupDepth: number): THREE.BufferGeometry {
  const segU = 6;
  const segV = 10;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV; // 0 at base hinge, 1 at pointed tip
    // Teardrop / lotus silhouette profile
    const profile = Math.sin(Math.pow(v, 0.72) * Math.PI);
    const halfW = width * 0.5 * (0.22 + 0.78 * profile) * (1 - Math.pow(v, 3.2) * 0.92);
    // Gentle outward recurve toward the tip
    const spineZ = Math.sin(v * Math.PI * 0.85) * cupDepth - Math.pow(v, 2.4) * cupDepth * 0.45;
    const y = v * length;

    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU; // 0..1 across width
      const s = u * 2 - 1; // -1..1
      const x = s * halfW;
      // Cupped cross-section (edges curve inward slightly)
      const cup = (1 - s * s) * cupDepth * 0.55 * profile;
      positions.push(x, y, spineZ + cup);
      uvs.push(u, v);
    }
  }

  const rowStride = segU + 1;
  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * rowStride + iu;
      const b = a + 1;
      const c = a + rowStride;
      const d = c + 1;
      indices.push(a, b, d, a, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Manages 3D Glowing Lotus Shrines cantilevered along the temple shaft walls.
 * When a bell is repelled/juggled near a shrine or a strong magnetic pulse reaches it,
 * the lotus blooms open with articulated petals, emits golden/jade particles & harmonic chime,
 * and grants temporary magnetic power boost before cycling through a recharge cooldown.
 */
export class LotusShrineManager {
  private readonly scene: THREE.Scene;
  private readonly group = new THREE.Group();
  private readonly callbacks: LotusShrineCallbacks;
  private readonly shrines: LotusShrineInstance[] = [];
  private bloomSpacingTimer = 0;

  private readonly outerPetalGeo: THREE.BufferGeometry;
  private readonly innerPetalGeo: THREE.BufferGeometry;
  private readonly pedestalMat: THREE.MeshPhysicalMaterial;
  private readonly goldTrimMat: THREE.MeshPhysicalMaterial;

  constructor(scene: THREE.Scene, callbacks: LotusShrineCallbacks) {
    this.scene = scene;
    this.callbacks = callbacks;
    this.group.name = 'LotusShrines';
    this.scene.add(this.group);

    this.outerPetalGeo = createLotusPetalGeometry(0.92, 0.56, 0.22);
    this.innerPetalGeo = createLotusPetalGeometry(0.68, 0.42, 0.16);

    this.pedestalMat = new THREE.MeshPhysicalMaterial({
      color: 0x6b5c4d,
      roughness: 0.62,
      metalness: 0.22,
      clearcoat: 0.2,
      envMapIntensity: 1.15,
    });

    this.goldTrimMat = new THREE.MeshPhysicalMaterial({
      color: 0xe8ba58,
      metalness: 0.94,
      roughness: 0.2,
      clearcoat: 0.58,
      envMapIntensity: 1.65,
    });

    this.buildShrines();
  }

  private buildShrines(): void {
    const shaftRadius = 11.2;

    SHRINE_PLACEMENTS.forEach((cfg, idx) => {
      const ang = THREE.MathUtils.degToRad(cfg.angleDeg);
      const x = Math.cos(ang) * cfg.radius;
      const z = Math.sin(ang) * cfg.radius;

      const root = new THREE.Group();
      root.position.set(x, cfg.y, z);
      // Orient shrine inward toward the temple shaft center
      root.lookAt(0, cfg.y, 0);

      // 1. Cantilevered carved stone & gold wall sconce connecting cleanly to the shaft wall
      const wallDist = Math.max(1.2, shaftRadius - cfg.radius + 0.45);
      const bracketArm = new THREE.Mesh(
        new THREE.BoxGeometry(0.46, 0.34, wallDist),
        this.pedestalMat,
      );
      bracketArm.position.set(0, -0.34, -wallDist * 0.5);
      root.add(bracketArm);

      const bracketTrim = new THREE.Mesh(
        new THREE.BoxGeometry(0.54, 0.1, wallDist * 0.92),
        this.goldTrimMat,
      );
      bracketTrim.position.set(0, -0.18, -wallDist * 0.48);
      root.add(bracketTrim);

      // Sculpted lotus chalice / bowl pedestal
      const chalice = new THREE.Mesh(
        new THREE.CylinderGeometry(0.76, 0.38, 0.46, 18),
        this.pedestalMat,
      );
      chalice.position.y = -0.24;
      root.add(chalice);

      const chaliceRim = new THREE.Mesh(
        new THREE.TorusGeometry(0.76, 0.065, 12, 32),
        this.goldTrimMat,
      );
      chaliceRim.rotation.x = Math.PI / 2;
      chaliceRim.position.y = -0.01;
      root.add(chaliceRim);

      // 2. Articulated 3D Lotus Blossom (8 outer petals + 6 inner petals)
      const flowerGroup = new THREE.Group();
      flowerGroup.position.y = 0.04;
      root.add(flowerGroup);

      const outerPetalMat = new THREE.MeshPhysicalMaterial({
        color: 0x62e8b8,
        emissive: new THREE.Color(0x2cd49c),
        emissiveIntensity: 0.45,
        roughness: 0.24,
        metalness: 0.12,
        clearcoat: 0.82,
        clearcoatRoughness: 0.14,
        sheen: 0.65,
        sheenColor: new THREE.Color(0xffe9a0),
        side: THREE.DoubleSide,
      });

      const innerPetalMat = new THREE.MeshPhysicalMaterial({
        color: 0xffe599,
        emissive: new THREE.Color(0xffc952),
        emissiveIntensity: 0.52,
        roughness: 0.18,
        metalness: 0.25,
        clearcoat: 0.9,
        clearcoatRoughness: 0.1,
        side: THREE.DoubleSide,
      });

      const petals: LotusPetalPivot[] = [];

      // 8 outer jade-emerald lotus petals
      for (let p = 0; p < 8; p++) {
        const theta = (Math.PI * 2 * p) / 8;
        const radialHolder = new THREE.Group();
        radialHolder.rotation.y = theta;

        const pivot = new THREE.Group();
        pivot.position.set(0, 0, 0.24);
        pivot.rotation.x = 0.36; // closed bud angle

        const mesh = new THREE.Mesh(this.outerPetalGeo, outerPetalMat);
        pivot.add(mesh);
        radialHolder.add(pivot);
        flowerGroup.add(radialHolder);

        petals.push({
          pivot,
          closedAngle: 0.36,
          openAngle: 1.24,
          layer: 'outer',
          index: p,
        });
      }

      // 6 inner golden-lotus petals (offset half-step for natural phyllotaxis)
      for (let p = 0; p < 6; p++) {
        const theta = (Math.PI * 2 * p) / 6 + Math.PI / 6;
        const radialHolder = new THREE.Group();
        radialHolder.rotation.y = theta;

        const pivot = new THREE.Group();
        pivot.position.set(0, 0.05, 0.14);
        pivot.rotation.x = 0.2;

        const mesh = new THREE.Mesh(this.innerPetalGeo, innerPetalMat);
        pivot.add(mesh);
        radialHolder.add(pivot);
        flowerGroup.add(radialHolder);

        petals.push({
          pivot,
          closedAngle: 0.2,
          openAngle: 0.86,
          layer: 'inner',
          index: p,
        });
      }

      // 3. Luminous golden-jade heart jewel rising from the center of the lotus
      const coreMat = new THREE.MeshPhysicalMaterial({
        color: 0xfff8d4,
        emissive: new THREE.Color(0x78ffd2),
        emissiveIntensity: 0.95,
        roughness: 0.08,
        metalness: 0.1,
        clearcoat: 1.0,
      });
      const coreJewel = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), coreMat);
      coreJewel.position.y = 0.34;
      flowerGroup.add(coreJewel);

      // 4. Pulsing Jade-Gold Activation Aura Rings
      const auraRing = new THREE.Mesh(
        new THREE.TorusGeometry(1.12, 0.036, 12, 48),
        new THREE.MeshBasicMaterial({
          color: 0x6cffc8,
          transparent: true,
          opacity: 0.55,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      auraRing.rotation.x = Math.PI / 2;
      auraRing.position.y = 0.28;
      root.add(auraRing);

      const outerAuraRing = new THREE.Mesh(
        new THREE.TorusGeometry(1.48, 0.02, 10, 48),
        new THREE.MeshBasicMaterial({
          color: 0xffe084,
          transparent: true,
          opacity: 0.28,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      outerAuraRing.rotation.x = Math.PI / 2;
      outerAuraRing.position.y = 0.22;
      root.add(outerAuraRing);

      this.group.add(root);

      this.shrines.push({
        id: idx + 1,
        root,
        flowerGroup,
        petals,
        outerPetalMat,
        innerPetalMat,
        coreJewel,
        coreMat,
        auraRing,
        outerAuraRing,
        x,
        y: cfg.y,
        z,
        state: 'ready',
        bloom: 0.12,
        stateTimer: 0,
        cooldownDuration: 10.5,
        bloomHoldDuration: 2.3,
        phase: idx * 1.15,
      });
    });
  }

  public reset(): void {
    this.bloomSpacingTimer = 0;
    for (const s of this.shrines) {
      s.state = 'ready';
      s.bloom = 0.12;
      s.stateTimer = 0;
    }
  }

  private activateShrine(s: LotusShrineInstance): void {
    if (s.state !== 'ready') return;
    s.state = 'blooming';
    s.stateTimer = s.bloomHoldDuration;
    this.bloomSpacingTimer = 0.5;

    const worldPos = new THREE.Vector3(s.x, s.y + 0.35, s.z);
    const pan = THREE.MathUtils.clamp(s.x / 8.5, -0.78, 0.78);
    const heightNorm = THREE.MathUtils.clamp((s.y - 0.5) / 15.5, 0, 1);
    this.callbacks.onBloom(s.id, worldPos, pan, heightNorm);
  }

  /**
   * Checks whether any juggled/repelled sacred bell passes near a ready lotus shrine's
   * activation aura. Slightly expands resonance reach during an active Lotus Chain to
   * reward rhythmic consecutive shrine activations.
   */
  public checkBellProximity(bells: readonly ActiveBell[], lotusChain = 0): void {
    if (this.bloomSpacingTimer > 0) return;
    const chainReachBonus = Math.min(0.65, lotusChain * 0.18);
    for (const s of this.shrines) {
      if (s.state !== 'ready') continue;
      for (const b of bells) {
        if (b.kind === 'cursed') continue;
        // Bell must be actively juggled/rising or freshly repelled
        if (b.vy < 0.9 && b.glowFlash < 0.35) continue;
        const dy = Math.abs(b.y - s.y);
        if (dy > 1.5 + chainReachBonus) continue;
        // Shrines sit along the outer shaft walls while bells travel in radial lanes:
        // check matching side/horizontal reach into the shrine's aura
        const dx = Math.abs(b.x - s.x);
        if (dx < 4.75 + chainReachBonus * 1.2) {
          this.activateShrine(s);
          return;
        }
      }
    }
  }

  /**
   * Checks whether a magnetic release pulse resonates with a ready lotus shrine.
   */
  public checkPulseActivation(charge: number, bells: readonly ActiveBell[], lotusChain = 0): void {
    const minCharge = lotusChain > 0 ? 0.54 : 0.62;
    if (charge < minCharge || this.bloomSpacingTimer > 0) return;
    // Strong pulse reaches higher shrines proportionally to charge & active Lotus Chain
    const maxPulseReachY = 6.8 + charge * 7.6 + Math.min(2.4, lotusChain * 0.65);

    for (const s of this.shrines) {
      if (s.state !== 'ready') continue;
      if (s.y > maxPulseReachY) continue;

      // Either a sacred bell is near this shrine's altitude band during the pulse,
      // or a strong pulse directly awakens a lower/mid shrine
      let hasNearbyBell = false;
      for (const b of bells) {
        if (b.kind === 'cursed') continue;
        if (Math.abs(b.y - s.y) < 2.35 && Math.abs(b.x - s.x) < 5.7) {
          hasNearbyBell = true;
          break;
        }
      }

      if (hasNearbyBell || (charge >= 0.84 && s.y <= 9.6 + Math.min(2.8, lotusChain * 0.8))) {
        this.activateShrine(s);
        // Activate at most one shrine per pulse so players can chain shrine boosts across the run
        break;
      }
    }
  }

  /**
   * Automatically blooms a ready lotus shrine (used when summoning a Mantra Lotus Blessing).
   * Returns true if a ready shrine was bloomed, or false if all shrines are currently recharging.
   */
  public triggerReadyShrine(): boolean {
    const ready = this.shrines.find((s) => s.state === 'ready');
    if (!ready) return false;
    this.activateShrine(ready);
    return true;
  }

  /**
   * Deterministic helper to trigger a specific (or first ready) lotus shrine for testing.
   */
  public triggerShrine(index?: number): boolean {
    if (index !== undefined && index >= 0 && index < this.shrines.length) {
      const target = this.shrines[index];
      target.state = 'ready';
      this.activateShrine(target);
      return true;
    }
    const ready = this.shrines.find((s) => s.state === 'ready') ?? this.shrines[0];
    if (!ready) return false;
    ready.state = 'ready';
    this.activateShrine(ready);
    return true;
  }

  public update(dt: number, time: number, isPlaying: boolean, lotusChain = 0): void {
    if (this.bloomSpacingTimer > 0) {
      this.bloomSpacingTimer = Math.max(0, this.bloomSpacingTimer - dt);
    }

    const chainTier = Math.min(5, Math.max(0, lotusChain));
    const chainGlow = chainTier * 0.22;

    for (const s of this.shrines) {
      if (isPlaying) {
        if (s.state === 'blooming') {
          s.stateTimer -= dt;
          s.bloom = Math.min(1, s.bloom + dt * 3.4);
          if (s.stateTimer <= 0) {
            s.state = 'cooldown';
            s.stateTimer = s.cooldownDuration;
          }
        } else if (s.state === 'cooldown') {
          s.stateTimer -= dt;
          s.bloom = Math.max(0, s.bloom - dt * 1.15);
          if (s.stateTimer <= 0) {
            s.state = 'ready';
            s.stateTimer = 0;
          }
        } else {
          // Ready: gentle breathing bud slightly ajar (opens wider as Lotus Chain climbs)
          const targetReadyBloom = 0.15 + chainTier * 0.045 + Math.sin(time * (2.2 + chainTier * 0.35) + s.phase) * 0.055;
          s.bloom += (targetReadyBloom - s.bloom) * Math.min(1, dt * 4.5);
        }
      } else {
        // Title/gameover serene breathing
        const targetIdle = 0.24 + Math.sin(time * 1.6 + s.phase) * 0.08;
        s.bloom += (targetIdle - s.bloom) * Math.min(1, dt * 3.5);
      }

      const easeBloom = 1 - Math.pow(1 - Math.max(0, Math.min(1, s.bloom)), 3);

      // Animate articulated outer & inner lotus petals
      for (const p of s.petals) {
        const flutter = Math.sin(time * 2.4 + s.phase + p.index * 0.7) * (0.025 + easeBloom * 0.03);
        const angle = THREE.MathUtils.lerp(p.closedAngle, p.openAngle, easeBloom) + flutter;
        p.pivot.rotation.x = angle;
      }

      // Gently spin the lotus blossom & bob the luminous heart jewel
      s.flowerGroup.rotation.y = Math.sin(time * 0.45 + s.phase) * 0.18 + easeBloom * 0.55;
      s.coreJewel.position.y = 0.28 + easeBloom * 0.32 + Math.sin(time * 3.2 + s.phase) * 0.04;
      s.coreJewel.rotation.y = time * (1.2 + easeBloom * 2.4 + chainTier * 0.45) + s.phase;
      s.coreJewel.scale.setScalar(0.85 + easeBloom * 0.55 + chainTier * 0.06);

      // Material emissive glow reflects ready / blooming / recharging state + active Lotus Chain surge
      const isReady = s.state === 'ready';
      const isBlooming = s.state === 'blooming';
      const rechargeProgress =
        s.state === 'cooldown' ? 1 - Math.max(0, s.stateTimer / s.cooldownDuration) : 1;

      const readyPulse = 0.5 + 0.5 * Math.sin(time * (2.8 + chainTier * 0.55) + s.phase);

      if (isBlooming) {
        s.outerPetalMat.emissiveIntensity = 1.55 + chainGlow * 1.15 + Math.sin(time * 9 + s.phase) * 0.22;
        s.innerPetalMat.emissiveIntensity = 1.95 + chainGlow * 1.35 + Math.sin(time * 9 + s.phase) * 0.25;
        s.coreMat.emissiveIntensity = 2.5 + chainGlow * 1.4;
      } else if (isReady) {
        s.outerPetalMat.emissiveIntensity = 0.44 + chainGlow * 0.75 + readyPulse * (0.28 + chainGlow * 0.35);
        s.innerPetalMat.emissiveIntensity = 0.58 + chainGlow * 0.85 + readyPulse * (0.34 + chainGlow * 0.4);
        s.coreMat.emissiveIntensity = 0.98 + chainGlow * 0.9 + readyPulse * 0.48;
      } else {
        // Dormant recharging state gradually re-illuminates
        s.outerPetalMat.emissiveIntensity = 0.08 + rechargeProgress * 0.26;
        s.innerPetalMat.emissiveIntensity = 0.1 + rechargeProgress * 0.32;
        s.coreMat.emissiveIntensity = 0.18 + rechargeProgress * 0.52;
      }

      // Aura rings intensify & spin faster during active Lotus Chains
      s.auraRing.rotation.z = time * (isBlooming ? 2.6 + chainTier * 0.4 : 0.85 + chainTier * 0.25) + s.phase;
      s.outerAuraRing.rotation.z = -time * (isBlooming ? 2.0 + chainTier * 0.3 : 0.55 + chainTier * 0.2) + s.phase;

      if (isBlooming) {
        s.auraRing.scale.setScalar(1.18 + easeBloom * 0.44 + chainTier * 0.08 + Math.sin(time * 10) * 0.06);
        s.auraRing.material.opacity = Math.min(0.98, 0.88 + chainTier * 0.04);
        s.outerAuraRing.scale.setScalar(1.26 + easeBloom * 0.5 + chainTier * 0.1);
        s.outerAuraRing.material.opacity = Math.min(0.92, 0.66 + chainTier * 0.07);
      } else if (isReady) {
        s.auraRing.scale.setScalar(0.98 + chainTier * 0.07 + readyPulse * 0.14);
        s.auraRing.material.opacity = Math.min(0.92, 0.4 + chainTier * 0.1 + readyPulse * 0.28);
        s.outerAuraRing.scale.setScalar(1.02 + chainTier * 0.09 + readyPulse * 0.12);
        s.outerAuraRing.material.opacity = Math.min(0.78, 0.2 + chainTier * 0.1 + readyPulse * 0.2);
      } else {
        s.auraRing.scale.setScalar(0.74 + rechargeProgress * 0.22);
        s.auraRing.material.opacity = 0.08 + rechargeProgress * 0.22;
        s.outerAuraRing.scale.setScalar(0.78 + rechargeProgress * 0.2);
        s.outerAuraRing.material.opacity = 0.04 + rechargeProgress * 0.12;
      }
    }
  }

  public getSnapshots(): LotusShrineSnapshot[] {
    return this.shrines.map((s) => ({
      id: s.id,
      x: Math.round(s.x * 100) / 100,
      y: Math.round(s.y * 100) / 100,
      z: Math.round(s.z * 100) / 100,
      state: s.state,
      bloom: Math.round(s.bloom * 100) / 100,
      cooldownRemaining: s.state === 'cooldown' ? Math.round(s.stateTimer * 10) / 10 : 0,
    }));
  }
}
