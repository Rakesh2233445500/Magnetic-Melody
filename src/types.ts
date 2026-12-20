export type GameScreen = 'title' | 'playing' | 'gameover';

export type BellPolarity = 'standard' | 'inverted';

export type BellKind = 'gold' | 'bronze' | 'crystal' | 'inverted' | 'cursed';

export type BellSize = 'small' | 'medium' | 'large';

export type PowerUpKind = 'shield' | 'slowmo' | 'widefield';

export type StageThemeId = 'sunlit' | 'twilight' | 'monsoon' | 'celestial';

export type LotusShrineState = 'ready' | 'blooming' | 'cooldown';

export type DailyWindProfile = 'crosswind' | 'swirling' | 'gust_bursts';

export type GravityPocketKind = 'low' | 'heavy';

export type DailyTrialTierId = 'bronze' | 'silver' | 'gold' | 'celestial';

export interface DailyTrialTierInfo {
  id: DailyTrialTierId;
  title: string;
  subtitle: string;
  colorHex: string;
  accentHex: string;
  nextHint: string;
}

export interface DailyTrialGhostComparison {
  isFirstToday: boolean;
  isFirstAllTime: boolean;
  isNewTodayBest: boolean;
  isNewAllTimeBest: boolean;
  prevTodayScore: number;
  prevTodayDuration: number;
  deltaTodayScore: number;
  deltaTodayDuration: number;
  prevAllTimeScore: number;
  prevAllTimeDuration: number;
  deltaAllTimeScore: number;
  deltaAllTimeDuration: number;
  tier: DailyTrialTierInfo;
}

export type MysticBlessingKind = 'celestial_ward' | 'harmonic_drift' | 'golden_resonance';

export type MysticAltarState = 'ready' | 'active' | 'cooldown';

export interface MysticAltarSnapshot {
  id: number;
  name: string;
  blessing: MysticBlessingKind;
  blessingLabel: string;
  x: number;
  y: number;
  z: number;
  state: MysticAltarState;
  cooldownRemaining: number;
  chordCharge: number; // 0..1 visual chord resonance buildup
}

export interface ActiveMysticBlessing {
  kind: MysticBlessingKind;
  label: string;
  description: string;
  remaining: number;
  duration: number;
  colorHex: string;
  altarId: number;
}

export interface ActivePowerUp {
  kind: PowerUpKind;
  remaining: number;
  duration: number;
  label: string;
}

export interface LotusBoostState {
  remaining: number;
  duration: number;
  shrinesBloomed: number;
  chain: number;
  powerMult: number;
}

export interface LotusShrineSnapshot {
  id: number;
  x: number;
  y: number;
  z: number;
  state: LotusShrineState;
  bloom: number;
  cooldownRemaining: number;
}

export interface AncestralGuideSnapshot {
  id: number;
  x: number;
  y: number;
  z: number;
  state: 'drifting' | 'swooping' | 'cradling' | 'ascending';
}

export interface SpatialAudioTelemetry {
  lastHeightNorm: number;
  lastReverbSend: number;
  lastCavernSend: number;
  lastPan: number;
  lastStereoWidth?: number;
  lastShimmerSend?: number;
  cosmicCavernSend?: number;
  crystallineTailSend?: number;
  altitudeAcousticScale?: number;
}

/** Compact sampled frame for Daily Trial Pilgrim Ghost replay: [t, charge0..100, holding01, bellsFlat] */
export interface PilgrimGhostBellSample {
  kind: BellKind;
  x: number;
  y: number;
  z: number;
}

export interface PilgrimGhostFrame {
  t: number;
  charge: number;
  holding: boolean;
  bells: PilgrimGhostBellSample[];
}

export interface PilgrimGhostPulseEvent {
  t: number;
  charge: number;
}

export interface PilgrimGhostChimeEvent {
  t: number;
  kind: BellKind;
  x: number;
  y: number;
  freq: number;
}

export interface DailyGhostRecording {
  dateKey: string;
  trialName: string;
  score: number;
  duration: number;
  sampleInterval: number;
  frames: PilgrimGhostFrame[];
  pulses: PilgrimGhostPulseEvent[];
  chimes: PilgrimGhostChimeEvent[];
}

export interface PilgrimGhostSnapshot {
  active: boolean;
  hasRecording: boolean;
  ghostDuration: number;
  ghostScore: number;
  progress: number;
  surpassed: boolean;
  activeGhostBells: number;
  replayedChimes: number;
  replayedPulses: number;
}

export interface ConstellationSnapshot {
  id: string;
  name: string;
  lit: boolean;
  traceProgress: number;
  triggerReason: string;
}

export interface ConstellationsStateSnapshot {
  litCount: number;
  totalCount: number;
  lastTriggeredName: string;
  items: ConstellationSnapshot[];
}

export interface LevelConfig {
  level: number;
  title: string;
  targetSacredBells: number;
  gravityMult: number;
  bellSpawnInterval: number;
  cursedSpawnInterval: number; // 0 means disabled (Level 1)
  maxCursedBells: number;
  spiritSpawnInterval: number;
  invertedChance: number;
  bronzeChance: number;
  crystalChance: number;
  xpRequired: number;
}

export interface LeaderboardEntry {
  duration: number;
  bells: number;
  chimes: number;
  bonusPoints?: number;
  score?: number;
  level?: number;
  bestStreak?: number;
  timestamp: number;
  dailyTrialDate?: string;
  dailyTrialName?: string;
}

export type MantraBellKind = 'gold' | 'crystal' | 'bronze' | 'inverted';

export interface MantraSnapshot {
  enabled: boolean;
  sequence: MantraBellKind[];
  stepIndex: number;
  completedCount: number;
  divineMultiplierRemaining: number;
  divineMultiplierBonus: number;
}

export interface DailyTrialRecord {
  dateKey: string;
  trialName: string;
  bestDuration: number;
  bestScore: number;
  runs: number;
}

export interface AllTimeDailyBest {
  bestDuration: number;
  bestScore: number;
  dateKey?: string;
  trialName?: string;
}

export interface DailyTrialPocketSnapshot {
  kind: GravityPocketKind;
  y: number;
  halfHeight: number;
  gravityMult: number;
}

export interface DailyTrialSnapshot {
  enabled: boolean;
  dateKey: string;
  trialName: string;
  tagline: string;
  windProfile: DailyWindProfile;
  windLabel: string;
  gravityLabel: string;
  scoreMultiplier: number;
  windX: number;
  windZ: number;
  gustIntensity: number;
  gustDirection: number;
  pockets: DailyTrialPocketSnapshot[];
  todayBestDuration: number;
  todayBestScore: number;
  allTimeBestDuration?: number;
  allTimeBestScore?: number;
}

export interface DailyTrialForceField {
  sampleWindForce(x: number, y: number, z: number): { fx: number; fz: number };
  sampleGravityMultiplier(y: number): number;
}

export interface SaveData {
  schemaVersion: number;
  bestDuration: number;
  bestScore?: number;
  bestLevel?: number;
  bestStreak?: number;
  leaderboard: LeaderboardEntry[];
  muted: boolean;
  mantraMode?: boolean;
  dailyTrialMode?: boolean;
  dailyTrialRecords?: Record<string, DailyTrialRecord>;
  allTimeDailyBest?: AllTimeDailyBest;
}

export interface BellSnapshot {
  id: number;
  kind: BellKind;
  polarity: BellPolarity;
  size: BellSize;
  y: number;
  vy: number;
  noteName: string;
}

export interface SpiritSnapshot {
  id: number;
  kind: PowerUpKind;
  x: number;
  y: number;
}

export interface GameStateSnapshot {
  screen: GameScreen;
  score: number;        // Total harmony score (multiplied chimes, bonuses, & duration minus cursed penalties)
  duration: number;     // Raw duration in seconds
  bestDuration: number;
  bonusPoints: number;  // Crystal chime, spirit, lotus, & purified bonus points
  activeBells: number;  // Active sacred bells
  cursedBells: number;  // Active cursed iron bells
  maxBells: number;     // Current level target sacred bells
  chimes: number;
  streak: number;
  bestStreak: number;
  multiplier: number;
  effectiveMultiplier: number;
  dailyScoreMultiplier: number;
  divineMultiplierRemaining: number;
  mantraMode: boolean;
  mantra: MantraSnapshot | null;
  dailyTrialMode: boolean;
  dailyTrial: DailyTrialSnapshot;
  lastDailyGhost?: DailyTrialGhostComparison | null;
  level: number;
  levelTitle: string;
  levelProgress: number; // 0..1
  stageTheme: StageThemeId;
  stageName: string;
  activeChord: string;
  activePowerUp: ActivePowerUp | null;
  activeMysticBlessing: ActiveMysticBlessing | null;
  mysticAltars: MysticAltarSnapshot[];
  mysticAltarsAwakened: number;
  lotusBoost: LotusBoostState | null;
  lotusShrines: LotusShrineSnapshot[];
  ancestralGuides: AncestralGuideSnapshot[];
  ancestralRescues: number;
  harmonicResonances: number;
  spatialAudio: SpatialAudioTelemetry;
  charge: number;
  isHolding: boolean;
  lives: number;
  player: {
    x: number;
    y: number;
    z: number;
    charge: number;
  };
  bells: BellSnapshot[];
  spirits: SpiritSnapshot[];
  trailStats?: {
    ribbons: number;
    sparks: number;
    smokeWisps: number;
  };
  pilgrimGhost?: PilgrimGhostSnapshot;
  constellations?: ConstellationsStateSnapshot;
}

export interface GameHandle {
  state: GameStateSnapshot;
  sim(seconds: number): void;
  pause(): void;
  resume(): void;
  startRun(): void;
  setHold(holding: boolean): void;
  releasePulse(): void;
  setLevel?(level: number): void;
  setStreak?(streak: number): void;
  spawnCursedBell?(): void;
  spawnSpirit?(kind?: PowerUpKind): void;
  triggerLotusShrine?(index?: number): void;
  triggerMysticAltar?(index?: number): void;
  spawnAncestralGuide?(x?: number, y?: number): void;
  triggerHarmonicResonance?(): void;
  setMantraMode?(enabled: boolean): void;
  triggerMantraComplete?(): void;
  setDailyTrialMode?(enabled: boolean): void;
  setDailyTrialDate?(utcDateKey: string): void;
  triggerWindGust?(): void;
  seedPilgrimGhostDemo?(): void;
  triggerConstellation?(index?: number): void;
  finishRunNow?(): void;
}

declare global {
  interface Window {
    game?: GameHandle;
    pillowfort?: {
      storage?: {
        get<T = unknown>(key: string, defaultValue?: T): Promise<T>;
        set(key: string, value: unknown): Promise<void>;
        delete?(key: string): Promise<void>;
        onAutoSave?(cb: () => Record<string, unknown>, opts?: { intervalMs?: number }): () => void;
      };
      gamepad?: {
        setControls?(config: unknown): void;
      };
    };
  }
}
