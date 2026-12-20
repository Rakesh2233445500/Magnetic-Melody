import type { LevelConfig } from './types';

const TIER_TITLES: readonly string[] = [
  'Novice Chime',
  'Awakening Pulse',
  'Gilded Echo',
  'Bronze Resonance',
  'Crystal Whisper',
  'Inverted Harmony',
  'Iron Discipline',
  'Sanctuary Rhythm',
  'Twilight Cadence',
  'Temple Adept',
  'Golden Spire',
  'Resonant Choir',
  'Sapphire Current',
  'Cursed Crucible',
  'Astral Drift',
  'Sacred Tempo',
  'Bellkeeper Vow',
  'Obsidian Test',
  'Prismatic Shaft',
  'Inner Stillness',
  'Harmonic Ascent',
  'Cast-Iron Vigil',
  'Oculus Radiance',
  'Sixfold Resonance',
  'Spirit Communion',
  'Thunderous Bronze',
  'Starlight Chime',
  'Polarity Master',
  'Dissonant Gale',
  'Grand Sanctum',
  'Sovereign Pulse',
  'Gilded Tempest',
  'Crystal Cascade',
  'Iron Labyrinth',
  'Celestial Choir',
  'Eightfold Pillar',
  'Ethereal Surge',
  'Monolithic Echo',
  'Eclipse Resonance',
  'Temple Sage',
  'Radiant Crucible',
  'Astral Convergence',
  'Shattered Curse',
  'Prismatic Zenith',
  'Endless Cadence',
  'Sovereign Chime',
  'Divine Pendulum',
  'Sanctuary Apex',
  'Immortal Echo',
  'Grand Temple Master',
];

/**
 * Returns the progressive difficulty configuration for any level from 1 to 50+ (with endless scaling beyond 50).
 */
export function getLevelConfig(level: number): LevelConfig {
  const lv = Math.max(1, Math.floor(level));
  const t50 = Math.min(1, (lv - 1) / 49);
  const endlessExtra = Math.max(0, lv - 50);

  const title =
    lv <= TIER_TITLES.length
      ? TIER_TITLES[lv - 1]
      : `Transcendent Tier ${lv - 50}`;

  // Target simultaneous sacred bells:
  // Lv 1: 2, Lv 2: 3, Lv 4: 4, Lv 7: 5, Lv 11: 6, Lv 22: 7, Lv 36+: 8
  let targetSacredBells = 2;
  if (lv >= 36) targetSacredBells = 8;
  else if (lv >= 22) targetSacredBells = 7;
  else if (lv >= 11) targetSacredBells = 6;
  else if (lv >= 7) targetSacredBells = 5;
  else if (lv >= 4) targetSacredBells = 4;
  else if (lv >= 2) targetSacredBells = 3;

  // Smooth gravity acceleration: starts gentle (0.90x) -> 1.44x at Level 50 -> asymptotically caps around 1.72x
  const gravityMult =
    0.9 + t50 * 0.54 + Math.min(0.28, endlessExtra * 0.012);

  // Interval between spawning additional sacred bells in a level
  const bellSpawnInterval = Math.max(1.35, 4.2 - t50 * 2.4 - endlessExtra * 0.04);

  // Cursed iron bells begin appearing from Level 2 onward, getting more frequent at higher levels
  const cursedSpawnInterval =
    lv < 2
      ? 0
      : Math.max(4.4, 15.5 - t50 * 9.8 - endlessExtra * 0.14);

  const maxCursedBells = lv < 2 ? 0 : lv >= 18 ? 2 : 1;

  // Wandering temple spirits appear periodically to offer strategic power-ups
  const spiritSpawnInterval = Math.max(10.5, 16.5 - t50 * 4.5);

  // Archetype mix evolves smoothly as level climbs
  const invertedChance =
    lv < 3 ? 0 : Math.min(0.32, 0.12 + t50 * 0.2);
  const bronzeChance =
    lv < 2 ? 0.15 : Math.min(0.34, 0.18 + t50 * 0.16);
  const crystalChance =
    Math.min(0.28, 0.2 + t50 * 0.08);

  // Harmony XP needed to advance to next level (grows gently so early levels feel brisk and late levels rewarding)
  const xpRequired = Math.round(135 + (lv - 1) * 26 + Math.pow(Math.max(0, lv - 1), 1.15) * 4);

  return {
    level: lv,
    title,
    targetSacredBells,
    gravityMult,
    bellSpawnInterval,
    cursedSpawnInterval,
    maxCursedBells,
    spiritSpawnInterval,
    invertedChance,
    bronzeChance,
    crystalChance,
    xpRequired,
  };
}

/**
 * Computes the active score multiplier (1x..5x) and progress (0..1) toward the next tier from the current streak.
 */
export function computeStreakTier(streak: number): {
  multiplier: number;
  progress: number;
  nextThreshold: number;
} {
  if (streak >= 35) {
    return { multiplier: 5, progress: 1, nextThreshold: 35 };
  }
  if (streak >= 22) {
    return { multiplier: 4, progress: (streak - 22) / 13, nextThreshold: 35 };
  }
  if (streak >= 12) {
    return { multiplier: 3, progress: (streak - 12) / 10, nextThreshold: 22 };
  }
  if (streak >= 5) {
    return { multiplier: 2, progress: (streak - 5) / 7, nextThreshold: 12 };
  }
  return { multiplier: 1, progress: streak / 5, nextThreshold: 5 };
}
