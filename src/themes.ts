import type { StageThemeId } from './types';

export interface StageThemeConfig {
  id: StageThemeId;
  name: string;
  minLevel: number;
  // Background & Fog
  bgColor: number;
  fogColor: number;
  fogDensity: number;
  // Lighting colors & intensities
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  sunColor: number;
  sunIntensity: number;
  rimColor: number;
  rimIntensity: number;
  goldRimColor: number;
  goldRimIntensity: number;
  crystalFillColor: number;
  crystalFillIntensity: number;
  monkSpotColor: number;
  monkSpotIntensity: number;
  // Architectural, oculus sky portal, & floor properties
  oculusColor: number;
  skyInnerColor: number;
  skyOuterColor: number;
  wallTint: number;
  pillarTint: number;
  floorTint: number;
  floorRoughness: number;
  floorClearcoat: number;
  corniceEmissiveColor: number;
  corniceBaseEmissive: number;
  brazierColor: number;
  brazierIntensity: number;
  brazierFlameColor: number;
  // Volumetric god-ray palette (4 layers: main, inner, accent, outerHaze)
  rayTopColors: [number, number, number, number];
  rayBottomColors: [number, number, number, number];
  rayOpacityScale: number;
  // Ambient dust tint
  dustColor: number;
  dustOpacity: number;
  // Weather & atmospheric feature weights (0..1)
  emberWeight: number;
  incenseMistWeight: number;
  rainWeight: number;
  monsoonMistWeight: number;
  petalWeight: number;
  auroraWeight: number;
  summitSanctuaryWeight: number;
  stormCloudWeight: number;
  twilightSkyWeight: number;
  lightningEnabled: boolean;
  // Post-processing subtle warmth & shadow split-tone bias
  gradeWarmthBias: number;
  shadowTintRgb: [number, number, number];
}

export const STAGE_THEMES: Record<StageThemeId, StageThemeConfig> = {
  // Levels 1–10: Sunlit Sandstone Temple with warm golden dust motes & radiant sunbeam oculus
  sunlit: {
    id: 'sunlit',
    name: 'Sunlit Sandstone Temple',
    minLevel: 1,
    bgColor: 0x0d0908,
    fogColor: 0x160f0c,
    fogDensity: 0.0135,
    hemiSky: 0xffe6ba,
    hemiGround: 0x26203a,
    hemiIntensity: 1.28,
    sunColor: 0xffedc4,
    sunIntensity: 3.25,
    rimColor: 0x8ab2ff,
    rimIntensity: 1.55,
    goldRimColor: 0xffd27d,
    goldRimIntensity: 1.45,
    crystalFillColor: 0xa4eeff,
    crystalFillIntensity: 0.92,
    monkSpotColor: 0xffd488,
    monkSpotIntensity: 13.8,
    oculusColor: 0xfff0c8,
    skyInnerColor: 0xfff8dc,
    skyOuterColor: 0xe6a856,
    wallTint: 0xffffff,
    pillarTint: 0xe2ccb0,
    floorTint: 0xffffff,
    floorRoughness: 0.38,
    floorClearcoat: 0.42,
    corniceEmissiveColor: 0xffc048,
    corniceBaseEmissive: 0.05,
    brazierColor: 0xffaa48,
    brazierIntensity: 24,
    brazierFlameColor: 0xffd87c,
    rayTopColors: [0xfff1c4, 0xfff8dc, 0xd4ecff, 0xffe4a6],
    rayBottomColors: [0xffc668, 0xffe09a, 0x9ecbff, 0x7088c8],
    rayOpacityScale: 1.0,
    dustColor: 0xffe8b0,
    dustOpacity: 0.78,
    emberWeight: 0,
    incenseMistWeight: 0,
    rainWeight: 0,
    monsoonMistWeight: 0,
    petalWeight: 0,
    auroraWeight: 0,
    summitSanctuaryWeight: 0,
    stormCloudWeight: 0,
    twilightSkyWeight: 0,
    lightningEnabled: false,
    gradeWarmthBias: 0.05,
    shadowTintRgb: [0.95, 0.97, 1.06],
  },

  // Levels 11–25: Twilight Incense & Ember Sanctuary with velvet dusk violet/amber lighting, incense mist & rising embers
  twilight: {
    id: 'twilight',
    name: 'Twilight Incense Sanctuary',
    minLevel: 11,
    bgColor: 0x1b0720,
    fogColor: 0x3b1138,
    fogDensity: 0.0235,
    hemiSky: 0xef8eff,
    hemiGround: 0x5c1824,
    hemiIntensity: 1.48,
    sunColor: 0xff7b42,
    sunIntensity: 2.9,
    rimColor: 0xdc68ff,
    rimIntensity: 2.85,
    goldRimColor: 0xff6228,
    goldRimIntensity: 2.55,
    crystalFillColor: 0xff92d6,
    crystalFillIntensity: 1.25,
    monkSpotColor: 0xff9a52,
    monkSpotIntensity: 15.6,
    oculusColor: 0xff7a5c,
    skyInnerColor: 0xff8c52,
    skyOuterColor: 0x4a1068,
    wallTint: 0xdfa6cf,
    pillarTint: 0xc984b8,
    floorTint: 0xe8b0cc,
    floorRoughness: 0.42,
    floorClearcoat: 0.34,
    corniceEmissiveColor: 0xff6b38,
    corniceBaseEmissive: 0.16,
    brazierColor: 0xff521b,
    brazierIntensity: 42,
    brazierFlameColor: 0xff8438,
    rayTopColors: [0xff8c54, 0xf27aff, 0xff5e42, 0xb852ff],
    rayBottomColors: [0x9e288c, 0xff5226, 0x6c1f9c, 0x481066],
    rayOpacityScale: 1.38,
    dustColor: 0xffa478,
    dustOpacity: 0.68,
    emberWeight: 1.0,
    incenseMistWeight: 1.0,
    rainWeight: 0,
    monsoonMistWeight: 0,
    petalWeight: 0,
    auroraWeight: 0,
    summitSanctuaryWeight: 0,
    stormCloudWeight: 0,
    twilightSkyWeight: 1.0,
    lightningEnabled: false,
    gradeWarmthBias: 0.34,
    shadowTintRgb: [1.06, 0.9, 1.08],
  },

  // Levels 26–40: Monsoon Mist & Thunder Shaft with stormy slate-teal lighting, rain-slick floor, dense rain & lightning
  monsoon: {
    id: 'monsoon',
    name: 'Monsoon Mist & Thunder Shaft',
    minLevel: 26,
    bgColor: 0x040f1a,
    fogColor: 0x0a2538,
    fogDensity: 0.0255,
    hemiSky: 0x74ccf0,
    hemiGround: 0x0c2236,
    hemiIntensity: 1.52,
    sunColor: 0x9edcff,
    sunIntensity: 2.35,
    rimColor: 0x2ce6ff,
    rimIntensity: 3.1,
    goldRimColor: 0x5ab2ff,
    goldRimIntensity: 1.95,
    crystalFillColor: 0x4cf4ff,
    crystalFillIntensity: 1.85,
    monkSpotColor: 0xaee6ff,
    monkSpotIntensity: 14.5,
    oculusColor: 0x7ec8ea,
    skyInnerColor: 0x6ab4d8,
    skyOuterColor: 0x0e253b,
    wallTint: 0x8eb8d4,
    pillarTint: 0x78a6c4,
    floorTint: 0x98c6e0,
    floorRoughness: 0.14,
    floorClearcoat: 0.88,
    corniceEmissiveColor: 0x3ad4ff,
    corniceBaseEmissive: 0.14,
    brazierColor: 0x38d4ff,
    brazierIntensity: 28,
    brazierFlameColor: 0x8cf2ff,
    rayTopColors: [0x78d4ff, 0xb8f0ff, 0x34b8e6, 0x4c8ab8],
    rayBottomColors: [0x226494, 0x429cc8, 0x164a74, 0x103052],
    rayOpacityScale: 0.96,
    dustColor: 0x84dcf8,
    dustOpacity: 0.48,
    emberWeight: 0,
    incenseMistWeight: 0,
    rainWeight: 1.0,
    monsoonMistWeight: 1.0,
    petalWeight: 0,
    auroraWeight: 0,
    summitSanctuaryWeight: 0,
    stormCloudWeight: 1.0,
    twilightSkyWeight: 0,
    lightningEnabled: true,
    gradeWarmthBias: -0.34,
    shadowTintRgb: [0.88, 0.99, 1.12],
  },

  // Levels 41–50+: Cloud-Top Summit Sanctuary with sea of clouds, golden altar arches, aurora & starlight
  celestial: {
    id: 'celestial',
    name: 'Cloud-Top Summit Sanctuary',
    minLevel: 41,
    bgColor: 0x060922,
    fogColor: 0x12184a,
    fogDensity: 0.0155,
    hemiSky: 0xb8ccff,
    hemiGround: 0x2a1854,
    hemiIntensity: 1.52,
    sunColor: 0xffe4b2,
    sunIntensity: 2.65,
    rimColor: 0x42ffd8,
    rimIntensity: 2.85,
    goldRimColor: 0xffd258,
    goldRimIntensity: 2.65,
    crystalFillColor: 0xc494ff,
    crystalFillIntensity: 1.85,
    monkSpotColor: 0xffdf8a,
    monkSpotIntensity: 13.8,
    oculusColor: 0xffebb8,
    skyInnerColor: 0xffdf8e,
    skyOuterColor: 0x0c1042,
    wallTint: 0x7280d8,
    pillarTint: 0x8a96e0,
    floorTint: 0x949ce6,
    floorRoughness: 0.24,
    floorClearcoat: 0.68,
    corniceEmissiveColor: 0xffcf64,
    corniceBaseEmissive: 0.22,
    brazierColor: 0xffc65a,
    brazierIntensity: 32,
    brazierFlameColor: 0xffeaa6,
    rayTopColors: [0xffe28c, 0x52ffd8, 0xc28cff, 0x76baff],
    rayBottomColors: [0xffad42, 0x267ce0, 0x723ee0, 0x222e90],
    rayOpacityScale: 0.94,
    dustColor: 0xfff0c4,
    dustOpacity: 0.88,
    emberWeight: 0,
    incenseMistWeight: 0,
    rainWeight: 0,
    monsoonMistWeight: 0,
    petalWeight: 1.0,
    auroraWeight: 1.0,
    summitSanctuaryWeight: 1.0,
    stormCloudWeight: 0,
    twilightSkyWeight: 0,
    lightningEnabled: false,
    gradeWarmthBias: 0.06,
    shadowTintRgb: [0.94, 0.96, 1.12],
  },
};

export function getStageThemeForLevel(level: number): StageThemeConfig {
  const lv = Math.max(1, Math.floor(level));
  if (lv >= 41) return STAGE_THEMES.celestial;
  if (lv >= 26) return STAGE_THEMES.monsoon;
  if (lv >= 11) return STAGE_THEMES.twilight;
  return STAGE_THEMES.sunlit;
}
