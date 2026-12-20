import * as THREE from 'three';
import type { PowerUpKind, SpiritSnapshot } from './types';

interface ActiveSpirit {
  id: number;
  kind: PowerUpKind;
  colorHex: number;
  group: THREE.Group;
  coreMesh: THREE.Mesh;
  outerGlow: THREE.Mesh;
  ringA: THREE.Mesh;
  ringB: THREE.Mesh;
  light: THREE.PointLight;
  trailMeshes: THREE.Mesh[];
  trailHistory: THREE.Vector3[];
  x: number;
  y: number;
  z: number;
  baseY: number;
  vx: number;
  vyDrift: number;
  bobPhase: number;
  bobAmp: number;
  age: number;
  activated: boolean;
}

export interface SpiritCallbacks {
  onActivated: (kind: PowerUpKind, pos: THREE.Vector3, colorHex: number) => void;
}

const SPIRIT_CONFIGS: Record<
  PowerUpKind,
  { colorHex: number; secondaryHex: number; label: string }
> = {
  shield: { colorHex: 0x52ffb8, secondaryHex: 0xb4ffdf, label: 'Cursed Ward' },
  slowmo: { colorHex: 0xffe478, secondaryHex: 0xfff6c2, label: 'Feather Fall' },
  widefield: { colorHex: 0x7cf4ff, secondaryHex: 0xc2b8ff, label: 'Wide Magnetic Field' },
};

export function getPowerUpMeta(kind: PowerUpKind): {
  colorHex: number;
  secondaryHex: number;
  label: string;
  duration: number;
} {
  const cfg = SPIRIT_CONFIGS[kind];
  const duration = kind === 'shield' ? 12.0 : kind === 'slowmo' ? 9.5 : 10.5;
  return { ...cfg, duration };
}

/**
 * Manages gentle, luminous floating 3D temple spirits that drift across the vertical shaft
 * and grant temporary magnetic power-ups when guided by a magnetic pulse or attraction.
 */
export class SpiritManager {
  private readonly group = new THREE.Group();
  private spirits: ActiveSpirit[] = [];
  private nextId = 1;
  private spawnTimer = 9.5;
  private readonly callbacks: SpiritCallbacks;

  private readonly coreGeo = new THREE.IcosahedronGeometry(0.32, 2);
  private readonly outerGeo = new THREE.SphereGeometry(0.58, 20, 16);
  private readonly ringGeo = new THREE.TorusGeometry(0.68, 0.028, 10, 36);
  private readonly trailGeo = new THREE.SphereGeometry(0.18, 10, 8);

  constructor(scene: THREE.Scene, callbacks: SpiritCallbacks) {
    this.callbacks = callbacks;
    this.group.name = 'TempleSpirits';
    scene.add(this.group);
  }

  public clear(): void {
    for (const s of this.spirits) {
      this.group.remove(s.group);
    }
    this.spirits = [];
    this.spawnTimer = 9.5;
  }

  public spawnSpirit(forcedKind?: PowerUpKind): void {
    const kinds: PowerUpKind[] = ['shield', 'slowmo', 'widefield'];
    const kind = forcedKind ?? kinds[Math.floor(Math.random() * kinds.length)];
    const cfg = SPIRIT_CONFIGS[kind];

    const fromLeft = Math.random() > 0.5;
    const startX = fromLeft ? -7.4 : 7.4;
    const baseY = 5.4 + Math.random() * 4.8;
    const z = -1.6 + Math.random() * 2.8;
    const vx = (fromLeft ? 1 : -1) * (1.75 + Math.random() * 0.65);
    const vyDrift = (Math.random() - 0.5) * 0.42;

    const root = new THREE.Group();

    const coreMesh = new THREE.Mesh(
      this.coreGeo,
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.96,
      }),
    );
    root.add(coreMesh);

    const outerGlow = new THREE.Mesh(
      this.outerGeo,
      new THREE.MeshBasicMaterial({
        color: cfg.colorHex,
        transparent: true,
        opacity: 0.44,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    root.add(outerGlow);

    const ringA = new THREE.Mesh(
      this.ringGeo,
      new THREE.MeshBasicMaterial({
        color: cfg.colorHex,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    root.add(ringA);

    const ringB = new THREE.Mesh(
      this.ringGeo,
      new THREE.MeshBasicMaterial({
        color: cfg.secondaryHex,
        transparent: true,
        opacity: 0.5,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    ringB.scale.setScalar(1.22);
    ringB.rotation.x = Math.PI / 3;
    root.add(ringB);

    const light = new THREE.PointLight(cfg.colorHex, 6.5, 9, 1.8);
    root.add(light);

    // Flowing ribbon of trailing wisp orbs
    const trailCount = 7;
    const trailMeshes: THREE.Mesh[] = [];
    const trailHistory: THREE.Vector3[] = [];
    for (let i = 0; i < trailCount; i++) {
      const frac = 1 - i / trailCount;
      const orb = new THREE.Mesh(
        this.trailGeo,
        new THREE.MeshBasicMaterial({
          color: i % 2 === 0 ? cfg.colorHex : cfg.secondaryHex,
          transparent: true,
          opacity: 0.52 * frac,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      orb.scale.setScalar(0.95 * frac);
      this.group.add(orb);
      trailMeshes.push(orb);
      trailHistory.push(new THREE.Vector3(startX, baseY, z));
    }

    root.position.set(startX, baseY, z);
    this.group.add(root);

    this.spirits.push({
      id: this.nextId++,
      kind,
      colorHex: cfg.colorHex,
      group: root,
      coreMesh,
      outerGlow,
      ringA,
      ringB,
      light,
      trailMeshes,
      trailHistory,
      x: startX,
      y: baseY,
      z,
      baseY,
      vx,
      vyDrift,
      bobPhase: Math.random() * Math.PI * 2,
      bobAmp: 0.65 + Math.random() * 0.45,
      age: 0,
      activated: false,
    });
  }

  private removeSpiritAt(index: number): void {
    const s = this.spirits[index];
    this.group.remove(s.group);
    for (const orb of s.trailMeshes) {
      this.group.remove(orb);
    }
    this.spirits.splice(index, 1);
  }

  /**
   * Called when the player releases a magnetic pulse — activates any spirit drifting inside the shaft!
   */
  public checkPulseActivation(charge: number): boolean {
    if (charge < 0.2) return false;
    for (let i = this.spirits.length - 1; i >= 0; i--) {
      const s = this.spirits[i];
      if (!s.activated && Math.abs(s.x) <= 5.4 && s.y >= 2.0 && s.y <= 13.5) {
        s.activated = true;
        const pos = new THREE.Vector3(s.x, s.y, s.z);
        const kind = s.kind;
        const colorHex = s.colorHex;
        this.removeSpiritAt(i);
        this.callbacks.onActivated(kind, pos, colorHex);
        return true;
      }
    }
    return false;
  }

  public update(
    dt: number,
    time: number,
    spawnInterval: number,
    isHolding: boolean,
    charge: number,
  ): void {
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0 && this.spirits.length < 1) {
      this.spawnSpirit();
      this.spawnTimer = spawnInterval * (0.85 + Math.random() * 0.3);
    }

    for (let i = this.spirits.length - 1; i >= 0; i--) {
      const s = this.spirits[i];
      s.age += dt;
      s.x += s.vx * dt;
      s.baseY = THREE.MathUtils.clamp(s.baseY + s.vyDrift * dt, 4.0, 11.4);
      s.y = s.baseY + Math.sin(time * 2.4 + s.bobPhase) * s.bobAmp;

      // Gently drawn slightly inward when player holds magnetic energy near center
      if (isHolding && Math.abs(s.x) < 4.5) {
        s.y -= dt * (0.6 + charge * 0.9);
        // Holding strong attraction while spirit is centered also guides & activates it
        if (Math.abs(s.x) < 2.4 && charge >= 0.55) {
          s.activated = true;
          const pos = new THREE.Vector3(s.x, s.y, s.z);
          const kind = s.kind;
          const colorHex = s.colorHex;
          this.removeSpiritAt(i);
          this.callbacks.onActivated(kind, pos, colorHex);
          continue;
        }
      }

      // Despawn gracefully after crossing the shaft
      if (Math.abs(s.x) > 8.6 || s.age > 14) {
        this.removeSpiritAt(i);
        continue;
      }

      s.group.position.set(s.x, s.y, s.z);
      const pulse = 1 + Math.sin(time * 5.2 + s.bobPhase) * 0.14;
      s.coreMesh.scale.setScalar(pulse);
      s.outerGlow.scale.setScalar(1 + Math.sin(time * 3.4 + s.bobPhase) * 0.18);
      s.ringA.rotation.x = time * 1.8 + s.bobPhase;
      s.ringA.rotation.y = time * 1.3;
      s.ringB.rotation.z = -time * 1.6;
      s.ringB.rotation.y = -time * 1.1;

      // Update trailing ribbon positions with smooth follow lag
      s.trailHistory[0].set(s.x, s.y, s.z);
      for (let t = 1; t < s.trailHistory.length; t++) {
        s.trailHistory[t].lerp(s.trailHistory[t - 1], Math.min(1, dt * 13));
      }
      for (let t = 0; t < s.trailMeshes.length; t++) {
        const p = s.trailHistory[t];
        const waveY = Math.sin(time * 6.0 - t * 0.8 + s.bobPhase) * 0.08 * (t + 1);
        s.trailMeshes[t].position.set(p.x - Math.sign(s.vx) * t * 0.14, p.y + waveY, p.z);
      }
    }
  }

  public getSnapshots(): SpiritSnapshot[] {
    return this.spirits.map((s) => ({
      id: s.id,
      kind: s.kind,
      x: Math.round(s.x * 100) / 100,
      y: Math.round(s.y * 100) / 100,
    }));
  }
}
