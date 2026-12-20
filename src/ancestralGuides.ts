import * as THREE from 'three';
import type { ActiveBell } from './bells';
import type { AncestralGuideSnapshot } from './types';

export interface AncestralGuideCallbacks {
  onRescue: (bell: ActiveBell, pos: THREE.Vector3, pan: number, heightNorm: number) => void;
  onCradleBegin?: (bell: ActiveBell, pos: THREE.Vector3, pan: number) => void;
  onAppear?: () => void;
  onTrailMote?: (pos: THREE.Vector3, isRescuing: boolean, dt: number) => void;
  onCradleSparkle?: (pos: THREE.Vector3, angle: number) => void;
}

type GuideState = 'drifting' | 'swooping' | 'cradling' | 'ascending';

interface ActiveAncestralGuide {
  id: number;
  root: THREE.Group;
  robeMat: THREE.ShaderMaterial;
  haloMat: THREE.MeshBasicMaterial;
  outerHaloMat: THREE.MeshBasicMaterial;
  cradleRingMat: THREE.MeshBasicMaterial;
  cradleOuterRingMat: THREE.MeshBasicMaterial;
  haloRing: THREE.Mesh;
  outerHaloRing: THREE.Mesh;
  cradleRing: THREE.Mesh;
  cradleOuterRing: THREE.Mesh;
  leftSleeve: THREE.Mesh;
  rightSleeve: THREE.Mesh;
  wispMeshes: THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>[];
  wispHistory: THREE.Vector3[];
  x: number;
  y: number;
  z: number;
  baseX: number;
  baseY: number;
  baseZ: number;
  vx: number;
  vy: number;
  vz: number;
  smoothVx: number;
  smoothVy: number;
  smoothVz: number;
  phase: number;
  helixRadiusX: number;
  helixRadiusZ: number;
  helixFreq: number;
  figureEightMix: number;
  age: number;
  state: GuideState;
  stateTimer: number;
  stateDuration: number;
  swoopStartX: number;
  swoopStartY: number;
  swoopStartZ: number;
  cradleAngle: number;
  cradleSparkAccum: number;
  targetBellId: number | null;
  opacity: number;
}

const CRADLE_DURATION = 0.68;
const SWOOP_DURATION = 0.52;
const ASCEND_DURATION = 1.95;

/**
 * Builds a graceful flowing spirit robe silhouette using LatheGeometry
 * with flared hem and serene meditative shoulders.
 */
function createSpiritRobeGeometry(): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.06, -1.15),
    new THREE.Vector2(0.46, -0.92),
    new THREE.Vector2(0.38, -0.45),
    new THREE.Vector2(0.28, 0.05),
    new THREE.Vector2(0.34, 0.42),
    new THREE.Vector2(0.24, 0.62),
    new THREE.Vector2(0.11, 0.68),
  ];
  return new THREE.LatheGeometry(pts, 28);
}

function createAncestralFresnelMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0 },
      uRescueGlow: { value: 0 },
      uCoreColor: { value: new THREE.Color(0xfff6dc) },
      uRimColor: { value: new THREE.Color(0x9cfce8) },
      uGoldColor: { value: new THREE.Color(0xffd978) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uOpacity;
      uniform float uRescueGlow;
      uniform vec3 uCoreColor;
      uniform vec3 uRimColor;
      uniform vec3 uGoldColor;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec2 vUv;
      void main() {
        float ndotv = abs(dot(vNormal, vViewDir));
        float fresnel = pow(1.0 - ndotv, 1.75);
        float shimmer = 0.84 + 0.16 * sin(vUv.y * 14.0 - uTime * 3.8);
        // Ethereal wispy fade at the lower hem of the robes
        float hemFade = smoothstep(0.0, 0.28, vUv.y);
        vec3 baseCol = mix(uCoreColor, uRimColor, fresnel * 0.72);
        baseCol = mix(baseCol, uGoldColor, uRescueGlow * 0.68 + smoothstep(0.55, 1.0, vUv.y) * 0.35);
        float alpha = (0.34 + fresnel * 0.68 + uRescueGlow * 0.36) * shimmer * hemFade * uOpacity;
        gl_FragColor = vec4(baseCol, clamp(alpha, 0.0, 0.96));
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

/**
 * Manages Benevolent Ancestral Spirit Guides — serene, robed, haloed translucent spirits
 * that glide down the temple shaft along silky helical & figure-eight arcs with graceful
 * velocity banking and luminous golden-jade motes. When a sacred (non-cursed) bell falls
 * dangerously close to the floor, the guide swoops in along a curved arc, performs a brief
 * dramatic slow-cradle spiral with a glowing rescue shockwave & ascending spirit petals,
 * and launches the bell skyward!
 */
export class AncestralGuideManager {
  private readonly group = new THREE.Group();
  private guides: ActiveAncestralGuide[] = [];
  private nextId = 1;
  private spawnTimer = 26.0;
  private readonly callbacks: AncestralGuideCallbacks;
  private readonly _tmpPos = new THREE.Vector3();

  private readonly robeGeo: THREE.LatheGeometry;
  private readonly headGeo = new THREE.SphereGeometry(0.22, 20, 16);
  private readonly sleeveGeo = new THREE.ConeGeometry(0.18, 0.82, 14, 1, true);
  private readonly haloGeo = new THREE.TorusGeometry(0.46, 0.026, 12, 40);
  private readonly outerHaloGeo = new THREE.TorusGeometry(0.68, 0.015, 10, 48);
  private readonly cradleRingGeo = new THREE.TorusGeometry(0.88, 0.03, 12, 48);
  private readonly cradleOuterRingGeo = new THREE.TorusGeometry(1.22, 0.018, 10, 48);
  private readonly wispGeo = new THREE.SphereGeometry(0.135, 10, 8);

  constructor(scene: THREE.Scene, callbacks: AncestralGuideCallbacks) {
    this.callbacks = callbacks;
    this.group.name = 'AncestralSpiritGuides';
    this.robeGeo = createSpiritRobeGeometry();
    scene.add(this.group);
  }

  public clear(): void {
    for (const g of this.guides) {
      this.group.remove(g.root);
      for (const w of g.wispMeshes) {
        this.group.remove(w);
      }
    }
    this.guides = [];
    this.spawnTimer = 24.0 + Math.random() * 8.0;
  }

  public spawnGuide(forcedX?: number, forcedY?: number): void {
    const startX = forcedX !== undefined ? forcedX : (Math.random() - 0.5) * 5.2;
    const startY = forcedY !== undefined ? forcedY : 15.6;
    const startZ = -0.45 + (Math.random() - 0.5) * 0.95;

    const root = new THREE.Group();
    const robeMat = createAncestralFresnelMaterial();

    // Serene flowing robe body
    const robeMesh = new THREE.Mesh(this.robeGeo, robeMat);
    root.add(robeMesh);

    // Translucent spirit head silhouette
    const headMesh = new THREE.Mesh(this.headGeo, robeMat);
    headMesh.position.y = 0.88;
    root.add(headMesh);

    // Flowing raised sleeves that cradle falling bells
    const leftSleeve = new THREE.Mesh(this.sleeveGeo, robeMat);
    leftSleeve.position.set(-0.38, 0.25, 0.06);
    leftSleeve.rotation.z = 0.52;
    root.add(leftSleeve);

    const rightSleeve = new THREE.Mesh(this.sleeveGeo, robeMat);
    rightSleeve.position.set(0.38, 0.25, 0.06);
    rightSleeve.rotation.z = -0.52;
    root.add(rightSleeve);

    // Radiant celestial halo behind the spirit's head
    const haloMat = new THREE.MeshBasicMaterial({
      color: 0xffe494,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const haloRing = new THREE.Mesh(this.haloGeo, haloMat);
    haloRing.position.set(0, 0.88, -0.14);
    root.add(haloRing);

    const outerHaloMat = new THREE.MeshBasicMaterial({
      color: 0xa6ffec,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const outerHaloRing = new THREE.Mesh(this.outerHaloGeo, outerHaloMat);
    outerHaloRing.position.set(0, 0.88, -0.18);
    root.add(outerHaloRing);

    // Dual luminous golden-jade cradle aura rings that bloom around the spirit during rescue
    const cradleRingMat = new THREE.MeshBasicMaterial({
      color: 0x9cfce8,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const cradleRing = new THREE.Mesh(this.cradleRingGeo, cradleRingMat);
    cradleRing.rotation.x = Math.PI / 2;
    cradleRing.position.set(0, 0.15, 0);
    root.add(cradleRing);

    const cradleOuterRingMat = new THREE.MeshBasicMaterial({
      color: 0xffe28a,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const cradleOuterRing = new THREE.Mesh(this.cradleOuterRingGeo, cradleOuterRingMat);
    cradleOuterRing.rotation.x = Math.PI / 2.25;
    cradleOuterRing.position.set(0, 0.12, 0);
    root.add(cradleOuterRing);

    // Silky trailing luminous golden-jade spirit wisps (14 nodes)
    const wispCount = 14;
    const wispMeshes: THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>[] = [];
    const wispHistory: THREE.Vector3[] = [];
    for (let i = 0; i < wispCount; i++) {
      const frac = 1 - i / wispCount;
      const wMat = new THREE.MeshBasicMaterial({
        color: i % 3 === 0 ? 0xffe6a0 : i % 3 === 1 ? 0x9cfce8 : 0xfff8e2,
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const wMesh = new THREE.Mesh(this.wispGeo, wMat);
      wMesh.scale.setScalar(0.96 * Math.pow(frac, 0.85));
      wMesh.position.set(startX, startY + i * 0.18, startZ);
      this.group.add(wMesh);
      wispMeshes.push(wMesh);
      wispHistory.push(new THREE.Vector3(startX, startY + i * 0.18, startZ));
    }

    root.position.set(startX, startY, startZ);
    this.group.add(root);

    this.guides.push({
      id: this.nextId++,
      root,
      robeMat,
      haloMat,
      outerHaloMat,
      cradleRingMat,
      cradleOuterRingMat,
      haloRing,
      outerHaloRing,
      cradleRing,
      cradleOuterRing,
      leftSleeve,
      rightSleeve,
      wispMeshes,
      wispHistory,
      x: startX,
      y: startY,
      z: startZ,
      baseX: startX,
      baseY: startY,
      baseZ: startZ,
      vx: 0,
      vy: -0.92,
      vz: 0,
      smoothVx: 0,
      smoothVy: -0.92,
      smoothVz: 0,
      phase: Math.random() * Math.PI * 2,
      helixRadiusX: 1.75 + Math.random() * 0.65,
      helixRadiusZ: 0.82 + Math.random() * 0.36,
      helixFreq: 0.62 + Math.random() * 0.16,
      figureEightMix: 0.45 + Math.random() * 0.45,
      age: 0,
      state: 'drifting',
      stateTimer: 0,
      stateDuration: 0,
      swoopStartX: startX,
      swoopStartY: startY,
      swoopStartZ: startZ,
      cradleAngle: 0,
      cradleSparkAccum: 0,
      targetBellId: null,
      opacity: 0.05,
    });

    this.callbacks.onAppear?.();
  }

  private removeGuideAt(index: number): void {
    const g = this.guides[index];
    this.group.remove(g.root);
    for (const w of g.wispMeshes) {
      this.group.remove(w);
    }
    this.guides.splice(index, 1);
  }

  private beginSwoop(g: ActiveAncestralGuide, bell: ActiveBell): void {
    g.state = 'swooping';
    g.stateTimer = SWOOP_DURATION;
    g.stateDuration = SWOOP_DURATION;
    g.swoopStartX = g.x;
    g.swoopStartY = g.y;
    g.swoopStartZ = g.z;
    g.targetBellId = bell.id;
  }

  private beginCradle(g: ActiveAncestralGuide, bell: ActiveBell): void {
    g.state = 'cradling';
    g.stateTimer = CRADLE_DURATION;
    g.stateDuration = CRADLE_DURATION;
    g.cradleAngle = Math.atan2(g.z - bell.z, g.x - bell.x);
    g.cradleSparkAccum = 0;
    // Immediately cushion & suspend the falling bell in a serene slow-cradle hover
    bell.y = Math.max(bell.y, 1.56);
    bell.vy = Math.max(bell.vy * 0.1, 0.95);
    bell.glowFlash = 1.0;

    const cradlePos = new THREE.Vector3(bell.x, bell.y + 0.25, bell.z);
    const pan = THREE.MathUtils.clamp(bell.x / 5.0, -0.78, 0.78);
    this.callbacks.onCradleBegin?.(bell, cradlePos, pan);
  }

  private executeRescueLaunch(g: ActiveAncestralGuide, bell: ActiveBell): void {
    // Launch the cradled sacred bell high back into the shaft with luminous energy!
    bell.y = Math.max(bell.y, 1.88);
    const rescueVel = Math.min(14.0, Math.max(11.6, 12.8 / Math.pow(bell.mass, 0.42)));
    bell.vy = rescueVel;
    bell.vx = (bell.homeX - bell.x) * 1.45;
    bell.glowFlash = 1.0;
    bell.clapperVel = (Math.random() > 0.5 ? 1 : -1) * 12.0;
    bell.tiltVel = (Math.random() - 0.5) * 2.4;

    g.state = 'ascending';
    g.stateTimer = ASCEND_DURATION;
    g.stateDuration = ASCEND_DURATION;
    g.targetBellId = null;
    g.baseX = g.x;
    g.baseZ = g.z;
    g.vy = 5.8;

    const rescuePos = new THREE.Vector3(bell.x, bell.y + 0.34, bell.z);
    const pan = THREE.MathUtils.clamp(bell.x / 5.0, -0.78, 0.78);
    const heightNorm = THREE.MathUtils.clamp((bell.y - 0.5) / 15.5, 0, 1);
    this.callbacks.onRescue(bell, rescuePos, pan, heightNorm);
  }

  /**
   * Advances ancestral spirit guides along smooth helical/figure-eight arcs, watches for
   * endangered falling sacred bells, swoops in smoothly, performs a brief dramatic slow-cradle
   * spiral with rescue shockwave & ascending petals, and launches the bell skyward!
   */
  public update(dt: number, time: number, level: number, bells: readonly ActiveBell[]): void {
    // Rare, balanced celestial spawn cadence (slightly faster at higher levels, max 1 guide active)
    if (this.guides.length === 0) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        this.spawnGuide();
        const levelEase = Math.min(6.0, (level - 1) * 0.14);
        this.spawnTimer = 28.0 - levelEase + Math.random() * 11.0;
      }
    }

    for (let i = this.guides.length - 1; i >= 0; i--) {
      const g = this.guides[i];
      g.age += dt;
      const prevX = g.x;
      const prevY = g.y;
      const prevZ = g.z;

      if (g.state === 'drifting') {
        // Fade in serenely at top, fade out gently near the floor
        const fadeIn = Math.min(1, g.age * 0.85);
        const fadeOut = g.y < 2.2 ? Math.max(0, (g.y - 1.1) / 1.1) : 1;
        g.opacity = fadeIn * fadeOut;

        // Silky helical / figure-eight (lemniscate) descending flight path
        g.baseY -= 0.9 * dt;
        const theta = time * g.helixFreq + g.phase;
        const fig8 = g.figureEightMix;
        const targetX =
          g.baseX +
          Math.sin(theta) * g.helixRadiusX +
          Math.sin(theta * 0.5 + g.phase) * 0.35;
        const targetZ =
          g.baseZ +
          (Math.sin(theta * 2.0) * 0.68 * fig8 + Math.cos(theta) * (1.0 - fig8 * 0.48)) *
            g.helixRadiusZ;
        const targetY =
          g.baseY +
          Math.sin(theta * 1.5) * 0.26 +
          Math.cos(theta * 2.0) * 0.12 * fig8;

        // Exponentially smoothed glide for effortless floating inertia
        const smooth = 1 - Math.exp(-dt * 4.8);
        g.x += (targetX - g.x) * smooth;
        g.y += (targetY - g.y) * smooth;
        g.z += (targetZ - g.z) * smooth;

        // Watch for any non-cursed bell falling dangerously low toward the temple floor
        if (g.y <= 12.8 && g.y >= 1.25) {
          let endangered: ActiveBell | null = null;
          let lowestY = Infinity;
          for (const b of bells) {
            if (b.kind === 'cursed') continue;
            if (b.y <= 2.95 && b.vy < -0.35 && b.y < lowestY) {
              const horizDist = Math.abs(b.x - g.x);
              if (horizDist <= 7.5) {
                lowestY = b.y;
                endangered = b;
              }
            }
          }

          if (endangered) {
            if (endangered.y <= 1.2) {
              // Milliseconds from stone: immediately enter golden-jade slow-cradle!
              g.x = endangered.x;
              g.y = Math.max(1.38, endangered.y);
              g.z = endangered.z;
              g.targetBellId = endangered.id;
              this.beginCradle(g, endangered);
            } else {
              this.beginSwoop(g, endangered);
            }
          }
        }

        if (g.baseY <= 1.1 || g.age > 18.5) {
          this.removeGuideAt(i);
          continue;
        }
      } else if (g.state === 'swooping') {
        g.opacity = Math.min(1, g.opacity + dt * 5.2);
        g.stateTimer -= dt;
        const target = bells.find((b) => b.id === g.targetBellId && b.kind !== 'cursed') ?? null;

        if (!target || target.vy > 2.4) {
          // Player already saved the bell cleanly — glide back to serene drifting
          g.state = 'drifting';
          g.targetBellId = null;
          g.baseX = g.x;
          g.baseY = g.y;
          g.baseZ = g.z;
        } else {
          // Smooth quadratic-bezier curved swoop arc toward the endangered bell
          const rawProg = 1 - Math.max(0, g.stateTimer / Math.max(0.01, g.stateDuration));
          const ease = rawProg * rawProg * (3 - 2 * rawProg);
          const sideSign = Math.sign(g.swoopStartX - target.x || 1);
          const destX = target.x + sideSign * 0.72;
          const destY = Math.max(1.42, target.y - 0.08);
          const destZ = target.z + 0.42;

          // Midpoint bows gracefully outward for a sweeping winged intercept arc
          const midX = (g.swoopStartX + destX) * 0.5 + sideSign * 1.15;
          const midY = Math.max(1.5, (g.swoopStartY + destY) * 0.5 - 0.35);
          const midZ = (g.swoopStartZ + destZ) * 0.5 + 0.85;

          const inv = 1 - ease;
          const arcX = inv * inv * g.swoopStartX + 2 * inv * ease * midX + ease * ease * destX;
          const arcY = inv * inv * g.swoopStartY + 2 * inv * ease * midY + ease * ease * destY;
          const arcZ = inv * inv * g.swoopStartZ + 2 * inv * ease * midZ + ease * ease * destZ;

          const swoopLerp = 1 - Math.exp(-dt * 16.0);
          g.x += (arcX - g.x) * swoopLerp;
          g.y += (arcY - g.y) * swoopLerp;
          g.z += (arcZ - g.z) * swoopLerp;

          const dist = Math.hypot(target.x - g.x, target.y - g.y);
          if (dist < 1.32 || target.y <= 1.28 || g.stateTimer <= 0) {
            this.beginCradle(g, target);
          }
        }
      } else if (g.state === 'cradling') {
        g.opacity = 1.0;
        g.stateTimer -= dt;
        const target = bells.find((b) => b.id === g.targetBellId && b.kind !== 'cursed') ?? null;

        if (!target) {
          g.state = 'drifting';
          g.targetBellId = null;
          g.baseX = g.x;
          g.baseY = g.y;
          g.baseZ = g.z;
        } else {
          // Dramatic slow-cradle spiral: buoy the bell in luminous suspension as the spirit
          // gracefully orbits and tightens inward before launching it skyward
          const prog = 1 - Math.max(0, g.stateTimer / CRADLE_DURATION);
          const easeInOut = prog < 0.5 ? 2 * prog * prog : 1 - Math.pow(-2 * prog + 2, 2) / 2;

          // Keep bell suspended smoothly above floor danger and slowly lifting during cradle
          target.y = Math.max(target.y, 1.56 + easeInOut * 0.62);
          target.vy = 0.65 + easeInOut * 1.45;
          target.vx *= Math.max(0, 1 - dt * 5.0);
          target.glowFlash = 1.0;

          // Graceful spiral accelerating smoothly into the launch crescendo
          const angSpeed = 5.4 + easeInOut * 6.8;
          g.cradleAngle += dt * angSpeed;
          const orbitR = 1.08 - easeInOut * 0.44;
          const orbitX = target.x + Math.cos(g.cradleAngle) * orbitR;
          const orbitZ = target.z + Math.sin(g.cradleAngle) * orbitR;
          const orbitY = target.y - 0.14 + easeInOut * 0.48;

          const orbitLerp = 1 - Math.exp(-dt * 18.0);
          g.x += (orbitX - g.x) * orbitLerp;
          g.y += (orbitY - g.y) * orbitLerp;
          g.z += (orbitZ - g.z) * orbitLerp;

          // Emit golden-jade spiral sparkles around the cradled bell
          g.cradleSparkAccum += dt * 42;
          while (g.cradleSparkAccum >= 1) {
            g.cradleSparkAccum -= 1;
            this._tmpPos.set(g.x, g.y + 0.18, g.z);
            this.callbacks.onCradleSparkle?.(this._tmpPos, g.cradleAngle);
          }

          if (g.stateTimer <= 0) {
            this.executeRescueLaunch(g, target);
          }
        }
      } else {
        // Ascending helical farewell dissolution after a successful rescue
        g.stateTimer -= dt;
        const ascProg = 1 - Math.max(0, g.stateTimer / ASCEND_DURATION);
        g.y += g.vy * dt;
        g.vy *= Math.max(0, 1 - dt * 0.95);
        const spiralR = 0.48 + ascProg * 1.05;
        g.cradleAngle += dt * 4.2;
        g.x = g.baseX + Math.cos(g.cradleAngle) * spiralR;
        g.z = g.baseZ + Math.sin(g.cradleAngle) * spiralR * 0.65;
        g.opacity = Math.max(0, Math.pow(g.stateTimer / ASCEND_DURATION, 0.85));
        if (g.stateTimer <= 0) {
          this.removeGuideAt(i);
          continue;
        }
      }

      // Compute smoothly damped velocity for natural banking/tilting into turns & dives
      const safeDt = Math.max(0.001, dt);
      g.vx = (g.x - prevX) / safeDt;
      g.vy = (g.y - prevY) / safeDt;
      g.vz = (g.z - prevZ) / safeDt;

      const velSmooth = 1 - Math.exp(-dt * 9.0);
      g.smoothVx += (g.vx - g.smoothVx) * velSmooth;
      g.smoothVy += (g.vy - g.smoothVy) * velSmooth;
      g.smoothVz += (g.vz - g.smoothVz) * velSmooth;

      const isRescuing = g.state === 'swooping' || g.state === 'cradling' || g.state === 'ascending';
      const rescueGlow =
        g.state === 'cradling'
          ? 1.0
          : g.state === 'swooping'
            ? 0.84
            : g.state === 'ascending'
              ? 0.95
              : 0.0;

      // Emit luminous golden-jade trailing motes into shared particle pool
      this._tmpPos.set(g.x, g.y - 0.15, g.z);
      this.callbacks.onTrailMote?.(this._tmpPos, isRescuing, dt);

      // Sync visual transforms with graceful velocity-derived banking, pitching, & yaw
      g.root.position.set(g.x, g.y, g.z);
      const bankZ = THREE.MathUtils.clamp(-g.smoothVx * 0.095, -0.42, 0.42);
      const pitchX = THREE.MathUtils.clamp(g.smoothVz * 0.085 - g.smoothVy * 0.032, -0.3, 0.3);
      const turnY =
        THREE.MathUtils.clamp(g.smoothVx * 0.16, -0.68, 0.68) +
        Math.sin(time * 0.85 + g.phase) * 0.16;

      const rotSmooth = 1 - Math.exp(-dt * 7.5);
      g.root.rotation.x += (pitchX - g.root.rotation.x) * rotSmooth;
      g.root.rotation.y += (turnY - g.root.rotation.y) * rotSmooth;
      g.root.rotation.z += (bankZ - g.root.rotation.z) * rotSmooth;

      g.robeMat.uniforms.uTime.value = time;
      g.robeMat.uniforms.uOpacity.value = g.opacity * 0.94;
      g.robeMat.uniforms.uRescueGlow.value = rescueGlow;

      const sleeveLift =
        g.state === 'cradling'
          ? 1.34 + Math.sin(time * 11.0) * 0.09
          : g.state === 'swooping' || g.state === 'ascending'
            ? 1.1
            : 0.52 + Math.sin(time * 2.0 + g.phase) * 0.1;
      g.leftSleeve.rotation.z = sleeveLift;
      g.rightSleeve.rotation.z = -sleeveLift;

      g.haloRing.rotation.z = time * (1.1 + rescueGlow * 1.5) + g.phase;
      g.outerHaloRing.rotation.z = -time * (0.75 + rescueGlow * 1.2) + g.phase;
      g.haloRing.scale.setScalar(1.0 + rescueGlow * 0.42 + Math.sin(time * 3.5 + g.phase) * 0.05);
      g.outerHaloRing.scale.setScalar(1.0 + rescueGlow * 0.52);
      g.haloMat.opacity = g.opacity * (0.74 + rescueGlow * 0.24);
      g.outerHaloMat.opacity = g.opacity * (0.44 + rescueGlow * 0.36);

      // Dual luminous golden-jade cradle aura rings bloom during slow-cradle spiral & launch
      const cradleAlpha =
        g.state === 'cradling' ? 0.92 : g.state === 'swooping' ? 0.36 : g.state === 'ascending' ? 0.58 : 0.0;
      g.cradleRingMat.opacity = g.opacity * cradleAlpha;
      g.cradleRing.rotation.z = time * 4.5 + g.phase;
      g.cradleRing.scale.setScalar(0.88 + rescueGlow * 0.5 + Math.sin(time * 7.5) * 0.07);

      g.cradleOuterRingMat.opacity = g.opacity * cradleAlpha * 0.72;
      g.cradleOuterRing.rotation.z = -time * 3.2 + g.phase;
      g.cradleOuterRing.scale.setScalar(0.95 + rescueGlow * 0.58 + Math.cos(time * 6.0) * 0.08);

      // Update trailing luminous spirit wisps along the helical/figure-eight wake
      g.wispHistory[0].set(g.x, g.y + 0.12, g.z);
      const wispFollow = 1 - Math.exp(-dt * (isRescuing ? 15.5 : 10.5));
      for (let t = 1; t < g.wispHistory.length; t++) {
        g.wispHistory[t].lerp(g.wispHistory[t - 1], wispFollow);
      }
      for (let t = 0; t < g.wispMeshes.length; t++) {
        const p = g.wispHistory[t];
        const frac = 1 - t / g.wispMeshes.length;
        const sway = Math.sin(time * 3.0 - t * 0.55 + g.phase) * 0.13 * (t + 1) * 0.26;
        const lift = g.state === 'ascending' ? -t * 0.12 : t * 0.14;
        g.wispMeshes[t].position.set(p.x + sway, p.y + lift, p.z - 0.08);
        g.wispMeshes[t].material.opacity = g.opacity * frac * (0.56 + rescueGlow * 0.34);
      }
    }
  }

  public getSnapshots(): AncestralGuideSnapshot[] {
    return this.guides.map((g) => ({
      id: g.id,
      x: Math.round(g.x * 100) / 100,
      y: Math.round(g.y * 100) / 100,
      z: Math.round(g.z * 100) / 100,
      state: g.state,
    }));
  }
}
