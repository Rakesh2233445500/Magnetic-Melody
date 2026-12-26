import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { PowerUpKind } from './types';
import { getStageThemeForLevel, STAGE_THEMES } from './themes';
import { buildSummitSanctuary, type SummitSanctuaryRig } from './summitSanctuary';

export interface TempleRig {
  scene: THREE.Scene;
  monkRoot: THREE.Group;
  monkScene: THREE.Object3D;
  torsoPivot: THREE.Object3D | null;
  headPivot: THREE.Object3D | null;
  leftArmPivot: THREE.Object3D | null;
  rightArmPivot: THREE.Object3D | null;
  coreOrb: THREE.Object3D | null;
  chargeRings: THREE.Mesh<THREE.TorusGeometry, THREE.MeshBasicMaterial>[];
  streakAuraRings: THREE.Mesh<THREE.TorusGeometry, THREE.MeshBasicMaterial>[];
  corniceMaterials: THREE.MeshPhysicalMaterial[];
  chargeLight: THREE.PointLight;
  daisGlowRing: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  mandalaRing: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  fieldBeam: THREE.Mesh<THREE.CylinderGeometry, THREE.ShaderMaterial>;
  spiritDome: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  godRayMats: THREE.ShaderMaterial[];
  dustPoints: THREE.Points;
  dustMat: THREE.PointsMaterial;
  dustBaseY: Float32Array;
  dustRadius: Float32Array;
  dustAngle: Float32Array;
  brazierLights: THREE.PointLight[];
  brazierFlames: THREE.Mesh[];
  // Atmospheric lighting & architecture references for smooth stage theme transitions
  hemiLight: THREE.HemisphereLight;
  sunDir: THREE.DirectionalLight;
  rimLight: THREE.DirectionalLight;
  goldRimLight: THREE.DirectionalLight;
  crystalFill: THREE.DirectionalLight;
  monkSpot: THREE.SpotLight;
  oculusSkyMat: THREE.ShaderMaterial;
  wallMat: THREE.MeshStandardMaterial;
  pillarMat: THREE.MeshStandardMaterial;
  floorMat: THREE.MeshPhysicalMaterial;
  lanternGlowMat: THREE.MeshBasicMaterial;
  // Weather particle systems (Twilight Embers & Incense Mist, Monsoon Rain Streaks, Celestial Aurora & Petals)
  emberPoints: THREE.Points;
  emberMat: THREE.PointsMaterial;
  emberBaseY: Float32Array;
  emberRadius: Float32Array;
  emberAngle: Float32Array;
  emberSpeed: Float32Array;
  incenseMistPoints: THREE.Points;
  incenseMistMat: THREE.PointsMaterial;
  incenseBaseY: Float32Array;
  incenseRadius: Float32Array;
  incenseAngle: Float32Array;
  rainLines: THREE.LineSegments;
  rainMat: THREE.LineBasicMaterial;
  rainX: Float32Array;
  rainY: Float32Array;
  rainZ: Float32Array;
  rainSpeed: Float32Array;
  monsoonMistPoints: THREE.Points;
  monsoonMistMat: THREE.PointsMaterial;
  monsoonMistBaseY: Float32Array;
  monsoonMistRadius: Float32Array;
  monsoonMistAngle: Float32Array;
  petalPoints: THREE.Points;
  petalMat: THREE.PointsMaterial;
  petalBaseY: Float32Array;
  petalRadius: Float32Array;
  petalAngle: Float32Array;
  petalPhase: Float32Array;
  auroraCurtain: THREE.Mesh<THREE.CylinderGeometry, THREE.ShaderMaterial>;
  auroraCurtainMat: THREE.ShaderMaterial;
  auroraCurtainInner: THREE.Mesh<THREE.CylinderGeometry, THREE.ShaderMaterial>;
  auroraCurtainInnerMat: THREE.ShaderMaterial;
  summitSanctuary: SummitSanctuaryRig;
  // Weather & theme transition state
  emberWeight: number;
  incenseMistWeight: number;
  rainWeight: number;
  monsoonMistWeight: number;
  petalWeight: number;
  auroraWeight: number;
  summitSanctuaryWeight: number;
  stormCloudWeight: number;
  twilightSkyWeight: number;
  rayOpacityScale: number;
  brazierBaseIntensity: number;
  corniceBaseEmissive: number;
  lightningFlash: number;
  nextLightningTimer: number;
  // Smoothed animation state for fluid meditative motion
  smoothedCharge: number;
  smoothedPulse: number;
  smoothedCurse: number;
  smoothedMult: number;
  smoothedLevelFlash: number;
  lastTime: number;
}

/**
 * Creates a crisp procedural sacred golden temple floor mandala texture
 * that glows around the monk's dais as magnetic energy is channeled.
 */
function createMandalaTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const c = size / 2;
    ctx.clearRect(0, 0, size, size);
    ctx.strokeStyle = 'rgba(255, 224, 144, 0.96)';
    ctx.shadowColor = 'rgba(255, 196, 82, 0.78)';
    ctx.shadowBlur = 12;

    // Concentric sacred rings
    for (const [r, lw] of [
      [472, 6],
      [452, 2.2],
      [432, 3.5],
      [348, 4.5],
      [320, 2.2],
      [226, 3.5],
      [182, 2.0],
    ] as Array<[number, number]>) {
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.arc(c, c, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 16-petal lotus / compass radial filigree
    ctx.lineWidth = 2.6;
    for (let i = 0; i < 16; i++) {
      const a = (Math.PI * 2 * i) / 16;
      const aNext = (Math.PI * 2 * (i + 1)) / 16;
      const aMid = (a + aNext) * 0.5;
      ctx.beginPath();
      ctx.moveTo(c + Math.cos(a) * 226, c + Math.sin(a) * 226);
      ctx.lineTo(c + Math.cos(a) * 472, c + Math.sin(a) * 472);
      ctx.stroke();

      // Double-layered lotus petal arcs between middle and outer rings
      ctx.beginPath();
      ctx.moveTo(c + Math.cos(a) * 348, c + Math.sin(a) * 348);
      ctx.quadraticCurveTo(
        c + Math.cos(aMid) * 448,
        c + Math.sin(aMid) * 448,
        c + Math.cos(aNext) * 348,
        c + Math.sin(aNext) * 348,
      );
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(c + Math.cos(a) * 320, c + Math.sin(a) * 320);
      ctx.quadraticCurveTo(
        c + Math.cos(aMid) * 392,
        c + Math.sin(aMid) * 392,
        c + Math.cos(aNext) * 320,
        c + Math.sin(aNext) * 320,
      );
      ctx.stroke();
    }

    // Inner sacred octagram star
    ctx.lineWidth = 3.2;
    for (let offset = 0; offset < 2; offset++) {
      ctx.beginPath();
      for (let i = 0; i <= 4; i++) {
        const a = (Math.PI * 2 * i) / 4 + (offset * Math.PI) / 4;
        const x = c + Math.cos(a) * 320;
        const y = c + Math.sin(a) * 320;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

/**
 * Builds the ultra-crisp 3D vertical temple shaft, high-contrast studio PMREM environment,
 * multi-layer volumetric god-rays, sacred floor mandala, bokeh dust motes, ornate dais,
 * and meditating temple monk.
 */
export async function buildTempleEnvironment(
  scene: THREE.Scene,
  renderer: THREE.WebGLRenderer,
  loader: GLTFLoader,
): Promise<TempleRig> {
  // 1. High-contrast warm-studio temple PMREM environment map for photorealistic gold, bronze, & crystal reflections
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x2a1d14);

  // Warm sandstone sanctuary bounce dome so metallic surfaces never show harsh black reflection voids
  const envWallCylinder = new THREE.Mesh(
    new THREE.CylinderGeometry(24, 24, 34, 32, 1, true),
    new THREE.MeshBasicMaterial({ color: 0x543a24, side: THREE.BackSide }),
  );
  envWallCylinder.position.y = 8;
  envScene.add(envWallCylinder);

  // Warm reflected temple floor bounce plane
  const envFloorBounce = new THREE.Mesh(
    new THREE.CircleGeometry(24, 32),
    new THREE.MeshBasicMaterial({ color: 0x6b4c2e, side: THREE.DoubleSide }),
  );
  envFloorBounce.rotation.x = -Math.PI / 2;
  envFloorBounce.position.y = -6;
  envScene.add(envFloorBounce);

  // Radiant overhead oculus skylight + concentric golden halo in env map
  const envOculus = new THREE.Mesh(
    new THREE.CircleGeometry(14.5, 48),
    new THREE.MeshBasicMaterial({ color: 0xfff8e2, side: THREE.DoubleSide }),
  );
  envOculus.position.set(0, 22, 0);
  envOculus.rotation.x = Math.PI / 2;
  envScene.add(envOculus);

  const envOculusRing = new THREE.Mesh(
    new THREE.RingGeometry(15.0, 21.5, 48),
    new THREE.MeshBasicMaterial({ color: 0xffd070, side: THREE.DoubleSide }),
  );
  envOculusRing.position.set(0, 21.8, 0);
  envOculusRing.rotation.x = Math.PI / 2;
  envScene.add(envOculusRing);

  // Crisp studio-style vertical specular softboxes (warm 24k gold, amber brazier, opal sky, sapphire accent)
  const panelColors = [
    0xffe8a6,
    0x6e543e,
    0xfff8dc,
    0x82d8ff,
    0xffbe54,
    0x5a463a,
    0xffecb2,
    0x7ea2e6,
    0xffd272,
    0x604c42,
    0xfff0c0,
    0x6b84c4,
  ];
  for (let i = 0; i < panelColors.length; i++) {
    const ang = (Math.PI * 2 * i) / panelColors.length;
    const isNarrowHighlight = i % 2 === 0;
    const panel = new THREE.Mesh(
      new THREE.PlaneGeometry(isNarrowHighlight ? 4.8 : 7.6, 24),
      new THREE.MeshBasicMaterial({ color: panelColors[i], side: THREE.DoubleSide }),
    );
    panel.position.set(Math.cos(ang) * 18.5, 8.5, Math.sin(ang) * 18.5);
    panel.lookAt(0, 8.5, 0);
    envScene.add(panel);
  }
  const envRT = pmrem.fromScene(envScene, 0.014);
  scene.environment = envRT.texture;
  pmrem.dispose();

  // Background & crisp warm-indigo temple depth haze
  scene.background = new THREE.Color(0x0d0908);
  scene.fog = new THREE.FogExp2(0x160f0c, 0.0135);

  // 2. Load PBR Textures (stone wall + floor + properly proportioned pillar UVs with max anisotropy)
  const texLoader = new THREE.TextureLoader();
  const maxAniso = Math.min(16, renderer.capabilities.getMaxAnisotropy());
  const configureTex = (tex: THREE.Texture, isSRGB: boolean, repeatX: number, repeatY: number): THREE.Texture => {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.anisotropy = maxAniso;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    if (isSRGB) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };
  const loadTex = (url: string, isSRGB: boolean, repeatX: number, repeatY: number): THREE.Texture =>
    configureTex(texLoader.load(url), isSRGB, repeatX, repeatY);

  const wallMap = loadTex('assets/textures/temple_stone_wall.webp', true, 7, 4.5);
  const wallNormal = loadTex('assets/textures/temple_stone_wall_normal.webp', false, 7, 4.5);
  const wallRough = loadTex('assets/textures/temple_stone_wall_roughness.webp', false, 7, 4.5);

  // Dedicated high-density, square-proportioned pillar stone maps (prevents 12:1 vertical UV stretch!)
  const pillarMap = configureTex(wallMap.clone(), true, 1.5, 11);
  pillarMap.needsUpdate = true;
  const pillarNormal = configureTex(wallNormal.clone(), false, 1.5, 11);
  pillarNormal.needsUpdate = true;
  const pillarRough = configureTex(wallRough.clone(), false, 1.5, 11);
  pillarRough.needsUpdate = true;

  const floorMap = loadTex('assets/textures/temple_floor.webp', true, 3.5, 3.5);
  const floorNormal = loadTex('assets/textures/temple_floor_normal.webp', false, 3.5, 3.5);
  const floorRough = loadTex('assets/textures/temple_floor_roughness.webp', false, 3.5, 3.5);

  // 3. Vertical Temple Shaft Walls (cylindrical masonry chamber with crisp carved stone relief)
  const shaftRadius = 11.2;
  const shaftHeight = 38;
  const wallMat = new THREE.MeshStandardMaterial({
    map: wallMap,
    normalMap: wallNormal,
    normalScale: new THREE.Vector2(2.05, 2.05),
    roughnessMap: wallRough,
    roughness: 0.78,
    metalness: 0.12,
    envMapIntensity: 1.22,
    side: THREE.BackSide,
  });
  const shaftMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(shaftRadius, shaftRadius, shaftHeight, 72, 1, true),
    wallMat,
  );
  shaftMesh.position.y = shaftHeight / 2 - 0.5;
  shaftMesh.receiveShadow = true;
  scene.add(shaftMesh);

  // Polished Temple Stone Floor with crisp clearcoat reflection for warm-gold & oculus bounce
  const floorMat = new THREE.MeshPhysicalMaterial({
    map: floorMap,
    normalMap: floorNormal,
    normalScale: new THREE.Vector2(1.75, 1.75),
    roughnessMap: floorRough,
    roughness: 0.38,
    metalness: 0.24,
    clearcoat: 0.42,
    clearcoatRoughness: 0.22,
    envMapIntensity: 1.45,
  });
  const floorMesh = new THREE.Mesh(new THREE.CircleGeometry(shaftRadius + 0.4, 72), floorMat);
  floorMesh.rotation.x = -Math.PI / 2;
  floorMesh.position.y = 0;
  floorMesh.receiveShadow = true;
  scene.add(floorMesh);

  // 4. Eight Sculpted Stone-and-Gold Temple Pillars + Carved Cornice Rings + Warm Flickering Braziers
  const pillarMat = new THREE.MeshStandardMaterial({
    map: pillarMap,
    normalMap: pillarNormal,
    normalScale: new THREE.Vector2(2.1, 2.1),
    roughnessMap: pillarRough,
    roughness: 0.72,
    metalness: 0.12,
    envMapIntensity: 1.25,
    color: 0xe2ccb0,
  });
  const goldTrimMat = new THREE.MeshPhysicalMaterial({
    color: 0xf0c25c,
    metalness: 0.98,
    roughness: 0.18,
    clearcoat: 0.78,
    clearcoatRoughness: 0.1,
    envMapIntensity: 1.95,
  });
  const lanternGlowMat = new THREE.MeshBasicMaterial({ color: 0xffd87c });

  const pillarGeo = new THREE.CylinderGeometry(0.68, 0.84, shaftHeight, 36);
  const capitalGeo = new THREE.CylinderGeometry(1.18, 0.72, 0.92, 28);
  const collarRingGeo = new THREE.TorusGeometry(0.82, 0.085, 16, 40);
  const plinthGeo = new THREE.CylinderGeometry(1.12, 1.28, 0.65, 28);
  const brazierLights: THREE.PointLight[] = [];
  const brazierFlames: THREE.Mesh[] = [];

  for (let i = 0; i < 8; i++) {
    const ang = (Math.PI * 2 * i) / 8 + Math.PI / 8;
    const px = Math.cos(ang) * (shaftRadius - 0.85);
    const pz = Math.sin(ang) * (shaftRadius - 0.85);

    const pillar = new THREE.Mesh(pillarGeo, pillarMat);
    pillar.position.set(px, shaftHeight / 2, pz);
    pillar.castShadow = true;
    pillar.receiveShadow = true;
    scene.add(pillar);

    // Sculpted stone plinth base + gilded trim collar
    const plinth = new THREE.Mesh(plinthGeo, pillarMat);
    plinth.position.set(px, 0.32, pz);
    plinth.receiveShadow = true;
    scene.add(plinth);

    const baseCollar = new THREE.Mesh(collarRingGeo, goldTrimMat);
    baseCollar.rotation.x = Math.PI / 2;
    baseCollar.position.set(px, 0.68, pz);
    baseCollar.scale.setScalar(1.15);
    scene.add(baseCollar);

    // Tiered gold bands & sculpted capitals along each pillar
    for (const h of [6.5, 13.5, 20.5, 27.5]) {
      const band = new THREE.Mesh(capitalGeo, goldTrimMat);
      band.position.set(px, h, pz);
      scene.add(band);

      const lowerTrim = new THREE.Mesh(collarRingGeo, goldTrimMat);
      lowerTrim.rotation.x = Math.PI / 2;
      lowerTrim.position.set(px, h - 0.54, pz);
      scene.add(lowerTrim);
    }

    // Warm recessed sanctuary braziers on visible rear/side pillars
    if (pz < 4.5) {
      const lx = Math.cos(ang) * (shaftRadius - 1.55);
      const lz = Math.sin(ang) * (shaftRadius - 1.55);
      for (const h of [4.2, 11.2, 18.2]) {
        const cup = new THREE.Mesh(
          new THREE.CylinderGeometry(0.34, 0.16, 0.3, 18),
          goldTrimMat,
        );
        cup.position.set(lx, h - 0.12, lz);
        scene.add(cup);

        const flame = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 12), lanternGlowMat);
        flame.scale.set(0.85, 1.4, 0.85);
        flame.position.set(lx, h + 0.09, lz);
        scene.add(flame);
        brazierFlames.push(flame);
      }
      // Keep total visible PointLight/SpotLight nodes <= 4 (2 braziers + monkSpot + chargeLight)
      if ((i === 4 || i === 6) && brazierLights.length < 2) {
        const pt = new THREE.PointLight(0xffaa48, 28, 26, 1.65);
        pt.position.set(lx, 5.8, lz);
        scene.add(pt);
        brazierLights.push(pt);
      }
    }
  }

  // Carved horizontal cornice rings receding up the shaft (each pulses gold sequentially on Level-Up!)
  const corniceMaterials: THREE.MeshPhysicalMaterial[] = [];
  for (const y of [6.5, 13.5, 20.5, 27.5]) {
    const cMat = goldTrimMat.clone();
    cMat.emissive = new THREE.Color(0xffc048);
    cMat.emissiveIntensity = 0.04;
    corniceMaterials.push(cMat);
    const cornice = new THREE.Mesh(
      new THREE.TorusGeometry(shaftRadius - 0.25, 0.32, 18, 84),
      cMat,
    );
    cornice.rotation.x = Math.PI / 2;
    cornice.position.y = y;
    scene.add(cornice);
  }

  // Ornate gilded oculus rim + animated multi-stage Oculus Sky Portal shader at the top of the shaft
  const oculusRim = new THREE.Mesh(
    new THREE.TorusGeometry(7.35, 0.42, 18, 72),
    goldTrimMat,
  );
  oculusRim.rotation.x = Math.PI / 2;
  oculusRim.position.y = 33.4;
  scene.add(oculusRim);

  const oculusSkyMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uInnerColor: { value: new THREE.Color(STAGE_THEMES.sunlit.skyInnerColor) },
      uOuterColor: { value: new THREE.Color(STAGE_THEMES.sunlit.skyOuterColor) },
      uTwilight: { value: 0 },
      uAurora: { value: 0 },
      uStorm: { value: 0 },
      uLightning: { value: 0 },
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
      uniform vec3 uInnerColor;
      uniform vec3 uOuterColor;
      uniform float uTwilight;
      uniform float uAurora;
      uniform float uStorm;
      uniform float uLightning;
      varying vec2 vUv;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      void main() {
        vec2 c = vUv - 0.5;
        float r = length(c) * 2.0;
        vec3 col = mix(uInnerColor, uOuterColor, smoothstep(0.05, 0.98, r));

        // Twilight Incense Sanctuary: glowing molten dusk horizon & drifting velvet incense clouds
        if (uTwilight > 0.01) {
          float tw1 = sin(c.x * 8.5 + uTime * 0.35) * cos(c.y * 7.0 - uTime * 0.25);
          float tw2 = sin((c.x - c.y) * 12.0 + uTime * 0.48);
          float duskCloud = smoothstep(-0.25, 0.85, tw1 * 0.55 + tw2 * 0.45);
          vec3 duskAmber = vec3(1.0, 0.48, 0.24);
          vec3 duskPlum = vec3(0.32, 0.06, 0.42);
          vec3 twCol = mix(duskPlum, duskAmber, duskCloud * (1.0 - r * 0.55));
          float zenithGlow = exp(-r * r * 2.4);
          twCol += vec3(1.0, 0.62, 0.34) * zenithGlow * 0.55;
          col = mix(col, twCol, uTwilight * 0.78);
        }

        // Monsoon brooding thunderheads & dramatic branching lightning arcs
        if (uStorm > 0.01) {
          float w1 = sin(c.x * 11.5 + uTime * 0.75) * cos(c.y * 9.5 - uTime * 0.55);
          float w2 = sin((c.x + c.y) * 17.0 - uTime * 1.05);
          float w3 = cos((c.x * 14.0 - c.y * 12.0) + uTime * 0.65);
          float clouds = smoothstep(-0.35, 0.72, w1 * 0.48 + w2 * 0.32 + w3 * 0.2);
          vec3 stormDark = vec3(0.03, 0.09, 0.16);
          vec3 stormRim = vec3(0.36, 0.74, 0.94);
          vec3 stormCol = mix(stormDark, stormRim, clouds * 0.68);
          col = mix(col, stormCol, uStorm * 0.82);
          // Electric forked lightning flash cutting across the storm oculus
          float boltA = exp(-abs(c.x + sin(c.y * 15.0 + uTime * 4.0) * 0.09) * 34.0);
          float boltB = exp(-abs((c.x - 0.14) - cos(c.y * 19.0 - uTime * 3.0) * 0.07) * 44.0);
          float bolt = clamp(boltA + boltB * 0.75, 0.0, 1.0);
          col += vec3(0.76, 0.96, 1.0) * uLightning * (0.65 + bolt * 1.65);
        }

        // Celestial Aurora Summit: deep cosmic starfield + multi-band emerald/cyan/violet/gold aurora
        if (uAurora > 0.01) {
          vec2 grid = floor(vUv * 48.0);
          vec2 f = fract(vUv * 48.0) - 0.5;
          float rnd = hash21(grid);
          float star = step(0.92, rnd) * smoothstep(0.3, 0.02, length(f)) * (0.5 + 0.5 * sin(uTime * 3.8 + rnd * 45.0));
          float bandA = exp(-pow((c.y + 0.14 * sin(c.x * 7.8 + uTime * 0.9)) * 5.8, 2.0));
          float bandB = exp(-pow((c.y - 0.18 + 0.15 * cos(c.x * 6.4 - uTime * 0.7)) * 6.8, 2.0));
          float bandC = exp(-pow((c.y + 0.22 + 0.1 * sin(c.x * 10.2 + uTime * 1.15)) * 8.5, 2.0));
          vec3 auroraCol =
            vec3(0.22, 1.0, 0.82) * bandA * 0.95 +
            vec3(0.76, 0.44, 1.0) * bandB * 0.82 +
            vec3(1.0, 0.88, 0.45) * bandC * 0.48;
          vec3 deepSpace = vec3(0.02, 0.03, 0.14);
          col = mix(col, deepSpace + auroraCol + vec3(1.0, 0.96, 0.86) * star * 1.65, uAurora);
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
    side: THREE.DoubleSide,
  });
  const oculusDisc = new THREE.Mesh(
    new THREE.CircleGeometry(7.25, 56),
    oculusSkyMat,
  );
  oculusDisc.position.y = 33.6;
  oculusDisc.rotation.x = Math.PI / 2;
  scene.add(oculusDisc);

  // 5. Cinematic Multi-Layer Volumetric God-Ray Light Shafts streaming from the top oculus
  const makeGodRayMat = (
    colorTopHex: number,
    colorBottomHex: number,
    opacity: number,
    speed: number,
    fresnelPow: number,
  ): THREE.ShaderMaterial =>
    new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uColorTop: { value: new THREE.Color(colorTopHex) },
        uColorBottom: { value: new THREE.Color(colorBottomHex) },
        uOpacity: { value: opacity },
        uSpeed: { value: speed },
        uFresnelPow: { value: fresnelPow },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        varying vec3 vNormal;
        varying vec3 vViewDir;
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
        uniform vec3 uColorTop;
        uniform vec3 uColorBottom;
        uniform float uOpacity;
        uniform float uSpeed;
        uniform float uFresnelPow;
        varying vec2 vUv;
        varying vec3 vNormal;
        varying vec3 vViewDir;
        void main() {
          // Soft edge-free cylindrical volume falloff
          float ndotv = abs(dot(vNormal, vViewDir));
          float fresnel = pow(smoothstep(0.06, 1.0, ndotv), uFresnelPow);

          // Atmospheric vertical attenuation: bright near oculus, soft near floor
          float verticalFade = smoothstep(0.0, 0.34, vUv.y) * smoothstep(1.0, 0.56, vUv.y);

          // Multi-harmonic drifting sunbeam shafts + crisp fine light ribs + subtle incense mist undulation
          float rayA = 0.5 + 0.5 * sin(vUv.x * 31.4159 + uTime * uSpeed);
          float rayB = 0.5 + 0.5 * cos(vUv.x * 18.8496 - uTime * uSpeed * 0.65 + vUv.y * 2.4);
          float rayFine = 0.5 + 0.5 * sin(vUv.x * 62.8318 + uTime * uSpeed * 1.15 - vUv.y * 1.4);
          float mist = 0.84 + 0.16 * sin(vUv.y * 9.0 - uTime * 0.45 + vUv.x * 6.2831);
          float streaks = mix(0.42, 1.0, rayA * 0.5 + rayB * 0.32 + rayFine * 0.18) * mist;

          vec3 col = mix(uColorBottom, uColorTop, smoothstep(0.15, 0.9, vUv.y));
          float alpha = fresnel * verticalFade * streaks * uOpacity;
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });

  const godRayMats: THREE.ShaderMaterial[] = [];
  const mainRayMat = makeGodRayMat(0xfff1c4, 0xffc668, 0.115, 0.28, 3.3);
  const innerRayMat = makeGodRayMat(0xfff8dc, 0xffe09a, 0.09, -0.42, 3.5);
  const accentRayMat = makeGodRayMat(0xd4ecff, 0x9ecbff, 0.052, 0.22, 3.1);
  const outerHazeMat = makeGodRayMat(0xffe4a6, 0x7088c8, 0.044, 0.14, 2.5);
  godRayMats.push(mainRayMat, innerRayMat, accentRayMat, outerHazeMat);

  const mainRay = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 7.6, 33, 44, 1, true), mainRayMat);
  mainRay.position.set(0, 16.8, -0.5);
  scene.add(mainRay);

  const innerRay = new THREE.Mesh(new THREE.CylinderGeometry(1.65, 4.1, 33, 36, 1, true), innerRayMat);
  innerRay.position.set(0.2, 16.8, -0.3);
  scene.add(innerRay);

  const accentRay = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 5.4, 33, 36, 1, true), accentRayMat);
  accentRay.position.set(-0.6, 16.8, -0.9);
  accentRay.rotation.z = 0.055;
  scene.add(accentRay);

  const outerHaze = new THREE.Mesh(new THREE.CylinderGeometry(5.8, 9.6, 33, 44, 1, true), outerHazeMat);
  outerHaze.position.set(0, 17.2, -0.4);
  scene.add(outerHaze);

  // 6. Cinematic High-Fidelity Temple Lighting (4096px tight PCF shadows + sculptural rim separation)
  const hemi = new THREE.HemisphereLight(0xffe6ba, 0x26203a, 1.28);
  scene.add(hemi);

  const maxTexSize = renderer.capabilities.maxTextureSize || 2048;
  const shadowRes = Math.min(2048, maxTexSize);

  const sunDir = new THREE.DirectionalLight(0xffedc4, 3.25);
  sunDir.position.set(3.6, 29, 5.8);
  sunDir.castShadow = true;
  sunDir.shadow.mapSize.set(shadowRes, shadowRes);
  sunDir.shadow.radius = 2.0;
  sunDir.shadow.camera.near = 3;
  sunDir.shadow.camera.far = 38;
  sunDir.shadow.camera.left = -8.4;
  sunDir.shadow.camera.right = 8.4;
  sunDir.shadow.camera.top = 16.8;
  sunDir.shadow.camera.bottom = -2.2;
  sunDir.shadow.bias = -0.00022;
  sunDir.shadow.normalBias = 0.016;
  scene.add(sunDir);

  // Crisp moonlight-sapphire rim light from behind-left for dramatic 3D silhouette separation on bells & monk
  const rimLight = new THREE.DirectionalLight(0x8ab2ff, 1.55);
  rimLight.position.set(-7.5, 11.5, -8.8);
  scene.add(rimLight);

  // Warm celestial gold rim light from behind-right to kiss the monk's shoulders & bell crowns
  const goldRimLight = new THREE.DirectionalLight(0xffd27d, 1.45);
  goldRimLight.position.set(7.8, 10.5, -7.8);
  scene.add(goldRimLight);

  // Subtle turquoise crystal accent bounce from right-high so crystal chimes catch prismatic highlights
  const crystalFill = new THREE.DirectionalLight(0xa4eeff, 0.92);
  crystalFill.position.set(8.5, 15, -3.5);
  scene.add(crystalFill);

  // Sculpted warm front-fill spotlight illuminating the meditating monk without blowing out highlights
  const monkSpot = new THREE.SpotLight(0xffd488, 13.8, 24, Math.PI / 4.2, 0.64, 1.55);
  monkSpot.position.set(0, 11.0, 7.8);
  monkSpot.target.position.set(0, 1.85, 0);
  scene.add(monkSpot);
  scene.add(monkSpot.target);

  // 7. Load Ornate Dais & Serene Temple Monk GLBs
  const [daisGltf, monkGltf] = await Promise.all([
    loader.loadAsync('assets/models/dais.glb'),
    loader.loadAsync('assets/models/monk.glb'),
  ]);

  const applyMaxAniso = (mat: THREE.MeshStandardMaterial) => {
    for (const tex of [mat.map, mat.normalMap, mat.roughnessMap, mat.metalnessMap, mat.emissiveMap]) {
      if (tex) {
        tex.anisotropy = maxAniso;
        tex.needsUpdate = true;
      }
    }
  };

  const daisScene = daisGltf.scene;
  const daisBox = new THREE.Box3().setFromObject(daisScene);
  daisScene.position.y = -daisBox.min.y;
  daisScene.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const m = obj as THREE.Mesh;
      m.castShadow = true;
      m.receiveShadow = true;
      const mat = m.material as THREE.MeshStandardMaterial;
      if (mat && mat.isMeshStandardMaterial) {
        applyMaxAniso(mat);
        // Prevent washed-out white glare on the carved dais stone while keeping crisp gold highlights
        mat.envMapIntensity = mat.metalness > 0.5 ? 1.55 : 1.22;
        if (mat.roughness < 0.35 && mat.metalness < 0.5) {
          mat.roughness = 0.44;
        }
        if (mat.emissiveIntensity && mat.emissiveIntensity > 0.35) {
          mat.emissiveIntensity = 0.32;
        }
      }
    }
  });
  scene.add(daisScene);
  const daisTopY = new THREE.Box3().setFromObject(daisScene).max.y;

  // Glowing sacred temple floor mandala circling the dais (1024px ultra-crisp)
  const mandalaTex = createMandalaTexture(maxAniso);
  const mandalaRing = new THREE.Mesh(
    new THREE.PlaneGeometry(10.8, 10.8),
    new THREE.MeshBasicMaterial({
      map: mandalaTex,
      color: 0xffcf6e,
      transparent: true,
      opacity: 0.24,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  mandalaRing.rotation.x = -Math.PI / 2;
  mandalaRing.position.y = 0.03;
  scene.add(mandalaRing);

  const monkRoot = new THREE.Group();
  monkRoot.name = 'MonkContainer';
  const monkScene = monkGltf.scene;
  const monkBox = new THREE.Box3().setFromObject(monkScene);
  const monkHeight = monkBox.max.y - monkBox.min.y;
  const targetMonkHeight = 2.48;
  const monkScale = monkHeight > 0 ? targetMonkHeight / monkHeight : 1;
  monkScene.scale.setScalar(monkScale);
  const scaledBox = new THREE.Box3().setFromObject(monkScene);
  monkScene.position.y = -scaledBox.min.y;

  monkScene.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const m = obj as THREE.Mesh;
      m.castShadow = true;
      m.receiveShadow = true;
      const mat = m.material as THREE.MeshStandardMaterial;
      if (mat && mat.isMeshStandardMaterial && !m.name.includes('MagneticCoreOrb')) {
        applyMaxAniso(mat);
        mat.envMapIntensity = mat.metalness > 0.5 ? 1.5 : 1.25;
        // Preserve crisp fabric/skin shading on the monk so robes don't blow out under bloom
        if (mat.emissiveIntensity && mat.emissiveIntensity > 0.45) {
          mat.emissiveIntensity = 0.38;
        }
      }
    }
  });
  monkRoot.add(monkScene);
  monkRoot.position.set(0, daisTopY + 0.14, 0);
  scene.add(monkRoot);

  const torsoPivot = monkScene.getObjectByName('TorsoPivot') ?? null;
  const headPivot = monkScene.getObjectByName('HeadPivot') ?? null;
  const leftArmPivot = monkScene.getObjectByName('LeftArmPivot') ?? null;
  const rightArmPivot = monkScene.getObjectByName('RightArmPivot') ?? null;
  const coreOrb = monkScene.getObjectByName('MagneticCoreOrb') ?? null;

  // 8. Four Orbiting Magnetic Energy Rings & Vertical Magnetic Field Ribbon around Monk
  const chargeRings: THREE.Mesh<THREE.TorusGeometry, THREE.MeshBasicMaterial>[] = [];
  const ringConfigs = [
    { r: 1.12, tube: 0.026, y: 0.74, color: 0xffd05c },
    { r: 1.58, tube: 0.022, y: 0.96, color: 0xffe8a6 },
    { r: 2.08, tube: 0.018, y: 0.52, color: 0x7ab8ff },
    { r: 2.52, tube: 0.014, y: 1.12, color: 0x9ef4ff },
  ];
  for (const cfg of ringConfigs) {
    const mesh = new THREE.Mesh(
      new THREE.TorusGeometry(cfg.r, cfg.tube, 16, 96),
      new THREE.MeshBasicMaterial({
        color: cfg.color,
        transparent: true,
        opacity: 0.32,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    mesh.rotation.x = Math.PI / 2;
    mesh.position.y = cfg.y;
    monkRoot.add(mesh);
    chargeRings.push(mesh);
  }

  // Dedicated 3D Streak Multiplier Aura Rings around the monk (ignite progressively at x2, x3, x4, x5)
  const streakAuraRings: THREE.Mesh<THREE.TorusGeometry, THREE.MeshBasicMaterial>[] = [];
  const streakConfigs = [
    { r: 1.82, tube: 0.032, y: 1.32, color: 0xffd25c }, // x2 Warm Gold
    { r: 2.26, tube: 0.028, y: 1.62, color: 0x7cf4ff }, // x3 Radiant Cyan
    { r: 2.68, tube: 0.026, y: 1.92, color: 0xcfa4ff }, // x4 Royal Violet
    { r: 3.08, tube: 0.034, y: 2.24, color: 0xfff5c0 }, // x5 Transcendent Crown
  ];
  for (const cfg of streakConfigs) {
    const auraMesh = new THREE.Mesh(
      new THREE.TorusGeometry(cfg.r, cfg.tube, 14, 96),
      new THREE.MeshBasicMaterial({
        color: cfg.color,
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    auraMesh.rotation.x = Math.PI / 2;
    auraMesh.position.y = cfg.y;
    auraMesh.visible = false;
    monkRoot.add(auraMesh);
    streakAuraRings.push(auraMesh);
  }

  const daisGlowRing = new THREE.Mesh(
    new THREE.RingGeometry(1.52, 2.62, 72),
    new THREE.MeshBasicMaterial({
      color: 0xffcc5c,
      transparent: true,
      opacity: 0.2,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  daisGlowRing.rotation.x = -Math.PI / 2;
  daisGlowRing.position.y = daisTopY + 0.03;
  scene.add(daisGlowRing);

  // Vertical magnetic field aura cylinder with rising helical energy waves
  const fieldBeamMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uCharge: { value: 0 },
      uColorGold: { value: new THREE.Color(0xffce62) },
      uColorIndigo: { value: new THREE.Color(0x76c2ff) },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;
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
      uniform float uCharge;
      uniform vec3 uColorGold;
      uniform vec3 uColorIndigo;
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        float edge = pow(1.0 - abs(dot(vNormal, vViewDir)), 1.65);
        float waves = 0.5 + 0.5 * sin(vUv.y * 28.0 - uTime * 8.5 + vUv.x * 12.566);
        float ribbons = 0.65 + 0.35 * sin(vUv.x * 37.699 + uTime * 2.4);
        float vFade = smoothstep(0.0, 0.14, vUv.y) * smoothstep(1.0, 0.22, vUv.y);
        vec3 col = mix(uColorGold, uColorIndigo, vUv.y * 0.48);
        float alpha = edge * vFade * ribbons * (0.04 + uCharge * (0.26 + waves * 0.17));
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const fieldBeam = new THREE.Mesh(
    new THREE.CylinderGeometry(3.0, 1.42, 16, 44, 1, true),
    fieldBeamMat,
  );
  fieldBeam.position.set(0, 8.5, 0);
  scene.add(fieldBeam);

  // 3D Fresnel Spirit Blessing Aura Dome around the monk (visible when a spirit power-up is active)
  const spiritDomeMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0 },
      uColor: { value: new THREE.Color(0x52ffb8) },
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
      uniform vec3 uColor;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec2 vUv;
      void main() {
        float rim = pow(1.0 - abs(dot(vNormal, vViewDir)), 2.1);
        float pulse = 0.78 + 0.22 * sin(vUv.y * 18.0 - uTime * 5.2);
        float alpha = (rim * 0.85 + 0.08) * pulse * uOpacity;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const spiritDome = new THREE.Mesh(new THREE.SphereGeometry(2.65, 36, 28), spiritDomeMat);
  spiritDome.position.set(0, daisTopY + 1.45, 0);
  spiritDome.visible = false;
  scene.add(spiritDome);

  const chargeLight = new THREE.PointLight(0xffcb5c, 6.5, 16, 1.6);
  chargeLight.position.set(0, daisTopY + 1.35, 0.75);
  scene.add(chargeLight);

  // 9. 420 Floating Golden & Pearlescent Bokeh Dust Motes swirling gently in the sunbeam shaft
  const dustCount = 420;
  const dustPositions = new Float32Array(dustCount * 3);
  const dustBaseY = new Float32Array(dustCount);
  const dustRadius = new Float32Array(dustCount);
  const dustAngle = new Float32Array(dustCount);
  for (let i = 0; i < dustCount; i++) {
    const r = Math.sqrt(Math.random()) * 8.4;
    const ang = Math.random() * Math.PI * 2;
    const y = 0.6 + Math.random() * 23;
    dustRadius[i] = r;
    dustAngle[i] = ang;
    dustBaseY[i] = y;
    dustPositions[i * 3] = Math.cos(ang) * r;
    dustPositions[i * 3 + 1] = y;
    dustPositions[i * 3 + 2] = Math.sin(ang) * r;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));

  const dustCanvas = document.createElement('canvas');
  dustCanvas.width = 64;
  dustCanvas.height = 64;
  const dctx = dustCanvas.getContext('2d');
  if (dctx) {
    const g = dctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,252,232,1)');
    g.addColorStop(0.28, 'rgba(255,232,162,0.78)');
    g.addColorStop(0.62, 'rgba(255,204,104,0.22)');
    g.addColorStop(1, 'rgba(255,180,72,0)');
    dctx.fillStyle = g;
    dctx.fillRect(0, 0, 64, 64);
  }
  const dustTex = new THREE.CanvasTexture(dustCanvas);
  dustTex.colorSpace = THREE.SRGBColorSpace;

  const dustMat = new THREE.PointsMaterial({
    size: 0.16,
    color: 0xffe8b0,
    map: dustTex,
    transparent: true,
    opacity: 0.78,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const dustPoints = new THREE.Points(dustGeo, dustMat);
  scene.add(dustPoints);

  // 10. Atmospheric Stage Weather Systems (smoothly blended across Levels 11-50+)
  // 10a. Twilight Incense & Ember Sanctuary: Rising glowing embers (Levels 11-25)
  const emberCount = 360;
  const emberPositions = new Float32Array(emberCount * 3);
  const emberColors = new Float32Array(emberCount * 3);
  const emberBaseY = new Float32Array(emberCount);
  const emberRadius = new Float32Array(emberCount);
  const emberAngle = new Float32Array(emberCount);
  const emberSpeed = new Float32Array(emberCount);
  const emberColA = new THREE.Color(0xff6822);
  const emberColB = new THREE.Color(0xffba52);
  const emberColC = new THREE.Color(0xe068ff);
  for (let i = 0; i < emberCount; i++) {
    const r = 1.2 + Math.sqrt(Math.random()) * 8.2;
    const ang = Math.random() * Math.PI * 2;
    const y = Math.random() * 25;
    emberRadius[i] = r;
    emberAngle[i] = ang;
    emberBaseY[i] = y;
    emberSpeed[i] = 1.75 + Math.random() * 2.65;
    emberPositions[i * 3] = Math.cos(ang) * r;
    emberPositions[i * 3 + 1] = y;
    emberPositions[i * 3 + 2] = Math.sin(ang) * r;
    const c = i % 5 === 0 ? emberColC : i % 2 === 0 ? emberColA : emberColB;
    emberColors[i * 3] = c.r;
    emberColors[i * 3 + 1] = c.g;
    emberColors[i * 3 + 2] = c.b;
  }
  const emberGeo = new THREE.BufferGeometry();
  emberGeo.setAttribute('position', new THREE.BufferAttribute(emberPositions, 3));
  emberGeo.setAttribute('color', new THREE.BufferAttribute(emberColors, 3));
  const emberMat = new THREE.PointsMaterial({
    size: 0.32,
    map: dustTex,
    vertexColors: true,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const emberPoints = new THREE.Points(emberGeo, emberMat);
  emberPoints.visible = false;
  scene.add(emberPoints);

  // 10a-ii. Twilight Incense Mist: Lush drifting violet-amber incense wisps (Levels 11-25)
  const incenseCount = 150;
  const incensePositions = new Float32Array(incenseCount * 3);
  const incenseColors = new Float32Array(incenseCount * 3);
  const incenseBaseY = new Float32Array(incenseCount);
  const incenseRadius = new Float32Array(incenseCount);
  const incenseAngle = new Float32Array(incenseCount);
  const incColA = new THREE.Color(0xc864ff);
  const incColB = new THREE.Color(0xff8e54);
  for (let i = 0; i < incenseCount; i++) {
    const r = 1.8 + Math.sqrt(Math.random()) * 7.6;
    const ang = Math.random() * Math.PI * 2;
    const y = 0.4 + Math.random() * 20;
    incenseRadius[i] = r;
    incenseAngle[i] = ang;
    incenseBaseY[i] = y;
    incensePositions[i * 3] = Math.cos(ang) * r;
    incensePositions[i * 3 + 1] = y;
    incensePositions[i * 3 + 2] = Math.sin(ang) * r;
    const c = i % 2 === 0 ? incColA : incColB;
    incenseColors[i * 3] = c.r;
    incenseColors[i * 3 + 1] = c.g;
    incenseColors[i * 3 + 2] = c.b;
  }
  const incenseGeo = new THREE.BufferGeometry();
  incenseGeo.setAttribute('position', new THREE.BufferAttribute(incensePositions, 3));
  incenseGeo.setAttribute('color', new THREE.BufferAttribute(incenseColors, 3));
  const incenseMistMat = new THREE.PointsMaterial({
    size: 1.9,
    map: dustTex,
    vertexColors: true,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const incenseMistPoints = new THREE.Points(incenseGeo, incenseMistMat);
  incenseMistPoints.visible = false;
  scene.add(incenseMistPoints);

  // 10b. Monsoon Mist & Thunder Shaft: Dense wind-swept falling rain streaks (Levels 26-40)
  const rainCount = 820;
  const rainPositions = new Float32Array(rainCount * 6); // 2 vertices per streak
  const rainX = new Float32Array(rainCount);
  const rainY = new Float32Array(rainCount);
  const rainZ = new Float32Array(rainCount);
  const rainSpeed = new Float32Array(rainCount);
  for (let i = 0; i < rainCount; i++) {
    const r = Math.sqrt(Math.random()) * 9.8;
    const ang = Math.random() * Math.PI * 2;
    const x = Math.cos(ang) * r;
    const z = Math.sin(ang) * r;
    const y = 0.4 + Math.random() * 27;
    rainX[i] = x;
    rainY[i] = y;
    rainZ[i] = z;
    rainSpeed[i] = 21.0 + Math.random() * 14.0;
    const streakLen = 1.45 + (i % 4) * 0.25;
    const idx = i * 6;
    rainPositions[idx] = x;
    rainPositions[idx + 1] = y;
    rainPositions[idx + 2] = z;
    rainPositions[idx + 3] = x - 0.22;
    rainPositions[idx + 4] = y - streakLen;
    rainPositions[idx + 5] = z;
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
  const rainMat = new THREE.LineBasicMaterial({
    color: 0xb6eeff,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const rainLines = new THREE.LineSegments(rainGeo, rainMat);
  rainLines.visible = false;
  scene.add(rainLines);

  // 10b-ii. Monsoon Low-Lying Floor & Pillar Mist Spray (Levels 26-40)
  const monsoonMistCount = 120;
  const monsoonMistPositions = new Float32Array(monsoonMistCount * 3);
  const monsoonMistColors = new Float32Array(monsoonMistCount * 3);
  const monsoonMistBaseY = new Float32Array(monsoonMistCount);
  const monsoonMistRadius = new Float32Array(monsoonMistCount);
  const monsoonMistAngle = new Float32Array(monsoonMistCount);
  const mistColA = new THREE.Color(0x52c8e8);
  const mistColB = new THREE.Color(0xa6e8ff);
  for (let i = 0; i < monsoonMistCount; i++) {
    const r = 2.4 + Math.sqrt(Math.random()) * 7.6;
    const ang = Math.random() * Math.PI * 2;
    const y = 0.35 + Math.random() * 10.5;
    monsoonMistRadius[i] = r;
    monsoonMistAngle[i] = ang;
    monsoonMistBaseY[i] = y;
    monsoonMistPositions[i * 3] = Math.cos(ang) * r;
    monsoonMistPositions[i * 3 + 1] = y;
    monsoonMistPositions[i * 3 + 2] = Math.sin(ang) * r;
    const c = i % 2 === 0 ? mistColA : mistColB;
    monsoonMistColors[i * 3] = c.r;
    monsoonMistColors[i * 3 + 1] = c.g;
    monsoonMistColors[i * 3 + 2] = c.b;
  }
  const monsoonMistGeo = new THREE.BufferGeometry();
  monsoonMistGeo.setAttribute('position', new THREE.BufferAttribute(monsoonMistPositions, 3));
  monsoonMistGeo.setAttribute('color', new THREE.BufferAttribute(monsoonMistColors, 3));
  const monsoonMistMat = new THREE.PointsMaterial({
    size: 2.35,
    map: dustTex,
    vertexColors: true,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const monsoonMistPoints = new THREE.Points(monsoonMistGeo, monsoonMistMat);
  monsoonMistPoints.visible = false;
  scene.add(monsoonMistPoints);

  // 10c. Celestial Aurora Summit: Floating luminous starlight petals (Levels 41-50+)
  // Dedicated soft 4-point starlight-petal sprite texture so Celestial feels distinct from circular dust
  const petalCanvas = document.createElement('canvas');
  petalCanvas.width = 64;
  petalCanvas.height = 64;
  const pctx = petalCanvas.getContext('2d');
  if (pctx) {
    pctx.clearRect(0, 0, 64, 64);
    const cg = pctx.createRadialGradient(32, 32, 0, 32, 32, 26);
    cg.addColorStop(0, 'rgba(255,255,255,1)');
    cg.addColorStop(0.32, 'rgba(235,255,250,0.85)');
    cg.addColorStop(0.7, 'rgba(180,230,255,0.22)');
    cg.addColorStop(1, 'rgba(180,230,255,0)');
    pctx.fillStyle = cg;
    pctx.fillRect(0, 0, 64, 64);
    // Crisp 4-point starlight diamond flare
    pctx.fillStyle = 'rgba(255,255,255,0.92)';
    pctx.beginPath();
    pctx.moveTo(32, 4);
    pctx.quadraticCurveTo(35, 29, 60, 32);
    pctx.quadraticCurveTo(35, 35, 32, 60);
    pctx.quadraticCurveTo(29, 35, 4, 32);
    pctx.quadraticCurveTo(29, 29, 32, 4);
    pctx.fill();
  }
  const petalTex = new THREE.CanvasTexture(petalCanvas);
  petalTex.colorSpace = THREE.SRGBColorSpace;

  const petalCount = 400;
  const petalPositions = new Float32Array(petalCount * 3);
  const petalColors = new Float32Array(petalCount * 3);
  const petalBaseY = new Float32Array(petalCount);
  const petalRadius = new Float32Array(petalCount);
  const petalAngle = new Float32Array(petalCount);
  const petalPhase = new Float32Array(petalCount);
  const petalColA = new THREE.Color(0xfff2b2);
  const petalColB = new THREE.Color(0x52ffe2);
  const petalColC = new THREE.Color(0xdca8ff);
  for (let i = 0; i < petalCount; i++) {
    const r = Math.sqrt(Math.random()) * 9.4;
    const ang = Math.random() * Math.PI * 2;
    const y = 0.6 + Math.random() * 26;
    petalRadius[i] = r;
    petalAngle[i] = ang;
    petalBaseY[i] = y;
    petalPhase[i] = Math.random() * Math.PI * 2;
    petalPositions[i * 3] = Math.cos(ang) * r;
    petalPositions[i * 3 + 1] = y;
    petalPositions[i * 3 + 2] = Math.sin(ang) * r;
    const c = i % 3 === 0 ? petalColA : i % 3 === 1 ? petalColB : petalColC;
    petalColors[i * 3] = c.r;
    petalColors[i * 3 + 1] = c.g;
    petalColors[i * 3 + 2] = c.b;
  }
  const petalGeo = new THREE.BufferGeometry();
  petalGeo.setAttribute('position', new THREE.BufferAttribute(petalPositions, 3));
  petalGeo.setAttribute('color', new THREE.BufferAttribute(petalColors, 3));
  const petalMat = new THREE.PointsMaterial({
    size: 0.42,
    map: petalTex,
    vertexColors: true,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const petalPoints = new THREE.Points(petalGeo, petalMat);
  petalPoints.visible = false;
  scene.add(petalPoints);

  // 10d. Celestial Aurora Curtains: Dual counter-drifting luminous silk ribbons descending in the upper shaft
  const makeAuroraMat = (phaseOffset: number, speedScale: number, maxAlpha: number): THREE.ShaderMaterial =>
    new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: 0 },
        uPhase: { value: phaseOffset },
        uSpeed: { value: speedScale },
        uMaxAlpha: { value: maxAlpha },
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
        uniform float uOpacity;
        uniform float uPhase;
        uniform float uSpeed;
        uniform float uMaxAlpha;
        varying vec2 vUv;
        void main() {
          float t = uTime * uSpeed + uPhase;
          float fold = sin(vUv.x * 12.566 + t * 0.7) * 0.16;
          float wave1 = sin(vUv.x * 18.8495 + t * 0.92 + sin(vUv.y * 5.0 - t * 0.55));
          float wave2 = cos(vUv.x * 31.4159 - t * 0.68 + vUv.y * 3.4);
          float rays = smoothstep(-0.1, 0.96, 0.52 + 0.36 * wave1 + 0.26 * wave2);
          float vFade = smoothstep(0.0, 0.36, vUv.y + fold) * smoothstep(1.0, 0.68, vUv.y);
          vec3 colA = vec3(0.18, 1.0, 0.82);  // luminous emerald-cyan aurora
          vec3 colB = vec3(0.74, 0.44, 1.0);  // astral violet
          vec3 colC = vec3(1.0, 0.88, 0.48);  // celestial summit gold
          vec3 col = mix(colA, colB, 0.5 + 0.5 * sin(vUv.x * 12.566 + t * 0.45));
          col = mix(col, colC, smoothstep(0.62, 1.0, vUv.y) * 0.52);
          float alpha = rays * vFade * uOpacity * uMaxAlpha;
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });

  const auroraCurtainMat = makeAuroraMat(0.0, 1.0, 0.42);
  const auroraCurtain = new THREE.Mesh(
    new THREE.CylinderGeometry(6.4, 8.9, 25, 48, 1, true),
    auroraCurtainMat,
  );
  auroraCurtain.position.set(0, 16.5, 0);
  auroraCurtain.visible = false;
  scene.add(auroraCurtain);

  const auroraCurtainInnerMat = makeAuroraMat(2.4, -0.78, 0.3);
  const auroraCurtainInner = new THREE.Mesh(
    new THREE.CylinderGeometry(4.2, 6.2, 22, 40, 1, true),
    auroraCurtainInnerMat,
  );
  auroraCurtainInner.position.set(0, 18.8, 0);
  auroraCurtainInner.visible = false;
  scene.add(auroraCurtainInner);

  // 10e. Cloud-Top Summit Sanctuary (Levels 41-50+: sea of clouds, floating altar arch, pagoda eaves, banners, lanterns)
  const summitSanctuary = buildSummitSanctuary(scene);

  return {
    scene,
    monkRoot,
    monkScene,
    torsoPivot,
    headPivot,
    leftArmPivot,
    rightArmPivot,
    coreOrb,
    chargeRings,
    streakAuraRings,
    corniceMaterials,
    chargeLight,
    daisGlowRing,
    mandalaRing,
    fieldBeam,
    spiritDome,
    godRayMats,
    dustPoints,
    dustMat,
    dustBaseY,
    dustRadius,
    dustAngle,
    brazierLights,
    brazierFlames,
    hemiLight: hemi,
    sunDir,
    rimLight,
    goldRimLight,
    crystalFill,
    monkSpot,
    oculusSkyMat,
    wallMat,
    pillarMat,
    floorMat,
    lanternGlowMat,
    emberPoints,
    emberMat,
    emberBaseY,
    emberRadius,
    emberAngle,
    emberSpeed,
    incenseMistPoints,
    incenseMistMat,
    incenseBaseY,
    incenseRadius,
    incenseAngle,
    rainLines,
    rainMat,
    rainX,
    rainY,
    rainZ,
    rainSpeed,
    monsoonMistPoints,
    monsoonMistMat,
    monsoonMistBaseY,
    monsoonMistRadius,
    monsoonMistAngle,
    petalPoints,
    petalMat,
    petalBaseY,
    petalRadius,
    petalAngle,
    petalPhase,
    auroraCurtain,
    auroraCurtainMat,
    auroraCurtainInner,
    auroraCurtainInnerMat,
    summitSanctuary,
    emberWeight: 0,
    incenseMistWeight: 0,
    rainWeight: 0,
    monsoonMistWeight: 0,
    petalWeight: 0,
    auroraWeight: 0,
    summitSanctuaryWeight: 0,
    stormCloudWeight: 0,
    twilightSkyWeight: 0,
    rayOpacityScale: STAGE_THEMES.sunlit.rayOpacityScale,
    brazierBaseIntensity: STAGE_THEMES.sunlit.brazierIntensity,
    corniceBaseEmissive: STAGE_THEMES.sunlit.corniceBaseEmissive,
    lightningFlash: 0,
    nextLightningTimer: 3.5,
    smoothedCharge: 0,
    smoothedPulse: 0,
    smoothedCurse: 0,
    smoothedMult: 1,
    smoothedLevelFlash: 0,
    lastTime: 0,
  };
}

// Reusable scratch colors to keep updateTempleRig allocation-free
const _tmpColor = new THREE.Color();
const _lightningColor = new THREE.Color(0xdcf4ff);
const _goldenFlashColor = new THREE.Color(0xffe99c);

/**
 * Animates the meditating temple monk, channeling posture, sacred mandala,
 * orbiting magnetic & streak aura rings, animated god-rays, cornice level-up pulses,
 * smooth upper-stage atmospheric themes & weather (embers, rain + lightning, celestial summit sanctuary),
 * and brazier flicker with smooth damped interpolation.
 */
export function updateTempleRig(
  rig: TempleRig,
  time: number,
  charge: number,
  isHolding: boolean,
  pulseFlash: number,
  multiplier = 1,
  curseDisrupt = 0,
  levelFlash = 0,
  activePowerUp: PowerUpKind | null = null,
  level = 1,
  goldenFlash = 0,
  onThunder?: () => void,
  lotusChain = 0,
  instantThemeSnap = false,
  divineActive = false,
  windX = 0,
): void {
  const dt = rig.lastTime > 0 ? Math.min(0.05, Math.max(0.001, time - rig.lastTime)) : 1 / 60;
  rig.lastTime = time;

  const hasLotusBoost = lotusChain > 0;
  const lotusTier = Math.min(5, Math.max(0, lotusChain));

  // Smooth exponential damping for silky, organic meditative motion
  const lerpFast = Math.min(1, dt * 11);
  const lerpMed = Math.min(1, dt * 7);
  const lerpTheme = instantThemeSnap ? 1 : Math.min(1, dt * 1.65);

  rig.smoothedCharge += (charge - rig.smoothedCharge) * lerpFast;
  rig.smoothedPulse += (pulseFlash - rig.smoothedPulse) * lerpFast;
  rig.smoothedCurse += (curseDisrupt - rig.smoothedCurse) * lerpFast;
  rig.smoothedMult += (multiplier - rig.smoothedMult) * lerpMed;
  rig.smoothedLevelFlash += (levelFlash - rig.smoothedLevelFlash) * lerpMed;

  const sCharge = rig.smoothedCharge;
  const sPulse = rig.smoothedPulse;
  const sCurse = rig.smoothedCurse;
  const sLevel = rig.smoothedLevelFlash;

  // 1. Smooth Atmospheric Theme Transition (Levels 1-10 Sunlit -> 11-25 Twilight -> 26-40 Monsoon -> 41+ Summit Sanctuary)
  const theme = getStageThemeForLevel(level);
  const bg = rig.scene.background as THREE.Color;
  if (bg && bg.isColor) {
    _tmpColor.setHex(theme.bgColor);
    bg.lerp(_tmpColor, lerpTheme);
  }
  const fog = rig.scene.fog as THREE.FogExp2 | null;
  if (fog) {
    _tmpColor.setHex(theme.fogColor);
    fog.color.lerp(_tmpColor, lerpTheme);
    fog.density += (theme.fogDensity - fog.density) * lerpTheme;
  }

  // Monsoon occasional distant lightning flashes
  if (theme.lightningEnabled && rig.rainWeight > 0.35) {
    rig.nextLightningTimer -= dt;
    if (rig.nextLightningTimer <= 0) {
      rig.lightningFlash = 0.88 + Math.random() * 0.12;
      rig.nextLightningTimer = 4.2 + Math.random() * 5.8;
      onThunder?.();
    }
  }
  if (rig.lightningFlash > 0) {
    rig.lightningFlash = Math.max(0, rig.lightningFlash - dt * 3.2);
  }
  // Double-flicker profile for realistic distant cloud-to-cloud lightning
  const lightningBurst =
    rig.lightningFlash > 0.01
      ? rig.lightningFlash * (0.72 + 0.28 * Math.sin(rig.lightningFlash * 28))
      : 0;

  // Smoothly interpolate scene lighting toward active stage theme
  _tmpColor.setHex(theme.hemiSky);
  rig.hemiLight.color.lerp(_tmpColor, lerpTheme);
  _tmpColor.setHex(theme.hemiGround);
  rig.hemiLight.groundColor.lerp(_tmpColor, lerpTheme);
  rig.hemiLight.intensity +=
    (theme.hemiIntensity + lightningBurst * 1.65 - rig.hemiLight.intensity) * (instantThemeSnap ? 1 : lerpFast);

  _tmpColor.setHex(theme.sunColor);
  if (lightningBurst > 0.02) {
    _tmpColor.lerp(_lightningColor, Math.min(0.88, lightningBurst * 0.92));
  }
  rig.sunDir.color.lerp(_tmpColor, lightningBurst > 0.02 ? lerpFast : lerpTheme);
  rig.sunDir.intensity +=
    (theme.sunIntensity + lightningBurst * 3.8 - rig.sunDir.intensity) * (instantThemeSnap ? 1 : lerpFast);

  _tmpColor.setHex(theme.rimColor);
  rig.rimLight.color.lerp(_tmpColor, lerpTheme);
  rig.rimLight.intensity +=
    (theme.rimIntensity + lightningBurst * 1.45 - rig.rimLight.intensity) * (instantThemeSnap ? 1 : lerpMed);

  // Golden rim-light flares brightly on 3x/4x/5x streak multiplier unlocks!
  _tmpColor.setHex(theme.goldRimColor);
  if (goldenFlash > 0.02) {
    _tmpColor.lerp(_goldenFlashColor, Math.min(1, goldenFlash * 0.85));
  }
  rig.goldRimLight.color.lerp(_tmpColor, goldenFlash > 0.02 ? lerpFast : lerpTheme);
  rig.goldRimLight.intensity +=
    (theme.goldRimIntensity + goldenFlash * 2.6 - rig.goldRimLight.intensity) * (instantThemeSnap ? 1 : lerpFast);

  _tmpColor.setHex(theme.crystalFillColor);
  rig.crystalFill.color.lerp(_tmpColor, lerpTheme);
  rig.crystalFill.intensity += (theme.crystalFillIntensity - rig.crystalFill.intensity) * lerpTheme;

  _tmpColor.setHex(theme.monkSpotColor);
  rig.monkSpot.color.lerp(_tmpColor, lerpTheme);
  rig.monkSpot.intensity +=
    (theme.monkSpotIntensity + goldenFlash * 4.2 - rig.monkSpot.intensity) * (instantThemeSnap ? 1 : lerpMed);

  // Smooth weather & atmospheric shader blend weights
  rig.emberWeight += (theme.emberWeight - rig.emberWeight) * lerpTheme;
  rig.incenseMistWeight += (theme.incenseMistWeight - rig.incenseMistWeight) * lerpTheme;
  rig.rainWeight += (theme.rainWeight - rig.rainWeight) * lerpTheme;
  rig.monsoonMistWeight += (theme.monsoonMistWeight - rig.monsoonMistWeight) * lerpTheme;
  rig.petalWeight += (theme.petalWeight - rig.petalWeight) * lerpTheme;
  rig.auroraWeight += (theme.auroraWeight - rig.auroraWeight) * lerpTheme;
  rig.summitSanctuaryWeight += (theme.summitSanctuaryWeight - rig.summitSanctuaryWeight) * lerpTheme;
  rig.stormCloudWeight += (theme.stormCloudWeight - rig.stormCloudWeight) * lerpTheme;
  rig.twilightSkyWeight += (theme.twilightSkyWeight - rig.twilightSkyWeight) * lerpTheme;

  // Update animated Oculus Sky Portal shader uniforms
  rig.oculusSkyMat.uniforms.uTime.value = time;
  _tmpColor.setHex(theme.skyInnerColor);
  if (lightningBurst > 0.02) _tmpColor.lerp(_lightningColor, Math.min(0.95, lightningBurst));
  (rig.oculusSkyMat.uniforms.uInnerColor.value as THREE.Color).lerp(
    _tmpColor,
    lightningBurst > 0.02 ? lerpFast : lerpTheme,
  );
  _tmpColor.setHex(theme.skyOuterColor);
  (rig.oculusSkyMat.uniforms.uOuterColor.value as THREE.Color).lerp(_tmpColor, lerpTheme);
  rig.oculusSkyMat.uniforms.uTwilight.value = rig.twilightSkyWeight;
  rig.oculusSkyMat.uniforms.uAurora.value = rig.auroraWeight;
  rig.oculusSkyMat.uniforms.uStorm.value = rig.stormCloudWeight;
  rig.oculusSkyMat.uniforms.uLightning.value = lightningBurst;

  _tmpColor.setHex(theme.wallTint);
  rig.wallMat.color.lerp(_tmpColor, lerpTheme);
  _tmpColor.setHex(theme.pillarTint);
  rig.pillarMat.color.lerp(_tmpColor, lerpTheme);
  _tmpColor.setHex(theme.floorTint);
  rig.floorMat.color.lerp(_tmpColor, lerpTheme);
  rig.floorMat.roughness += (theme.floorRoughness - rig.floorMat.roughness) * lerpTheme;
  rig.floorMat.clearcoat += (theme.floorClearcoat - rig.floorMat.clearcoat) * lerpTheme;
  _tmpColor.setHex(theme.brazierFlameColor);
  rig.lanternGlowMat.color.lerp(_tmpColor, lerpTheme);

  rig.brazierBaseIntensity += (theme.brazierIntensity - rig.brazierBaseIntensity) * lerpTheme;
  rig.rayOpacityScale += (theme.rayOpacityScale - rig.rayOpacityScale) * lerpTheme;
  rig.corniceBaseEmissive += (theme.corniceBaseEmissive - rig.corniceBaseEmissive) * lerpTheme;

  const baseY = 0.94;
  const multNorm = Math.max(0, Math.min(1, (rig.smoothedMult - 1) / 4));
  const dimFactor = 1 - Math.min(0.75, sCurse * 0.85);

  // Serene meditative levitation + responsive lift when channeling, releasing, or leveling up
  const hoverOffset =
    Math.sin(time * 1.55) * 0.09 +
    sCharge * 0.34 +
    sPulse * 0.22 +
    sLevel * 0.26 -
    sCurse * 0.14;
  rig.monkRoot.position.y = baseY + hoverOffset;
  rig.monkRoot.rotation.y = Math.sin(time * 0.52) * 0.045 + Math.sin(time * 18) * sCurse * 0.06;

  if (rig.torsoPivot) {
    rig.torsoPivot.scale.y = 1 + Math.sin(time * 2.05) * 0.022 + sCharge * 0.045 + sPulse * 0.032;
    rig.torsoPivot.rotation.x = -sCharge * 0.07 + sPulse * 0.09 + sCurse * 0.16;
  }
  if (rig.headPivot) {
    rig.headPivot.rotation.x =
      Math.sin(time * 1.1) * 0.045 - sCharge * 0.18 - sPulse * 0.09 + sCurse * 0.2;
  }
  if (rig.leftArmPivot && rig.rightArmPivot) {
    const armLift = Math.sin(time * 1.55) * 0.06 + sCharge * 0.4 + sPulse * 0.38 + sLevel * 0.26;
    const armSpread = sCharge * 0.14 + sPulse * 0.28 + sLevel * 0.2;
    rig.leftArmPivot.rotation.x = -armLift;
    rig.rightArmPivot.rotation.x = -armLift;
    rig.leftArmPivot.rotation.z = armSpread;
    rig.rightArmPivot.rotation.z = -armSpread;
  }
  if (rig.coreOrb) {
    const orbScale =
      (0.88 + Math.sin(time * 4.8) * 0.13 + sCharge * 1.4 + sPulse * 1.0 + multNorm * 0.42 + lotusTier * 0.09) *
      (0.55 + 0.45 * dimFactor);
    rig.coreOrb.scale.setScalar(orbScale);
    rig.coreOrb.rotation.y = time * (1.2 + sCharge * 3.8 + multNorm * 2.1 + lotusTier * 0.5);
  }

  // Orbiting magnetic charge rings around the monk (intensify with streak multiplier, Wide Field, & Lotus Chain)
  const lotusScale = hasLotusBoost ? 1.14 + (lotusTier - 1) * 0.05 : 1.0;
  const wideScale = (activePowerUp === 'widefield' ? 1.24 : 1.0) * lotusScale;
  rig.chargeRings.forEach((ring, idx) => {
    const dir = idx % 2 === 0 ? 1 : -1;
    ring.rotation.z = time * (0.48 + idx * 0.24 + sCharge * 2.4 + multNorm * 1.25 + lotusTier * 0.45) * dir;
    ring.rotation.x = Math.PI / 2 + Math.sin(time * (1.2 + idx * 0.45)) * (0.14 + sCharge * 0.22);
    ring.rotation.y = Math.cos(time * (0.9 + idx * 0.38)) * (0.12 + sCharge * 0.18);
    const scaleBoost =
      (isHolding ? 1.0 + sCharge * (0.3 + idx * 0.12) : 0.9 + Math.sin(time * 2 + idx) * 0.04) *
      wideScale;
    ring.scale.setScalar(scaleBoost + sPulse * 0.28 + multNorm * 0.14);
    ring.material.opacity =
      Math.min(0.98, 0.22 + sCharge * 0.68 + sPulse * 0.45 + multNorm * 0.24 + lotusTier * 0.09) * dimFactor;
  });

  // Dedicated 3D Streak Multiplier Aura Rings (x2, x3, x4, x5) glowing around the meditating monk
  rig.streakAuraRings.forEach((aura, idx) => {
    const requiredMult = idx + 2; // idx 0 -> x2, idx 1 -> x3, idx 2 -> x4, idx 3 -> x5
    const active = multiplier >= requiredMult;
    const targetOp = active ? (0.46 + idx * 0.1 + Math.sin(time * (3.2 + idx) + idx) * 0.14) * dimFactor : 0;
    aura.material.opacity += (targetOp - aura.material.opacity) * Math.min(1, dt * 8);
    aura.visible = aura.material.opacity > 0.015;
    if (aura.visible) {
      const dir = idx % 2 === 0 ? 1 : -1;
      aura.rotation.z = time * (0.75 + idx * 0.32) * dir;
      aura.rotation.x = Math.PI / 2 + Math.sin(time * (1.4 + idx * 0.35)) * (0.18 + idx * 0.05);
      aura.rotation.y = Math.cos(time * (1.05 + idx * 0.3)) * (0.14 + idx * 0.04);
      aura.scale.setScalar(1.0 + sPulse * 0.18 + sCharge * 0.12 + Math.sin(time * 4 + idx) * 0.03);
    }
  });

  // Sequential upward 3D temple pulse across cornice rings on Level-Up, tinted to active stage theme
  const waveProgress = 1.0 - Math.max(0, Math.min(1, levelFlash));
  _tmpColor.setHex(theme.corniceEmissiveColor);
  if (lightningBurst > 0.02) _tmpColor.lerp(_lightningColor, Math.min(0.85, lightningBurst));
  rig.corniceMaterials.forEach((cMat, idx) => {
    cMat.emissive.lerp(_tmpColor, lightningBurst > 0.02 ? lerpFast : lerpTheme);
    const ringPos = idx / Math.max(1, rig.corniceMaterials.length - 1);
    const dist = Math.abs(waveProgress - ringPos);
    const pulseWave = levelFlash > 0.01 ? Math.max(0, 1 - dist * 2.6) * levelFlash : 0;
    cMat.emissiveIntensity =
      rig.corniceBaseEmissive + multNorm * 0.14 + pulseWave * 1.75 + goldenFlash * 0.65 + lightningBurst * 0.55;
  });

  // Dais glow ring & sacred floor mandala
  rig.daisGlowRing.material.opacity =
    Math.min(0.96, 0.18 + sCharge * 0.58 + sPulse * 0.48 + multNorm * 0.28 + sLevel * 0.32 + goldenFlash * 0.25 + lotusTier * 0.09) *
    dimFactor;
  rig.daisGlowRing.scale.setScalar((1.0 + sCharge * 0.2 + sPulse * 0.18 + multNorm * 0.14) * wideScale);

  rig.mandalaRing.rotation.z = time * (0.08 + sCharge * 0.38 + multNorm * 0.24 + lotusTier * 0.1);
  rig.mandalaRing.material.opacity =
    Math.min(0.92, 0.18 + sCharge * 0.46 + sPulse * 0.35 + multNorm * 0.25 + sLevel * 0.38 + goldenFlash * 0.22 + lotusTier * 0.08) *
    dimFactor;

  // Dynamic light tint: dims crimson-violet briefly on cursed clang, brightens jade-gold on Lotus Chain
  if (sCurse > 0.06) {
    rig.chargeLight.color.setHex(0xc8245e);
  } else if (activePowerUp === 'shield') {
    rig.chargeLight.color.setHex(0x52ffb8);
  } else if (activePowerUp === 'widefield') {
    rig.chargeLight.color.setHex(0x7cf4ff);
  } else if (hasLotusBoost) {
    rig.chargeLight.color.setHex(lotusTier >= 3 ? 0xcaffb2 : 0x88ffd0);
  } else if (multiplier >= 4 || goldenFlash > 0.15) {
    rig.chargeLight.color.setHex(0xffe69c);
  } else {
    rig.chargeLight.color.setHex(0xffcb5c);
  }
  rig.chargeLight.intensity =
    (3.2 + sCharge * 12.5 + sPulse * 14.5 + multNorm * 6.5 + sLevel * 13 + goldenFlash * 9.5 + lotusTier * 3.2) * dimFactor;
  rig.chargeLight.position.set(0, baseY + 1.15 + hoverOffset, 0.95);

  // Vertical magnetic field beam scales width & intensity with Wide Field, Lotus Chain, & multiplier
  rig.fieldBeam.scale.set(wideScale, 1, wideScale);
  rig.fieldBeam.material.uniforms.uTime.value = time;
  rig.fieldBeam.material.uniforms.uCharge.value =
    Math.min(1, sCharge + sPulse * 0.65 + multNorm * 0.32 + (activePowerUp === 'widefield' ? 0.32 : 0) + lotusTier * 0.14) *
    dimFactor;

  // 3D Spirit Blessing Aura Dome
  if (activePowerUp) {
    rig.spiritDome.visible = true;
    const domeCol =
      activePowerUp === 'shield' ? 0x52ffb8 : activePowerUp === 'slowmo' ? 0xffe478 : 0x7cf4ff;
    rig.spiritDome.material.uniforms.uColor.value.setHex(domeCol);
    rig.spiritDome.material.uniforms.uTime.value = time;
    rig.spiritDome.material.uniforms.uOpacity.value = 0.58 + Math.sin(time * 4.2) * 0.12;
    rig.spiritDome.position.y = baseY + 1.25 + hoverOffset;
    rig.spiritDome.scale.setScalar(activePowerUp === 'widefield' ? 1.2 : 1.0);
  } else {
    rig.spiritDome.visible = false;
    rig.spiritDome.material.uniforms.uOpacity.value = 0;
  }

  // Animate multi-layer volumetric god-rays (smoothly tinted per stage + aurora shimmer in Celestial)
  const auroraShimmer = theme.id === 'celestial' ? 1 + 0.22 * Math.sin(time * 1.8) : 1.0;
  const rayBoost =
    (1 + sLevel * 0.68 + (activePowerUp === 'slowmo' ? 0.42 : 0) + multNorm * 0.25 + goldenFlash * 0.42 + lightningBurst * 0.85) *
    rig.rayOpacityScale *
    auroraShimmer;
  const baseOps = [0.125, 0.098, 0.056, 0.048];
  rig.godRayMats.forEach((mat, idx) => {
    mat.uniforms.uTime.value = time;
    _tmpColor.setHex(theme.rayTopColors[idx] ?? theme.rayTopColors[0]);
    if (lightningBurst > 0.02) _tmpColor.lerp(_lightningColor, Math.min(0.88, lightningBurst));
    (mat.uniforms.uColorTop.value as THREE.Color).lerp(_tmpColor, lightningBurst > 0.02 ? lerpFast : lerpTheme);

    _tmpColor.setHex(theme.rayBottomColors[idx] ?? theme.rayBottomColors[0]);
    (mat.uniforms.uColorBottom.value as THREE.Color).lerp(_tmpColor, lerpTheme);

    const baseOp = baseOps[idx] ?? 0.05;
    mat.uniforms.uOpacity.value = baseOp * rayBoost * (0.65 + 0.35 * dimFactor);
  });

  // Gently spiraling ambient dust motes tinted to active stage
  _tmpColor.setHex(theme.dustColor);
  rig.dustMat.color.lerp(_tmpColor, lerpTheme);
  rig.dustMat.opacity += (theme.dustOpacity - rig.dustMat.opacity) * lerpTheme;

  const posAttr = rig.dustPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
  const arr = posAttr.array as Float32Array;
  const swirlBoost = 0.05 + sCharge * 0.16 + multNorm * 0.1;
  for (let i = 0; i < rig.dustBaseY.length; i++) {
    const y = ((rig.dustBaseY[i] + time * 0.32) % 22) + 0.6;
    const ang = rig.dustAngle[i] + time * swirlBoost * (i % 2 === 0 ? 1 : -0.7);
    const r = rig.dustRadius[i];
    arr[i * 3] = Math.cos(ang) * r;
    arr[i * 3 + 1] = y;
    arr[i * 3 + 2] = Math.sin(ang) * r;
  }
  posAttr.needsUpdate = true;

  // Weather 1: Twilight Rising Embers & Incense Mist (Levels 11-25)
  rig.emberMat.opacity = rig.emberWeight * (0.86 + 0.12 * Math.sin(time * 2.6));
  rig.emberPoints.visible = rig.emberWeight > 0.02;
  if (rig.emberPoints.visible) {
    const eAttr = rig.emberPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
    const eArr = eAttr.array as Float32Array;
    for (let i = 0; i < rig.emberBaseY.length; i++) {
      const y = ((rig.emberBaseY[i] + time * rig.emberSpeed[i]) % 25) + 0.4;
      const ang = rig.emberAngle[i] + time * (0.2 + (i % 3) * 0.07) * (i % 2 === 0 ? 1 : -1);
      const r = rig.emberRadius[i] + Math.sin(time * 1.5 + i) * 0.36;
      eArr[i * 3] = Math.cos(ang) * r;
      eArr[i * 3 + 1] = y;
      eArr[i * 3 + 2] = Math.sin(ang) * r;
    }
    eAttr.needsUpdate = true;
  }

  rig.incenseMistMat.opacity = rig.incenseMistWeight * 0.28;
  rig.incenseMistPoints.visible = rig.incenseMistWeight > 0.02;
  if (rig.incenseMistPoints.visible) {
    const iAttr = rig.incenseMistPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
    const iArr = iAttr.array as Float32Array;
    for (let i = 0; i < rig.incenseBaseY.length; i++) {
      const y = ((rig.incenseBaseY[i] + time * 0.72) % 20) + 0.4;
      const ang = rig.incenseAngle[i] + Math.sin(time * 0.38 + i) * 0.32 + time * 0.07;
      const r = rig.incenseRadius[i] + Math.cos(time * 0.52 + i) * 0.5;
      iArr[i * 3] = Math.cos(ang) * r;
      iArr[i * 3 + 1] = y;
      iArr[i * 3 + 2] = Math.sin(ang) * r;
    }
    iAttr.needsUpdate = true;
  }

  // Weather 2: Monsoon Dense Wind-Swept Rain Streaks & Low-Lying Floor Mist (Levels 26-40)
  rig.rainMat.opacity = Math.min(1.0, rig.rainWeight * (0.58 + lightningBurst * 0.44));
  rig.rainLines.visible = rig.rainWeight > 0.02;
  if (rig.rainLines.visible) {
    const rAttr = rig.rainLines.geometry.getAttribute('position') as THREE.BufferAttribute;
    const rArr = rAttr.array as Float32Array;
    const windSkew = -0.22 - Math.sin(time * 0.9) * 0.06;
    for (let i = 0; i < rig.rainY.length; i++) {
      let y = rig.rainY[i] - rig.rainSpeed[i] * dt;
      if (y < 0.2) {
        y = 26.0 + Math.random() * 2.5;
      }
      rig.rainY[i] = y;
      const x = rig.rainX[i];
      const z = rig.rainZ[i];
      const streakLen = 1.45 + (i % 4) * 0.25;
      const idx = i * 6;
      rArr[idx] = x;
      rArr[idx + 1] = y;
      rArr[idx + 2] = z;
      rArr[idx + 3] = x + windSkew;
      rArr[idx + 4] = y - streakLen;
      rArr[idx + 5] = z;
    }
    rAttr.needsUpdate = true;
  }

  rig.monsoonMistMat.opacity = rig.monsoonMistWeight * (0.24 + lightningBurst * 0.16);
  rig.monsoonMistPoints.visible = rig.monsoonMistWeight > 0.02;
  if (rig.monsoonMistPoints.visible) {
    const mAttr = rig.monsoonMistPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
    const mArr = mAttr.array as Float32Array;
    for (let i = 0; i < rig.monsoonMistBaseY.length; i++) {
      const y = rig.monsoonMistBaseY[i] + Math.sin(time * 0.8 + i) * 0.45;
      const ang = rig.monsoonMistAngle[i] + time * (0.14 + (i % 3) * 0.04);
      const r = rig.monsoonMistRadius[i] + Math.cos(time * 0.65 + i) * 0.55;
      mArr[i * 3] = Math.cos(ang) * r;
      mArr[i * 3 + 1] = y;
      mArr[i * 3 + 2] = Math.sin(ang) * r;
    }
    mAttr.needsUpdate = true;
  }

  // Weather 3: Celestial Luminous Starlight Petals, Aurora Ribbons, & Cloud-Top Summit Sanctuary (Levels 41-50+)
  rig.petalMat.opacity = rig.petalWeight * (0.88 + 0.12 * Math.sin(time * 2.2));
  rig.petalPoints.visible = rig.petalWeight > 0.02;
  if (rig.petalPoints.visible) {
    const pAttr = rig.petalPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
    const pArr = pAttr.array as Float32Array;
    for (let i = 0; i < rig.petalBaseY.length; i++) {
      // Weightless floating starlight spiral drift
      const y = 26.0 - ((26.0 - rig.petalBaseY[i] + time * (0.58 + (i % 4) * 0.14)) % 25.4);
      const phase = rig.petalPhase[i];
      const ang = rig.petalAngle[i] + Math.sin(time * 0.68 + phase) * 0.38 + time * 0.09;
      const r = rig.petalRadius[i] + Math.cos(time * 0.92 + phase) * 0.48;
      pArr[i * 3] = Math.cos(ang) * r;
      pArr[i * 3 + 1] = y;
      pArr[i * 3 + 2] = Math.sin(ang) * r;
    }
    pAttr.needsUpdate = true;
  }

  rig.auroraCurtain.visible = rig.auroraWeight > 0.02;
  rig.auroraCurtainInner.visible = rig.auroraWeight > 0.02;
  if (rig.auroraCurtain.visible) {
    rig.auroraCurtainMat.uniforms.uTime.value = time;
    rig.auroraCurtainMat.uniforms.uOpacity.value = rig.auroraWeight * (0.86 + 0.14 * Math.sin(time * 1.4));
    rig.auroraCurtain.rotation.y = time * 0.085;

    rig.auroraCurtainInnerMat.uniforms.uTime.value = time;
    rig.auroraCurtainInnerMat.uniforms.uOpacity.value = rig.auroraWeight * (0.82 + 0.18 * Math.cos(time * 1.15));
    rig.auroraCurtainInner.rotation.y = -time * 0.065;
  }

  rig.summitSanctuary.update(time, rig.summitSanctuaryWeight, multiplier, sLevel, divineActive, windX);

  // Warm/stage-tinted temple brazier flicker
  _tmpColor.setHex(theme.brazierColor);
  rig.brazierLights.forEach((pt, idx) => {
    pt.color.lerp(_tmpColor, lerpTheme);
    pt.intensity =
      (rig.brazierBaseIntensity +
        Math.sin(time * 5.6 + idx * 2.1) * 3.8 +
        Math.cos(time * 11.3 + idx) * 1.4 +
        sLevel * 8) *
      (0.7 + 0.3 * dimFactor);
  });
  rig.brazierFlames.forEach((flame, idx) => {
    const flick = 1 + Math.sin(time * 9.5 + idx * 1.7) * 0.12;
    flame.scale.set(0.85, 1.38 * flick, 0.85);
  });
}
