import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { createCinematicGradePass } from './postfx';

import type {
  ActiveMysticBlessing,
  ActivePowerUp,
  BellKind,
  DailyGhostRecording,
  DailyTrialGhostComparison,
  DailyTrialTierId,
  GameHandle,
  GameScreen,
  GameStateSnapshot,
  LevelConfig,
  LotusBoostState,
  PowerUpKind,
  SaveData,
  SpatialAudioTelemetry,
} from './types';
import {
  flushCloudSave,
  getAllTimeDailyBest,
  getDailyTrialRecord,
  loadDailyGhostMap,
  loadSaveData,
  persistSaveData,
  recordRunScore,
  saveDailyGhostRecording,
} from './platform';
import { REWARD_IDS, ytPlayables } from './ytPlayables';
import { getUiStrings, type UiStrings } from './i18n';
import { computeStreakTier, getLevelConfig } from './levels';
import { getActivePentatonicChord, TempleAudio } from './audio';
import { TempleParticles } from './particles';
import { BellTrailSystem } from './bellTrails';
import { buildTempleEnvironment, updateTempleRig, type TempleRig } from './templeScene';
import { BellManager } from './bells';
import { getPowerUpMeta, SpiritManager } from './spirits';
import { LotusShrineManager } from './lotusShrines';
import { MysticAltarManager } from './mysticAltars';
import { AncestralGuideManager } from './ancestralGuides';
import { CameraImpactController } from './cameraImpact';
import { getStageThemeForLevel } from './themes';
import { MANTRA_BELL_META, MantraController } from './mantra';
import { computeDailyTrialTier, DailyTrialManager } from './dailyTrial';
import { CelebratoryFireworks } from './fireworks';
import { createDemoGhostRecording, PilgrimGhostRecorder, PilgrimGhostSystem } from './pilgrimGhost';
import { ConstellationManager } from './constellations';

function formatDuration(sec: number): string {
  const clamped = Math.max(0, sec);
  return `${clamped < 10 ? '0' : ''}${clamped.toFixed(1)}s`;
}

function getTierBadgeSvg(tier: DailyTrialTierId): string {
  if (tier === 'celestial') {
    return `<svg viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="24" cy="24" r="21" stroke="#8ef8ff" stroke-width="2" fill="rgba(16,44,58,0.85)"/>
      <polygon points="24,5 28.5,17 41,17 31,24.5 34.5,37 24,29.5 13.5,37 17,24.5 7,17 19.5,17" fill="#ffe994" stroke="#8ef8ff" stroke-width="1.5"/>
      <circle cx="24" cy="23" r="4.5" fill="#ffffff"/>
    </svg>`;
  }
  if (tier === 'gold') {
    return `<svg viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="24" cy="24" r="21" stroke="#ffd76a" stroke-width="2" fill="rgba(60,40,10,0.88)"/>
      <path d="M24 8L30 20L42 24L30 28L24 40L18 28L6 24L18 20L24 8Z" fill="#ffd76a" stroke="#fff6d0" stroke-width="1.5"/>
      <circle cx="24" cy="24" r="4.2" fill="#fff8dc"/>
    </svg>`;
  }
  if (tier === 'silver') {
    return `<svg viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="24" cy="24" r="21" stroke="#cfdbe8" stroke-width="2" fill="rgba(26,34,48,0.88)"/>
      <polygon points="24,8 37,24 24,40 11,24" fill="#cfdbe8" stroke="#ffffff" stroke-width="1.5"/>
      <circle cx="24" cy="24" r="4.5" fill="#2c3e56"/>
    </svg>`;
  }
  return `<svg viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">
    <circle cx="24" cy="24" r="21" stroke="#df9c62" stroke-width="2" fill="rgba(48,26,14,0.88)"/>
    <path d="M24 10L34 34H14L24 10Z" fill="#df9c62" stroke="#ffd8b4" stroke-width="1.5"/>
    <circle cx="24" cy="27" r="3.2" fill="#fff0dc"/>
  </svg>`;
}

const MULT_RING_CIRCUMFERENCE = 2 * Math.PI * 16; // r=16 in SVG viewBox

class MagneticMelodyGame {
  private readonly canvas: HTMLCanvasElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly composer: EffectComposer;
  private readonly bloomPass: UnrealBloomPass;
  private readonly gradePass: ShaderPass;
  private readonly timer = new THREE.Timer();
  private readonly loader = new GLTFLoader();

  private readonly audio = new TempleAudio();
  private readonly cameraImpact = new CameraImpactController();
  private readonly mantra = new MantraController();
  private readonly dailyTrial: DailyTrialManager;
  private readonly particles: TempleParticles;
  private readonly bellTrails: BellTrailSystem;
  private readonly bells: BellManager;
  private readonly spirits: SpiritManager;
  private readonly lotusShrines: LotusShrineManager;
  private readonly mysticAltars: MysticAltarManager;
  private readonly ancestralGuides: AncestralGuideManager;
  private readonly fireworks: CelebratoryFireworks;
  private readonly pilgrimGhost: PilgrimGhostSystem;
  private readonly ghostRecorder = new PilgrimGhostRecorder();
  private dailyGhostMap: Record<string, DailyGhostRecording> = {};
  private readonly constellations: ConstellationManager;
  private rig: TempleRig | null = null;

  // Game state
  private screen: GameScreen = 'title';
  private paused = false;
  private hostPaused = false;
  private adInFlight = false;
  private contextLost = false;
  private ytAudioEnabled = true;
  private userMuted = false;
  private secondWindUsed = false;
  private firstFrameRendered = false;
  private uiStrings: UiStrings = getUiStrings('en');
  private elapsedTime = 0;
  private runDuration = 0;
  private chimesCount = 0;
  private bonusPoints = 0;
  private totalScoreFloat = 0;
  private streak = 0;
  private bestStreak = 0;
  private multiplier = 1;
  private multiplierProgress = 0;

  // 50+ Level progression
  private currentLevel = 1;
  private levelConfig: LevelConfig = getLevelConfig(1);
  private levelXp = 0;
  private levelFlash = 0;
  private pendingThemeSnap = false;

  // Active Temple Spirit Power-Up, Mystic Altar Blessing, Chainable Lotus Shrine Boost, Ancestral Guide Rescues, & Harmonic Resonance
  private activePowerUp: ActivePowerUp | null = null;
  private activeMysticBlessing: ActiveMysticBlessing | null = null;
  private mysticAltarsAwakenedCount = 0;
  private lastDailyGhost: DailyTrialGhostComparison | null = null;
  private endFirework3DTimer = 0;
  private endFirework3DRemaining = 0;
  private endFireworkPalette: readonly number[] = [0xffe066, 0x8ef8ff, 0xffffff];
  private endFireworkGrand = false;
  private lotusBoost: LotusBoostState | null = null;
  private shrinesBloomedCount = 0;
  private ancestralRescuesCount = 0;
  private harmonicResonancesCount = 0;
  private harmonicResonanceCooldown = 0;
  private recentHighChimes: Array<{
    bellId: number;
    x: number;
    y: number;
    z: number;
    freq: number;
    time: number;
  }> = [];
  private spatialAudio: SpatialAudioTelemetry = {
    lastHeightNorm: 0,
    lastReverbSend: 0,
    lastCavernSend: 0,
    lastPan: 0,
  };

  // Magnetic & feedback state
  private isHolding = false;
  private charge = 0;
  private pulseFlash = 0;
  private curseDisrupt = 0;
  private goldenVignetteTimer = 0;
  private failDelay = 0;
  private gamepadHeld = false;

  private saveData: SaveData = {
    schemaVersion: 5,
    bestDuration: 0,
    bestScore: 0,
    bestLevel: 1,
    bestStreak: 0,
    leaderboard: [],
    muted: false,
    mantraMode: false,
    dailyTrialMode: false,
    dailyTrialRecords: {},
    allTimeDailyBest: { bestDuration: 0, bestScore: 0 },
  };

  // DOM references
  private readonly hudTopStack = document.getElementById('hud-top-stack')!;
  private readonly hudBottom = document.getElementById('hud-bottom')!;
  private readonly hudCenter = document.getElementById('hud-center')!;
  private readonly hudTimer = document.getElementById('hud-timer')!;
  private readonly hudLevel = document.getElementById('hud-level')!;
  private readonly hudLevelTitle = document.getElementById('hud-level-title')!;
  private readonly levelProgressFill = document.getElementById('level-progress-fill')!;
  private readonly hudBells = document.getElementById('hud-bells')!;
  private readonly hudScore = document.getElementById('hud-score')!;
  private readonly hudBest = document.getElementById('hud-best')!;
  private readonly hudMult = document.getElementById('hud-mult')!;
  private readonly hudStreak = document.getElementById('hud-streak')!;
  private readonly multRingFg = document.getElementById('mult-ring-fg') as unknown as SVGCircleElement;
  private readonly powerupPill = document.getElementById('powerup-pill')!;
  private readonly powerupDot = document.getElementById('powerup-dot')!;
  private readonly powerupName = document.getElementById('powerup-name')!;
  private readonly powerupBarFill = document.getElementById('powerup-bar-fill')!;
  private readonly powerupTime = document.getElementById('powerup-time')!;
  private readonly mysticAuraPill = document.getElementById('mystic-aura-pill')!;
  private readonly mysticAuraDot = document.getElementById('mystic-aura-dot')!;
  private readonly mysticAuraName = document.getElementById('mystic-aura-name')!;
  private readonly mysticAuraBarFill = document.getElementById('mystic-aura-bar-fill')!;
  private readonly mysticAuraTime = document.getElementById('mystic-aura-time')!;
  private readonly lotusPill = document.getElementById('lotus-pill')!;
  private readonly lotusName = document.getElementById('lotus-name')!;
  private readonly lotusChainEl = document.getElementById('lotus-chain')!;
  private readonly lotusBarFill = document.getElementById('lotus-bar-fill')!;
  private readonly lotusTime = document.getElementById('lotus-time')!;
  private readonly resonanceBadge = document.getElementById('resonance-badge')!;
  private readonly resonanceLabel = document.getElementById('resonance-label')!;
  private readonly constellationBadge = document.getElementById('constellation-badge')!;
  private readonly constellationLabel = document.getElementById('constellation-label')!;
  private readonly dailyTrialPill = document.getElementById('daily-trial-pill')!;
  private readonly dtHudName = document.getElementById('dt-hud-name')!;
  private readonly dtHudBonus = document.getElementById('dt-hud-bonus')!;
  private readonly dtHudWind = document.getElementById('dt-hud-wind')!;
  private readonly dtHudGravity = document.getElementById('dt-hud-gravity')!;
  private readonly dtHudGhost = document.getElementById('dt-hud-ghost')!;
  private readonly dailyTrialCard = document.getElementById('daily-trial-card') as HTMLButtonElement;
  private readonly dtTitleDate = document.getElementById('dt-title-date')!;
  private readonly dtTitleBonus = document.getElementById('dt-title-bonus')!;
  private readonly dtTitleName = document.getElementById('dt-title-name')!;
  private readonly dtToggleStatus = document.getElementById('dt-toggle-status')!;
  private readonly dtTitleWind = document.getElementById('dt-title-wind')!;
  private readonly dtTitleGravity = document.getElementById('dt-title-gravity')!;
  private readonly dtTitleBest = document.getElementById('dt-title-best')!;
  private readonly mantraBar = document.getElementById('mantra-bar')!;
  private readonly mantraStepsEl = document.getElementById('mantra-steps')!;
  private readonly mantraDivineBadge = document.getElementById('mantra-divine-badge')!;
  private readonly mantraToggleBtn = document.getElementById('mantra-toggle-btn') as HTMLButtonElement;
  private readonly mantraToggleText = document.getElementById('mantra-toggle-text')!;
  private readonly titleMantraBtn = document.getElementById('title-mantra-btn') as HTMLButtonElement;
  private readonly titleMantraText = document.getElementById('title-mantra-text')!;
  private readonly levelupBanner = document.getElementById('levelup-banner')!;
  private readonly curseVignette = document.getElementById('curse-vignette')!;
  private readonly streakVignette = document.getElementById('streak-vignette')!;
  private readonly floatingCallouts = document.getElementById('floating-callouts')!;
  private readonly bonusPop = document.getElementById('bonus-pop')!;
  private readonly chargeTrack = document.getElementById('charge-track')!;
  private readonly chargeFill = document.getElementById('charge-fill')!;
  private readonly chargeCaption = document.getElementById('charge-caption')!;
  private readonly toastBanner = document.getElementById('toast-banner')!;
  private readonly muteBtn = document.getElementById('mute-btn') as HTMLButtonElement;
  private readonly titleScreen = document.getElementById('title-screen')!;
  private readonly gameoverScreen = document.getElementById('gameover-screen')!;
  private readonly playBtn = document.getElementById('play-btn') as HTMLButtonElement;
  private readonly replayBtn = document.getElementById('replay-btn') as HTMLButtonElement;
  private readonly endEyebrowEl = document.getElementById('end-eyebrow')!;
  private readonly finalDurationEl = document.getElementById('final-duration')!;
  private readonly newBestBadge = document.getElementById('new-best-badge')!;
  private readonly endSummaryEl = document.getElementById('end-summary')!;
  private readonly endTierBadge = document.getElementById('end-tier-badge')!;
  private readonly endTierEmblem = document.getElementById('end-tier-emblem')!;
  private readonly endTierKicker = document.getElementById('end-tier-kicker')!;
  private readonly endTierTitle = document.getElementById('end-tier-title')!;
  private readonly endTierSub = document.getElementById('end-tier-sub')!;
  private readonly endDailyGhost = document.getElementById('end-daily-ghost')!;
  private readonly ghostPbBanner = document.getElementById('ghost-pb-banner')!;
  private readonly ghostTodayLabel = document.getElementById('ghost-today-label')!;
  private readonly ghostTodayDeltas = document.getElementById('ghost-today-deltas')!;
  private readonly ghostAllTimeLabel = document.getElementById('ghost-alltime-label')!;
  private readonly ghostAllTimeDeltas = document.getElementById('ghost-alltime-deltas')!;
  private readonly endDailyBanner = document.getElementById('end-daily-banner')!;
  private readonly leaderboardList = document.getElementById('leaderboard-list')!;
  private readonly leaderboardHeadingEl = document.getElementById('leaderboard-heading')!;
  private readonly endBestScoreEl = document.getElementById('end-best-score')!;
  private readonly secondWindBtn = document.getElementById('second-wind-btn') as HTMLButtonElement;
  private readonly adStatusMsg = document.getElementById('ad-status-msg')!;
  private readonly pauseOverlay = document.getElementById('pause-overlay')!;
  private readonly pauseTitleEl = document.getElementById('pause-title')!;
  private readonly pauseSubtitleEl = document.getElementById('pause-subtitle')!;
  private readonly pauseResumeBtn = document.getElementById('pause-resume-btn') as HTMLButtonElement;
  private readonly controlHintEl = document.querySelector('.control-hint') as HTMLElement | null;

  private toastTimer = 0;
  private bonusPopTimer = 0;
  private resonanceBadgeTimer = 0;
  private constellationBadgeTimer = 0;
  private levelupBannerTimer = 0;
  private multPopTimer = 0;
  private streakBumpTimer = 0;
  private mantraPulseTimer = 0;
  private lastMantraRenderKey = '';
  private lastHudTimerText = '';
  private lastHudBellsText = '';
  private lastHudScoreText = '';
  private lastHudLevelText = '';
  private lastHudLevelTitleText = '';
  private baseFov = 54;
  private readonly baseCamPos = new THREE.Vector3(0, 3.2, 14.8);
  private readonly baseCamTarget = new THREE.Vector3(0, 5.3, 0);

  constructor() {
    this.canvas = document.getElementById('game-canvas') as HTMLCanvasElement;

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    const isCoarsePointer = window.matchMedia?.('(pointer: coarse)').matches ?? false;
    const rawDpr = window.devicePixelRatio || 1;
    const initialDpr = Math.min(rawDpr, isCoarsePointer ? 2 : 2.5);
    this.renderer.setPixelRatio(initialDpr);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(54, window.innerWidth / window.innerHeight, 0.2, 95);
    this.camera.position.copy(this.baseCamPos);
    this.camera.lookAt(this.baseCamTarget);

    // WebGL2 MSAA HalfFloat render target preserves razor-sharp hardware antialiasing & HDR highlights
    const msaaTarget = new THREE.WebGLRenderTarget(
      Math.max(1, Math.floor(window.innerWidth * initialDpr)),
      Math.max(1, Math.floor(window.innerHeight * initialDpr)),
      {
        type: THREE.HalfFloatType,
        samples: 4,
      },
    );
    this.composer = new EffectComposer(this.renderer, msaaTarget);
    this.composer.setPixelRatio(initialDpr);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      0.22,
      0.42,
      0.92,
    );
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());
    this.gradePass = createCinematicGradePass();
    this.composer.addPass(this.gradePass);

    this.particles = new TempleParticles(this.scene);
    this.bellTrails = new BellTrailSystem(this.scene);
    this.dailyTrial = new DailyTrialManager(this.scene, {
      onGustStart: (dirX, intensity) => {
        if (this.screen === 'playing') {
          this.audio.playWindGustWhoosh(dirX, intensity);
        }
      },
    });

    this.spirits = new SpiritManager(this.scene, {
      onActivated: (kind, pos, colorHex) => {
        if (this.screen !== 'playing') return;
        const meta = getPowerUpMeta(kind);
        this.activePowerUp = {
          kind,
          remaining: meta.duration,
          duration: meta.duration,
          label: meta.label,
        };
        const spiritBonus = Math.round(75 * this.getTotalScoreMultiplier());
        this.bonusPoints += spiritBonus;
        this.totalScoreFloat += spiritBonus;
        this.levelXp += 24;
        this.audio.playSpiritBlessing(kind);
        this.particles.emitSpiritBurst(pos, colorHex);
        this.showBonusPop(`+${spiritBonus} ${meta.label}`, 'spirit');
        const desc =
          kind === 'shield'
            ? 'Cursed Ward • Purifies Cursed Iron Bells'
            : kind === 'slowmo'
              ? 'Feather Fall • Gentle Slow-Motion Gravity'
              : 'Wide Magnetic Field • Amplified Lift & Cushion';
        this.showToast(`Temple Spirit • ${desc}`, 3.4, 'spirit');
        this.pulseFlash = Math.max(this.pulseFlash, 0.72);
      },
    });

    this.lotusShrines = new LotusShrineManager(this.scene, {
      onBloom: (_shrineId, pos, pan, heightNorm) => {
        if (this.screen !== 'playing') return;
        this.shrinesBloomedCount++;
        const nextChain = this.lotusBoost ? this.lotusBoost.chain + 1 : 1;
        const chainTier = Math.min(5, nextChain);
        const boostDuration = Math.min(12.0, 8.5 + (nextChain - 1) * 0.85);
        const powerMult = Math.round((1.24 + (chainTier - 1) * 0.09) * 100) / 100;
        this.lotusBoost = {
          remaining: boostDuration,
          duration: boostDuration,
          shrinesBloomed: this.shrinesBloomedCount,
          chain: nextChain,
          powerMult,
        };
        if (nextChain >= 2) {
          this.incrementStreak();
        }
        const baseLotusPts = 60 + (nextChain - 1) * 45;
        const lotusBonus = Math.round(baseLotusPts * this.getTotalScoreMultiplier());
        this.bonusPoints += lotusBonus;
        this.totalScoreFloat += lotusBonus;
        this.levelXp += 16 + Math.min(20, (nextChain - 1) * 5);
        this.audio.playLotusBloom(pan, heightNorm, this.multiplier, this.currentLevel, nextChain);
        this.particles.emitLotusBloom(pos, nextChain);
        if (nextChain >= 2) {
          this.spawnFloatingCallout(pos, `LOTUS CHAIN x${nextChain}! +${lotusBonus}`, 'lotus');
          this.showBonusPop(`+${lotusBonus} Lotus Chain x${nextChain}`, 'lotus');
          this.showToast(
            `Lotus Chain x${nextChain} • Soaring Magnetic Power (${boostDuration.toFixed(1)}s)`,
            3.3,
            'lotus',
          );
          this.pulseFlash = Math.max(this.pulseFlash, Math.min(1.0, 0.78 + (chainTier - 1) * 0.06));
        } else {
          this.spawnFloatingCallout(pos, `LOTUS BLOOM! +${lotusBonus}`, 'lotus');
          this.showBonusPop(`+${lotusBonus} Lotus Resonance`, 'lotus');
          this.showToast(`Lotus Shrine Bloomed • Chain Shrines for Power Surge (${boostDuration.toFixed(1)}s)`, 3.2, 'lotus');
          this.pulseFlash = Math.max(this.pulseFlash, 0.78);
        }
      },
    });

    this.fireworks = new CelebratoryFireworks(
      document.getElementById('fireworks-canvas') as HTMLCanvasElement,
    );

    this.mysticAltars = new MysticAltarManager(this.scene, {
      onAwaken: (blessing, altarName, pos, pan, heightNorm, colorHexNum) => {
        if (this.screen !== 'playing') return;
        this.mysticAltarsAwakenedCount++;
        this.activeMysticBlessing = { ...blessing };
        const mysticBonus = Math.round(125 * this.getTotalScoreMultiplier());
        this.bonusPoints += mysticBonus;
        this.totalScoreFloat += mysticBonus;
        this.levelXp += 22;
        this.incrementStreak();
        this.audio.playMysticAltarAwaken(pan, heightNorm, this.multiplier, this.currentLevel);
        this.particles.emitMysticAltarBurst(pos, colorHexNum);
        this.spawnFloatingCallout(pos, `${blessing.label.toUpperCase()}! +${mysticBonus}`, 'mystic');
        this.showBonusPop(`+${mysticBonus} ${blessing.label}`, 'mystic');
        this.showToast(`${altarName} • ${blessing.label}: ${blessing.description}`, 3.8, 'mystic');
        this.pulseFlash = Math.max(this.pulseFlash, 0.85);
      },
    });

    this.ancestralGuides = new AncestralGuideManager(this.scene, {
      onAppear: () => {
        if (this.screen !== 'playing') return;
        this.showToast('Ancestral Spirit Guide Descending • Watching Over Falling Bells', 3.4, 'ancestral');
      },
      onTrailMote: (pos, isRescuing, dt) => {
        if (this.screen === 'playing') {
          this.particles.emitSpiritGuideMote(pos, isRescuing, dt);
        }
      },
      onCradleBegin: (_bell, pos, pan) => {
        if (this.screen !== 'playing') return;
        this.audio.playAncestralCradleChime(pan, this.multiplier, this.currentLevel);
        this.particles.emitAncestralCradleShockwave(pos);
        this.pulseFlash = Math.max(this.pulseFlash, 0.54);
      },
      onCradleSparkle: (pos, angle) => {
        if (this.screen === 'playing') {
          this.particles.emitAncestralCradleSpiral(pos, angle);
        }
      },
      onRescue: (_bell, pos, pan, _heightNorm) => {
        if (this.screen !== 'playing') return;
        this.ancestralRescuesCount++;
        const prevMult = this.multiplier;
        // Boost player streak by +3 (can trigger multiplier milestone!)
        for (let s = 0; s < 3; s++) {
          this.incrementStreak();
        }
        const rescueBonus = Math.round(120 * this.getTotalScoreMultiplier());
        this.bonusPoints += rescueBonus;
        this.totalScoreFloat += rescueBonus;
        this.levelXp += 22;
        this.audio.playAncestralRescue(pan, this.multiplier, this.currentLevel);
        this.particles.emitAncestralRescue(pos);
        const calloutTxt =
          this.multiplier > prevMult
            ? `ANCESTRAL RESCUE! x${this.multiplier} BOOST!`
            : `ANCESTRAL RESCUE! +3 STREAK`;
        this.spawnFloatingCallout(pos, calloutTxt, 'ancestral');
        this.showBonusPop(`+${rescueBonus} Celestial Rescue`, 'ancestral');
        this.showToast('Ancestral Spirit Rescue • Bell Cradled Skyward & Streak Boosted!', 3.6, 'ancestral');
        this.pulseFlash = Math.max(this.pulseFlash, 0.88);
      },
    });

    this.pilgrimGhost = new PilgrimGhostSystem(this.scene, {
      onGhostChime: (freq, kind, pan, heightNorm) => {
        if (this.screen === 'playing' && this.dailyTrial.isEnabled()) {
          this.audio.playGhostBellChime(freq, kind, pan, heightNorm);
        }
      },
      onGhostSurpassed: (ghostDur) => {
        if (this.screen === 'playing' && this.dailyTrial.isEnabled()) {
          this.showToast(`Surpassed Pilgrim Ghost (${formatDuration(ghostDur)}) • Climbing Beyond Personal Best!`, 3.2, 'spirit');
        }
      },
    });

    this.constellations = new ConstellationManager(this.scene, {
      onIlluminate: (_id, name, reason, worldPos, pan, idx) => {
        if (this.screen !== 'playing') return;
        const cBonus = Math.round(95 * this.getTotalScoreMultiplier());
        this.bonusPoints += cBonus;
        this.totalScoreFloat += cBonus;
        this.levelXp += 16;
        this.audio.playConstellationChime(idx, pan, this.multiplier, this.currentLevel);
        this.constellationLabel.textContent = `✦ ${name}`;
        this.constellationBadge.classList.add('show');
        this.constellationBadgeTimer = 3.4;
        this.spawnFloatingCallout(
          new THREE.Vector3(worldPos.x * 0.45, Math.min(11.8, worldPos.y - 3.6), 0),
          `✦ ${name.toUpperCase()} +${cBonus}`,
          'constellation',
        );
        this.showBonusPop(`+${cBonus} ${name}`, 'constellation');
        this.showToast(`Constellation Illuminated • ${name} (${reason})`, 3.3, 'constellation');
        this.pulseFlash = Math.max(this.pulseFlash, 0.58);
      },
    });

    this.bells = new BellManager(this.scene, {
      onChime: (bell, intensity, bonusPoints, countsForStreak) => {
        if (this.screen === 'playing') {
          this.chimesCount++;
          if (countsForStreak) {
            this.incrementStreak();
          }
          const totalMult = this.getTotalScoreMultiplier();
          const chimeScore = 10 * totalMult;
          this.totalScoreFloat += chimeScore;
          this.levelXp += 10;

          if (bonusPoints > 0) {
            const multBonus = Math.round(bonusPoints * totalMult);
            this.bonusPoints += multBonus;
            this.totalScoreFloat += multBonus;
            this.levelXp += 8;
            this.showBonusPop(`+${multBonus} Crystal`, 'crystal');
            this.spawnFloatingCallout(
              new THREE.Vector3(bell.x, bell.y + 0.9, bell.z),
              `+${multBonus} CRYSTAL`,
              'crystal',
            );
          }
          const pan = THREE.MathUtils.clamp(bell.x / 5.0, -0.78, 0.78);
          const heightNorm = THREE.MathUtils.clamp((bell.y - 0.5) / 15.5, 0, 1);
          const depthNorm = THREE.MathUtils.clamp(bell.z / 3.0, -1, 1);
          const telemetry = this.audio.playBellChime(
            bell.noteFreq,
            bell.size,
            bell.kind,
            intensity,
            pan,
            this.multiplier,
            this.currentLevel,
            bell.laneIndex,
            heightNorm,
            depthNorm,
          );
          this.spatialAudio = {
            lastHeightNorm: telemetry.heightNorm,
            lastReverbSend: telemetry.reverbSend,
            lastCavernSend: telemetry.cavernSend,
            lastPan: telemetry.pan,
            lastStereoWidth: telemetry.stereoWidth,
            lastShimmerSend: telemetry.shimmerSend,
            cosmicCavernSend: telemetry.cosmicCavernSend,
            crystallineTailSend: telemetry.crystallineTailSend,
            altitudeAcousticScale: telemetry.altitudeAcousticScale,
          };

          // Record Daily Trial Pilgrim Ghost chime event
          if (this.dailyTrial.isEnabled() && bell.kind !== 'cursed') {
            this.ghostRecorder.recordChime(this.runDuration, bell.kind, bell.x, bell.y, bell.noteFreq);
          }

          // Optional Rhythmic Mantra Chime Mode matching
          if (countsForStreak && this.mantra.isEnabled() && bell.kind !== 'cursed') {
            const mantraRes = this.mantra.onBellChime(bell.kind);
            if (mantraRes.completed) {
              this.handleMantraCompleted(new THREE.Vector3(bell.x, bell.y + 0.65, bell.z));
            } else if (mantraRes.matched) {
              this.audio.playMantraStep(mantraRes.stepIndex, pan, this.multiplier, this.currentLevel);
              this.mantraBar.classList.add('pulse');
              this.mantraPulseTimer = 0.22;
            }
          }

          // Check Ancient Mystic Altar chord activation & Night-Sky Mystic Constellations in upper tiers
          if (bell.kind !== 'cursed') {
            this.mysticAltars.onBellChime(bell, this.elapsedTime);
            this.constellations.onBellChime(bell.id, bell.kind, bell.noteFreq, bell.y, this.elapsedTime);
          }

          // Detect high-altitude / near-summit simultaneous chimes for Harmonic Resonance
          if (bell.kind !== 'cursed' && bell.y >= 8.0) {
            this.recordHighAltitudeChime(bell.id, bell.x, bell.y + 0.45 * bell.scale, bell.z, bell.noteFreq);
          }
        }
        this.particles.emitBellChimeWave(
          new THREE.Vector3(bell.x, bell.y + 0.45 * bell.scale, bell.z),
          bell.kind,
          intensity,
          this.screen === 'playing' ? this.multiplier : 1,
        );
      },
      onFloorHit: (bell) => {
        if (this.screen !== 'playing' || this.failDelay > 0) return;
        this.particles.emitFloorImpact(new THREE.Vector3(bell.x, 0.08, bell.z));
        this.audio.playFloorImpact();
        this.cameraImpact.triggerSacredFloorImpact();
        this.isHolding = false;
        this.charge = 0;
        this.audio.updateChargeHum(false, 0, this.multiplier, this.currentLevel);
        this.failDelay = 0.72;
      },
      onCursedHit: (bell) => {
        if (this.screen !== 'playing') return;
        const penalty = 75;
        this.totalScoreFloat = Math.max(0, this.totalScoreFloat - penalty);
        this.streak = 0;
        this.multiplier = 1;
        this.multiplierProgress = 0;
        this.curseDisrupt = 1.0;
        this.cameraImpact.triggerCursedCatchJolt(bell.x);
        this.hudMult.classList.add('broken');
        this.curseVignette.classList.add('flash');
        const pan = THREE.MathUtils.clamp(bell.x / 5.0, -0.75, 0.75);
        this.audio.playCursedClang(pan);
        const hitPos = new THREE.Vector3(bell.x, bell.y + 0.45, bell.z);
        this.particles.emitCursedDisrupt(hitPos);
        this.spawnFloatingCallout(hitPos, `CURSED! -${penalty} PTS`, 'cursed');
        this.showBonusPop(`-${penalty} Cursed Clang • Streak Lost`, 'cursed');
      },
      onCursedPurified: (bell) => {
        if (this.screen !== 'playing') return;
        const reward = Math.round(100 * this.getTotalScoreMultiplier());
        this.bonusPoints += reward;
        this.totalScoreFloat += reward;
        this.levelXp += 18;
        this.incrementStreak();
        const pan = THREE.MathUtils.clamp(bell.x / 5.0, -0.75, 0.75);
        this.audio.playShieldPurify(pan);
        const pos = new THREE.Vector3(bell.x, bell.y + 0.45, bell.z);
        this.particles.emitSpiritBurst(pos, 0x52ffb8);
        this.spawnFloatingCallout(pos, `PURIFIED! +${reward}`, 'spirit');
        this.showBonusPop(`+${reward} Curse Purified`, 'spirit');
      },
      onCursedSpawned: (bell) => {
        if (this.screen !== 'playing') return;
        const pan = THREE.MathUtils.clamp(bell.x / 5.0, -0.75, 0.75);
        this.audio.playCursedSpawnDrone(pan);
      },
      onCursedAvoided: (bell) => {
        this.particles.emitCursedDissolve(new THREE.Vector3(bell.x, 0.1, bell.z));
        if (this.screen === 'playing') {
          this.cameraImpact.triggerCursedFloorThud(bell.x);
          const pan = THREE.MathUtils.clamp(bell.x / 5.0, -0.75, 0.75);
          this.audio.playCursedFloorThud(pan);
        }
      },
      onCursedEmber: (pos, dt) => {
        this.particles.emitCursedEmbers(pos, dt);
      },
      onBellTrail: (pos, kind, dt) => {
        if (this.screen === 'playing') {
          this.particles.emitBellStreakTrail(pos, kind, this.multiplier, dt);
        }
      },
      onSpecialSpawned: (kind: BellKind) => {
        if (kind === 'crystal') {
          this.showToast('Crystal Chime • Bonus Points & Sparkle', 3.4, 'crystal');
        } else if (kind === 'bronze') {
          this.showToast('Heavy Bronze Bell • Deep Bass Resonance', 3.4, 'bronze');
        } else if (kind === 'inverted') {
          this.showToast('Inverted Bell • Repelled Upward on Hold', 3.8, 'inverted');
        } else if (kind === 'cursed') {
          this.showToast('Cursed Iron Bell • Avoid Catching — Let It Pass!', 4.0, 'cursed');
        }
      },
    });

    this.bindEvents();
    this.handleResize();
    this.exposeHandle();
    this.installYouTubePlayablesHooks();
    void this.init();
  }

  private installYouTubePlayablesHooks(): void {
    ytPlayables.installHealthHooks();

    // Initialize audio state directly from YouTube Playables SDK
    this.ytAudioEnabled = ytPlayables.isAudioEnabled();
    this.applyEffectiveMute();

    ytPlayables.onAudioEnabledChange((enabled) => {
      this.ytAudioEnabled = enabled;
      if (enabled) {
        this.userMuted = false;
      }
      this.applyEffectiveMute();
    });

    ytPlayables.onPause(() => {
      this.enterHostPause();
      void flushCloudSave(this.saveData);
    });

    ytPlayables.onResume(() => {
      this.exitHostPause();
    });
  }

  private applyEffectiveMute(): void {
    const effectiveMuted = !this.ytAudioEnabled || this.userMuted;
    this.audio.setMuted(effectiveMuted);
    this.updateMuteLabel();
  }

  private enterHostPause(): void {
    this.hostPaused = true;
    this.paused = true;
    this.isHolding = false;
    this.charge = 0;
    this.audio.suspend();
    this.pauseOverlay.classList.add('active');
  }

  private exitHostPause(): void {
    if (this.adInFlight || this.contextLost) {
      this.hostPaused = false;
      this.pauseOverlay.classList.remove('active');
      return;
    }
    this.hostPaused = false;
    this.paused = false;
    this.pauseOverlay.classList.remove('active');
    this.timer.update(performance.now());
    this.audio.resume();
  }

  private applyLocalization(bcp47Tag: string): void {
    this.uiStrings = getUiStrings(bcp47Tag);
    this.pauseTitleEl.textContent = this.uiStrings.pausedTitle;
    this.pauseSubtitleEl.textContent = this.uiStrings.pausedSubtitle;
    this.pauseResumeBtn.textContent = this.uiStrings.resume;
    this.leaderboardHeadingEl.textContent = this.uiStrings.leaderboardTitle;
    this.secondWindBtn.textContent = this.uiStrings.secondWindAd;
    if (this.controlHintEl) {
      this.controlHintEl.textContent = this.uiStrings.controlHint;
    }
    this.updateMuteLabel();
    this.updateMantraToggleUI();
    this.updateDailyTrialUI();
  }

  private async handleReplayWithInterstitial(): Promise<void> {
    if (this.adInFlight) return;
    this.adInFlight = true;
    this.paused = true;
    this.audio.suspend();
    try {
      await ytPlayables.requestInterstitialAd();
    } catch {
      ytPlayables.logWarning();
    } finally {
      this.adInFlight = false;
      this.paused = this.hostPaused || this.contextLost;
      if (!this.paused) {
        this.timer.update(performance.now());
        this.audio.resume();
      }
      this.startRun();
    }
  }

  private async handleSecondWindRewardedAd(): Promise<void> {
    if (this.adInFlight || this.secondWindUsed || this.screen !== 'gameover') return;
    this.adInFlight = true;
    this.secondWindBtn.disabled = true;
    this.secondWindBtn.textContent = this.uiStrings.adLoading;
    this.adStatusMsg.classList.remove('show');
    this.paused = true;
    this.audio.suspend();

    let earned = false;
    try {
      earned = await ytPlayables.requestRewardedAd(REWARD_IDS.SECOND_WIND);
    } catch {
      ytPlayables.logWarning();
      earned = false;
    } finally {
      this.adInFlight = false;
      this.paused = this.hostPaused || this.contextLost;
      if (!this.paused) {
        this.timer.update(performance.now());
        this.audio.resume();
      }
    }

    if (earned) {
      this.grantSecondWind();
    } else {
      this.secondWindBtn.disabled = false;
      this.secondWindBtn.textContent = this.uiStrings.secondWindAd;
      this.adStatusMsg.textContent = ytPlayables.isInPlayablesEnv()
        ? this.uiStrings.adNotEarned
        : this.uiStrings.adUnavailable;
      this.adStatusMsg.classList.add('show');
    }
  }

  private grantSecondWind(): void {
    this.secondWindUsed = true;
    this.screen = 'playing';
    this.failDelay = 0;
    this.isHolding = false;
    this.charge = 0;
    this.curseDisrupt = 0;

    this.fireworks.stop();
    this.endFirework3DRemaining = 0;
    this.gameoverScreen.classList.remove('active');
    this.secondWindBtn.classList.add('hidden');
    this.adStatusMsg.classList.remove('show');
    this.hudTopStack.classList.add('visible');
    this.hudBottom.classList.add('visible');

    this.bells.rescueForSecondWind();

    // Grant protective Cursed Ward shield so the player recovers cleanly
    const shieldMeta = getPowerUpMeta('shield');
    this.activePowerUp = {
      kind: 'shield',
      remaining: Math.min(6.0, shieldMeta.duration),
      duration: shieldMeta.duration,
      label: shieldMeta.label,
    };

    this.audio.playSpiritBlessing('shield');
    this.pulseFlash = Math.max(this.pulseFlash, 0.85);
    this.showToast(this.uiStrings.secondWindToast, 3.6, 'spirit');
    this.syncHud();
    this.syncGameHandleState();
  }

  private async init(): Promise<void> {
    // Load locale exclusively from YouTube Playables SDK (never navigator.language, never saved)
    ytPlayables
      .getLanguage()
      .then((langTag) => {
        this.applyLocalization(langTag);
      })
      .catch(() => {});

    loadSaveData()
      .then((loaded) => {
        this.saveData = loaded;
        this.userMuted = loaded.muted;
        this.applyEffectiveMute();
        this.mantra.setEnabled(Boolean(loaded.mantraMode), [], this.currentLevel);
        this.updateMantraToggleUI();
        this.dailyTrial.setEnabled(Boolean(loaded.dailyTrialMode));
        this.updateDailyTrialUI();
        this.hudBest.textContent = formatDuration(loaded.bestDuration);
      })
      .catch(() => {});

    loadDailyGhostMap()
      .then((ghostMap) => {
        this.dailyGhostMap = ghostMap;
      })
      .catch(() => {});

    const [rig] = await Promise.all([
      buildTempleEnvironment(this.scene, this.renderer, this.loader),
      this.bells.load(this.loader),
    ]);
    this.rig = rig;
    this.pilgrimGhost.setMonkTemplate(rig.monkScene);
    this.bells.startAttractPreview();
    this.hudBest.textContent = formatDuration(this.saveData.bestDuration);
    this.updateMantraToggleUI();
    this.updateDailyTrialUI();

    // Render initial title frame, signal firstFrameReady strictly before gameReady
    this.composer.render();
    if (!this.firstFrameRendered) {
      this.firstFrameRendered = true;
      ytPlayables.notifyFirstFrameReady();
    }

    requestAnimationFrame(this.loop);
    ytPlayables.notifyGameReady();
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    this.canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.contextLost = true;
      this.paused = true;
      this.audio.suspend();
    });
    this.canvas.addEventListener('webglcontextrestored', () => {
      this.contextLost = false;
      this.paused = this.hostPaused || this.adInFlight;
      if (!this.paused) {
        this.audio.resume();
      }
    });

    this.playBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.audio.unlock();
      this.startRun();
    });

    this.replayBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.audio.unlock();
      void this.handleReplayWithInterstitial();
    });

    this.secondWindBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.audio.unlock();
      void this.handleSecondWindRewardedAd();
    });

    this.pauseResumeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.audio.unlock();
      this.exitHostPause();
    });

    const onMantraToggle = (e: MouseEvent) => {
      e.stopPropagation();
      this.audio.unlock();
      this.setMantraMode(!this.mantra.isEnabled(), true);
    };
    this.titleMantraBtn.addEventListener('click', onMantraToggle);
    this.mantraToggleBtn.addEventListener('click', onMantraToggle);

    this.dailyTrialCard.addEventListener('click', (e) => {
      e.stopPropagation();
      this.audio.unlock();
      this.setDailyTrialMode(!this.dailyTrial.isEnabled(), true);
    });

    this.muteBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.audio.unlock();
      this.userMuted = !this.userMuted;
      this.saveData.muted = this.userMuted;
      this.applyEffectiveMute();
      void persistSaveData(this.saveData);
    });

    const onPointerDown = (e: PointerEvent) => {
      if (this.screen !== 'playing' || this.failDelay > 0 || this.paused) return;
      if ((e.target as HTMLElement)?.closest('button')) return;
      this.audio.unlock();
      this.beginHold();
    };
    const onPointerUp = () => {
      if (this.screen !== 'playing') return;
      this.endHold();
    };

    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    window.addEventListener('blur', onPointerUp);

    window.addEventListener('keydown', (e) => {
      if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
        e.preventDefault();
        if (this.hostPaused || this.adInFlight) return;
        if (this.screen === 'title') {
          this.audio.unlock();
          this.startRun();
          return;
        }
        if (this.screen === 'gameover') {
          this.audio.unlock();
          void this.handleReplayWithInterstitial();
          return;
        }
        if (!e.repeat && this.screen === 'playing' && this.failDelay <= 0) {
          this.audio.unlock();
          this.beginHold();
        }
      } else if (e.code === 'KeyM') {
        this.muteBtn.click();
      }
    });

    window.addEventListener('keyup', (e) => {
      if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
        if (this.screen === 'playing') {
          this.endHold();
        }
      }
    });
  }

  private handleResize = (): void => {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    const aspect = w / h;

    if (aspect < 0.85) {
      this.baseFov = 66;
      this.baseCamPos.set(0, 3.2, 16.6);
      this.baseCamTarget.set(0, 5.6, 0);
    } else if (aspect < 1.25) {
      this.baseFov = 58;
      this.baseCamPos.set(0, 3.2, 15.2);
      this.baseCamTarget.set(0, 5.5, 0);
    } else {
      this.baseFov = 54;
      this.baseCamPos.set(0, 3.2, 14.8);
      this.baseCamTarget.set(0, 5.3, 0);
    }

    const isCoarsePointer = window.matchMedia?.('(pointer: coarse)').matches ?? false;
    const rawDpr = window.devicePixelRatio || 1;
    const dpr = Math.min(rawDpr, isCoarsePointer ? 2 : 2.5);
    this.camera.fov = this.baseFov;
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(dpr);
    this.composer.setSize(w, h);
    this.bloomPass.setSize(w, h);
    this.gradePass.uniforms.uResolution.value.set(Math.max(1, w * dpr), Math.max(1, h * dpr));
    this.bellTrails.setPixelRatio(dpr);
    this.fireworks.resize();
  };

  private getEffectiveMultiplier(): number {
    return this.multiplier + this.mantra.getDivineBonus();
  }

  private getDailyScoreMultiplier(): number {
    return this.dailyTrial.isEnabled() ? this.dailyTrial.getConfig().scoreMultiplier : 1.0;
  }

  private getMysticScoreMultiplier(): number {
    return this.activeMysticBlessing?.kind === 'golden_resonance' ? 1.5 : 1.0;
  }

  private getTotalScoreMultiplier(): number {
    return this.getEffectiveMultiplier() * this.getDailyScoreMultiplier() * this.getMysticScoreMultiplier();
  }

  private updateMuteLabel(): void {
    this.muteBtn.textContent = this.audio.isMuted() ? this.uiStrings.soundOff : this.uiStrings.soundOn;
  }

  private updateDailyTrialUI(): void {
    const cfg = this.dailyTrial.getConfig();
    const enabled = this.dailyTrial.isEnabled();
    const rec = getDailyTrialRecord(this.saveData, cfg.dateKey);

    this.dailyTrialCard.classList.toggle('active', enabled);
    this.dailyTrialCard.setAttribute('aria-pressed', enabled ? 'true' : 'false');
    this.dtTitleDate.textContent = `Daily Trial • ${cfg.dateKey} UTC`;
    this.dtTitleBonus.textContent = `${cfg.scoreMultiplier}x Score Bonus`;
    this.dtTitleName.textContent = cfg.trialName;
    this.dtToggleStatus.textContent = enabled ? 'Active' : 'Tap to Enable';
    this.dtTitleWind.textContent = cfg.windLabel;
    this.dtTitleGravity.textContent = cfg.gravityLabel;
    this.dtTitleBest.textContent =
      rec && (rec.bestDuration > 0 || rec.bestScore > 0)
        ? `Today's Best: ${formatDuration(rec.bestDuration)} • ${rec.bestScore} pts`
        : "Today's Best: --";

    this.playBtn.textContent = enabled ? this.uiStrings.playDaily : this.uiStrings.play;
    this.replayBtn.textContent = enabled ? this.uiStrings.retryDaily : this.uiStrings.playAgain;
  }

  private setDailyTrialMode(enabled: boolean, persist = true): void {
    this.dailyTrial.setEnabled(enabled);
    if (this.screen === 'playing') {
      this.dailyTrial.resetRun();
    }
    this.saveData.dailyTrialMode = enabled;
    this.updateDailyTrialUI();
    if (persist) {
      void persistSaveData(this.saveData);
    }
    if (this.screen === 'playing') {
      this.syncHud();
    }
    this.syncGameHandleState();
  }

  private updateMantraToggleUI(): void {
    const enabled = this.mantra.isEnabled();
    this.titleMantraBtn.classList.toggle('active', enabled);
    this.titleMantraBtn.setAttribute('aria-pressed', enabled ? 'true' : 'false');
    this.titleMantraText.textContent = enabled ? this.uiStrings.mantraOn : this.uiStrings.mantraOff;

    this.mantraToggleBtn.classList.toggle('active', enabled);
    this.mantraToggleBtn.setAttribute('aria-pressed', enabled ? 'true' : 'false');
    this.mantraToggleText.textContent = enabled ? this.uiStrings.mantraHudOn : this.uiStrings.mantraHudOff;
  }

  private setMantraMode(enabled: boolean, showFeedback = false): void {
    const activeKinds = this.bells
      .getActiveBells()
      .filter((b) => b.kind !== 'cursed')
      .map((b) => b.kind);
    this.mantra.setEnabled(enabled, activeKinds, this.currentLevel);
    this.saveData.mantraMode = enabled;
    this.lastMantraRenderKey = '';
    this.updateMantraToggleUI();
    void persistSaveData(this.saveData);
    if (showFeedback && this.screen === 'playing') {
      this.showToast(
        enabled
          ? 'Mantra Mode On • Match Bell Tones for Divine +2x & Lotus Blessings'
          : 'Mantra Mode Off • Free Meditative Chime Flow',
        3.0,
        'mantra',
      );
    }
    if (this.screen === 'playing') {
      this.syncHud();
    }
    this.syncGameHandleState();
  }

  private handleMantraCompleted(originPos: THREE.Vector3): void {
    const totalMult = this.getTotalScoreMultiplier();
    const mantraBonus = Math.round(150 * totalMult);
    this.bonusPoints += mantraBonus;
    this.totalScoreFloat += mantraBonus;
    this.levelXp += 24;

    this.audio.playMantraComplete(this.multiplier, this.currentLevel);
    this.particles.emitMantraBlessingWave();
    this.pulseFlash = Math.max(this.pulseFlash, 0.92);
    this.streakVignette.classList.add('flash');
    this.goldenVignetteTimer = 0.55;
    this.mantraBar.classList.add('pulse');
    this.mantraPulseTimer = 0.36;

    // Summon a Lotus Blessing: auto-bloom a ready Lotus Shrine, or grant direct Lotus Boost + Cursed Ward
    const bloomedShrine = this.lotusShrines.triggerReadyShrine();
    if (!bloomedShrine) {
      const nextChain = this.lotusBoost ? this.lotusBoost.chain + 1 : 1;
      const chainTier = Math.min(5, nextChain);
      const boostDuration = 10.0;
      this.lotusBoost = {
        remaining: boostDuration,
        duration: boostDuration,
        shrinesBloomed: this.shrinesBloomedCount,
        chain: nextChain,
        powerMult: Math.round((1.24 + (chainTier - 1) * 0.09) * 100) / 100,
      };
      if (!this.activePowerUp) {
        const shieldMeta = getPowerUpMeta('shield');
        this.activePowerUp = {
          kind: 'shield',
          remaining: shieldMeta.duration,
          duration: shieldMeta.duration,
          label: shieldMeta.label,
        };
      }
    }

    const calloutPos = new THREE.Vector3(originPos.x * 0.45, Math.max(7.8, originPos.y + 1.8), originPos.z);
    this.spawnFloatingCallout(calloutPos, `MANTRA COMPLETE! +2x DIVINE`, 'mantra');
    this.showBonusPop(`+${mantraBonus} Divine Mantra`, 'mantra');
    this.showToast('Lotus Blessing Summoned • +2x Divine Multiplier Active!', 3.6, 'mantra');
    this.constellations.onMantraComplete();
  }

  private showToast(
    message: string,
    durationSec: number,
    variant: 'crystal' | 'bronze' | 'inverted' | 'cursed' | 'spirit' | 'lotus' | 'ancestral' | 'mantra' | 'mystic' | 'constellation' = 'inverted',
  ): void {
    this.toastBanner.textContent = message;
    this.toastBanner.classList.remove(
      'toast-crystal',
      'toast-bronze',
      'toast-inverted',
      'toast-cursed',
      'toast-spirit',
      'toast-lotus',
      'toast-ancestral',
      'toast-mantra',
      'toast-mystic',
      'toast-constellation',
    );
    this.toastBanner.classList.add(`toast-${variant}`, 'show');
    this.toastTimer = durationSec;
  }

  private showBonusPop(
    text: string,
    variant: 'crystal' | 'cursed' | 'spirit' | 'lotus' | 'ancestral' | 'resonance' | 'mantra' | 'mystic' | 'constellation' = 'crystal',
  ): void {
    this.bonusPop.textContent = text;
    this.bonusPop.classList.remove(
      'pop-cursed',
      'pop-spirit',
      'pop-lotus',
      'pop-ancestral',
      'pop-resonance',
      'pop-mantra',
      'pop-mystic',
      'pop-constellation',
    );
    if (variant !== 'crystal') {
      this.bonusPop.classList.add(`pop-${variant}`);
    }
    this.bonusPop.classList.add('show');
    this.bonusPopTimer = 1.35;
  }

  private spawnFloatingCallout(
    worldPos: THREE.Vector3,
    text: string,
    variant: 'cursed' | 'mult' | 'crystal' | 'spirit' | 'lotus' | 'ancestral' | 'resonance' | 'mantra' | 'mystic' | 'constellation',
  ): void {
    const projected = worldPos.clone().project(this.camera);
    const sx = THREE.MathUtils.clamp((projected.x * 0.5 + 0.5) * window.innerWidth, 110, window.innerWidth - 110);
    const sy = THREE.MathUtils.clamp((-projected.y * 0.5 + 0.5) * window.innerHeight, 176, window.innerHeight - 120);

    const el = document.createElement('div');
    el.className = `floating-callout callout-${variant}`;
    el.textContent = text;
    el.style.left = `${Math.round(sx)}px`;
    el.style.top = `${Math.round(sy)}px`;
    this.floatingCallouts.appendChild(el);

    // Auto-remove after animation finishes
    window.setTimeout(() => {
      el.remove();
    }, 1400);
  }

  private recordHighAltitudeChime(bellId: number, x: number, y: number, z: number, freq: number): void {
    const now = this.elapsedTime;
    const windowSec = 0.48;
    // Prune stale entries & keep latest chime per bellId
    this.recentHighChimes = this.recentHighChimes.filter(
      (c) => now - c.time <= windowSec && c.bellId !== bellId,
    );
    this.recentHighChimes.push({ bellId, x, y, z, freq, time: now });

    if (this.recentHighChimes.length >= 2 && this.harmonicResonanceCooldown <= 0) {
      const positions = this.recentHighChimes.map((c) => new THREE.Vector3(c.x, c.y, c.z));
      const freqs = this.recentHighChimes.map((c) => c.freq);
      this.triggerHarmonicResonance(positions, freqs);
      this.recentHighChimes = [];
    }
  }

  private triggerHarmonicResonance(positions: THREE.Vector3[], freqs: number[]): void {
    if (this.screen !== 'playing' || positions.length < 2) return;
    this.harmonicResonancesCount++;
    this.harmonicResonanceCooldown = 1.15;

    const bellCount = positions.length;
    const centroid = new THREE.Vector3();
    for (const p of positions) centroid.add(p);
    centroid.divideScalar(bellCount);

    const pan = THREE.MathUtils.clamp(centroid.x / 5.0, -0.72, 0.72);
    const bonus = Math.round((45 + (bellCount - 2) * 30) * this.getTotalScoreMultiplier());
    this.bonusPoints += bonus;
    this.totalScoreFloat += bonus;
    this.levelXp += 10 + (bellCount - 2) * 4;

    this.audio.playHarmonicResonance(freqs, pan, bellCount, this.multiplier, this.currentLevel);
    this.particles.emitHarmonicResonance(positions, bellCount);

    const badgeText = bellCount >= 3 ? `Harmonic Resonance • ${bellCount} Bells` : 'Harmonic Resonance';
    this.resonanceLabel.textContent = badgeText;
    this.resonanceBadge.classList.add('show');
    this.resonanceBadgeTimer = 2.45;

    this.spawnFloatingCallout(centroid, `HARMONIC RESONANCE! +${bonus}`, 'resonance');
    this.showBonusPop(`+${bonus} Harmonic Resonance`, 'resonance');
    this.pulseFlash = Math.max(this.pulseFlash, 0.74);

    // Resonating high-altitude harmonic chords can also awaken the nearest ready Ancient Mystic Altar
    this.mysticAltars.onHarmonicResonance(centroid);
    // And illuminate Night-Sky Mystic Constellations in the upper temple shaft
    this.constellations.onHarmonicResonance(bellCount);
  }

  private incrementStreak(): void {
    this.streak++;
    if (this.streak > this.bestStreak) {
      this.bestStreak = this.streak;
    }
    this.hudStreak.classList.add('bump');
    this.streakBumpTimer = 0.16;

    const prevMult = this.multiplier;
    const tier = computeStreakTier(this.streak);
    this.multiplier = tier.multiplier;
    this.multiplierProgress = tier.progress;
    this.hudMult.classList.remove('broken');
    if (this.multiplier > prevMult) {
      this.hudMult.classList.add('pop');
      this.multPopTimer = 0.34;
      this.pulseFlash = Math.max(this.pulseFlash, 0.62);
      this.audio.playStreakMilestone(this.multiplier, this.currentLevel);
      if (this.multiplier >= 3) {
        this.cameraImpact.triggerStreakUnlock(this.multiplier);
        this.streakVignette.classList.add('flash');
        this.goldenVignetteTimer = 0.48;
      }
      const tierLabels: Record<number, string> = {
        2: 'x2 HARMONY!',
        3: 'x3 RESONANCE!',
        4: 'x4 RADIANCE!',
        5: 'x5 TRANSCENDENCE!',
      };
      this.spawnFloatingCallout(
        new THREE.Vector3(0, 3.6, 0),
        tierLabels[this.multiplier] ?? `x${this.multiplier} STREAK!`,
        'mult',
      );
    }
  }

  private advanceLevel(): void {
    const prevTheme = getStageThemeForLevel(this.currentLevel);
    this.currentLevel++;
    this.levelConfig = getLevelConfig(this.currentLevel);
    const nextTheme = getStageThemeForLevel(this.currentLevel);
    this.levelFlash = 1.0;
    this.audio.playLevelUp(this.currentLevel);
    this.particles.emitLevelUpWave();
    if (nextTheme.id !== prevTheme.id) {
      this.levelupBanner.textContent = `Level ${this.currentLevel} • ${nextTheme.name}`;
      this.levelupBannerTimer = 3.2;
    } else {
      this.levelupBanner.textContent = `Level ${this.currentLevel} • ${this.levelConfig.title}`;
      this.levelupBannerTimer = 2.6;
    }
    this.levelupBanner.classList.add('show');
  }

  private computeTotalScore(): number {
    return Math.max(0, Math.round(this.totalScoreFloat));
  }

  public startRun(): void {
    this.screen = 'playing';
    this.secondWindUsed = false;
    this.secondWindBtn.classList.add('hidden');
    this.secondWindBtn.disabled = false;
    this.secondWindBtn.textContent = this.uiStrings.secondWindAd;
    this.adStatusMsg.classList.remove('show');
    this.runDuration = 0;
    this.chimesCount = 0;
    this.bonusPoints = 0;
    this.totalScoreFloat = 0;
    this.streak = 0;
    this.bestStreak = 0;
    this.multiplier = 1;
    this.multiplierProgress = 0;

    this.currentLevel = 1;
    this.levelConfig = getLevelConfig(1);
    this.levelXp = 0;
    this.levelFlash = 0;
    this.activePowerUp = null;
    this.activeMysticBlessing = null;
    this.mysticAltarsAwakenedCount = 0;
    this.lastDailyGhost = null;
    this.endFirework3DRemaining = 0;
    this.endFirework3DTimer = 0;
    this.fireworks.stop();
    this.lotusBoost = null;
    this.shrinesBloomedCount = 0;
    this.ancestralRescuesCount = 0;
    this.harmonicResonancesCount = 0;
    this.harmonicResonanceCooldown = 0;
    this.recentHighChimes = [];

    this.isHolding = false;
    this.charge = 0;
    this.pulseFlash = 0;
    this.curseDisrupt = 0;
    this.goldenVignetteTimer = 0;
    this.cameraImpact.reset();
    this.failDelay = 0;
    this.toastTimer = 0;
    this.bonusPopTimer = 0;
    this.resonanceBadgeTimer = 0;
    this.constellationBadgeTimer = 0;
    this.levelupBannerTimer = 0;
    this.mantraPulseTimer = 0;
    this.lastMantraRenderKey = '';
    this.toastBanner.classList.remove('show');
    this.bonusPop.classList.remove('show');
    this.resonanceBadge.classList.remove('show');
    this.constellationBadge.classList.remove('show');
    this.levelupBanner.classList.remove('show');
    this.curseVignette.classList.remove('flash');
    this.streakVignette.classList.remove('flash');
    this.powerupPill.classList.remove('visible');
    this.mysticAuraPill.classList.remove('visible', 'aura-celestial_ward', 'aura-harmonic_drift', 'aura-golden_resonance');
    this.lotusPill.classList.remove('visible', 'chain-2', 'chain-3', 'chain-4', 'chain-5');
    this.lotusChainEl.classList.remove('show');
    this.mantraBar.classList.remove('pulse', 'divine-active');
    this.dailyTrialPill.classList.remove('visible', 'gusting');
    this.dtHudGhost.classList.remove('show', 'ahead');
    this.endTierBadge.classList.remove('show', 'tier-bronze', 'tier-silver', 'tier-gold', 'tier-celestial');
    this.endDailyGhost.classList.remove('show');
    this.ghostPbBanner.classList.remove('show');
    this.hudMult.classList.remove('broken', 'pop', 'divine');
    this.hudStreak.classList.remove('bump');
    this.hudCenter.classList.remove('tier-2', 'tier-3', 'tier-4', 'tier-5');
    this.chargeTrack.classList.remove('cursed-disrupt');
    this.floatingCallouts.innerHTML = '';

    this.titleScreen.classList.remove('active');
    this.gameoverScreen.classList.remove('active');
    this.hudTopStack.classList.add('visible');
    this.hudBottom.classList.add('visible');

    this.bells.startRun();
    this.bellTrails.clear();
    this.spirits.clear();
    this.ancestralGuides.clear();
    this.lotusShrines.reset();
    this.mysticAltars.reset();
    this.constellations.reset();
    this.mantra.resetRun(['gold', 'crystal'], 1);
    this.dailyTrial.resetRun();
    this.updateMantraToggleUI();
    this.updateDailyTrialUI();

    if (this.dailyTrial.isEnabled()) {
      const cfg = this.dailyTrial.getConfig();
      const existingGhost = this.dailyGhostMap[cfg.dateKey] ?? null;
      this.ghostRecorder.start(cfg.dateKey, cfg.trialName);
      this.pilgrimGhost.startReplay(existingGhost);
      const ghostHint = existingGhost
        ? ` • Racing Pilgrim Ghost (${formatDuration(existingGhost.duration)})`
        : '';
      this.showToast(
        `Daily Trial • ${cfg.trialName} (${cfg.scoreMultiplier}x Score Bonus)${ghostHint}`,
        3.6,
        'spirit',
      );
    } else {
      this.ghostRecorder.stop();
      this.pilgrimGhost.stop();
    }

    this.hudBest.textContent = formatDuration(this.saveData.bestDuration);
    this.syncHud();
    this.syncGameHandleState();
  }

  private renderGhostDeltas(
    container: HTMLElement,
    isFirst: boolean,
    deltaScore: number,
    deltaDur: number,
    prevScore: number,
    prevDur: number,
    firstLabel: string,
  ): void {
    container.innerHTML = '';
    if (isFirst) {
      const chip = document.createElement('span');
      chip.className = 'ghost-delta delta-pos';
      chip.textContent = firstLabel;
      container.appendChild(chip);
      return;
    }

    const scoreChip = document.createElement('span');
    scoreChip.className = `ghost-delta ${deltaScore > 0 ? 'delta-pos' : deltaScore < 0 ? 'delta-neg' : 'delta-even'}`;
    scoreChip.textContent = `${deltaScore >= 0 ? '+' : ''}${deltaScore} pts`;

    const durRounded = Math.round(deltaDur * 10) / 10;
    const durChip = document.createElement('span');
    durChip.className = `ghost-delta ${durRounded > 0 ? 'delta-pos' : durRounded < 0 ? 'delta-neg' : 'delta-even'}`;
    durChip.textContent = `${durRounded >= 0 ? '+' : ''}${durRounded.toFixed(1)}s`;

    const refChip = document.createElement('span');
    refChip.style.color = '#9bb5ae';
    refChip.style.fontWeight = '400';
    refChip.textContent = `(PB ${prevScore} / ${formatDuration(prevDur)})`;

    container.append(scoreChip, durChip, refChip);
  }

  private finishRun(): void {
    this.screen = 'gameover';
    this.isHolding = false;
    this.charge = 0;
    this.activePowerUp = null;
    this.activeMysticBlessing = null;
    this.lotusBoost = null;
    this.mysticAuraPill.classList.remove('visible', 'aura-celestial_ward', 'aura-harmonic_drift', 'aura-golden_resonance');
    this.lotusPill.classList.remove('visible', 'chain-2', 'chain-3', 'chain-4', 'chain-5');
    this.lotusChainEl.classList.remove('show');
    this.mantraBar.classList.remove('visible', 'pulse', 'divine-active');
    this.dailyTrialPill.classList.remove('visible', 'gusting');
    this.dtHudGhost.classList.remove('show', 'ahead');
    this.resonanceBadge.classList.remove('show');
    this.constellationBadge.classList.remove('show');
    this.curseVignette.classList.remove('flash');
    this.streakVignette.classList.remove('flash');
    this.audio.updateChargeHum(false, 0, this.multiplier, this.currentLevel);

    const activeBells = this.bells.getSacredCount();
    const totalScore = this.computeTotalScore();
    const roundedDur = Math.round(this.runDuration * 10) / 10;
    const isDaily = this.dailyTrial.isEnabled();
    const dailyCfg = this.dailyTrial.getConfig();
    const recordedGhost = isDaily ? this.ghostRecorder.finalize(this.runDuration, totalScore) : null;
    this.ghostRecorder.stop();
    this.pilgrimGhost.stop();
    const {
      updated,
      isNewBest,
      isNewDailyBest,
      isNewAllTimeDailyBest,
      prevDailyBest,
      prevAllTimeDailyBest,
      rank,
    } = recordRunScore(
      this.saveData,
      this.runDuration,
      activeBells,
      this.chimesCount,
      this.bonusPoints,
      totalScore,
      this.currentLevel,
      this.bestStreak,
      isDaily ? { dateKey: dailyCfg.dateKey, trialName: dailyCfg.trialName } : null,
    );
    this.saveData = updated;
    void persistSaveData(updated);
    if (totalScore > 0) {
      void ytPlayables.sendScore(totalScore);
    }
    if (isDaily && recordedGhost && (isNewDailyBest || !this.dailyGhostMap[dailyCfg.dateKey])) {
      this.dailyGhostMap[dailyCfg.dateKey] = recordedGhost;
      void saveDailyGhostRecording(this.dailyGhostMap, recordedGhost).then((clean) => {
        this.dailyGhostMap = clean;
      });
    }
    this.updateDailyTrialUI();

    this.hudTopStack.classList.remove('visible');
    this.hudBottom.classList.remove('visible');
    this.endEyebrowEl.textContent = isDaily
      ? `Daily Trial • ${dailyCfg.trialName}`
      : 'The Bell Touched Stone';
    this.finalDurationEl.textContent = formatDuration(this.runDuration);

    const showBest = isDaily ? isNewDailyBest || isNewBest : isNewBest;
    this.newBestBadge.textContent =
      isDaily && isNewDailyBest ? this.uiStrings.newDailyBest : this.uiStrings.newBest;
    this.newBestBadge.classList.toggle('show', showBest);
    this.endBestScoreEl.textContent = `Best Score: ${this.saveData.bestScore ?? totalScore} pts`;
    this.adStatusMsg.classList.remove('show');
    this.secondWindBtn.disabled = false;
    this.secondWindBtn.textContent = this.uiStrings.secondWindAd;
    this.secondWindBtn.classList.toggle('hidden', this.secondWindUsed);

    const chimeLabel = this.chimesCount === 1 ? 'Chime' : 'Chimes';
    const dailyBonusSuffix = isDaily ? ` (${dailyCfg.scoreMultiplier}x Daily Bonus)` : '';
    this.endSummaryEl.textContent = `Level ${this.currentLevel} • ${this.chimesCount} ${chimeLabel} • Best Streak ${this.bestStreak} • ${totalScore} pts${dailyBonusSuffix}`;

    if (isDaily) {
      const tier = computeDailyTrialTier(totalScore, roundedDur);
      const isFirstToday = prevDailyBest.runs === 0 && prevDailyBest.score === 0 && prevDailyBest.duration === 0;
      const isFirstAllTime = prevAllTimeDailyBest.score === 0 && prevAllTimeDailyBest.duration === 0;
      const deltaTodayScore = totalScore - prevDailyBest.score;
      const deltaTodayDuration = Math.round((roundedDur - prevDailyBest.duration) * 10) / 10;
      const deltaAllTimeScore = totalScore - prevAllTimeDailyBest.score;
      const deltaAllTimeDuration = Math.round((roundedDur - prevAllTimeDailyBest.duration) * 10) / 10;

      this.lastDailyGhost = {
        isFirstToday,
        isFirstAllTime,
        isNewTodayBest: isNewDailyBest,
        isNewAllTimeBest: isNewAllTimeDailyBest,
        prevTodayScore: prevDailyBest.score,
        prevTodayDuration: prevDailyBest.duration,
        deltaTodayScore,
        deltaTodayDuration,
        prevAllTimeScore: prevAllTimeDailyBest.score,
        prevAllTimeDuration: prevAllTimeDailyBest.duration,
        deltaAllTimeScore,
        deltaAllTimeDuration,
        tier,
      };

      // 1. Dynamic Tier Badge
      this.endTierBadge.classList.remove('tier-bronze', 'tier-silver', 'tier-gold', 'tier-celestial');
      this.endTierBadge.classList.add('show', `tier-${tier.id}`);
      this.endTierEmblem.innerHTML = getTierBadgeSvg(tier.id);
      this.endTierKicker.textContent = `Daily Trial Tier • ${tier.nextHint}`;
      this.endTierTitle.textContent = tier.title;
      this.endTierTitle.style.color = tier.accentHex;
      this.endTierSub.textContent = tier.subtitle;

      // 2. Personal Best Ghost Comparison
      const beatPersonalBest = isNewDailyBest || isNewAllTimeDailyBest;
      this.endDailyGhost.classList.add('show');
      this.ghostPbBanner.classList.toggle('show', beatPersonalBest);
      this.ghostPbBanner.textContent = isNewAllTimeDailyBest
        ? '★ NEW ALL-TIME PERSONAL BEST! ★'
        : '★ NEW PERSONAL BEST! ★';

      this.ghostTodayLabel.textContent = "Today's Ghost";
      this.renderGhostDeltas(
        this.ghostTodayDeltas,
        isFirstToday,
        deltaTodayScore,
        deltaTodayDuration,
        prevDailyBest.score,
        prevDailyBest.duration,
        'First Daily Run Set!',
      );

      this.ghostAllTimeLabel.textContent = 'All-Time Daily';
      this.renderGhostDeltas(
        this.ghostAllTimeDeltas,
        isFirstAllTime,
        deltaAllTimeScore,
        deltaAllTimeDuration,
        prevAllTimeDailyBest.score,
        prevAllTimeDailyBest.duration,
        'First All-Time Mark!',
      );

      const rec = getDailyTrialRecord(this.saveData, dailyCfg.dateKey);
      const bestDurTxt = rec ? formatDuration(rec.bestDuration) : formatDuration(this.runDuration);
      const bestScoreTxt = rec ? `${rec.bestScore}` : `${totalScore}`;
      this.endDailyBanner.innerHTML = `<strong>${dailyCfg.dateKey} UTC</strong> • ${dailyCfg.scoreMultiplier}x Global Score Bonus • Daily Best: <strong>${bestDurTxt}</strong> / <strong>${bestScoreTxt} pts</strong>`;
      this.endDailyBanner.classList.add('show');

      // 3. Celebratory Particle Fireworks (2D overlay + 3D temple shaft bursts + audio fanfare)
      const isGrand = tier.id === 'gold' || tier.id === 'celestial' || beatPersonalBest;
      this.fireworks.start(tier.id, beatPersonalBest);
      this.endFireworkGrand = isGrand;
      this.endFireworkPalette =
        tier.id === 'celestial'
          ? [0x8ef8ff, 0xffe985, 0xe0a8ff, 0x74ffd4]
          : tier.id === 'gold'
            ? [0xffe066, 0xffb838, 0x7effd4, 0xffffff]
            : tier.id === 'silver'
              ? [0xdce8f7, 0xa8d4ff, 0xffe6a6, 0xffffff]
              : [0xf0a96a, 0xffd59c, 0xffe8b0];
      this.endFirework3DRemaining = isGrand ? 7 : 3;
      this.endFirework3DTimer = 0.05;
      this.particles.emitCelebratoryFirework(
        new THREE.Vector3(-2.6, 8.8, -1.0),
        this.endFireworkPalette,
        isGrand,
      );
      this.particles.emitCelebratoryFirework(
        new THREE.Vector3(2.6, 9.2, -1.0),
        this.endFireworkPalette,
        isGrand,
      );
      this.audio.playDailyTrialFanfare(tier.id, beatPersonalBest);
    } else {
      this.lastDailyGhost = null;
      this.endTierBadge.classList.remove('show', 'tier-bronze', 'tier-silver', 'tier-gold', 'tier-celestial');
      this.endDailyGhost.classList.remove('show');
      this.ghostPbBanner.classList.remove('show');
      this.endDailyBanner.classList.remove('show');
      this.fireworks.stop();
      this.endFirework3DRemaining = 0;
    }

    this.renderLeaderboard(rank);
    this.gameoverScreen.classList.add('active');
    this.syncGameHandleState();
  }

  private renderLeaderboard(highlightRank: number): void {
    this.leaderboardList.innerHTML = '';
    const entries = this.saveData.leaderboard;
    if (entries.length === 0) {
      const li = document.createElement('li');
      li.className = 'lb-row';
      li.textContent = 'No runs recorded yet';
      this.leaderboardList.appendChild(li);
      return;
    }

    entries.forEach((entry, idx) => {
      const li = document.createElement('li');
      li.className = `lb-row${idx + 1 === highlightRank ? ' highlight' : ''}`;

      const rankSpan = document.createElement('span');
      rankSpan.className = 'lb-rank';
      rankSpan.textContent = `#${idx + 1}`;

      const metaSpan = document.createElement('span');
      metaSpan.className = 'lb-meta';
      const lvTxt = entry.level ? `Lv ${entry.level} • ` : '';
      const ptsTxt = entry.score ? ` • ${entry.score} pts` : '';
      const dtTxt = entry.dailyTrialDate ? ' • Daily' : '';
      metaSpan.textContent = `${lvTxt}${entry.bells} bells • ${entry.chimes} chimes${ptsTxt}${dtTxt}`;

      const timeSpan = document.createElement('span');
      timeSpan.className = 'lb-time';
      timeSpan.textContent = formatDuration(entry.duration);

      li.append(rankSpan, metaSpan, timeSpan);
      this.leaderboardList.appendChild(li);
    });
  }

  public beginHold(): void {
    if (this.screen !== 'playing' || this.failDelay > 0) return;
    this.isHolding = true;
  }

  public endHold(): void {
    if (!this.isHolding) return;
    this.isHolding = false;
    if (this.screen === 'playing' && this.failDelay <= 0) {
      const releaseCharge = Math.max(0.26, this.charge);
      const lotusChain = this.lotusBoost ? this.lotusBoost.chain : 0;
      this.spirits.checkPulseActivation(releaseCharge);
      this.lotusShrines.checkPulseActivation(releaseCharge, this.bells.getActiveBells(), lotusChain);
      const mods = this.getGameplayModifiers();
      this.bells.applyReleasePulse(releaseCharge, mods);
      this.particles.emitMagneticPulse(releaseCharge);
      this.audio.playMagneticPulse(releaseCharge);
      this.pulseFlash = Math.min(1, 0.48 + releaseCharge * 0.52);
      this.cameraImpact.triggerMagneticPulse(releaseCharge);
      if (this.dailyTrial.isEnabled()) {
        this.ghostRecorder.recordPulse(this.runDuration, releaseCharge);
      }
    }
    this.charge = 0;
    this.audio.updateChargeHum(false, 0, this.multiplier, this.currentLevel);
  }

  private getGameplayModifiers() {
    return {
      hasShield: this.activePowerUp?.kind === 'shield',
      hasSlowMo: this.activePowerUp?.kind === 'slowmo',
      hasWideField: this.activePowerUp?.kind === 'widefield',
      hasLotusBoost: this.lotusBoost !== null,
      lotusChain: this.lotusBoost ? this.lotusBoost.chain : 0,
      hasMysticWard: this.activeMysticBlessing?.kind === 'celestial_ward',
      hasMysticDrift: this.activeMysticBlessing?.kind === 'harmonic_drift',
      hasMysticResonance: this.activeMysticBlessing?.kind === 'golden_resonance',
      dailyField: this.dailyTrial.isEnabled() ? this.dailyTrial : null,
    };
  }

  private pollGamepad(): void {
    if (!navigator.getGamepads) return;
    const pads = navigator.getGamepads();
    let pressed = false;
    for (const p of pads) {
      if (!p) continue;
      if (p.buttons[0]?.pressed || p.buttons[7]?.pressed || p.buttons[5]?.pressed) {
        pressed = true;
        break;
      }
    }
    if (pressed && !this.gamepadHeld) {
      this.gamepadHeld = true;
      this.audio.unlock();
      if (this.screen === 'title' || this.screen === 'gameover') {
        this.startRun();
      } else {
        this.beginHold();
      }
    } else if (!pressed && this.gamepadHeld) {
      this.gamepadHeld = false;
      if (this.screen === 'playing') {
        this.endHold();
      }
    }
  }

  private stepSimulation(dt: number): void {
    this.elapsedTime += dt;

    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) {
        this.toastBanner.classList.remove('show');
      }
    }
    if (this.bonusPopTimer > 0) {
      this.bonusPopTimer -= dt;
      if (this.bonusPopTimer <= 0) {
        this.bonusPop.classList.remove('show');
      }
    }
    if (this.resonanceBadgeTimer > 0) {
      this.resonanceBadgeTimer -= dt;
      if (this.resonanceBadgeTimer <= 0) {
        this.resonanceBadge.classList.remove('show');
      }
    }
    if (this.constellationBadgeTimer > 0) {
      this.constellationBadgeTimer -= dt;
      if (this.constellationBadgeTimer <= 0) {
        this.constellationBadge.classList.remove('show');
      }
    }
    if (this.harmonicResonanceCooldown > 0) {
      this.harmonicResonanceCooldown = Math.max(0, this.harmonicResonanceCooldown - dt);
    }
    if (this.levelupBannerTimer > 0) {
      this.levelupBannerTimer -= dt;
      if (this.levelupBannerTimer <= 0) {
        this.levelupBanner.classList.remove('show');
      }
    }
    if (this.multPopTimer > 0) {
      this.multPopTimer -= dt;
      if (this.multPopTimer <= 0) {
        this.hudMult.classList.remove('pop');
      }
    }
    if (this.streakBumpTimer > 0) {
      this.streakBumpTimer -= dt;
      if (this.streakBumpTimer <= 0) {
        this.hudStreak.classList.remove('bump');
      }
    }
    if (this.mantraPulseTimer > 0) {
      this.mantraPulseTimer -= dt;
      if (this.mantraPulseTimer <= 0) {
        this.mantraBar.classList.remove('pulse');
      }
    }

    this.pulseFlash = Math.max(0, this.pulseFlash - dt * 2.6);
    this.levelFlash = Math.max(0, this.levelFlash - dt * 1.15);
    if (this.goldenVignetteTimer > 0) {
      this.goldenVignetteTimer -= dt;
      if (this.goldenVignetteTimer <= 0) {
        this.streakVignette.classList.remove('flash');
      }
    }
    if (this.curseDisrupt > 0) {
      this.curseDisrupt = Math.max(0, this.curseDisrupt - dt * 1.65);
      if (this.curseDisrupt <= 0.15) {
        this.curseVignette.classList.remove('flash');
      }
    }

    const impact = this.cameraImpact.update(dt);
    const activeTheme = getStageThemeForLevel(this.screen === 'playing' ? this.currentLevel : 1);

    if (this.screen === 'title') {
      const previewCharge = 0.28 + 0.22 * Math.sin(this.elapsedTime * 1.4);
      this.bells.updateAttract(dt, this.elapsedTime);
      if (this.rig) {
        updateTempleRig(this.rig, this.elapsedTime, previewCharge, true, this.pulseFlash, 1, 0, 0, null, 1, 0);
      }
    } else if (this.screen === 'playing') {
      if (this.failDelay > 0) {
        this.failDelay -= dt;
        if (this.failDelay <= 0) {
          this.finishRun();
        }
      } else {
        this.runDuration += dt;
        // Continuous harmony score scaled by active streak + Divine Mantra + Daily Trial bonus
        this.totalScoreFloat += dt * 10 * this.getTotalScoreMultiplier();
        // Continuous level progression XP from surviving + active bell count
        this.levelXp += dt * (8 + this.bells.getSacredCount() * 1.2);
        while (this.levelXp >= this.levelConfig.xpRequired) {
          this.levelXp -= this.levelConfig.xpRequired;
          this.advanceLevel();
        }

        // Tick Rhythmic Mantra Mode & Divine Multiplier timer
        if (this.mantra.isEnabled()) {
          const activeKinds = this.bells
            .getActiveBells()
            .filter((b) => b.kind !== 'cursed')
            .map((b) => b.kind);
          this.mantra.update(dt, activeKinds, this.currentLevel);
        }

        // Tick active spirit power-up
        if (this.activePowerUp) {
          this.activePowerUp.remaining -= dt;
          if (this.activePowerUp.remaining <= 0) {
            this.activePowerUp = null;
          }
        }

        // Tick active Ancient Mystic Altar passive aura blessing
        if (this.activeMysticBlessing) {
          this.activeMysticBlessing.remaining -= dt;
          if (this.activeMysticBlessing.remaining <= 0) {
            this.activeMysticBlessing = null;
          }
        }

        // Tick active Lotus Shrine magnetic boost
        if (this.lotusBoost) {
          this.lotusBoost.remaining -= dt;
          if (this.lotusBoost.remaining <= 0) {
            this.lotusBoost = null;
          }
        }

        if (this.isHolding) {
          const chainTier = this.lotusBoost ? Math.min(5, this.lotusBoost.chain) : 0;
          const lotusChargeMult = chainTier > 0 ? 1.22 + (chainTier - 1) * 0.11 : 1.0;
          const chargeRate = (1.65 - this.charge * 0.72) * lotusChargeMult;
          this.charge = Math.min(1.0, this.charge + dt * chargeRate);
          this.particles.emitChargeSparks(this.charge, dt);
        } else {
          this.charge = Math.max(0, this.charge - dt * 4.5);
        }

        // Intensifying golden/prismatic streak trails rising around the meditating monk
        this.particles.emitStreakAuraTrails(this.multiplier, dt);

        this.audio.updateChargeHum(this.isHolding, this.charge, this.multiplier, this.currentLevel);
        this.dailyTrial.update(dt, true);
        const mods = this.getGameplayModifiers();
        // Update Ancestral Spirit Guides before bell floor checks so guides can cradle endangered bells in time
        this.ancestralGuides.update(dt, this.elapsedTime, this.currentLevel, this.bells.getActiveBells());
        this.bells.updateGameplay(dt, this.elapsedTime, this.levelConfig, this.isHolding, this.charge, mods);
        this.spirits.update(dt, this.elapsedTime, this.levelConfig.spiritSpawnInterval, this.isHolding, this.charge);
        this.lotusShrines.checkBellProximity(this.bells.getActiveBells(), mods.lotusChain);

        // Dynamically scale Cosmic Cavern reverb & Crystalline Echo Tails with active bell altitude
        const sacredBells = this.bells.getActiveBells().filter((b) => b.kind !== 'cursed');
        if (sacredBells.length > 0) {
          let sumH = 0;
          let maxH = 0;
          for (const b of sacredBells) {
            const hn = THREE.MathUtils.clamp((b.y - 0.5) / 15.5, 0, 1);
            sumH += hn;
            if (hn > maxH) maxH = hn;
          }
          this.spatialAudio.altitudeAcousticScale = this.audio.updateAltitudeAcoustics(
            sumH / sacredBells.length,
            maxH,
          );
        } else {
          this.spatialAudio.altitudeAcousticScale = this.audio.updateAltitudeAcoustics(0.2, 0.2);
        }

        // Record & replay Daily Trial Pilgrim Ghost
        if (this.dailyTrial.isEnabled()) {
          this.ghostRecorder.sample(dt, this.runDuration, this.charge, this.isHolding, this.bells.getActiveBells());
          this.pilgrimGhost.update(dt, this.runDuration, this.elapsedTime, true);
        } else {
          this.pilgrimGhost.update(dt, 0, this.elapsedTime, false);
        }
      }

      // Escalate selective bloom & golden warmth gently with streak multiplier, stage theme, and level-up
      const targetBloom =
        0.21 + (this.multiplier - 1) * 0.034 + this.levelFlash * 0.09 + impact.goldenFlash * 0.11;
      this.bloomPass.strength += (targetBloom - this.bloomPass.strength) * Math.min(1, dt * 6);
      const targetWarmth = THREE.MathUtils.clamp(
        activeTheme.gradeWarmthBias +
          this.charge * 0.42 +
          this.levelFlash * 0.58 +
          (this.multiplier - 1) * 0.09 +
          impact.goldenFlash * 0.45,
        -0.35,
        1.15,
      );
      this.gradePass.uniforms.uWarmth.value +=
        (targetWarmth - this.gradePass.uniforms.uWarmth.value) * Math.min(1, dt * 5);
      this.gradePass.uniforms.uGoldenFlash.value = impact.goldenFlash;

      if (this.rig) {
        updateTempleRig(
          this.rig,
          this.elapsedTime,
          this.charge,
          this.isHolding,
          this.pulseFlash,
          this.multiplier,
          this.curseDisrupt,
          this.levelFlash,
          this.activePowerUp?.kind ?? null,
          this.currentLevel,
          impact.goldenFlash,
          () => this.audio.playDistantThunder(),
          this.lotusBoost ? this.lotusBoost.chain : 0,
          this.pendingThemeSnap,
          this.mantra.getDivineRemaining() > 0,
          this.dailyTrial.getWindX(),
        );
        this.pendingThemeSnap = false;
      }
    } else {
      this.dailyTrial.update(dt, false);
      this.pilgrimGhost.update(dt, 0, this.elapsedTime, false);
      this.gradePass.uniforms.uGoldenFlash.value = 0;
      if (this.screen === 'gameover') {
        this.fireworks.update(dt);
        if (this.endFirework3DRemaining > 0) {
          this.endFirework3DTimer -= dt;
          if (this.endFirework3DTimer <= 0) {
            this.endFirework3DRemaining--;
            this.endFirework3DTimer = this.endFireworkGrand ? 0.65 : 1.05;
            const fx = (Math.random() - 0.5) * 6.8;
            const fy = 6.8 + Math.random() * 5.2;
            const fz = -0.8 + (Math.random() - 0.5) * 2.4;
            this.particles.emitCelebratoryFirework(
              new THREE.Vector3(fx, fy, fz),
              this.endFireworkPalette,
              this.endFireworkGrand,
            );
          }
        }
      }
      if (this.rig) {
        updateTempleRig(
          this.rig,
          this.elapsedTime,
          0.08,
          false,
          0,
          1,
          0,
          0,
          null,
          this.currentLevel,
          0,
          undefined,
          0,
          this.pendingThemeSnap,
          false,
          0,
        );
        this.pendingThemeSnap = false;
      }
    }

    this.lotusShrines.update(
      dt,
      this.elapsedTime,
      this.screen === 'playing',
      this.screen === 'playing' && this.lotusBoost ? this.lotusBoost.chain : 0,
    );
    this.mysticAltars.update(
      dt,
      this.elapsedTime,
      this.screen === 'playing',
      this.screen === 'playing' ? this.activeMysticBlessing : null,
    );
    this.constellations.update(dt, this.elapsedTime, this.screen === 'playing');
    this.particles.update(dt);
    this.bellTrails.update(
      dt,
      this.elapsedTime,
      this.bells.getActiveBells(),
      this.camera,
      activeTheme.id,
      this.screen === 'playing' ? this.multiplier : 1,
    );

    // Subtle meditative camera sway + smooth damped impact shake, vertical/FOV punch, & roll
    const swayX = Math.sin(this.elapsedTime * 0.35) * 0.18;
    const swayY = Math.cos(this.elapsedTime * 0.45) * 0.1;

    const targetFov =
      this.baseFov - this.charge * 1.45 + this.pulseFlash * 0.9 + impact.fovDelta;
    if (Math.abs(this.camera.fov - targetFov) > 0.015) {
      this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 11);
      this.camera.updateProjectionMatrix();
    }

    this.camera.position.set(
      this.baseCamPos.x + swayX + impact.offsetX,
      this.baseCamPos.y + swayY + impact.offsetY,
      this.baseCamPos.z + impact.offsetZ,
    );
    this.camera.lookAt(this.baseCamTarget);
    if (Math.abs(impact.rollZ) > 0.0002) {
      this.camera.rotation.z += impact.rollZ;
    }

    if (this.screen === 'playing') {
      this.syncHud();
    }
    this.syncGameHandleState();
  }

  private syncHud(): void {
    const tStr = formatDuration(this.runDuration);
    if (tStr !== this.lastHudTimerText) {
      this.hudTimer.textContent = tStr;
      this.lastHudTimerText = tStr;
    }

    const lvStr = `${this.currentLevel} / 50+`;
    if (lvStr !== this.lastHudLevelText) {
      this.hudLevel.textContent = lvStr;
      this.lastHudLevelText = lvStr;
    }
    if (this.levelConfig.title !== this.lastHudLevelTitleText) {
      this.hudLevelTitle.textContent = this.levelConfig.title;
      this.lastHudLevelTitleText = this.levelConfig.title;
    }
    const lvProg = Math.min(1, Math.max(0, this.levelXp / this.levelConfig.xpRequired));
    this.levelProgressFill.style.width = `${Math.round(lvProg * 100)}%`;

    const bStr = `${this.bells.getSacredCount()} / ${this.levelConfig.targetSacredBells}`;
    if (bStr !== this.lastHudBellsText) {
      this.hudBells.textContent = bStr;
      this.lastHudBellsText = bStr;
    }

    const sStr = `${this.computeTotalScore()}`;
    if (sStr !== this.lastHudScoreText) {
      this.hudScore.textContent = sStr;
      this.lastHudScoreText = sStr;
    }

    const bestDisplay = Math.max(this.saveData.bestDuration, this.runDuration);
    this.hudBest.textContent = formatDuration(bestDisplay);

    // Streak & Multiplier SVG progress ring + reactive tier badge glow (+ Divine Mantra boost)
    const effMult = this.getEffectiveMultiplier();
    const divineRem = this.mantra.getDivineRemaining();
    this.hudMult.textContent = `x${effMult}`;
    this.hudMult.classList.toggle('divine', divineRem > 0);
    this.hudStreak.textContent = `${this.streak}`;
    const dashOffset = MULT_RING_CIRCUMFERENCE * (1 - this.multiplierProgress);
    this.multRingFg.style.strokeDashoffset = `${dashOffset.toFixed(1)}`;
    this.multRingFg.classList.remove('tier-3', 'tier-4', 'tier-5');
    this.hudCenter.classList.remove('tier-2', 'tier-3', 'tier-4', 'tier-5');
    if (effMult >= 5) {
      this.multRingFg.classList.add('tier-5');
      this.hudCenter.classList.add('tier-5');
    } else if (effMult === 4) {
      this.multRingFg.classList.add('tier-4');
      this.hudCenter.classList.add('tier-4');
    } else if (effMult === 3) {
      this.multRingFg.classList.add('tier-3');
      this.hudCenter.classList.add('tier-3');
    } else if (effMult === 2) {
      this.hudCenter.classList.add('tier-2');
    }

    // Active Daily Trial HUD pill
    if (this.dailyTrial.isEnabled()) {
      const cfg = this.dailyTrial.getConfig();
      const rec = getDailyTrialRecord(this.saveData, cfg.dateKey);
      const snap = this.dailyTrial.getSnapshot(rec?.bestDuration ?? 0, rec?.bestScore ?? 0);
      this.dailyTrialPill.classList.add('visible');
      this.dailyTrialPill.classList.toggle('gusting', snap.gustIntensity > 0.35);
      this.dtHudName.textContent = cfg.trialName;
      this.dtHudBonus.textContent = `${cfg.scoreMultiplier}x Score`;
      if (snap.gustIntensity > 0.35) {
        const arrow = cfg.windProfile === 'swirling' ? '↻' : snap.windX >= 0 ? '→' : '←';
        this.dtHudWind.textContent = `Gust ${arrow}`;
      } else {
        this.dtHudWind.textContent = 'Wind: Calm';
      }
      this.dtHudGravity.textContent = cfg.gravityLabel;
      const hasLow = snap.pockets.some((p) => p.kind === 'low');
      const hasHeavy = snap.pockets.some((p) => p.kind === 'heavy');
      this.dtHudGravity.classList.toggle('low-g', hasLow && !hasHeavy);
      this.dtHudGravity.classList.toggle('heavy-g', hasHeavy && !hasLow);

      const ghostSnap = this.pilgrimGhost.getSnapshot();
      if (ghostSnap.hasRecording) {
        this.dtHudGhost.classList.add('show');
        this.dtHudGhost.classList.toggle('ahead', ghostSnap.surpassed);
        this.dtHudGhost.textContent = ghostSnap.surpassed
          ? 'Ahead of Ghost!'
          : `Ghost: ${formatDuration(ghostSnap.ghostDuration)}`;
      } else {
        this.dtHudGhost.classList.remove('show', 'ahead');
      }
    } else {
      this.dailyTrialPill.classList.remove('visible', 'gusting');
      this.dtHudGhost.classList.remove('show', 'ahead');
    }

    // Compact Rhythmic Mantra Chime HUD bar
    if (this.mantra.isEnabled()) {
      this.mantraBar.classList.add('visible');
      this.mantraBar.classList.toggle('divine-active', divineRem > 0);
      const seq = this.mantra.getSequence();
      const stepIdx = this.mantra.getStepIndex();
      const renderKey = `${seq.join(',')}|${stepIdx}`;
      if (renderKey !== this.lastMantraRenderKey) {
        this.lastMantraRenderKey = renderKey;
        this.mantraStepsEl.innerHTML = '';
        seq.forEach((kind, idx) => {
          if (idx > 0) {
            const sep = document.createElement('span');
            sep.className = 'mantra-sep';
            sep.textContent = '›';
            this.mantraStepsEl.appendChild(sep);
          }
          const meta = MANTRA_BELL_META[kind];
          const chip = document.createElement('span');
          const stateClass = idx < stepIdx ? 'done' : idx === stepIdx ? 'active' : 'upcoming';
          chip.className = `mantra-chip ${stateClass}`;

          const orb = document.createElement('span');
          orb.className = 'chip-orb';
          orb.style.background = meta.color;
          orb.style.boxShadow = `0 0 8px ${meta.glow}`;

          const txt = document.createElement('span');
          txt.textContent = meta.label;

          chip.append(orb, txt);
          this.mantraStepsEl.appendChild(chip);
        });
      }
      if (divineRem > 0) {
        this.mantraDivineBadge.classList.add('show');
        this.mantraDivineBadge.textContent = `+2x Divine ${divineRem.toFixed(1)}s`;
      } else {
        this.mantraDivineBadge.classList.remove('show');
      }
    } else {
      this.mantraBar.classList.remove('visible', 'divine-active');
      this.mantraDivineBadge.classList.remove('show');
    }

    // Active Spirit Power-Up HUD pill
    if (this.activePowerUp) {
      this.powerupPill.classList.add('visible');
      this.powerupPill.classList.remove('pu-slowmo', 'pu-widefield');
      let barColor = '#52ffb8';
      if (this.activePowerUp.kind === 'slowmo') {
        this.powerupPill.classList.add('pu-slowmo');
        barColor = '#ffe478';
      } else if (this.activePowerUp.kind === 'widefield') {
        this.powerupPill.classList.add('pu-widefield');
        barColor = '#7cf4ff';
      }
      this.powerupDot.style.background = barColor;
      this.powerupBarFill.style.background = barColor;
      this.powerupName.textContent = this.activePowerUp.label;
      const pct = Math.max(0, Math.min(100, (this.activePowerUp.remaining / this.activePowerUp.duration) * 100));
      this.powerupBarFill.style.width = `${pct.toFixed(0)}%`;
      this.powerupTime.textContent = `${this.activePowerUp.remaining.toFixed(1)}s`;
    } else {
      this.powerupPill.classList.remove('visible');
    }

    // Active Ancient Mystic Altar Passive Aura Blessing HUD pill
    if (this.activeMysticBlessing) {
      this.mysticAuraPill.classList.add('visible');
      this.mysticAuraPill.classList.remove('aura-celestial_ward', 'aura-harmonic_drift', 'aura-golden_resonance');
      this.mysticAuraPill.classList.add(`aura-${this.activeMysticBlessing.kind}`);
      const c = this.activeMysticBlessing.colorHex;
      this.mysticAuraDot.style.background = c;
      this.mysticAuraDot.style.color = c;
      this.mysticAuraBarFill.style.background = c;
      this.mysticAuraName.textContent = this.activeMysticBlessing.label;
      const pct = Math.max(
        0,
        Math.min(100, (this.activeMysticBlessing.remaining / this.activeMysticBlessing.duration) * 100),
      );
      this.mysticAuraBarFill.style.width = `${pct.toFixed(0)}%`;
      this.mysticAuraTime.textContent = `${this.activeMysticBlessing.remaining.toFixed(1)}s`;
    } else {
      this.mysticAuraPill.classList.remove('visible', 'aura-celestial_ward', 'aura-harmonic_drift', 'aura-golden_resonance');
    }

    // Chainable Lotus Shrine Magnetic Boost HUD pill
    if (this.lotusBoost) {
      this.lotusPill.classList.add('visible');
      this.lotusPill.classList.remove('chain-2', 'chain-3', 'chain-4', 'chain-5');
      const chain = this.lotusBoost.chain;
      if (chain >= 2) {
        const tierClass = `chain-${Math.min(5, chain)}`;
        this.lotusPill.classList.add(tierClass);
        this.lotusName.textContent = 'Lotus Chain';
        this.lotusChainEl.textContent = `${chain}x`;
        this.lotusChainEl.classList.add('show');
      } else {
        this.lotusName.textContent = 'Lotus Boost';
        this.lotusChainEl.classList.remove('show');
      }
      const pct = Math.max(0, Math.min(100, (this.lotusBoost.remaining / this.lotusBoost.duration) * 100));
      this.lotusBarFill.style.width = `${pct.toFixed(0)}%`;
      this.lotusTime.textContent = `${this.lotusBoost.remaining.toFixed(1)}s`;
    } else {
      this.lotusPill.classList.remove('visible', 'chain-2', 'chain-3', 'chain-4', 'chain-5');
      this.lotusChainEl.classList.remove('show');
    }

    this.chargeTrack.classList.toggle('cursed-disrupt', this.curseDisrupt > 0.2);
    this.chargeFill.style.width = `${Math.round(this.charge * 100)}%`;
    this.chargeFill.classList.toggle('full-charge', this.charge >= 0.85);
    this.chargeCaption.textContent =
      this.curseDisrupt > 0.25
        ? 'Rhythm Disrupted • Regain Focus!'
        : this.isHolding
          ? this.charge >= 0.85
            ? 'Peak Magnetic Resonance • Release!'
            : 'Charging Magnetic Field • Release to Repel'
          : this.activeMysticBlessing
            ? `${this.activeMysticBlessing.label} Active • ${this.activeMysticBlessing.description}`
            : this.lotusBoost
              ? this.lotusBoost.chain >= 2
                ? `Lotus Chain ${this.lotusBoost.chain}x Active • Magnetic Surge!`
                : 'Lotus Power Boost Active • Chain Shrines!'
              : 'Hold to Attract • Release to Repel';
  }

  private loop = (nowMs: number): void => {
    requestAnimationFrame(this.loop);
    this.timer.update(nowMs);
    if (this.paused || this.hostPaused || this.adInFlight || this.contextLost) return;

    const dt = Math.min(this.timer.getDelta(), 0.05);
    this.pollGamepad();
    this.stepSimulation(dt);
    this.composer.render();
    if (!this.firstFrameRendered) {
      this.firstFrameRendered = true;
      ytPlayables.notifyFirstFrameReady();
    }
  };

  private buildStateSnapshot(): GameStateSnapshot {
    const lvProg = Math.min(1, Math.max(0, this.levelXp / this.levelConfig.xpRequired));
    const theme = getStageThemeForLevel(this.currentLevel);
    const chord = getActivePentatonicChord(this.multiplier, this.currentLevel);
    const mantraSnap = this.mantra.isEnabled() ? this.mantra.getSnapshot() : null;
    const dailyCfg = this.dailyTrial.getConfig();
    const dailyRec = getDailyTrialRecord(this.saveData, dailyCfg.dateKey);
    const allTimeDaily = getAllTimeDailyBest(this.saveData);
    const dailySnap = {
      ...this.dailyTrial.getSnapshot(dailyRec?.bestDuration ?? 0, dailyRec?.bestScore ?? 0),
      allTimeBestDuration: allTimeDaily.bestDuration,
      allTimeBestScore: allTimeDaily.bestScore,
    };
    return {
      screen: this.screen,
      score: this.computeTotalScore(),
      duration: Math.round(this.runDuration * 100) / 100,
      bestDuration: Math.round(this.saveData.bestDuration * 10) / 10,
      bonusPoints: this.bonusPoints,
      activeBells: this.bells.getSacredCount(),
      cursedBells: this.bells.getCursedCount(),
      maxBells: this.levelConfig.targetSacredBells,
      chimes: this.chimesCount,
      streak: this.streak,
      bestStreak: this.bestStreak,
      multiplier: this.multiplier,
      effectiveMultiplier: this.getEffectiveMultiplier(),
      dailyScoreMultiplier: this.getDailyScoreMultiplier(),
      divineMultiplierRemaining: Math.round(this.mantra.getDivineRemaining() * 10) / 10,
      mantraMode: this.mantra.isEnabled(),
      mantra: mantraSnap,
      dailyTrialMode: this.dailyTrial.isEnabled(),
      dailyTrial: dailySnap,
      lastDailyGhost: this.lastDailyGhost ? { ...this.lastDailyGhost } : null,
      level: this.currentLevel,
      levelTitle: this.levelConfig.title,
      levelProgress: Math.round(lvProg * 100) / 100,
      stageTheme: theme.id,
      stageName: theme.name,
      activeChord: chord.name,
      activePowerUp: this.activePowerUp ? { ...this.activePowerUp } : null,
      activeMysticBlessing: this.activeMysticBlessing
        ? {
            ...this.activeMysticBlessing,
            remaining: Math.round(this.activeMysticBlessing.remaining * 10) / 10,
          }
        : null,
      mysticAltars: this.mysticAltars.getSnapshots(),
      mysticAltarsAwakened: this.mysticAltarsAwakenedCount,
      lotusBoost: this.lotusBoost
        ? {
            remaining: Math.round(this.lotusBoost.remaining * 10) / 10,
            duration: this.lotusBoost.duration,
            shrinesBloomed: this.lotusBoost.shrinesBloomed,
            chain: this.lotusBoost.chain,
            powerMult: this.lotusBoost.powerMult,
          }
        : null,
      lotusShrines: this.lotusShrines.getSnapshots(),
      ancestralGuides: this.ancestralGuides.getSnapshots(),
      ancestralRescues: this.ancestralRescuesCount,
      harmonicResonances: this.harmonicResonancesCount,
      spatialAudio: { ...this.spatialAudio },
      charge: Math.round(this.charge * 100) / 100,
      isHolding: this.isHolding,
      lives: this.screen === 'gameover' ? 0 : 1,
      player: {
        x: 0,
        y: this.rig ? Math.round(this.rig.monkRoot.position.y * 100) / 100 : 1.0,
        z: 0,
        charge: Math.round(this.charge * 100) / 100,
      },
      bells: this.bells.getSnapshots(),
      spirits: this.spirits.getSnapshots(),
      trailStats: this.bellTrails.getActiveStats(),
      pilgrimGhost: this.pilgrimGhost.getSnapshot(),
      constellations: this.constellations.getSnapshot(),
    };
  }

  private syncGameHandleState(): void {
    if (window.game) {
      window.game.state = this.buildStateSnapshot();
    }
  }

  private exposeHandle(): void {
    const handle: GameHandle = {
      state: this.buildStateSnapshot(),
      sim: (seconds: number) => {
        const fixedDt = 1 / 60;
        const steps = Math.max(1, Math.round(seconds / fixedDt));
        for (let i = 0; i < steps; i++) {
          this.stepSimulation(fixedDt);
        }
        this.composer.render();
      },
      pause: () => {
        this.paused = true;
      },
      resume: () => {
        this.paused = false;
      },
      startRun: () => {
        this.startRun();
      },
      setHold: (holding: boolean) => {
        if (holding) this.beginHold();
        else this.endHold();
      },
      releasePulse: () => {
        this.beginHold();
        this.charge = 0.72;
        this.endHold();
      },
      setLevel: (level: number) => {
        this.currentLevel = Math.max(1, Math.floor(level));
        this.levelConfig = getLevelConfig(this.currentLevel);
        this.levelXp = 0;
        this.pendingThemeSnap = true;
        this.syncHud();
        this.syncGameHandleState();
      },
      setStreak: (streak: number) => {
        const prevMult = this.multiplier;
        this.streak = Math.max(0, Math.floor(streak));
        if (this.streak > this.bestStreak) this.bestStreak = this.streak;
        const tier = computeStreakTier(this.streak);
        this.multiplier = tier.multiplier;
        this.multiplierProgress = tier.progress;
        if (this.multiplier > prevMult && this.multiplier >= 3) {
          this.cameraImpact.triggerStreakUnlock(this.multiplier);
          this.streakVignette.classList.add('flash');
          this.goldenVignetteTimer = 0.48;
          this.audio.playStreakMilestone(this.multiplier, this.currentLevel);
        }
        this.syncHud();
        this.syncGameHandleState();
      },
      spawnCursedBell: () => {
        this.bells.spawnCursedBell();
        this.syncGameHandleState();
      },
      spawnSpirit: (kind?: PowerUpKind) => {
        this.spirits.spawnSpirit(kind);
        this.syncGameHandleState();
      },
      triggerLotusShrine: (index?: number) => {
        this.lotusShrines.triggerShrine(index);
        this.syncHud();
        this.syncGameHandleState();
      },
      triggerMysticAltar: (index?: number) => {
        this.mysticAltars.triggerAltar(index);
        this.syncHud();
        this.syncGameHandleState();
      },
      spawnAncestralGuide: (x?: number, y?: number) => {
        this.ancestralGuides.spawnGuide(x, y);
        this.syncGameHandleState();
      },
      triggerHarmonicResonance: () => {
        const sacred = this.bells.getActiveBells().filter((b) => b.kind !== 'cursed');
        if (sacred.length >= 2) {
          const pts = sacred.slice(0, 3).map((b) => new THREE.Vector3(b.x, Math.max(10.5, b.y + 0.5), b.z));
          const freqs = sacred.slice(0, 3).map((b) => b.noteFreq);
          this.triggerHarmonicResonance(pts, freqs);
        } else {
          this.triggerHarmonicResonance(
            [new THREE.Vector3(-2.1, 11.4, 0.3), new THREE.Vector3(2.1, 11.8, 0.3)],
            [440, 659.25],
          );
        }
        this.syncHud();
        this.syncGameHandleState();
      },
      setMantraMode: (enabled: boolean) => {
        this.setMantraMode(Boolean(enabled), false);
      },
      triggerMantraComplete: () => {
        if (!this.mantra.isEnabled()) {
          this.setMantraMode(true, false);
        }
        this.mantra.forceComplete();
        this.handleMantraCompleted(new THREE.Vector3(0, 5.2, 0));
        this.syncHud();
        this.syncGameHandleState();
      },
      setDailyTrialMode: (enabled: boolean) => {
        this.setDailyTrialMode(Boolean(enabled), false);
      },
      setDailyTrialDate: (utcDateKey: string) => {
        this.dailyTrial.setDateKey(utcDateKey);
        this.updateDailyTrialUI();
        if (this.screen === 'playing') {
          this.syncHud();
        }
        this.syncGameHandleState();
      },
      triggerWindGust: () => {
        if (!this.dailyTrial.isEnabled()) {
          this.setDailyTrialMode(true, false);
        }
        this.dailyTrial.triggerWindGustNow();
        if (this.screen === 'playing') {
          this.syncHud();
        }
        this.syncGameHandleState();
      },
      seedPilgrimGhostDemo: () => {
        const cfg = this.dailyTrial.getConfig();
        const demo = createDemoGhostRecording(cfg.dateKey, cfg.trialName);
        this.dailyGhostMap[cfg.dateKey] = demo;
        void saveDailyGhostRecording(this.dailyGhostMap, demo);
        if (!this.dailyTrial.isEnabled()) {
          this.setDailyTrialMode(true, false);
        }
        if (this.screen === 'playing') {
          this.pilgrimGhost.startReplay(demo);
          this.syncHud();
        }
        this.syncGameHandleState();
      },
      triggerConstellation: (index?: number) => {
        this.constellations.triggerConstellation(index);
        if (this.screen === 'playing') {
          this.syncHud();
        }
        this.syncGameHandleState();
      },
      finishRunNow: () => {
        if (this.screen === 'playing') {
          this.finishRun();
        }
      },
    };
    window.game = handle;
  }
}

new MagneticMelodyGame();
