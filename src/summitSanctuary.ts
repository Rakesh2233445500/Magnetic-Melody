import * as THREE from 'three';

interface FloatingLantern {
  group: THREE.Group;
  baseAngle: number;
  radius: number;
  baseY: number;
  bobPhase: number;
  orbitSpeed: number;
}

interface FloatingEave {
  group: THREE.Group;
  baseY: number;
  phase: number;
}

export interface SummitSanctuaryRig {
  root: THREE.Group;
  update(
    time: number,
    weight: number,
    multiplier: number,
    levelFlash: number,
    divineActive?: boolean,
    windX?: number,
  ): void;
}

function createCloudPuffTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, size, size);
    // Layered soft cumulus lobes for painterly volumetric cloud banks
    const lobes: Array<[number, number, number, number]> = [
      [128, 134, 82, 0.42],
      [88, 144, 62, 0.34],
      [168, 142, 64, 0.34],
      [112, 106, 58, 0.36],
      [148, 108, 54, 0.32],
      [128, 126, 98, 0.22],
    ];
    for (const [cx, cy, r, a] of lobes) {
      const g = ctx.createRadialGradient(cx, cy, r * 0.08, cx, cy, r);
      g.addColorStop(0, `rgba(255, 250, 238, ${a})`);
      g.addColorStop(0.5, `rgba(255, 232, 192, ${a * 0.55})`);
      g.addColorStop(1, 'rgba(200, 215, 255, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createLanternHaloTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 64);
    g.addColorStop(0, 'rgba(255, 250, 220, 1.0)');
    g.addColorStop(0.28, 'rgba(255, 218, 118, 0.68)');
    g.addColorStop(0.65, 'rgba(255, 174, 72, 0.16)');
    g.addColorStop(1, 'rgba(255, 150, 48, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds the Cloud-Top Summit Sanctuary (Levels 41–50+):
 * - Layered drifting sea-of-clouds & golden-lit cloud banks encircling the upper shaft
 * - Grand golden-lit floating altar arch (sanctuary torii) & flanking upturned pagoda eaves
 * - Wind-rippling celestial silk prayer banners & glowing floating sky lanterns
 * - Radiant summit sunbeam & starlight crown above the altar
 *
 * Uses zero dynamic PointLights so WebGL2 shaders never recompile on tier transition.
 */
export function buildSummitSanctuary(scene: THREE.Scene): SummitSanctuaryRig {
  const root = new THREE.Group();
  root.name = 'SummitSanctuary';
  root.visible = false;
  scene.add(root);

  const fadeMaterials: Array<{ mat: THREE.Material; maxOpacity: number }> = [];

  // Shared gilded sanctuary & carved lacquer/ivory materials (transparent for smooth tier fade-in)
  const sanctuaryGoldMat = new THREE.MeshPhysicalMaterial({
    color: 0xe6b44c,
    emissive: new THREE.Color(0x9a6418),
    emissiveIntensity: 0.24,
    metalness: 0.92,
    roughness: 0.22,
    clearcoat: 0.72,
    envMapIntensity: 1.65,
    transparent: true,
    opacity: 0,
  });
  fadeMaterials.push({ mat: sanctuaryGoldMat, maxOpacity: 0.98 });

  const sanctuaryLacquerMat = new THREE.MeshPhysicalMaterial({
    color: 0x6b1822,
    emissive: new THREE.Color(0x2c0a12),
    emissiveIntensity: 0.16,
    metalness: 0.18,
    roughness: 0.38,
    clearcoat: 0.65,
    envMapIntensity: 1.2,
    transparent: true,
    opacity: 0,
  });
  fadeMaterials.push({ mat: sanctuaryLacquerMat, maxOpacity: 0.97 });

  const sanctuaryJadeMat = new THREE.MeshBasicMaterial({
    color: 0x6ef8d8,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  fadeMaterials.push({ mat: sanctuaryJadeMat, maxOpacity: 0.56 });

  const sunCrestMat = new THREE.MeshBasicMaterial({
    color: 0xffe49c,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  fadeMaterials.push({ mat: sunCrestMat, maxOpacity: 0.72 });

  // 1. Upper Sea-of-Clouds Horizon Veil encircling the upper shaft walls (y = 10.5..26.5)
  const cloudVeilMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0 },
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
      varying vec2 vUv;

      float hash21(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 34.5);
        return fract(p.x * p.y);
      }

      void main() {
        float ang = vUv.x * 6.283185;
        // Layered drifting cumulus silhouette waves
        float w1 = sin(ang * 4.0 + uTime * 0.14) * 0.5 + 0.5;
        float w2 = sin(ang * 7.0 - uTime * 0.22 + vUv.y * 5.0) * 0.5 + 0.5;
        float w3 = cos(ang * 11.0 + uTime * 0.18 - vUv.y * 7.5) * 0.5 + 0.5;
        float cloud = smoothstep(0.26, 0.88, w1 * 0.45 + w2 * 0.35 + w3 * 0.2);

        // Soft entry from stone shaft below, golden-rimmed twilight cloud horizon in mid band, deep starlit sky above
        float lowerBand = smoothstep(0.0, 0.26, vUv.y) * smoothstep(0.64, 0.22, vUv.y);
        float upperSky = smoothstep(0.3, 0.86, vUv.y);

        vec3 cloudShadow = vec3(0.14, 0.18, 0.44);
        vec3 cloudGoldRim = vec3(0.95, 0.74, 0.42);
        vec3 cloudPearl = vec3(0.76, 0.74, 0.86);
        vec3 skyDeep = vec3(0.04, 0.06, 0.22);
        vec3 skyAurora = vec3(0.14, 0.72, 0.68);

        vec3 cCol = mix(cloudShadow, cloudPearl, cloud * 0.65);
        cCol = mix(cCol, cloudGoldRim, smoothstep(0.5, 0.95, cloud) * (0.5 + 0.5 * sin(ang * 2.0 + 1.2)));

        // Subtle twinkling starfield in the open upper cloud-top vista
        vec2 starGrid = floor(vec2(vUv.x * 72.0, vUv.y * 28.0));
        vec2 starF = fract(vec2(vUv.x * 72.0, vUv.y * 28.0)) - 0.5;
        float sr = hash21(starGrid);
        float star = step(0.935, sr) * smoothstep(0.28, 0.02, length(starF)) * (0.55 + 0.45 * sin(uTime * 3.2 + sr * 40.0));

        vec3 skyCol = mix(skyDeep, skyAurora, 0.2 * (0.5 + 0.5 * sin(ang * 3.0 + uTime * 0.3)));
        skyCol += vec3(1.0, 0.95, 0.82) * star * 1.45 * upperSky;

        vec3 finalCol = mix(skyCol, cCol, clamp(lowerBand * (0.62 + cloud * 0.55), 0.0, 1.0));
        float verticalMask = smoothstep(0.0, 0.18, vUv.y) * smoothstep(1.0, 0.82, vUv.y);
        float alpha = verticalMask * (0.34 + lowerBand * 0.4 + upperSky * 0.26) * uOpacity;
        gl_FragColor = vec4(finalCol, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.BackSide,
  });
  const cloudVeilMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(10.72, 10.72, 16.5, 56, 1, true),
    cloudVeilMat,
  );
  cloudVeilMesh.position.y = 18.6;
  root.add(cloudVeilMesh);

  // 2. Layered Drifting 3D Cloud Banks (120 soft painterly cumulus puffs in two counter-drifting tiers)
  const cloudTex = createCloudPuffTexture();
  const cloudCount = 120;
  const cloudPositions = new Float32Array(cloudCount * 3);
  const cloudColors = new Float32Array(cloudCount * 3);
  const cloudBaseY = new Float32Array(cloudCount);
  const cloudRadius = new Float32Array(cloudCount);
  const cloudAngle = new Float32Array(cloudCount);
  const cloudSpeed = new Float32Array(cloudCount);

  const colCream = new THREE.Color(0xdccce8);
  const colGold = new THREE.Color(0xf2be72);
  const colMist = new THREE.Color(0x6e8ad8);

  for (let i = 0; i < cloudCount; i++) {
    const isUpperTier = i >= 64;
    const ang = (Math.PI * 2 * (i % 64)) / 64 + (Math.random() - 0.5) * 0.22;
    const r = isUpperTier ? 6.0 + Math.random() * 4.4 : 7.8 + Math.random() * 2.7;
    const y = isUpperTier ? 16.2 + Math.random() * 5.8 : 11.0 + Math.random() * 4.2;
    cloudAngle[i] = ang;
    cloudRadius[i] = r;
    cloudBaseY[i] = y;
    cloudSpeed[i] = (isUpperTier ? -1 : 1) * (0.045 + (i % 5) * 0.012);

    cloudPositions[i * 3] = Math.cos(ang) * r;
    cloudPositions[i * 3 + 1] = y;
    cloudPositions[i * 3 + 2] = Math.sin(ang) * r;

    const c = i % 3 === 0 ? colGold : i % 3 === 1 ? colCream : colMist;
    cloudColors[i * 3] = c.r;
    cloudColors[i * 3 + 1] = c.g;
    cloudColors[i * 3 + 2] = c.b;
  }

  const cloudGeo = new THREE.BufferGeometry();
  cloudGeo.setAttribute('position', new THREE.BufferAttribute(cloudPositions, 3));
  cloudGeo.setAttribute('color', new THREE.BufferAttribute(cloudColors, 3));
  const cloudBankMat = new THREE.PointsMaterial({
    size: 4.4,
    map: cloudTex,
    vertexColors: true,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.NormalBlending,
  });
  const cloudBankPoints = new THREE.Points(cloudGeo, cloudBankMat);
  root.add(cloudBankPoints);

  // 3. Radiant Summit Sunburst & Starlight Crown behind the Grand Altar Arch
  const sunburstMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0 },
      uBoost: { value: 0 },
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
      uniform float uBoost;
      varying vec2 vUv;
      void main() {
        vec2 p = vUv - 0.5;
        float r = length(p) * 2.0;
        float ang = atan(p.y, p.x);
        float raysA = pow(0.5 + 0.5 * sin(ang * 12.0 + uTime * 0.35), 2.8);
        float raysB = pow(0.5 + 0.5 * cos(ang * 20.0 - uTime * 0.25), 3.4);
        float core = exp(-r * r * 6.5);
        float halo = smoothstep(1.0, 0.08, r);
        float beam = halo * (0.2 + raysA * 0.42 + raysB * 0.26);
        vec3 col = mix(vec3(0.95, 0.72, 0.36), vec3(0.45, 0.92, 0.84), raysB * 0.38);
        col += vec3(1.0, 0.92, 0.72) * core * 0.72;
        float alpha = (beam * 0.36 + core * 0.34) * uOpacity * (1.0 + uBoost * 0.28);
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.75));
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const sunburstMesh = new THREE.Mesh(new THREE.PlaneGeometry(14.0, 14.0), sunburstMat);
  sunburstMesh.position.set(0, 17.4, -10.15);
  root.add(sunburstMesh);

  // 4. Grand Floating Cloud-Top Sanctuary Arch (Carved Torii / Altar Gate at Rear Summit)
  const floatingEaves: FloatingEave[] = [];
  const archGroup = new THREE.Group();
  archGroup.position.set(0, 12.8, -9.15);
  root.add(archGroup);

  // Twin carved pillars with gilded plinths & capitals
  const archColGeo = new THREE.CylinderGeometry(0.24, 0.3, 5.2, 16);
  const archCapGeo = new THREE.BoxGeometry(0.76, 0.24, 0.76);
  for (const sx of [-2.45, 2.45]) {
    const col = new THREE.Mesh(archColGeo, sanctuaryLacquerMat);
    col.position.set(sx, 0, 0);
    archGroup.add(col);

    const basePlinth = new THREE.Mesh(archCapGeo, sanctuaryGoldMat);
    basePlinth.position.set(sx, -2.55, 0);
    archGroup.add(basePlinth);

    const topCap = new THREE.Mesh(archCapGeo, sanctuaryGoldMat);
    topCap.position.set(sx, 2.52, 0);
    archGroup.add(topCap);
  }

  // Lower horizontal tie-beam (nuki) + jade energy line
  const nukiBeam = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.28, 0.36), sanctuaryLacquerMat);
  nukiBeam.position.set(0, 1.85, 0);
  archGroup.add(nukiBeam);

  const nukiGoldTrim = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.09, 0.42), sanctuaryGoldMat);
  nukiGoldTrim.position.set(0, 2.02, 0);
  archGroup.add(nukiGoldTrim);

  // Gracefully upturned upper lintel (kasagi) with sweeping eaves
  const kasagiCenter = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.36, 0.62), sanctuaryGoldMat);
  kasagiCenter.position.set(0, 2.75, 0);
  archGroup.add(kasagiCenter);

  const kasagiCap = new THREE.Mesh(new THREE.BoxGeometry(6.0, 0.16, 0.76), sanctuaryLacquerMat);
  kasagiCap.position.set(0, 2.98, 0);
  archGroup.add(kasagiCap);

  // Swept upturned wing tips on left and right of the torii lintel
  const eaveWingGeo = new THREE.BoxGeometry(1.75, 0.26, 0.66);
  for (const dir of [-1, 1]) {
    const wing = new THREE.Mesh(eaveWingGeo, sanctuaryGoldMat);
    wing.position.set(dir * 3.45, 3.04, 0);
    wing.rotation.z = dir * 0.26;
    archGroup.add(wing);

    const finial = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), sanctuaryGoldMat);
    finial.position.set(dir * 4.35, 3.32, 0);
    archGroup.add(finial);
  }

  // Central suspended Celestial Sun-Disc & Halo Crest inside the sanctuary arch
  const archCrestGroup = new THREE.Group();
  archCrestGroup.position.set(0, 1.02, 0.05);
  archGroup.add(archCrestGroup);

  const crestRing = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.055, 12, 36), sanctuaryGoldMat);
  archCrestGroup.add(crestRing);

  const crestInnerDisc = new THREE.Mesh(new THREE.CircleGeometry(0.46, 28), sunCrestMat);
  archCrestGroup.add(crestInnerDisc);

  const crestOuterHalo = new THREE.Mesh(new THREE.TorusGeometry(1.02, 0.025, 10, 40), sanctuaryJadeMat);
  archCrestGroup.add(crestOuterHalo);

  floatingEaves.push({ group: archGroup, baseY: 12.8, phase: 0 });

  // 5. Flanking Floating Pagoda Eave Sanctuaries along rear-left & rear-right arcs
  const eaveConfigs = [
    { angleDeg: 222, radius: 9.45, y: 12.6, scale: 1.0, phase: 1.1 },
    { angleDeg: 318, radius: 9.45, y: 12.6, scale: 1.0, phase: 2.3 },
    { angleDeg: 244, radius: 9.35, y: 16.5, scale: 0.82, phase: 3.7 },
    { angleDeg: 296, radius: 9.35, y: 16.5, scale: 0.82, phase: 4.9 },
  ];

  for (const cfg of eaveConfigs) {
    const ang = THREE.MathUtils.degToRad(cfg.angleDeg);
    const eGroup = new THREE.Group();
    eGroup.position.set(Math.cos(ang) * cfg.radius, cfg.y, Math.sin(ang) * cfg.radius);
    eGroup.lookAt(0, cfg.y, 0);
    eGroup.scale.setScalar(cfg.scale);

    // Sculpted two-tier pagoda roof canopy with upturned golden eaves
    const lowerRoof = new THREE.Mesh(new THREE.ConeGeometry(2.05, 0.72, 4), sanctuaryLacquerMat);
    lowerRoof.rotation.y = Math.PI / 4;
    lowerRoof.position.y = 0.25;
    eGroup.add(lowerRoof);

    const lowerTrim = new THREE.Mesh(new THREE.BoxGeometry(3.05, 0.14, 3.05), sanctuaryGoldMat);
    lowerTrim.position.y = -0.1;
    eGroup.add(lowerTrim);

    const upperRoof = new THREE.Mesh(new THREE.ConeGeometry(1.42, 0.65, 4), sanctuaryGoldMat);
    upperRoof.rotation.y = Math.PI / 4;
    upperRoof.position.y = 0.88;
    eGroup.add(upperRoof);

    const spire = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.72, 12), sanctuaryGoldMat);
    spire.position.y = 1.48;
    eGroup.add(spire);

    const jadeSoffit = new THREE.Mesh(new THREE.TorusGeometry(1.25, 0.04, 10, 32), sanctuaryJadeMat);
    jadeSoffit.rotation.x = Math.PI / 2;
    jadeSoffit.position.y = -0.22;
    eGroup.add(jadeSoffit);

    root.add(eGroup);
    floatingEaves.push({ group: eGroup, baseY: cfg.y, phase: cfg.phase });
  }

  // 6. Celestial Wind-Rippling Silk Prayer Banners
  const bannerMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0 },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec3 pos = position;
        // Gentle billowing silk flutter stronger toward the hanging bottom edge
        float hang = 1.0 - uv.y;
        pos.z += sin(uv.y * 7.5 - uTime * 2.8 + pos.x * 2.0) * 0.16 * hang;
        pos.x += cos(uv.y * 5.0 - uTime * 2.1) * 0.08 * hang;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uOpacity;
      varying vec2 vUv;
      void main() {
        // Tapered silk pennant silhouette with golden border & sacred glowing script bars
        float edgeX = abs(vUv.x - 0.5) * 2.0;
        float border = smoothstep(0.76, 0.92, edgeX);
        float glyphBand = step(0.18, fract(vUv.y * 6.0)) * step(fract(vUv.y * 6.0), 0.36) * smoothstep(0.55, 0.2, edgeX);
        float bottomNotch = smoothstep(0.0, 0.12, vUv.y + edgeX * 0.08);
        vec3 silkBase = mix(vec3(0.18, 0.72, 0.68), vec3(0.95, 0.72, 0.32), vUv.y);
        vec3 goldGlow = vec3(1.0, 0.92, 0.58);
        float shimmer = 0.85 + 0.15 * sin(vUv.y * 12.0 - uTime * 3.0);
        vec3 col = mix(silkBase, goldGlow, clamp(border * 0.85 + glyphBand * 0.9, 0.0, 1.0)) * shimmer;
        float alpha = bottomNotch * (0.58 + border * 0.32 + glyphBand * 0.32) * uOpacity;
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });

  const bannerGeo = new THREE.PlaneGeometry(0.68, 3.1, 4, 16);
  const bannerAngles = [214, 234, 254, 286, 306, 326];
  bannerAngles.forEach((deg, idx) => {
    const ang = THREE.MathUtils.degToRad(deg);
    const r = 8.95;
    const y = idx === 2 || idx === 3 ? 14.3 : 12.1;
    const banner = new THREE.Mesh(bannerGeo, bannerMat);
    banner.position.set(Math.cos(ang) * r, y, Math.sin(ang) * r);
    banner.lookAt(0, y, 0);
    root.add(banner);
  });

  // 7. Glowing Floating Sky Lanterns orbiting the upper cloud-top altar
  const lanternHaloTex = createLanternHaloTexture();
  const lanternCoreMat = new THREE.MeshBasicMaterial({
    color: 0xffe89e,
    transparent: true,
    opacity: 0,
  });
  fadeMaterials.push({ mat: lanternCoreMat, maxOpacity: 0.95 });

  const lanternHaloMat = new THREE.SpriteMaterial({
    map: lanternHaloTex,
    color: 0xffd272,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  fadeMaterials.push({ mat: lanternHaloMat, maxOpacity: 0.72 });

  const lanternBodyGeo = new THREE.CylinderGeometry(0.22, 0.18, 0.54, 8);
  const lanternCapGeo = new THREE.ConeGeometry(0.28, 0.16, 8);
  const lanterns: FloatingLantern[] = [];

  for (let i = 0; i < 12; i++) {
    const deg = 195 + (i / 11) * 150; // Sweep across the visible upper rear semicircle
    const baseAngle = THREE.MathUtils.degToRad(deg);
    const radius = 6.9 + (i % 3) * 0.95;
    const baseY = 11.4 + (i % 4) * 1.75;

    const lGroup = new THREE.Group();
    const body = new THREE.Mesh(lanternBodyGeo, lanternCoreMat);
    lGroup.add(body);

    const topCap = new THREE.Mesh(lanternCapGeo, sanctuaryGoldMat);
    topCap.position.y = 0.34;
    lGroup.add(topCap);

    const botRing = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.025, 8, 16), sanctuaryGoldMat);
    botRing.rotation.x = Math.PI / 2;
    botRing.position.y = -0.26;
    lGroup.add(botRing);

    const halo = new THREE.Sprite(lanternHaloMat);
    halo.scale.set(1.85, 1.85, 1);
    lGroup.add(halo);

    lGroup.position.set(Math.cos(baseAngle) * radius, baseY, Math.sin(baseAngle) * radius);
    root.add(lGroup);

    lanterns.push({
      group: lGroup,
      baseAngle,
      radius,
      baseY,
      bobPhase: i * 0.95,
      orbitSpeed: (i % 2 === 0 ? 1 : -1) * (0.022 + (i % 3) * 0.008),
    });
  }

  // 8. Vivid Multi-Layered Shimmering Aurora Curtains with Gentle Color Shifts High in the Summit Sky Oculus
  const createAuroraCurtainMat = (
    colorA: number,
    colorB: number,
    colorC: number,
    colorEdge: number,
    speed: number,
    phase: number,
  ): THREE.ShaderMaterial =>
    new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: 0 },
        uBoost: { value: 0 },
        uColorA: { value: new THREE.Color(colorA) },
        uColorB: { value: new THREE.Color(colorB) },
        uColorC: { value: new THREE.Color(colorC) },
        uColorEdge: { value: new THREE.Color(colorEdge) },
        uSpeed: { value: speed },
        uPhase: { value: phase },
      },
      vertexShader: /* glsl */ `
        uniform float uTime;
        uniform float uSpeed;
        uniform float uPhase;
        varying vec2 vUv;
        void main() {
          vUv = uv;
          vec3 pos = position;
          // Multi-frequency undulating silk-curtain fold waves sweeping along the ribbon arc
          float wave1 = sin(uv.x * 12.566 + uTime * uSpeed + uPhase) * 0.68;
          float wave2 = cos(uv.x * 21.991 - uTime * uSpeed * 0.78 + uPhase * 1.7) * 0.34;
          float wave3 = sin(uv.x * 6.283 + uTime * uSpeed * 0.45 - uPhase * 0.9) * 0.42;
          float vertWeight = smoothstep(0.0, 0.72, uv.y);
          pos.x += (wave1 + wave2) * vertWeight;
          pos.z += (sin(uv.x * 9.424 - uTime * uSpeed * 0.85 + uPhase) * 0.48 + wave3 * 0.35) * vertWeight;
          pos.y += sin(uv.x * 15.708 + uTime * uSpeed * 0.65 + uPhase) * 0.24 * (0.4 + 0.6 * uv.y);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uOpacity;
        uniform float uBoost;
        uniform vec3 uColorA;
        uniform vec3 uColorB;
        uniform vec3 uColorC;
        uniform vec3 uColorEdge;
        uniform float uSpeed;
        uniform float uPhase;
        varying vec2 vUv;
        void main() {
          // Layered vertical curtain ray striations drifting & shimmering across the aurora veil
          float r1 = 0.5 + 0.5 * sin(vUv.x * 46.0 + uTime * uSpeed * 1.45 + uPhase);
          float r2 = 0.5 + 0.5 * cos(vUv.x * 88.0 - uTime * uSpeed * 1.05 + vUv.y * 2.4);
          float r3 = 0.5 + 0.5 * sin(vUv.x * 24.0 + uTime * 0.48 - uPhase);
          float r4 = 0.5 + 0.5 * cos(vUv.x * 130.0 + uTime * uSpeed * 1.85 + vUv.y * 3.1);
          float rays = pow(r1 * 0.44 + r2 * 0.28 + r3 * 0.18 + r4 * 0.1, 1.42);

          // Luminous lower curtain fringe tapering softly into the starlit zenith above
          float lowerGlow = smoothstep(0.0, 0.2, vUv.y) * smoothstep(0.62, 0.12, vUv.y);
          float bodyFade = smoothstep(0.0, 0.14, vUv.y) * smoothstep(1.0, 0.2, vUv.y);
          float edgeFade = smoothstep(0.0, 0.12, vUv.x) * smoothstep(1.0, 0.88, vUv.x);

          // Gentle time-evolving iridescent color shifts across the three harmonic aurora hues
          float shiftPhase = 0.5 + 0.5 * sin(uTime * 0.34 + vUv.x * 5.2 + uPhase);
          float colorMix = clamp(vUv.y * 1.12 + 0.24 * sin(vUv.x * 8.5 + uTime * 0.52), 0.0, 1.0);
          vec3 baseShift = mix(uColorA, uColorC, shiftPhase * 0.65);
          vec3 col = mix(baseShift, uColorB, colorMix);
          col = mix(col, uColorEdge, lowerGlow * (0.58 + 0.16 * sin(uTime * 1.4 + uPhase)));
          col *= 0.92 + 0.42 * rays;

          float shimmer = 0.84 + 0.16 * sin(uTime * 2.35 + vUv.x * 18.0 + uPhase);
          float alpha = bodyFade * edgeFade * (0.3 + rays * 0.74) * shimmer * uOpacity * (1.0 + uBoost * 0.34);
          gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.88));
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });

  const auroraCurtains: Array<{
    mesh: THREE.Mesh;
    mat: THREE.ShaderMaterial;
    baseY: number;
    rotSpeed: number;
    baseOpacity: number;
  }> = [];
  const auroraSpecs = [
    {
      radius: 7.4,
      height: 6.8,
      y: 22.8,
      arcStart: Math.PI * 0.94,
      arcLen: Math.PI * 1.12,
      colorA: 0x36ffc8,
      colorB: 0x8e68ff,
      colorC: 0x5cf0ff,
      colorEdge: 0xffe690,
      speed: 0.62,
      phase: 0.0,
      rotSpeed: 0.024,
      baseOpacity: 0.62,
    },
    {
      radius: 8.75,
      height: 7.6,
      y: 24.8,
      arcStart: Math.PI * 0.86,
      arcLen: Math.PI * 1.28,
      colorA: 0x5ae8ff,
      colorB: 0xc878ff,
      colorC: 0x52ffbe,
      colorEdge: 0x8effdc,
      speed: -0.48,
      phase: 1.9,
      rotSpeed: -0.018,
      baseOpacity: 0.56,
    },
    {
      radius: 6.25,
      height: 5.6,
      y: 26.4,
      arcStart: Math.PI * 1.02,
      arcLen: Math.PI * 0.96,
      colorA: 0xffe48e,
      colorB: 0x48ffd0,
      colorC: 0xffb8e4,
      colorEdge: 0xffffff,
      speed: 0.54,
      phase: 3.8,
      rotSpeed: 0.032,
      baseOpacity: 0.5,
    },
    {
      radius: 9.55,
      height: 7.2,
      y: 21.0,
      arcStart: Math.PI * 0.9,
      arcLen: Math.PI * 1.2,
      colorA: 0x62ffd4,
      colorB: 0xffa8df,
      colorC: 0x76b8ff,
      colorEdge: 0xffe49c,
      speed: 0.42,
      phase: 5.1,
      rotSpeed: -0.022,
      baseOpacity: 0.46,
    },
    {
      radius: 5.15,
      height: 4.8,
      y: 27.8,
      arcStart: Math.PI * 0.8,
      arcLen: Math.PI * 1.4,
      colorA: 0x8effea,
      colorB: 0xb688ff,
      colorC: 0xffe89e,
      colorEdge: 0xf4fffd,
      speed: -0.66,
      phase: 2.7,
      rotSpeed: 0.038,
      baseOpacity: 0.44,
    },
  ];

  for (const spec of auroraSpecs) {
    const geo = new THREE.CylinderGeometry(
      spec.radius * 0.9,
      spec.radius * 1.05,
      spec.height,
      72,
      10,
      true,
      spec.arcStart,
      spec.arcLen,
    );
    const mat = createAuroraCurtainMat(
      spec.colorA,
      spec.colorB,
      spec.colorC,
      spec.colorEdge,
      spec.speed,
      spec.phase,
    );
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.y = spec.y;
    root.add(mesh);
    auroraCurtains.push({
      mesh,
      mat,
      baseY: spec.y,
      rotSpeed: spec.rotSpeed,
      baseOpacity: spec.baseOpacity,
    });
  }

  // 8b. Overhead Shimmering Aurora Zenith Canopy crowning the open sky vista
  const zenithCanopyMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0 },
      uBoost: { value: 0 },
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
      uniform float uBoost;
      varying vec2 vUv;
      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);
        float ang = atan(p.y, p.x);
        float ribbon1 = 0.5 + 0.5 * sin(ang * 5.0 + r * 6.5 - uTime * 0.65);
        float ribbon2 = 0.5 + 0.5 * cos(ang * 9.0 - r * 8.0 + uTime * 0.48);
        float swirl = pow(ribbon1 * 0.58 + ribbon2 * 0.42, 1.6);
        float ringMask = smoothstep(1.0, 0.25, r) * smoothstep(0.05, 0.35, r);
        vec3 colA = vec3(0.24, 0.98, 0.82);
        vec3 colB = vec3(0.72, 0.48, 1.0);
        vec3 colC = vec3(1.0, 0.88, 0.52);
        vec3 col = mix(colA, colB, 0.5 + 0.5 * sin(ang * 3.0 + uTime * 0.32));
        col = mix(col, colC, swirl * (0.35 + uBoost * 0.35));
        float alpha = ringMask * (0.22 + swirl * 0.65) * uOpacity * (1.0 + uBoost * 0.35);
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.78));
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const zenithCanopyMesh = new THREE.Mesh(new THREE.CircleGeometry(11.4, 56), zenithCanopyMat);
  zenithCanopyMesh.rotation.x = Math.PI / 2;
  zenithCanopyMesh.position.y = 28.6;
  root.add(zenithCanopyMesh);

  // 9. Abundant Drifting, Glowing Floating Lotus Petals swirling through the upper shaft & around the sanctuary arch
  const petalShape = new THREE.Shape();
  petalShape.moveTo(0, -0.19);
  petalShape.bezierCurveTo(0.12, -0.1, 0.15, 0.07, 0, 0.24);
  petalShape.bezierCurveTo(-0.15, 0.07, -0.12, -0.1, 0, -0.19);
  const petalGeo = new THREE.ShapeGeometry(petalShape, 7);
  // Subtle cupped curve along Z so petals catch light organically as they tumble
  const pPos = petalGeo.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < pPos.count; i++) {
    const px = pPos.getX(i);
    const py = pPos.getY(i);
    pPos.setZ(i, px * px * 2.5 + py * py * 0.9);
  }
  petalGeo.computeVertexNormals();

  const lotusPetalMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const petalCount = 280;
  const lotusPetalsMesh = new THREE.InstancedMesh(petalGeo, lotusPetalMat, petalCount);
  lotusPetalsMesh.frustumCulled = false;

  const petalAngle = new Float32Array(petalCount);
  const petalRadius = new Float32Array(petalCount);
  const petalBaseY = new Float32Array(petalCount);
  const petalMinY = new Float32Array(petalCount);
  const petalSpanY = new Float32Array(petalCount);
  const petalSpeed = new Float32Array(petalCount);
  const petalDriftY = new Float32Array(petalCount);
  const petalScale = new Float32Array(petalCount);
  const petalPhase = new Float32Array(petalCount);

  const petalPalette = [
    new THREE.Color(0xffcde4), // luminous lotus rose
    new THREE.Color(0xffe8a6), // lantern gold
    new THREE.Color(0x9cfce8), // aurora jade
    new THREE.Color(0xfff6e4), // pearl ivory
    new THREE.Color(0xdcbcff), // aurora lavender
    new THREE.Color(0xffb8d8), // blossom blush
  ];
  const _petalDummy = new THREE.Object3D();

  for (let i = 0; i < petalCount; i++) {
    // 3 atmospheric bands: sanctuary arch swirl (0..99), upper shaft updraft (100..219), aurora zenith (220..279)
    const isArchBand = i < 100;
    const isZenithBand = i >= 220;

    const ang = isArchBand
      ? THREE.MathUtils.degToRad(192 + Math.random() * 156)
      : Math.random() * Math.PI * 2;
    const r = isArchBand
      ? 4.8 + Math.random() * 4.6
      : isZenithBand
        ? 3.0 + Math.random() * 6.4
        : 2.6 + Math.random() * 6.8;
    const minY = isArchBand ? 9.6 : isZenithBand ? 17.2 : 6.8;
    const spanY = isArchBand ? 9.6 : isZenithBand ? 10.2 : 16.4;
    const y = minY + Math.random() * spanY;

    petalAngle[i] = ang;
    petalRadius[i] = r;
    petalBaseY[i] = y;
    petalMinY[i] = minY;
    petalSpanY[i] = spanY;
    petalSpeed[i] = (i % 2 === 0 ? 1 : -1) * (0.075 + (i % 6) * 0.022);
    petalDriftY[i] = 0.24 + (i % 5) * 0.085;
    petalScale[i] = 0.72 + (i % 6) * 0.16;
    petalPhase[i] = Math.random() * Math.PI * 2;

    _petalDummy.position.set(Math.cos(ang) * r, y, Math.sin(ang) * r);
    _petalDummy.scale.setScalar(petalScale[i]);
    _petalDummy.updateMatrix();
    lotusPetalsMesh.setMatrixAt(i, _petalDummy.matrix);
    lotusPetalsMesh.setColorAt(i, petalPalette[i % petalPalette.length]);
  }
  lotusPetalsMesh.instanceMatrix.needsUpdate = true;
  if (lotusPetalsMesh.instanceColor) lotusPetalsMesh.instanceColor.needsUpdate = true;
  root.add(lotusPetalsMesh);

  return {
    root,
    update(
      time: number,
      weight: number,
      multiplier: number,
      levelFlash: number,
      divineActive = false,
      windX = 0,
    ): void {
      const w = THREE.MathUtils.clamp(weight, 0, 1);
      root.visible = w > 0.015;
      if (!root.visible) return;

      const multNorm = Math.max(0, Math.min(1, (multiplier - 1) / 4));
      const divineBoost = divineActive ? 0.45 : 0;

      // Fade shared sanctuary architecture & lantern materials smoothly
      for (const entry of fadeMaterials) {
        entry.mat.opacity = w * entry.maxOpacity;
      }

      // Animate upper cloud-sea horizon veil
      cloudVeilMat.uniforms.uTime.value = time;
      cloudVeilMat.uniforms.uOpacity.value = w * 0.92;

      // Animate drifting 3D cloud banks
      cloudBankMat.opacity = w * 0.28;
      const cAttr = cloudGeo.getAttribute('position') as THREE.BufferAttribute;
      const cArr = cAttr.array as Float32Array;
      for (let i = 0; i < cloudCount; i++) {
        const ang = cloudAngle[i] + time * cloudSpeed[i];
        const r = cloudRadius[i] + Math.sin(time * 0.4 + i) * 0.25;
        const y = cloudBaseY[i] + Math.sin(time * 0.55 + i * 0.7) * 0.24;
        cArr[i * 3] = Math.cos(ang) * r;
        cArr[i * 3 + 1] = y;
        cArr[i * 3 + 2] = Math.sin(ang) * r;
      }
      cAttr.needsUpdate = true;

      // Animate radiant summit sunburst & starlight crown
      sunburstMat.uniforms.uTime.value = time;
      sunburstMat.uniforms.uOpacity.value = w * (0.62 + 0.1 * Math.sin(time * 1.2));
      sunburstMat.uniforms.uBoost.value = multNorm * 0.6 + levelFlash * 0.8 + divineBoost;

      // Gently levitate the grand altar arch & flanking pagoda eaves
      for (const e of floatingEaves) {
        e.group.position.y = e.baseY + Math.sin(time * 0.85 + e.phase) * 0.16;
      }
      archCrestGroup.rotation.z = time * 0.38;
      crestOuterHalo.rotation.z = -time * 0.72;
      crestOuterHalo.scale.setScalar(1.0 + Math.sin(time * 2.2) * 0.06 + multNorm * 0.12 + divineBoost * 0.12);

      // Animate wind-rippling celestial prayer banners
      bannerMat.uniforms.uTime.value = time;
      bannerMat.uniforms.uOpacity.value = w * 0.78;

      // Animate glowing sky lanterns gently bobbing & drifting
      for (const l of lanterns) {
        const ang = l.baseAngle + Math.sin(time * 0.35 + l.bobPhase) * 0.09 + time * l.orbitSpeed * 0.2;
        const y = l.baseY + Math.sin(time * 1.45 + l.bobPhase) * 0.34;
        l.group.position.set(Math.cos(ang) * l.radius, y, Math.sin(ang) * l.radius);
        l.group.rotation.y = time * 0.4 + l.bobPhase;
      }

      // Animate multi-layered shimmering summit aurora curtains & zenith canopy
      const auroraBoost = multNorm * 0.62 + levelFlash * 0.85 + divineBoost;
      for (let i = 0; i < auroraCurtains.length; i++) {
        const ac = auroraCurtains[i];
        ac.mat.uniforms.uTime.value = time;
        const breathe = 0.92 + 0.12 * Math.sin(time * 0.72 + i * 1.3);
        ac.mat.uniforms.uOpacity.value = w * Math.min(0.86, ac.baseOpacity * 1.12) * breathe;
        ac.mat.uniforms.uBoost.value = auroraBoost;
        ac.mesh.rotation.y = Math.sin(time * 0.18 + i * 1.5) * 0.22 + time * ac.rotSpeed;
        ac.mesh.position.y = ac.baseY + Math.sin(time * 0.48 + i * 1.1) * 0.34;
      }
      zenithCanopyMat.uniforms.uTime.value = time;
      zenithCanopyMat.uniforms.uOpacity.value = w * (0.52 + 0.1 * Math.sin(time * 0.85));
      zenithCanopyMat.uniforms.uBoost.value = auroraBoost;
      zenithCanopyMesh.rotation.z = time * 0.04;

      // Animate abundant drifting, glowing floating lotus petals catching aurora, wind, & divine light
      lotusPetalMat.opacity = Math.min(0.95, w * (0.82 + 0.14 * Math.sin(time * 1.7) + divineBoost * 0.2));
      const windSway = THREE.MathUtils.clamp(windX * 0.28, -1.2, 1.2);
      for (let i = 0; i < petalCount; i++) {
        const ph = petalPhase[i];
        const ang = petalAngle[i] + time * petalSpeed[i] + Math.sin(time * 0.45 + ph) * 0.16;
        const r = petalRadius[i] + Math.sin(time * 0.68 + ph) * 0.56;
        const minY = petalMinY[i];
        const ySpan = petalSpanY[i];
        const y = minY + (((petalBaseY[i] - minY + time * petalDriftY[i]) % ySpan) + ySpan) % ySpan;
        const flutter = 0.88 + 0.22 * Math.sin(time * 2.5 + ph) + divineBoost * 0.14;
        _petalDummy.position.set(Math.cos(ang) * r + windSway * 0.55, y, Math.sin(ang) * r);
        _petalDummy.rotation.set(
          Math.sin(time * 1.35 + ph) * 0.95 + ph,
          time * 0.9 + ph,
          Math.cos(time * 1.15 + ph * 1.3) * 0.8 + windSway * 0.3,
        );
        _petalDummy.scale.setScalar(petalScale[i] * flutter);
        _petalDummy.updateMatrix();
        lotusPetalsMesh.setMatrixAt(i, _petalDummy.matrix);
      }
      lotusPetalsMesh.instanceMatrix.needsUpdate = true;
    },
  };
}
