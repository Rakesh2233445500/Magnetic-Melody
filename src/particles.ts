import * as THREE from 'three';
import type { BellKind } from './types';

interface ShockwaveRing {
  mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  age: number;
  maxAge: number;
  startScale: number;
  endScale: number;
  riseSpeed: number;
  spinSpeed: number;
  baseOpacity: number;
}

interface BurstParticle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  gravity: number;
  drag: number;
  age: number;
  maxAge: number;
  r: number;
  g: number;
  b: number;
}

interface HarmonicArc {
  line: THREE.Line<THREE.BufferGeometry, THREE.LineBasicMaterial>;
  age: number;
  maxAge: number;
  baseOpacity: number;
  start: THREE.Vector3;
  mid: THREE.Vector3;
  end: THREE.Vector3;
  wavePhase: number;
  waveAmp: number;
}

interface AscendingPetal {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rotX: number;
  rotY: number;
  rotZ: number;
  spinX: number;
  spinY: number;
  spinZ: number;
  swirlSpeed: number;
  baseScale: number;
  age: number;
  maxAge: number;
  color: THREE.Color;
}

/**
 * Manages 3D acoustic shockwave rings, archetype-specific chime sparks (gold, heavy bronze,
 * iridescent crystal, sapphire inverted), harmonic resonance light arcs, spirit guide motes,
 * ascending 3D spirit/lotus petals, continuous magnetic charge spirals, and pulse waves.
 */
export class TempleParticles {
  private readonly group = new THREE.Group();
  private readonly rings: ShockwaveRing[] = [];
  private readonly ringGeo: THREE.PlaneGeometry;
  private readonly ringWaveTex: THREE.CanvasTexture;
  private readonly ringPool: Array<THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>> = [];

  // Pooled luminous harmonic arcs connecting simultaneously resonating high-altitude bells
  private readonly harmonicArcs: HarmonicArc[] = [];
  private readonly arcPool: Array<THREE.Line<THREE.BufferGeometry, THREE.LineBasicMaterial>> = [];
  private readonly arcSegments = 24;

  // Pooled 3D cupped ascending spirit & lotus petals for Ancestral Rescues & Mantra Blessings
  private readonly maxPetals = 84;
  private readonly ascendingPetals: AscendingPetal[] = [];
  private readonly petalMesh: THREE.InstancedMesh;
  private readonly petalDummy = new THREE.Object3D();

  // Pooled burst particles rendered via a single dynamic THREE.Points
  private readonly maxParticles = 960;
  private readonly particles: BurstParticle[] = [];
  private readonly posArray: Float32Array;
  private readonly colArray: Float32Array;
  private readonly pointsGeo: THREE.BufferGeometry;
  private readonly pointsMesh: THREE.Points;
  private chargeSparkAccum = 0;
  private streakTrailAccum = 0;

  constructor(scene: THREE.Scene) {
    this.group.name = 'TempleParticles';
    scene.add(this.group);

    this.ringGeo = new THREE.PlaneGeometry(2.1, 2.1);
    this.ringGeo.rotateX(-Math.PI / 2);
    this.ringWaveTex = this.createWaveRingTexture();

    this.posArray = new Float32Array(this.maxParticles * 3);
    this.colArray = new Float32Array(this.maxParticles * 3);
    this.pointsGeo = new THREE.BufferGeometry();
    this.pointsGeo.setAttribute('position', new THREE.BufferAttribute(this.posArray, 3));
    this.pointsGeo.setAttribute('color', new THREE.BufferAttribute(this.colArray, 3));
    this.pointsGeo.setDrawRange(0, 0);

    const spriteTex = this.createGlowTexture();
    const pointsMat = new THREE.PointsMaterial({
      size: 0.34,
      map: spriteTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    });
    this.pointsMesh = new THREE.Points(this.pointsGeo, pointsMat);
    this.pointsMesh.frustumCulled = false;
    this.group.add(this.pointsMesh);

    // Sculpted cupped 3D lotus/spirit petal geometry for ascending bursts
    const pShape = new THREE.Shape();
    pShape.moveTo(0, -0.18);
    pShape.bezierCurveTo(0.11, -0.09, 0.14, 0.06, 0, 0.22);
    pShape.bezierCurveTo(-0.14, 0.06, -0.11, -0.09, 0, -0.18);
    const petalGeo = new THREE.ShapeGeometry(pShape, 6);
    const pPos = petalGeo.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < pPos.count; i++) {
      const px = pPos.getX(i);
      const py = pPos.getY(i);
      pPos.setZ(i, px * px * 2.4 + py * py * 0.85);
    }
    petalGeo.computeVertexNormals();

    const petalMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.petalMesh = new THREE.InstancedMesh(petalGeo, petalMat, this.maxPetals);
    this.petalMesh.frustumCulled = false;
    this.petalMesh.count = 0;
    const initColor = new THREE.Color(0xffe8a0);
    for (let i = 0; i < this.maxPetals; i++) {
      this.petalMesh.setColorAt(i, initColor);
    }
    if (this.petalMesh.instanceColor) this.petalMesh.instanceColor.needsUpdate = true;
    this.group.add(this.petalMesh);
  }

  private createWaveRingTexture(): THREE.CanvasTexture {
    const size = 512;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const c = size / 2;
      const grad = ctx.createRadialGradient(c, c, c * 0.42, c, c, c);
      grad.addColorStop(0.0, 'rgba(255,255,255,0)');
      grad.addColorStop(0.55, 'rgba(255,255,255,0.05)');
      grad.addColorStop(0.78, 'rgba(255,255,255,0.45)');
      grad.addColorStop(0.84, 'rgba(255,255,255,1.0)');
      grad.addColorStop(0.88, 'rgba(255,255,255,0.48)');
      grad.addColorStop(0.95, 'rgba(255,255,255,0.08)');
      grad.addColorStop(1.0, 'rgba(255,255,255,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);

      // Secondary crisp harmonic ripple inside the main wave front
      const inner = ctx.createRadialGradient(c, c, c * 0.56, c, c, c * 0.72);
      inner.addColorStop(0.0, 'rgba(255,255,255,0)');
      inner.addColorStop(0.48, 'rgba(255,255,255,0.46)');
      inner.addColorStop(0.62, 'rgba(255,255,255,0.16)');
      inner.addColorStop(1.0, 'rgba(255,255,255,0)');
      ctx.fillStyle = inner;
      ctx.fillRect(0, 0, size, size);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    return tex;
  }

  private createGlowTexture(): THREE.CanvasTexture {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
      grad.addColorStop(0.0, 'rgba(255,255,255,1)');
      grad.addColorStop(0.22, 'rgba(255,250,232,0.92)');
      grad.addColorStop(0.54, 'rgba(255,214,128,0.28)');
      grad.addColorStop(1.0, 'rgba(255,180,60,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private acquireRing(colorHex: number): THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial> {
    const reused = this.ringPool.pop();
    if (reused) {
      reused.visible = true;
      reused.material.color.setHex(colorHex);
      return reused;
    }
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      map: this.ringWaveTex,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.ringGeo, mat);
    this.group.add(mesh);
    return mesh;
  }

  /**
   * Emits expanding 3D acoustic shockwaves + shimmering motes styled to the bell archetype,
   * escalating in grandeur as the streak multiplier climbs from 1x to 5x.
   */
  public emitBellChimeWave(
    pos: THREE.Vector3,
    kind: BellKind,
    intensity = 0.8,
    multiplier = 1,
  ): void {
    const multBoost = Math.max(0, Math.min(4, multiplier - 1));
    let primaryHex = 0xffcb5c;
    let secondaryHex = 0xffe9a3;
    let ringCount = 2 + (multBoost >= 2 ? 1 : 0);
    let maxRadiusBoost = multBoost * 0.42;
    let ringDuration = 0.9 + intensity * 0.35 + multBoost * 0.08;

    if (kind === 'bronze') {
      primaryHex = 0xe88a3c;
      secondaryHex = 0xffc278;
      ringCount = 3 + (multBoost >= 3 ? 1 : 0);
      maxRadiusBoost += 1.6;
      ringDuration = 1.35 + intensity * 0.4;
    } else if (kind === 'crystal') {
      primaryHex = 0x8ef5ff;
      secondaryHex = 0xe6b8ff;
      ringCount = 3 + (multBoost >= 3 ? 1 : 0);
      maxRadiusBoost += 0.65;
      ringDuration = 0.95 + intensity * 0.3;
    } else if (kind === 'inverted') {
      primaryHex = 0x7cb8ff;
      secondaryHex = 0xb496ff;
      ringCount = 2 + (multBoost >= 2 ? 1 : 0);
    } else if (kind === 'cursed') {
      primaryHex = 0xc2255c;
      secondaryHex = 0x862e9c;
      ringCount = 2;
    }

    for (let i = 0; i < ringCount; i++) {
      const mesh = this.acquireRing(i % 2 === 0 ? primaryHex : secondaryHex);
      mesh.position.set(pos.x, pos.y - 0.12, pos.z);
      mesh.rotation.set(
        (Math.random() - 0.5) * (kind === 'crystal' ? 0.34 : 0.14),
        Math.random() * Math.PI * 2,
        (Math.random() - 0.5) * (kind === 'crystal' ? 0.34 : 0.14),
      );
      const startScale = 0.52 + i * 0.18;
      mesh.scale.setScalar(startScale);
      this.rings.push({
        mesh,
        age: -i * 0.06,
        maxAge: ringDuration + i * 0.08,
        startScale,
        endScale: 3.1 + maxRadiusBoost + intensity * 2.0 + i * 0.65,
        riseSpeed: kind === 'crystal' ? 1.15 + i * 0.25 : 0.42 + i * 0.2,
        spinSpeed: (i % 2 === 0 ? 1 : -1) * (kind === 'crystal' ? 1.6 : 0.45),
        baseOpacity: (0.82 - i * 0.14) * Math.min(1, 0.58 + intensity * 0.45),
      });
    }

    // Shimmering radial motes (richer at higher streak multipliers)
    const count = Math.round(
      (kind === 'crystal' ? 22 : kind === 'bronze' ? 20 : 15) + intensity * 14 + multBoost * 5,
    );
    const col1 = new THREE.Color(primaryHex);
    const col2 = new THREE.Color(secondaryHex);
    const col3 = new THREE.Color(0xffffff);

    for (let i = 0; i < count; i++) {
      if (this.particles.length >= this.maxParticles) break;
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.35;
      const speed = (kind === 'bronze' ? 2.1 : 1.7) + Math.random() * (2.4 + intensity * 1.9 + multBoost * 0.35);
      const c =
        (kind === 'crystal' || multBoost >= 3) && i % 3 === 0 ? col3 : i % 2 === 0 ? col1 : col2;
      this.particles.push({
        x: pos.x + Math.cos(ang) * 0.48,
        y: pos.y + (Math.random() - 0.5) * 0.28,
        z: pos.z + Math.sin(ang) * 0.48,
        vx: Math.cos(ang) * speed,
        vy: (kind === 'crystal' ? 1.5 : 0.65) + Math.random() * 2.3,
        vz: Math.sin(ang) * speed,
        gravity: kind === 'crystal' ? 0.35 : kind === 'bronze' ? 1.8 : 1.1,
        drag: kind === 'crystal' ? 1.2 : 1.6,
        age: 0,
        maxAge: (kind === 'bronze' ? 1.05 : 0.8) + Math.random() * 0.55,
        r: c.r,
        g: c.g,
        b: c.b,
      });
    }
  }

  /**
   * Emits rising dark crimson & violet cursed embers around an active Cursed Iron Bell.
   */
  public emitCursedEmbers(pos: THREE.Vector3, dt: number): void {
    if (Math.random() > Math.min(1, dt * 16)) return;
    if (this.particles.length >= this.maxParticles) return;
    const col = Math.random() > 0.45 ? new THREE.Color(0xd9265c) : new THREE.Color(0x9b4dff);
    const ang = Math.random() * Math.PI * 2;
    const rad = 0.32 + Math.random() * 0.55;
    this.particles.push({
      x: pos.x + Math.cos(ang) * rad,
      y: pos.y + 0.1 + Math.random() * 0.7,
      z: pos.z + Math.sin(ang) * rad,
      vx: Math.cos(ang) * 0.45,
      vy: 1.2 + Math.random() * 1.6,
      vz: Math.sin(ang) * 0.45,
      gravity: -0.35,
      drag: 1.4,
      age: 0,
      maxAge: 0.55 + Math.random() * 0.4,
      r: col.r,
      g: col.g,
      b: col.b,
    });
  }

  /**
   * Emits a dissonant crimson-violet shockwave burst when a Cursed Iron Bell disrupts the rhythm.
   */
  public emitCursedDisrupt(pos: THREE.Vector3): void {
    const colors = [0xe0285e, 0x8b35e8, 0xff5a7a];
    for (let i = 0; i < 3; i++) {
      const mesh = this.acquireRing(colors[i]);
      mesh.position.set(pos.x, pos.y + 0.3, pos.z);
      mesh.rotation.set((Math.random() - 0.5) * 0.45, Math.random() * Math.PI, (Math.random() - 0.5) * 0.45);
      mesh.scale.setScalar(0.55 + i * 0.2);
      this.rings.push({
        mesh,
        age: -i * 0.04,
        maxAge: 0.85 + i * 0.1,
        startScale: 0.55 + i * 0.2,
        endScale: 4.8 + i * 1.1,
        riseSpeed: -0.6 + i * 0.4,
        spinSpeed: (i % 2 === 0 ? 1 : -1) * 2.2,
        baseOpacity: 0.9 - i * 0.18,
      });
    }
    const c1 = new THREE.Color(0xe62e62);
    const c2 = new THREE.Color(0x9b4dff);
    for (let i = 0; i < 36; i++) {
      if (this.particles.length >= this.maxParticles) break;
      const ang = (Math.PI * 2 * i) / 36 + Math.random() * 0.2;
      const spd = 2.4 + Math.random() * 3.8;
      const c = i % 2 === 0 ? c1 : c2;
      this.particles.push({
        x: pos.x,
        y: pos.y + 0.4,
        z: pos.z,
        vx: Math.cos(ang) * spd,
        vy: (Math.random() - 0.35) * 3.8,
        vz: Math.sin(ang) * spd,
        gravity: 1.8,
        drag: 1.5,
        age: 0,
        maxAge: 0.7 + Math.random() * 0.45,
        r: c.r,
        g: c.g,
        b: c.b,
      });
    }
  }

  /**
   * Subtle harmless crimson-violet wisp dissolve when an avoided Cursed Iron Bell touches the floor.
   */
  public emitCursedDissolve(pos: THREE.Vector3): void {
    const mesh = this.acquireRing(0x7c2ea8);
    mesh.position.set(pos.x, 0.1, pos.z);
    mesh.rotation.set(0, Math.random() * Math.PI, 0);
    mesh.scale.setScalar(0.5);
    this.rings.push({
      mesh,
      age: 0,
      maxAge: 0.65,
      startScale: 0.5,
      endScale: 2.6,
      riseSpeed: 0.35,
      spinSpeed: -1.4,
      baseOpacity: 0.52,
    });
    const c1 = new THREE.Color(0x8b35e8);
    const c2 = new THREE.Color(0xb8245a);
    for (let i = 0; i < 16; i++) {
      if (this.particles.length >= this.maxParticles) break;
      const ang = (Math.PI * 2 * i) / 16 + Math.random() * 0.25;
      const spd = 0.8 + Math.random() * 1.4;
      const c = i % 2 === 0 ? c1 : c2;
      this.particles.push({
        x: pos.x + Math.cos(ang) * 0.3,
        y: 0.14,
        z: pos.z + Math.sin(ang) * 0.3,
        vx: Math.cos(ang) * spd,
        vy: 0.9 + Math.random() * 1.6,
        vz: Math.sin(ang) * spd,
        gravity: -0.25,
        drag: 1.7,
        age: 0,
        maxAge: 0.55 + Math.random() * 0.35,
        r: c.r,
        g: c.g,
        b: c.b,
      });
    }
  }

  /**
   * Continuously emits intensifying golden & prismatic ascending particle trails around the monk
   * whenever the player's streak multiplier is x2 or higher.
   */
  public emitStreakAuraTrails(multiplier: number, dt: number): void {
    if (multiplier < 2) return;
    const tier = Math.min(5, multiplier);
    const rate = (tier - 1) * 14;
    this.streakTrailAccum += rate * dt;
    const count = Math.floor(this.streakTrailAccum);
    if (count <= 0) return;
    this.streakTrailAccum -= count;

    const palette: Record<number, [number, number]> = {
      2: [0xffd264, 0xffe9a8],
      3: [0x88f4ff, 0xffdc78],
      4: [0xcfa4ff, 0xffe89c],
      5: [0xfff6cc, 0x9cf6ff],
    };
    const [hexA, hexB] = palette[tier] ?? palette[2];
    const colA = new THREE.Color(hexA);
    const colB = new THREE.Color(hexB);

    for (let i = 0; i < count; i++) {
      if (this.particles.length >= this.maxParticles) break;
      const ang = Math.random() * Math.PI * 2;
      const rad = 1.35 + Math.random() * (0.95 + (tier - 2) * 0.35);
      const swirl = 1.4 + (tier - 1) * 0.55;
      const c = i % 2 === 0 ? colA : colB;
      this.particles.push({
        x: Math.cos(ang) * rad,
        y: 0.9 + Math.random() * 1.4,
        z: Math.sin(ang) * rad,
        vx: -Math.sin(ang) * swirl,
        vy: 2.0 + (tier - 1) * 0.75 + Math.random() * 1.2,
        vz: Math.cos(ang) * swirl,
        gravity: -0.35,
        drag: 0.9,
        age: 0,
        maxAge: 0.65 + Math.random() * 0.45,
        r: c.r,
        g: c.g,
        b: c.b,
      });
    }
  }

  /**
   * Emits subtle golden/prismatic shimmer motes trailing behind moving sacred bells at high streaks (x3+).
   */
  public emitBellStreakTrail(pos: THREE.Vector3, kind: BellKind, multiplier: number, dt: number): void {
    if (multiplier < 3 || kind === 'cursed') return;
    const chance = Math.min(1, dt * (multiplier >= 5 ? 14 : multiplier === 4 ? 9 : 5));
    if (Math.random() > chance || this.particles.length >= this.maxParticles) return;

    const hex =
      kind === 'crystal'
        ? 0x9cf8ff
        : kind === 'inverted'
          ? 0x8cc2ff
          : kind === 'bronze'
            ? 0xffb366
            : 0xffe07d;
    const col = new THREE.Color(hex);
    this.particles.push({
      x: pos.x + (Math.random() - 0.5) * 0.45,
      y: pos.y + 0.35 + (Math.random() - 0.5) * 0.3,
      z: pos.z + (Math.random() - 0.5) * 0.45,
      vx: (Math.random() - 0.5) * 0.55,
      vy: 0.3 + Math.random() * 0.6,
      vz: (Math.random() - 0.5) * 0.55,
      gravity: 0.2,
      drag: 1.4,
      age: 0,
      maxAge: 0.45 + Math.random() * 0.3,
      r: col.r,
      g: col.g,
      b: col.b,
    });
  }

  /**
   * Emits a luminous spirit blessing burst when a Wandering Temple Spirit is guided or purifies a curse.
   */
  public emitSpiritBurst(pos: THREE.Vector3, colorHex: number): void {
    for (let i = 0; i < 3; i++) {
      const mesh = this.acquireRing(i === 2 ? 0xffffff : colorHex);
      mesh.position.set(pos.x, pos.y, pos.z);
      mesh.rotation.set(i * 0.4, i * 0.7, 0);
      mesh.scale.setScalar(0.45 + i * 0.16);
      this.rings.push({
        mesh,
        age: -i * 0.05,
        maxAge: 0.95 + i * 0.12,
        startScale: 0.45 + i * 0.16,
        endScale: 4.5 + i * 0.9,
        riseSpeed: 1.1 + i * 0.35,
        spinSpeed: (i % 2 === 0 ? 1 : -1) * 1.9,
        baseOpacity: 0.88 - i * 0.16,
      });
    }
    const c1 = new THREE.Color(colorHex);
    const c2 = new THREE.Color(0xffffff);
    for (let i = 0; i < 38; i++) {
      if (this.particles.length >= this.maxParticles) break;
      const ang = (Math.PI * 2 * i) / 38;
      const spd = 1.8 + Math.random() * 3.4;
      const c = i % 3 === 0 ? c2 : c1;
      this.particles.push({
        x: pos.x,
        y: pos.y,
        z: pos.z,
        vx: Math.cos(ang) * spd,
        vy: 1.2 + Math.random() * 3.6,
        vz: Math.sin(ang) * spd,
        gravity: -0.4,
        drag: 1.35,
        age: 0,
        maxAge: 0.85 + Math.random() * 0.55,
        r: c.r,
        g: c.g,
        b: c.b,
      });
    }
  }

  /**
   * Emits a radiant golden-and-jade particle & ring burst when a wall Lotus Shrine blooms open,
   * scaling in splendor as consecutive shrines chain together.
   */
  public emitLotusBloom(pos: THREE.Vector3, chain = 1): void {
    const chainTier = Math.max(1, Math.min(5, chain));
    const ringColors = [0x68ffc6, 0xffe484, 0xd4fff0, 0xfff4b0, 0x8effea];
    const ringCount = Math.min(5, 2 + chainTier);
    for (let i = 0; i < ringCount; i++) {
      const mesh = this.acquireRing(ringColors[i % ringColors.length]);
      mesh.position.set(pos.x, pos.y + 0.1, pos.z);
      mesh.rotation.set(
        (Math.random() - 0.5) * 0.35,
        Math.random() * Math.PI * 2,
        (Math.random() - 0.5) * 0.35,
      );
      const startScale = 0.5 + i * 0.2;
      mesh.scale.setScalar(startScale);
      this.rings.push({
        mesh,
        age: -i * 0.05,
        maxAge: 1.1 + i * 0.14 + (chainTier - 1) * 0.08,
        startScale,
        endScale: 4.8 + i * 1.05 + (chainTier - 1) * 0.65,
        riseSpeed: 1.35 + i * 0.35 + (chainTier - 1) * 0.25,
        spinSpeed: (i % 2 === 0 ? 1 : -1) * (1.65 + (chainTier - 1) * 0.25),
        baseOpacity: Math.min(0.96, 0.9 - i * 0.13 + (chainTier - 1) * 0.03),
      });
    }

    const cJade = new THREE.Color(0x64ffc2);
    const cGold = new THREE.Color(0xffe17d);
    const cWhite = new THREE.Color(0xf4fff9);
    const count = 42 + (chainTier - 1) * 12;
    for (let i = 0; i < count; i++) {
      if (this.particles.length >= this.maxParticles) break;
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.25;
      const spd = 1.6 + Math.random() * (3.4 + (chainTier - 1) * 0.55);
      const c = i % 4 === 0 ? cWhite : i % 2 === 0 ? cJade : cGold;
      this.particles.push({
        x: pos.x + Math.cos(ang) * 0.45,
        y: pos.y + Math.random() * 0.35,
        z: pos.z + Math.sin(ang) * 0.45,
        vx: Math.cos(ang) * spd - pos.x * 0.22,
        vy: 1.6 + Math.random() * (3.6 + (chainTier - 1) * 0.6),
        vz: Math.sin(ang) * spd - pos.z * 0.22,
        gravity: -0.35,
        drag: 1.25,
        age: 0,
        maxAge: 0.95 + Math.random() * 0.65,
        r: c.r,
        g: c.g,
        b: c.b,
      });
    }
  }

  private acquireArc(colorHex: number): THREE.Line<THREE.BufferGeometry, THREE.LineBasicMaterial> {
    const reused = this.arcPool.pop();
    if (reused) {
      reused.visible = true;
      reused.material.color.setHex(colorHex);
      return reused;
    }
    const geo = new THREE.BufferGeometry();
    const arr = new Float32Array((this.arcSegments + 1) * 3);
    geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    const mat = new THREE.LineBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const line = new THREE.Line(geo, mat);
    line.frustumCulled = false;
    this.group.add(line);
    return line;
  }

  /**
   * Emits expanding interlocking golden/prismatic resonance rings, shimmering connecting light arcs
   * between simultaneously ringing high-altitude bells, and luminous prismatic motes.
   */
  public emitHarmonicResonance(positions: readonly THREE.Vector3[], bellCount: number): void {
    if (positions.length === 0) return;

    const centroid = new THREE.Vector3();
    for (const p of positions) centroid.add(p);
    centroid.divideScalar(positions.length);

    // Interlocking golden & prismatic resonance rings at the harmonic centroid
    const ringPalette = [0xffe484, 0x9cf8ff, 0xddb8ff, 0xfff8d8];
    const centerRingCount = Math.min(4, 2 + Math.max(0, bellCount - 2));
    for (let i = 0; i < centerRingCount; i++) {
      const mesh = this.acquireRing(ringPalette[i % ringPalette.length]);
      mesh.position.copy(centroid);
      mesh.rotation.set(
        (i % 2 === 0 ? 1 : -1) * (0.28 + i * 0.16),
        i * 0.9,
        (i % 2 === 0 ? -1 : 1) * (0.22 + i * 0.12),
      );
      const startScale = 0.72 + i * 0.24;
      mesh.scale.setScalar(startScale);
      this.rings.push({
        mesh,
        age: -i * 0.055,
        maxAge: 1.45 + i * 0.14,
        startScale,
        endScale: 5.8 + i * 1.15 + Math.max(0, bellCount - 2) * 0.7,
        riseSpeed: 0.72 + i * 0.22,
        spinSpeed: (i % 2 === 0 ? 1 : -1) * (1.25 + i * 0.25),
        baseOpacity: 0.84 - i * 0.12,
      });
    }

    // Secondary interlocking halo ring around each participating bell
    for (let b = 0; b < positions.length; b++) {
      const bp = positions[b];
      const mesh = this.acquireRing(b % 2 === 0 ? 0xffe896 : 0x9ef8ff);
      mesh.position.copy(bp);
      mesh.rotation.set(0.18 * (b % 2 === 0 ? 1 : -1), b * 1.1, 0.16);
      mesh.scale.setScalar(0.55);
      this.rings.push({
        mesh,
        age: -0.04,
        maxAge: 1.25,
        startScale: 0.55,
        endScale: 3.85,
        riseSpeed: 0.55,
        spinSpeed: (b % 2 === 0 ? 1 : -1) * 1.5,
        baseOpacity: 0.78,
      });
    }

    // Subtle connecting harmonic light arcs between pairs of resonating bells (dual gold + prism strands)
    const maxPairs = Math.min(6, (positions.length * (positions.length - 1)) / 2);
    let pairCount = 0;
    for (let i = 0; i < positions.length && pairCount < maxPairs; i++) {
      for (let j = i + 1; j < positions.length && pairCount < maxPairs; j++) {
        const a = positions[i];
        const b = positions[j];
        const dist = a.distanceTo(b);
        const archLift = Math.min(2.4, 0.65 + dist * 0.24);
        const mid = new THREE.Vector3(
          (a.x + b.x) * 0.5,
          (a.y + b.y) * 0.5 + archLift,
          (a.z + b.z) * 0.5,
        );

        const strandColors = [0xffe896, 0x9cf8ff];
        for (let s = 0; s < 2; s++) {
          const line = this.acquireArc(strandColors[s]);
          this.harmonicArcs.push({
            line,
            age: -s * 0.04,
            maxAge: 1.35 + s * 0.18,
            baseOpacity: s === 0 ? 0.9 : 0.68,
            start: a.clone(),
            mid: mid.clone().add(new THREE.Vector3(0, s === 0 ? 0 : 0.22, s === 0 ? 0 : -0.12)),
            end: b.clone(),
            wavePhase: pairCount * 1.7 + s * 2.1,
            waveAmp: s === 0 ? 0.14 : 0.22,
          });
        }
        pairCount++;
      }
    }

    // Luminous golden-prismatic motes drifting along the resonance field
    const cGold = new THREE.Color(0xffe68a);
    const cCyan = new THREE.Color(0x9cf8ff);
    const cViolet = new THREE.Color(0xe2b8ff);
    const cPearl = new THREE.Color(0xfffdf2);
    const moteCount = Math.min(54, 30 + bellCount * 8);
    for (let i = 0; i < moteCount; i++) {
      if (this.particles.length >= this.maxParticles) break;
      const anchor = positions[i % positions.length];
      const ang = (Math.PI * 2 * i) / moteCount + (Math.random() - 0.5) * 0.3;
      const spd = 1.2 + Math.random() * 2.4;
      const c = i % 4 === 0 ? cPearl : i % 4 === 1 ? cGold : i % 4 === 2 ? cCyan : cViolet;
      this.particles.push({
        x: anchor.x + Math.cos(ang) * 0.35,
        y: anchor.y + (Math.random() - 0.5) * 0.35,
        z: anchor.z + Math.sin(ang) * 0.35,
        vx: Math.cos(ang) * spd,
        vy: 0.7 + Math.random() * 1.9,
        vz: Math.sin(ang) * spd,
        gravity: -0.22,
        drag: 1.15,
        age: 0,
        maxAge: 1.05 + Math.random() * 0.65,
        r: c.r,
        g: c.g,
        b: c.b,
      });
    }
  }

  /**
   * Spawns cupped 3D glowing spirit/lotus petals that flutter, tumble, and spiral skyward.
   */
  public spawnAscendingPetals(
    pos: THREE.Vector3,
    count: number,
    spreadRadius = 0.9,
    upwardMin = 2.4,
    upwardMax = 5.0,
    paletteHex: readonly number[] = [0xffe49c, 0x9cfce8, 0xffd4e8, 0xfff8e6],
  ): void {
    for (let i = 0; i < count; i++) {
      if (this.ascendingPetals.length >= this.maxPetals) {
        this.ascendingPetals.shift();
      }
      const ang = (Math.PI * 2 * i) / Math.max(1, count) + (Math.random() - 0.5) * 0.45;
      const rad = 0.25 + Math.random() * spreadRadius;
      const radialSpd = 0.55 + Math.random() * 1.45;
      const hex = paletteHex[i % paletteHex.length];
      this.ascendingPetals.push({
        x: pos.x + Math.cos(ang) * rad,
        y: pos.y + (Math.random() - 0.3) * 0.45,
        z: pos.z + Math.sin(ang) * rad,
        vx: Math.cos(ang) * radialSpd,
        vy: upwardMin + Math.random() * (upwardMax - upwardMin),
        vz: Math.sin(ang) * radialSpd,
        rotX: Math.random() * Math.PI * 2,
        rotY: Math.random() * Math.PI * 2,
        rotZ: Math.random() * Math.PI * 2,
        spinX: (Math.random() - 0.5) * 4.2,
        spinY: (Math.random() - 0.5) * 4.6,
        spinZ: (Math.random() - 0.5) * 3.8,
        swirlSpeed: (i % 2 === 0 ? 1 : -1) * (1.2 + Math.random() * 1.4),
        baseScale: 0.95 + Math.random() * 0.65,
        age: 0,
        maxAge: 1.55 + Math.random() * 0.9,
        color: new THREE.Color(hex),
      });
    }
  }

  /**
   * Emits soft trailing golden-jade spirit motes behind a drifting or swooping Ancestral Spirit Guide.
   */
  public emitSpiritGuideMote(pos: THREE.Vector3, isRescuing: boolean, dt: number): void {
    const rate = isRescuing ? 42 : 16;
    if (Math.random() > Math.min(1, dt * rate)) return;
    if (this.particles.length >= this.maxParticles) return;
    const c =
      Math.random() > 0.45
        ? new THREE.Color(0xffe89e)
        : Math.random() > 0.28
          ? new THREE.Color(0x9cfce8)
          : new THREE.Color(0xfffaf0);
    const ang = Math.random() * Math.PI * 2;
    const rad = 0.14 + Math.random() * (isRescuing ? 0.38 : 0.3);
    this.particles.push({
      x: pos.x + Math.cos(ang) * rad,
      y: pos.y + (Math.random() - 0.5) * 0.25,
      z: pos.z + Math.sin(ang) * rad,
      vx: Math.cos(ang) * (isRescuing ? 0.68 : 0.3),
      vy: (isRescuing ? 1.15 : 0.7) + Math.random() * 0.72,
      vz: Math.sin(ang) * (isRescuing ? 0.68 : 0.3),
      gravity: -0.2,
      drag: 1.42,
      age: 0,
      maxAge: 0.72 + Math.random() * 0.48,
      r: c.r,
      g: c.g,
      b: c.b,
    });
  }

  /**
   * Emits a glowing golden-jade shockwave ring & ascending spirit petals the moment an
   * Ancestral Spirit Guide catches a falling bell and begins the dramatic slow-cradle spiral.
   */
  public emitAncestralCradleShockwave(pos: THREE.Vector3): void {
    const ringColors = [0x9cfce8, 0xffe494];
    for (let i = 0; i < 2; i++) {
      const mesh = this.acquireRing(ringColors[i]);
      mesh.position.set(pos.x, pos.y - 0.1 + i * 0.12, pos.z);
      mesh.rotation.set(0, i * 0.8, 0);
      const startScale = 0.48 + i * 0.18;
      mesh.scale.setScalar(startScale);
      this.rings.push({
        mesh,
        age: -i * 0.05,
        maxAge: 0.95 + i * 0.14,
        startScale,
        endScale: 3.9 + i * 0.85,
        riseSpeed: 1.4 + i * 0.45,
        spinSpeed: (i % 2 === 0 ? 1 : -1) * 1.9,
        baseOpacity: 0.9 - i * 0.16,
      });
    }
    this.spawnAscendingPetals(pos, 12, 0.75, 1.8, 3.4, [0x9cfce8, 0xffe8a0, 0xfff8e6, 0xffd6ea]);
  }

  /**
   * Emits luminous golden-jade spiral sparkles as an Ancestral Spirit Guide cradles/orbits a bell.
   */
  public emitAncestralCradleSpiral(pos: THREE.Vector3, angle: number): void {
    if (this.particles.length >= this.maxParticles) return;
    const c = Math.random() > 0.45 ? new THREE.Color(0x9cfce8) : new THREE.Color(0xffe282);
    const tangX = -Math.sin(angle);
    const tangZ = Math.cos(angle);
    this.particles.push({
      x: pos.x + (Math.random() - 0.5) * 0.18,
      y: pos.y + (Math.random() - 0.5) * 0.18,
      z: pos.z + (Math.random() - 0.5) * 0.18,
      vx: tangX * (1.2 + Math.random() * 0.9),
      vy: 1.4 + Math.random() * 1.4,
      vz: tangZ * (1.2 + Math.random() * 0.9),
      gravity: -0.35,
      drag: 1.2,
      age: 0,
      maxAge: 0.55 + Math.random() * 0.35,
      r: c.r,
      g: c.g,
      b: c.b,
    });
  }

  /**
   * Emits a celestial pearl-gold & jade upward cradling burst with glowing shockwave rings,
   * swirling sparkles, and ascending 3D spirit petals when an Ancestral Spirit Guide launches a bell skyward.
   */
  public emitAncestralRescue(pos: THREE.Vector3): void {
    const ringColors = [0xfff4c8, 0x9cfce8, 0xffd870, 0xd8fff4, 0xffffff];
    for (let i = 0; i < 5; i++) {
      const mesh = this.acquireRing(ringColors[i]);
      mesh.position.set(pos.x, pos.y - 0.12 + i * 0.16, pos.z);
      mesh.rotation.set((i % 2 === 0 ? 1 : -1) * 0.12, i * 0.55, 0);
      const startScale = 0.62 + i * 0.18;
      mesh.scale.setScalar(startScale);
      this.rings.push({
        mesh,
        age: -i * 0.04,
        maxAge: 1.3 + i * 0.12,
        startScale,
        endScale: 5.8 + i * 0.95,
        riseSpeed: 3.8 + i * 0.92,
        spinSpeed: (i % 2 === 0 ? 1 : -1) * 1.75,
        baseOpacity: 0.95 - i * 0.12,
      });
    }

    // Burst of 3D ascending glowing spirit petals swirling skyward with the rescued bell
    this.spawnAscendingPetals(pos, 26, 1.05, 3.2, 6.2, [0xffe49c, 0x9cfce8, 0xffd4ea, 0xfffaf0]);

    const cPearl = new THREE.Color(0xfff8e6);
    const cGold = new THREE.Color(0xffdc78);
    const cJade = new THREE.Color(0x9effec);
    const cPetal = new THREE.Color(0xffd8ea);
    const count = 72;
    for (let i = 0; i < count; i++) {
      if (this.particles.length >= this.maxParticles) break;
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.22;
      const spd = 1.5 + Math.random() * 3.4;
      const swirl = (i % 2 === 0 ? 1 : -1) * 1.25;
      const c = i % 4 === 0 ? cPearl : i % 4 === 1 ? cGold : i % 4 === 2 ? cJade : cPetal;
      this.particles.push({
        x: pos.x + Math.cos(ang) * 0.42,
        y: pos.y + Math.random() * 0.38,
        z: pos.z + Math.sin(ang) * 0.42,
        vx: Math.cos(ang) * spd - Math.sin(ang) * swirl,
        vy: 3.4 + Math.random() * 5.2,
        vz: Math.sin(ang) * spd + Math.cos(ang) * swirl,
        gravity: -0.42,
        drag: 1.12,
        age: 0,
        maxAge: 1.05 + Math.random() * 0.65,
        r: c.r,
        g: c.g,
        b: c.b,
      });
    }
  }

  /**
   * Radiant golden-lotus shockwave & ascending petal blessing emitted across the shaft
   * when completing a Rhythmic Mantra Chime sequence.
   */
  public emitMantraBlessingWave(): void {
    const colors = [0xffe88c, 0x72ffd0, 0xffcce6, 0xfff8d8];
    for (let i = 0; i < 4; i++) {
      const mesh = this.acquireRing(colors[i]);
      mesh.position.set(0, 1.2 + i * 0.45, 0);
      mesh.rotation.set(0, i * 0.6, 0);
      const startScale = 1.1 + i * 0.35;
      mesh.scale.setScalar(startScale);
      this.rings.push({
        mesh,
        age: -i * 0.06,
        maxAge: 1.45 + i * 0.1,
        startScale,
        endScale: 8.8 + i * 0.9,
        riseSpeed: 7.4 + i * 1.4,
        spinSpeed: (i % 2 === 0 ? 1 : -1) * 1.35,
        baseOpacity: 0.9 - i * 0.14,
      });
    }

    this.spawnAscendingPetals(
      new THREE.Vector3(0, 2.2, 0),
      32,
      3.8,
      3.4,
      6.6,
      [0xffe68a, 0xffcce4, 0x78ffd2, 0xfff8e2],
    );

    const cGold = new THREE.Color(0xffe68a);
    const cJade = new THREE.Color(0x78ffd2);
    const cBlush = new THREE.Color(0xffcce4);
    for (let i = 0; i < 52; i++) {
      if (this.particles.length >= this.maxParticles) break;
      const ang = (Math.PI * 2 * i) / 52;
      const rad = 1.4 + Math.random() * 3.4;
      const c = i % 3 === 0 ? cGold : i % 3 === 1 ? cJade : cBlush;
      this.particles.push({
        x: Math.cos(ang) * rad,
        y: 1.2 + Math.random() * 1.6,
        z: Math.sin(ang) * rad,
        vx: -Math.sin(ang) * 1.9,
        vy: 5.2 + Math.random() * 4.8,
        vz: Math.cos(ang) * 1.9,
        gravity: -0.3,
        drag: 1.05,
        age: 0,
        maxAge: 1.1 + Math.random() * 0.6,
        r: c.r,
        g: c.g,
        b: c.b,
      });
    }
  }

  /**
   * Celebratory golden temple shaft wave emitted when advancing to the next level.
   */
  public emitLevelUpWave(): void {
    const colors = [0xffe99c, 0xffc64b, 0x9cf4ff];
    for (let i = 0; i < 3; i++) {
      const mesh = this.acquireRing(colors[i]);
      mesh.position.set(0, 0.9 + i * 0.35, 0);
      mesh.rotation.set(0, 0, 0);
      mesh.scale.setScalar(1.4 + i * 0.35);
      this.rings.push({
        mesh,
        age: -i * 0.07,
        maxAge: 1.25,
        startScale: 1.4 + i * 0.35,
        endScale: 8.6 + i * 0.8,
        riseSpeed: 10.5 + i * 1.5,
        spinSpeed: (i % 2 === 0 ? 1 : -1) * 0.9,
        baseOpacity: 0.86 - i * 0.15,
      });
    }
    const cGold = new THREE.Color(0xffe07d);
    const cWhite = new THREE.Color(0xfff9e6);
    for (let i = 0; i < 48; i++) {
      if (this.particles.length >= this.maxParticles) break;
      const ang = (Math.PI * 2 * i) / 48;
      const rad = 1.6 + Math.random() * 3.2;
      const c = i % 3 === 0 ? cWhite : cGold;
      this.particles.push({
        x: Math.cos(ang) * rad,
        y: 0.8 + Math.random() * 1.2,
        z: Math.sin(ang) * rad,
        vx: -Math.sin(ang) * 1.8,
        vy: 6.5 + Math.random() * 5.5,
        vz: Math.cos(ang) * 1.8,
        gravity: 0.5,
        drag: 1.1,
        age: 0,
        maxAge: 1.0 + Math.random() * 0.55,
        r: c.r,
        g: c.g,
        b: c.b,
      });
    }
  }

  /**
   * Spawns continuous rising helical magnetic energy sparks around the monk while holding.
   */
  public emitChargeSparks(charge: number, dt: number): void {
    const rate = 24 + charge * 52;
    this.chargeSparkAccum += rate * dt;
    const count = Math.floor(this.chargeSparkAccum);
    if (count <= 0) return;
    this.chargeSparkAccum -= count;

    const colGold = new THREE.Color(0xffd268);
    const colWhite = new THREE.Color(0xfff5d6);
    const colCyan = new THREE.Color(0x88c8ff);

    for (let i = 0; i < count; i++) {
      if (this.particles.length >= this.maxParticles) break;
      const ang = Math.random() * Math.PI * 2;
      const radius = 1.1 + Math.random() * (1.2 + charge * 0.8);
      const swirl = 1.6 + charge * 1.8;
      const c = charge > 0.72 && Math.random() > 0.55 ? colWhite : Math.random() > 0.25 ? colGold : colCyan;
      this.particles.push({
        x: Math.cos(ang) * radius,
        y: 1.05 + Math.random() * 0.75,
        z: Math.sin(ang) * radius,
        vx: -Math.sin(ang) * swirl - Math.cos(ang) * 0.35,
        vy: 2.2 + charge * 3.8 + Math.random() * 1.4,
        vz: Math.cos(ang) * swirl - Math.sin(ang) * 0.35,
        gravity: -0.6, // gently accelerates upward in the magnetic stream
        drag: 1.1,
        age: 0,
        maxAge: 0.55 + Math.random() * 0.45,
        r: c.r,
        g: c.g,
        b: c.b,
      });
    }
  }

  /**
   * Emits a dramatic rising 3-ring magnetic repel shockwave from the monk's dais on release.
   */
  public emitMagneticPulse(charge: number): void {
    const strength = Math.max(0.25, Math.min(1, charge));
    const colors = [0xffe084, 0xffc652, 0x76b8ff];
    for (let i = 0; i < 3; i++) {
      const mesh = this.acquireRing(colors[i]);
      mesh.position.set(0, 1.4 + i * 0.22, 0);
      mesh.rotation.set(0, 0, 0);
      const startScale = 1.05 + i * 0.32;
      mesh.scale.setScalar(startScale);
      this.rings.push({
        mesh,
        age: -i * 0.045,
        maxAge: 0.78 + strength * 0.38,
        startScale,
        endScale: 5.8 + strength * 2.8 + i * 0.5,
        riseSpeed: 7.2 + strength * 7.8,
        spinSpeed: (i % 2 === 0 ? 1 : -1) * 0.8,
        baseOpacity: (0.88 - i * 0.16) * (0.58 + strength * 0.42),
      });
    }

    const colGold = new THREE.Color(0xffdc80);
    const colWhite = new THREE.Color(0xfff8e2);
    const count = Math.round(24 + strength * 34);
    for (let i = 0; i < count; i++) {
      if (this.particles.length >= this.maxParticles) break;
      const ang = Math.random() * Math.PI * 2;
      const rad = 0.75 + Math.random() * 1.5;
      const c = i % 3 === 0 ? colWhite : colGold;
      this.particles.push({
        x: Math.cos(ang) * rad,
        y: 1.3 + Math.random() * 0.7,
        z: Math.sin(ang) * rad,
        vx: Math.cos(ang) * (1.5 + Math.random() * 2.1),
        vy: 5.0 + Math.random() * (5.2 + strength * 5.6),
        vz: Math.sin(ang) * (1.5 + Math.random() * 2.1),
        gravity: 1.0,
        drag: 1.3,
        age: 0,
        maxAge: 0.72 + Math.random() * 0.5,
        r: c.r,
        g: c.g,
        b: c.b,
      });
    }
  }

  /**
   * Dramatic ground impact ring when a bell touches the temple floor.
   */
  public emitFloorImpact(pos: THREE.Vector3): void {
    for (let i = 0; i < 2; i++) {
      const mesh = this.acquireRing(i === 0 ? 0xff6b3d : 0xffb366);
      mesh.position.set(pos.x, 0.08 + i * 0.04, pos.z);
      mesh.rotation.set(0, 0, 0);
      mesh.scale.setScalar(0.6);
      this.rings.push({
        mesh,
        age: -i * 0.08,
        maxAge: 1.25,
        startScale: 0.6,
        endScale: 6.2 + i * 1.4,
        riseSpeed: 0.14,
        spinSpeed: 0.3,
        baseOpacity: 0.95 - i * 0.25,
      });
    }

    const col = new THREE.Color(0xff8c42);
    for (let i = 0; i < 42; i++) {
      if (this.particles.length >= this.maxParticles) break;
      const ang = (Math.PI * 2 * i) / 42;
      const spd = 2.6 + Math.random() * 3.8;
      this.particles.push({
        x: pos.x,
        y: 0.15,
        z: pos.z,
        vx: Math.cos(ang) * spd,
        vy: 1.3 + Math.random() * 3.0,
        vz: Math.sin(ang) * spd,
        gravity: 2.2,
        drag: 1.5,
        age: 0,
        maxAge: 0.85 + Math.random() * 0.45,
        r: col.r,
        g: col.g,
        b: col.b,
      });
    }
  }

  /**
   * Emits a deep mystic rune shockwave ring and crystalline particle burst when an
   * upper-tier Ancient Mystic Altar Shrine awakens from a bell chord.
   */
  public emitMysticAltarBurst(pos: THREE.Vector3, colorHex: number): void {
    const palette = [colorHex, 0xffe696, 0xffffff];
    for (let i = 0; i < 4; i++) {
      const mesh = this.acquireRing(palette[i % palette.length]);
      mesh.position.set(pos.x, pos.y, pos.z);
      mesh.rotation.set((i % 2 === 0 ? 1 : -1) * 0.32, i * 0.85, (i % 2 === 0 ? -1 : 1) * 0.28);
      const startScale = 0.55 + i * 0.22;
      mesh.scale.setScalar(startScale);
      this.rings.push({
        mesh,
        age: -i * 0.05,
        maxAge: 1.35 + i * 0.14,
        startScale,
        endScale: 5.4 + i * 1.15,
        riseSpeed: 0.9 + i * 0.28,
        spinSpeed: (i % 2 === 0 ? 1 : -1) * 1.85,
        baseOpacity: 0.92 - i * 0.14,
      });
    }

    const cMain = new THREE.Color(colorHex);
    const cGold = new THREE.Color(0xffe48c);
    const cWhite = new THREE.Color(0xffffff);
    const count = 52;
    for (let i = 0; i < count; i++) {
      if (this.particles.length >= this.maxParticles) break;
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.22;
      const spd = 1.9 + Math.random() * 3.8;
      const c = i % 4 === 0 ? cWhite : i % 2 === 0 ? cMain : cGold;
      this.particles.push({
        x: pos.x + Math.cos(ang) * 0.4,
        y: pos.y + (Math.random() - 0.5) * 0.4,
        z: pos.z + Math.sin(ang) * 0.4,
        vx: Math.cos(ang) * spd - pos.x * 0.18,
        vy: 1.1 + Math.random() * 3.4,
        vz: Math.sin(ang) * spd - pos.z * 0.18,
        gravity: -0.25,
        drag: 1.15,
        age: 0,
        maxAge: 1.05 + Math.random() * 0.6,
        r: c.r,
        g: c.g,
        b: c.b,
      });
    }

    this.spawnAscendingPetals(pos, 14, 1.1, 2.2, 4.4, [colorHex, 0xffe89c, 0xffffff]);
  }

  /**
   * Emits a radiant 3D firework burst inside the temple shaft behind the Daily Trial completion screen.
   */
  public emitCelebratoryFirework(
    pos: THREE.Vector3,
    paletteHex: readonly number[] = [0xffe066, 0x8ef8ff, 0xe0a8ff, 0xffffff],
    grand = false,
  ): void {
    const ringCount = grand ? 3 : 2;
    for (let i = 0; i < ringCount; i++) {
      const mesh = this.acquireRing(paletteHex[i % paletteHex.length]);
      mesh.position.copy(pos);
      mesh.rotation.set((Math.random() - 0.5) * 0.7, Math.random() * Math.PI * 2, (Math.random() - 0.5) * 0.7);
      mesh.scale.setScalar(0.5);
      this.rings.push({
        mesh,
        age: -i * 0.06,
        maxAge: 1.2 + i * 0.15,
        startScale: 0.5,
        endScale: (grand ? 5.8 : 4.2) + i * 1.1,
        riseSpeed: 0.45,
        spinSpeed: (i % 2 === 0 ? 1 : -1) * 1.5,
        baseOpacity: 0.85 - i * 0.18,
      });
    }

    const colors = paletteHex.map((h) => new THREE.Color(h));
    const count = grand ? 64 : 38;
    for (let i = 0; i < count; i++) {
      if (this.particles.length >= this.maxParticles) break;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const spd = (grand ? 2.6 : 1.9) + Math.random() * (grand ? 4.4 : 3.0);
      const c = colors[i % colors.length];
      this.particles.push({
        x: pos.x,
        y: pos.y,
        z: pos.z,
        vx: Math.sin(phi) * Math.cos(theta) * spd,
        vy: Math.cos(phi) * spd + 1.2,
        vz: Math.sin(phi) * Math.sin(theta) * spd,
        gravity: 2.35,
        drag: 1.15,
        age: 0,
        maxAge: (grand ? 1.25 : 0.95) + Math.random() * 0.55,
        r: c.r,
        g: c.g,
        b: c.b,
      });
    }

    if (grand) {
      this.spawnAscendingPetals(pos, 10, 1.2, 1.8, 3.8, paletteHex);
    }
  }

  public update(dt: number): void {
    // Update shockwave rings
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.age += dt;
      if (r.age < 0) {
        r.mesh.visible = false;
        continue;
      }
      r.mesh.visible = true;
      const t = r.age / r.maxAge;
      if (t >= 1) {
        r.mesh.visible = false;
        this.ringPool.push(r.mesh);
        this.rings.splice(i, 1);
        continue;
      }
      const easeOut = 1 - Math.pow(1 - t, 3);
      const s = r.startScale + (r.endScale - r.startScale) * easeOut;
      r.mesh.scale.setScalar(s);
      r.mesh.position.y += r.riseSpeed * dt * (1 - t * 0.55);
      r.mesh.rotation.y += r.spinSpeed * dt;
      r.mesh.material.opacity = r.baseOpacity * (1 - t) * (1 - t);
    }

    // Update connecting harmonic resonance light arcs
    for (let i = this.harmonicArcs.length - 1; i >= 0; i--) {
      const arc = this.harmonicArcs[i];
      arc.age += dt;
      if (arc.age < 0) {
        arc.line.visible = false;
        continue;
      }
      arc.line.visible = true;
      const t = arc.age / arc.maxAge;
      if (t >= 1) {
        arc.line.visible = false;
        this.arcPool.push(arc.line);
        this.harmonicArcs.splice(i, 1);
        continue;
      }

      const posAttr = arc.line.geometry.getAttribute('position') as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      const riseOffset = arc.age * 0.42;
      const fadeIn = Math.min(1, t * 7.5);
      const fadeOut = (1 - t) * (1 - t);
      arc.line.material.opacity = arc.baseOpacity * fadeIn * fadeOut;

      for (let s = 0; s <= this.arcSegments; s++) {
        const u = s / this.arcSegments;
        const inv = 1 - u;
        // Quadratic Bezier interpolation between resonating bells + gentle harmonic standing wave
        const wave = Math.sin(u * Math.PI) * Math.sin(u * 12.566 - arc.age * 9.0 + arc.wavePhase) * arc.waveAmp;
        const x = inv * inv * arc.start.x + 2 * inv * u * arc.mid.x + u * u * arc.end.x;
        const y =
          inv * inv * arc.start.y +
          2 * inv * u * arc.mid.y +
          u * u * arc.end.y +
          riseOffset +
          wave;
        const z =
          inv * inv * arc.start.z +
          2 * inv * u * arc.mid.z +
          u * u * arc.end.z +
          wave * 0.45;
        const idx3 = s * 3;
        arr[idx3] = x;
        arr[idx3 + 1] = y;
        arr[idx3 + 2] = z;
      }
      posAttr.needsUpdate = true;
    }

    // Update shimmering burst particles
    let writeIdx = 0;
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.age += dt;
      if (p.age >= p.maxAge) {
        this.particles.splice(i, 1);
        continue;
      }
      const fade = 1 - p.age / p.maxAge;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const damp = Math.max(0, 1 - p.drag * dt);
      p.vx *= damp;
      p.vz *= damp;
      p.vy -= p.gravity * dt;

      const idx3 = writeIdx * 3;
      this.posArray[idx3] = p.x;
      this.posArray[idx3 + 1] = p.y;
      this.posArray[idx3 + 2] = p.z;
      this.colArray[idx3] = p.r * fade;
      this.colArray[idx3 + 1] = p.g * fade;
      this.colArray[idx3 + 2] = p.b * fade;
      writeIdx++;
    }

    const posAttr = this.pointsGeo.getAttribute('position') as THREE.BufferAttribute;
    const colAttr = this.pointsGeo.getAttribute('color') as THREE.BufferAttribute;
    posAttr.needsUpdate = true;
    colAttr.needsUpdate = true;
    this.pointsGeo.setDrawRange(0, writeIdx);

    // Update ascending 3D cupped spirit & lotus petals
    let petalIdx = 0;
    for (let i = this.ascendingPetals.length - 1; i >= 0; i--) {
      const p = this.ascendingPetals[i];
      p.age += dt;
      if (p.age >= p.maxAge) {
        this.ascendingPetals.splice(i, 1);
        continue;
      }
      const t = p.age / p.maxAge;
      const fadeIn = Math.min(1, t * 5.5);
      const fadeOut = Math.pow(1 - t, 1.4);
      const scale = p.baseScale * fadeIn * (0.35 + 0.65 * fadeOut);

      // Gentle upward helical flutter
      const swirlAngle = p.swirlSpeed * dt;
      const cosA = Math.cos(swirlAngle);
      const sinA = Math.sin(swirlAngle);
      const nvx = p.vx * cosA - p.vz * sinA;
      const nvz = p.vx * sinA + p.vz * cosA;
      p.vx = nvx * Math.max(0, 1 - dt * 0.65);
      p.vz = nvz * Math.max(0, 1 - dt * 0.65);
      p.vy *= Math.max(0, 1 - dt * 0.28);

      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.rotX += p.spinX * dt;
      p.rotY += p.spinY * dt;
      p.rotZ += p.spinZ * dt;

      this.petalDummy.position.set(p.x, p.y, p.z);
      this.petalDummy.rotation.set(p.rotX, p.rotY, p.rotZ);
      this.petalDummy.scale.setScalar(scale);
      this.petalDummy.updateMatrix();
      this.petalMesh.setMatrixAt(petalIdx, this.petalDummy.matrix);
      this.petalMesh.setColorAt(petalIdx, p.color);
      petalIdx++;
    }
    this.petalMesh.count = petalIdx;
    if (petalIdx > 0) {
      this.petalMesh.instanceMatrix.needsUpdate = true;
      if (this.petalMesh.instanceColor) this.petalMesh.instanceColor.needsUpdate = true;
    }
  }
}
