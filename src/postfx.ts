import * as THREE from 'three';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

/**
 * Lightweight cinematic post-processing finish pass:
 *  - Subtle Contrast-Adaptive Sharpening (CAS-style) for ultra-crisp 8K-like micro-detail
 *    on carved temple stone, brushed gold bells, and filigree without ringing artifacts.
 *  - Filmic warm-highlight / cool-shadow split toning & gentle S-curve micro-contrast.
 *  - Soft atmospheric temple vignette that frames the vertical shaft.
 */
export function createCinematicGradePass(): ShaderPass {
  const shader = {
    uniforms: {
      tDiffuse: { value: null as THREE.Texture | null },
      uResolution: { value: new THREE.Vector2(window.innerWidth, window.innerHeight) },
      uSharpen: { value: 0.42 },
      uVignette: { value: 0.3 },
      uWarmth: { value: 0.0 },
      uGoldenFlash: { value: 0.0 },
      uShadowTint: { value: new THREE.Vector3(0.95, 0.97, 1.06) },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D tDiffuse;
      uniform vec2 uResolution;
      uniform float uSharpen;
      uniform float uVignette;
      uniform float uWarmth;
      uniform float uGoldenFlash;
      uniform vec3 uShadowTint;
      varying vec2 vUv;

      float luma(vec3 c) {
        return dot(c, vec3(0.299, 0.587, 0.114));
      }

      void main() {
        vec2 texel = 1.0 / max(uResolution, vec2(1.0));

        vec4 centerSample = texture2D(tDiffuse, vUv);
        vec3 c = centerSample.rgb;

        // 9-tap FidelityFX-inspired Contrast-Adaptive Sharpening (cardinal + diagonal)
        vec3 n  = texture2D(tDiffuse, vUv + vec2(0.0,  texel.y)).rgb;
        vec3 s  = texture2D(tDiffuse, vUv + vec2(0.0, -texel.y)).rgb;
        vec3 e  = texture2D(tDiffuse, vUv + vec2( texel.x, 0.0)).rgb;
        vec3 w  = texture2D(tDiffuse, vUv + vec2(-texel.x, 0.0)).rgb;

        vec3 nw = texture2D(tDiffuse, vUv + vec2(-texel.x,  texel.y)).rgb;
        vec3 ne = texture2D(tDiffuse, vUv + vec2( texel.x,  texel.y)).rgb;
        vec3 sw = texture2D(tDiffuse, vUv + vec2(-texel.x, -texel.y)).rgb;
        vec3 se = texture2D(tDiffuse, vUv + vec2( texel.x, -texel.y)).rgb;

        vec3 minCard = min(c, min(min(n, s), min(e, w)));
        vec3 maxCard = max(c, max(max(n, s), max(e, w)));
        vec3 minAll  = min(minCard, min(min(nw, ne), min(sw, se)));
        vec3 maxAll  = max(maxCard, max(max(nw, ne), max(sw, se)));

        // Softened neighborhood bounds prevent ringing/halos on bright gold specular edges
        vec3 minBound = 0.5 * (minCard + minAll);
        vec3 maxBound = 0.5 * (maxCard + maxAll);

        // Weighted 8-neighbor ring average (cardinal weight 2, diagonal weight 1)
        vec3 ringAvg = (2.0 * (n + s + e + w) + (nw + ne + sw + se)) / 12.0;

        // Radial optical focus mask: keep the central temple shaft razor-sharp, slightly softer at extreme frame corners
        vec2 centered = vUv - 0.5;
        float distSq = dot(centered * vec2(1.08, 0.92), centered * vec2(1.08, 0.92));
        float focusSharpness = 1.0 - smoothstep(0.28, 0.78, distSq) * 0.35;

        float localContrast = clamp(luma(maxCard - minCard), 0.0, 1.0);
        float adaptiveWeight = uSharpen * focusSharpness * (1.0 - smoothstep(0.22, 0.72, localContrast) * 0.58);
        vec3 sharpened = clamp(c + (c - ringAvg) * adaptiveWeight * 1.95, minBound * 0.96, maxBound * 1.04);

        // Crisp filmic S-curve micro-contrast while preserving deep temple shadow detail
        vec3 sCurve = sharpened * sharpened * (3.0 - 2.0 * sharpened);
        vec3 graded = mix(sharpened, sCurve, 0.14);

        // Stage-aware warm-highlight / cool-shadow split toning
        float lum = luma(graded);
        vec3 highlightTint = vec3(1.045 + uWarmth * 0.055, 1.015 + uWarmth * 0.02, 0.95 - uWarmth * 0.03);
        vec3 toneTint = mix(uShadowTint, highlightTint, smoothstep(0.15, 0.84, lum));
        graded *= toneTint;

        // Gentle vibrancy lift so 24k gold, quartz crystal, sapphire, and carved sandstone pop crisply
        float gLum = luma(graded);
        graded = mix(vec3(gLum), graded, 1.11);

        // Subtle atmospheric temple vignette framing the vertical shaft
        float edgeMask = smoothstep(0.2, 0.75, distSq);
        float vig = 1.0 - edgeMask * uVignette;
        graded *= vig;

        // Brief luminous golden rim/vignette bloom when unlocking 3x/4x/5x streak multipliers
        if (uGoldenFlash > 0.001) {
          vec3 goldGlow = vec3(1.0, 0.86, 0.46) * edgeMask * uGoldenFlash * 0.34;
          graded += goldGlow;
          graded *= 1.0 + uGoldenFlash * 0.05;
        }

        gl_FragColor = vec4(clamp(graded, 0.0, 1.0), centerSample.a);
      }
    `,
  };

  return new ShaderPass(shader);
}
