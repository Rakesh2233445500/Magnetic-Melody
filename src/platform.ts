import type {
  AllTimeDailyBest,
  BellKind,
  DailyGhostRecording,
  DailyTrialRecord,
  LeaderboardEntry,
  PilgrimGhostBellSample,
  PilgrimGhostChimeEvent,
  PilgrimGhostFrame,
  PilgrimGhostPulseEvent,
  SaveData,
} from './types';
import { ytPlayables } from './ytPlayables';

const STORAGE_KEY = 'magnetic_melody_save_v1';
const BEST_KEY = 'magnetic_melody_best_duration';
const GHOST_STORAGE_KEY = 'magnetic_melody_daily_ghost_v1';

interface CloudSaveEnvelope {
  envelopeVersion: 1;
  save: SaveData;
  ghosts: Record<string, CompactGhostPayload>;
}

let cachedSave: SaveData | null = null;
let cachedPackedGhosts: Record<string, CompactGhostPayload> = {};
let cloudLoadCompleted = false;
let cloudLoadPromise: Promise<{ save: SaveData; ghosts: Record<string, DailyGhostRecording> }> | null = null;

const DEFAULT_SAVE: SaveData = {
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

const memoryFallback = new Map<string, unknown>();

function readLocalFallback<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (raw !== null) {
      return JSON.parse(raw) as T;
    }
  } catch {
    // Sandboxed iframe — fall through to memory fallback
  }
  return memoryFallback.has(key) ? (memoryFallback.get(key) as T) : fallback;
}

function writeLocalFallback(key: string, value: unknown): void {
  memoryFallback.set(key, value);
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Sandboxed iframe — ignore
  }
}

function sanitizeDailyRecords(raw: unknown): Record<string, DailyTrialRecord> {
  if (!raw || typeof raw !== 'object') return {};
  const entries = Object.entries(raw as Record<string, unknown>)
    .filter(([k, v]) => /^\d{4}-\d{2}-\d{2}$/.test(k) && Boolean(v && typeof v === 'object'))
    .map(([k, v]) => {
      const rec = v as Record<string, unknown>;
      return [
        k,
        {
          dateKey: k,
          trialName: typeof rec.trialName === 'string' && rec.trialName.length > 0 ? rec.trialName : 'Daily Trial',
          bestDuration:
            typeof rec.bestDuration === 'number' && Number.isFinite(rec.bestDuration)
              ? Math.max(0, Math.round(rec.bestDuration * 10) / 10)
              : 0,
          bestScore:
            typeof rec.bestScore === 'number' && Number.isFinite(rec.bestScore)
              ? Math.max(0, Math.round(rec.bestScore))
              : 0,
          runs:
            typeof rec.runs === 'number' && Number.isFinite(rec.runs) ? Math.max(0, Math.round(rec.runs)) : 0,
        } satisfies DailyTrialRecord,
      ] as const;
    })
    .sort((a, b) => b[0].localeCompare(a[0]))
    .slice(0, 14);

  const out: Record<string, DailyTrialRecord> = {};
  for (const [k, rec] of entries) {
    out[k] = rec;
  }
  return out;
}

function sanitizeAllTimeDailyBest(
  raw: unknown,
  records: Record<string, DailyTrialRecord>,
): AllTimeDailyBest {
  let bestDuration = 0;
  let bestScore = 0;
  let dateKey: string | undefined;
  let trialName: string | undefined;

  if (raw && typeof raw === 'object') {
    const obj = raw as Record<string, unknown>;
    if (typeof obj.bestDuration === 'number' && Number.isFinite(obj.bestDuration) && obj.bestDuration > 0) {
      bestDuration = Math.round(obj.bestDuration * 10) / 10;
    }
    if (typeof obj.bestScore === 'number' && Number.isFinite(obj.bestScore) && obj.bestScore > 0) {
      bestScore = Math.round(obj.bestScore);
    }
    if (typeof obj.dateKey === 'string') dateKey = obj.dateKey;
    if (typeof obj.trialName === 'string') trialName = obj.trialName;
  }

  for (const rec of Object.values(records)) {
    if (rec.bestScore > bestScore) {
      bestScore = rec.bestScore;
      dateKey = rec.dateKey;
      trialName = rec.trialName;
    }
    if (rec.bestDuration > bestDuration) {
      bestDuration = rec.bestDuration;
    }
  }

  return { bestDuration, bestScore, dateKey, trialName };
}

function sanitizeSave(raw: unknown): SaveData {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_SAVE, leaderboard: [], dailyTrialRecords: {}, allTimeDailyBest: { bestDuration: 0, bestScore: 0 } };
  }
  const obj = raw as Record<string, unknown>;
  const bestDuration =
    typeof obj.bestDuration === 'number' && Number.isFinite(obj.bestDuration) && obj.bestDuration >= 0
      ? obj.bestDuration
      : 0;
  const bestScore =
    typeof obj.bestScore === 'number' && Number.isFinite(obj.bestScore) && obj.bestScore >= 0
      ? Math.round(obj.bestScore)
      : 0;
  const bestLevel =
    typeof obj.bestLevel === 'number' && Number.isFinite(obj.bestLevel) && obj.bestLevel >= 1
      ? Math.round(obj.bestLevel)
      : 1;
  const bestStreak =
    typeof obj.bestStreak === 'number' && Number.isFinite(obj.bestStreak) && obj.bestStreak >= 0
      ? Math.round(obj.bestStreak)
      : 0;
  const muted = typeof obj.muted === 'boolean' ? obj.muted : false;
  const mantraMode = typeof obj.mantraMode === 'boolean' ? obj.mantraMode : false;
  const dailyTrialMode = typeof obj.dailyTrialMode === 'boolean' ? obj.dailyTrialMode : false;
  const dailyTrialRecords = sanitizeDailyRecords(obj.dailyTrialRecords);
  const allTimeDailyBest = sanitizeAllTimeDailyBest(obj.allTimeDailyBest, dailyTrialRecords);
  const listRaw = Array.isArray(obj.leaderboard) ? obj.leaderboard : [];
  const leaderboard: LeaderboardEntry[] = listRaw
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item) => ({
      duration: typeof item.duration === 'number' && Number.isFinite(item.duration) ? Math.max(0, item.duration) : 0,
      bells: typeof item.bells === 'number' && Number.isFinite(item.bells) ? Math.max(1, Math.round(item.bells)) : 1,
      chimes: typeof item.chimes === 'number' && Number.isFinite(item.chimes) ? Math.max(0, Math.round(item.chimes)) : 0,
      bonusPoints:
        typeof item.bonusPoints === 'number' && Number.isFinite(item.bonusPoints)
          ? Math.max(0, Math.round(item.bonusPoints))
          : 0,
      score:
        typeof item.score === 'number' && Number.isFinite(item.score)
          ? Math.max(0, Math.round(item.score))
          : 0,
      level:
        typeof item.level === 'number' && Number.isFinite(item.level)
          ? Math.max(1, Math.round(item.level))
          : 1,
      bestStreak:
        typeof item.bestStreak === 'number' && Number.isFinite(item.bestStreak)
          ? Math.max(0, Math.round(item.bestStreak))
          : 0,
      timestamp: typeof item.timestamp === 'number' && Number.isFinite(item.timestamp) ? item.timestamp : Date.now(),
      dailyTrialDate: typeof item.dailyTrialDate === 'string' ? item.dailyTrialDate : undefined,
      dailyTrialName: typeof item.dailyTrialName === 'string' ? item.dailyTrialName : undefined,
    }))
    .sort((a, b) => b.duration - a.duration)
    .slice(0, 6);

  const computedBest = Math.max(bestDuration, leaderboard[0]?.duration ?? 0);
  return {
    schemaVersion: 5,
    bestDuration: computedBest,
    bestScore,
    bestLevel,
    bestStreak,
    leaderboard,
    muted,
    mantraMode,
    dailyTrialMode,
    dailyTrialRecords,
    allTimeDailyBest,
  };
}

function buildCloudEnvelopeJson(): string {
  const envelope: CloudSaveEnvelope = {
    envelopeVersion: 1,
    save: sanitizeSave(cachedSave ?? DEFAULT_SAVE),
    ghosts: cachedPackedGhosts,
  };
  return JSON.stringify(envelope);
}

function packGhostMap(map: Record<string, DailyGhostRecording>): Record<string, CompactGhostPayload> {
  const keys = Object.keys(map)
    .sort((a, b) => b.localeCompare(a))
    .slice(0, 2);
  const packed: Record<string, CompactGhostPayload> = {};
  for (const k of keys) {
    packed[k] = packGhostRecording(map[k]);
  }
  return packed;
}

async function loadCloudBundle(): Promise<{ save: SaveData; ghosts: Record<string, DailyGhostRecording> }> {
  if (cloudLoadPromise) return cloudLoadPromise;

  cloudLoadPromise = (async () => {
    try {
      // 1. Primary path: YouTube Playables cloud save (single UTF-16 string, <= 3 MiB)
      const ytRaw = await ytPlayables.loadData();
      if (ytRaw) {
        try {
          const parsed = JSON.parse(ytRaw) as Partial<CloudSaveEnvelope> & Record<string, unknown>;
          if (parsed && typeof parsed === 'object' && parsed.save && typeof parsed.save === 'object') {
            const save = sanitizeSave(parsed.save);
            const ghosts = sanitizeGhostMap(parsed.ghosts ?? {});
            cachedSave = save;
            cachedPackedGhosts = packGhostMap(ghosts);
            return { save, ghosts };
          }
          // Legacy flat SaveData payload fallback
          const save = sanitizeSave(parsed);
          cachedSave = save;
          cachedPackedGhosts = {};
          return { save, ghosts: {} };
        } catch {
          ytPlayables.logWarning();
        }
      }

      // 2. Fallback path: localStorage / host storage when running outside Playables
      let save: SaveData | null = null;
      let ghosts: Record<string, DailyGhostRecording> = {};
      const storage = window.pillowfort?.storage;
      if (!ytPlayables.isInPlayablesEnv() && storage) {
        try {
          const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), 800));
          const raw = await Promise.race([storage.get(STORAGE_KEY, null), timeout]);
          if (raw) {
            save = sanitizeSave(raw);
          }
          const ghostRaw = await Promise.race([storage.get(GHOST_STORAGE_KEY, null), timeout]);
          if (ghostRaw) {
            ghosts = sanitizeGhostMap(ghostRaw);
          }
        } catch {
          // Fallback below
        }
      }

      if (!save) {
        save = sanitizeSave(readLocalFallback<unknown>(STORAGE_KEY, null));
      }
      if (Object.keys(ghosts).length === 0) {
        ghosts = sanitizeGhostMap(readLocalFallback<unknown>(GHOST_STORAGE_KEY, null));
      }

      cachedSave = save;
      cachedPackedGhosts = packGhostMap(ghosts);
      return { save, ghosts };
    } finally {
      cloudLoadCompleted = true;
    }
  })();

  return cloudLoadPromise;
}

export async function loadSaveData(): Promise<SaveData> {
  const bundle = await loadCloudBundle();
  return bundle.save;
}

export async function persistSaveData(data: SaveData): Promise<void> {
  const clean = sanitizeSave(data);
  cachedSave = clean;

  // Certification requirement: always await loadData() before issuing saveData()
  if (!cloudLoadCompleted) {
    await loadCloudBundle();
    // Re-apply caller's latest state so user changes made during boot are preserved
    cachedSave = clean;
  }

  // Save to YouTube Playables cloud save if available
  const savedToYt = await ytPlayables.saveData(buildCloudEnvelopeJson());

  // Always keep local fallback updated when not strictly in Playables or if YT save unavailable
  if (!ytPlayables.isInPlayablesEnv() || !savedToYt) {
    writeLocalFallback(STORAGE_KEY, clean);
    writeLocalFallback(BEST_KEY, clean.bestDuration);
  }

  const storage = window.pillowfort?.storage;
  if (!ytPlayables.isInPlayablesEnv() && storage) {
    try {
      await Promise.all([
        storage.set(STORAGE_KEY, clean),
        storage.set(BEST_KEY, clean.bestDuration),
      ]);
    } catch {
      // Non-fatal
    }
  }
}

/**
 * Flushes the latest known save state immediately (called from ytgame.system.onPause).
 */
export async function flushCloudSave(data?: SaveData): Promise<void> {
  if (!cloudLoadCompleted) {
    await loadCloudBundle();
  }
  if (data) {
    cachedSave = sanitizeSave(data);
  }
  if (!cachedSave) return;
  const serialized = buildCloudEnvelopeJson();
  const savedToYt = await ytPlayables.saveData(serialized);
  if (!ytPlayables.isInPlayablesEnv() || !savedToYt) {
    writeLocalFallback(STORAGE_KEY, cachedSave);
    writeLocalFallback(BEST_KEY, cachedSave.bestDuration);
    writeLocalFallback(GHOST_STORAGE_KEY, cachedPackedGhosts);
  }
}

export function getDailyTrialRecord(save: SaveData, dateKey: string): DailyTrialRecord | null {
  return save.dailyTrialRecords?.[dateKey] ?? null;
}

export function getAllTimeDailyBest(save: SaveData): AllTimeDailyBest {
  return save.allTimeDailyBest ?? { bestDuration: 0, bestScore: 0 };
}

export function recordRunScore(
  save: SaveData,
  duration: number,
  bells: number,
  chimes: number,
  bonusPoints = 0,
  totalScore = 0,
  level = 1,
  bestStreak = 0,
  dailyTrial?: { dateKey: string; trialName: string } | null,
): {
  updated: SaveData;
  isNewBest: boolean;
  isNewDailyBest: boolean;
  isNewAllTimeDailyBest: boolean;
  prevDailyBest: { score: number; duration: number; runs: number };
  prevAllTimeDailyBest: { score: number; duration: number };
  rank: number;
} {
  const rounded = Math.round(duration * 10) / 10;
  const roundedScore = Math.round(totalScore);
  const isNewBest = rounded > save.bestDuration && rounded > 0;
  const entry: LeaderboardEntry = {
    duration: rounded,
    bells,
    chimes,
    bonusPoints: Math.round(bonusPoints),
    score: roundedScore,
    level: Math.max(1, Math.round(level)),
    bestStreak: Math.max(0, Math.round(bestStreak)),
    timestamp: Date.now(),
    dailyTrialDate: dailyTrial?.dateKey,
    dailyTrialName: dailyTrial?.trialName,
  };
  const nextBoard = [...save.leaderboard, entry]
    .sort((a, b) => b.duration - a.duration)
    .slice(0, 5);
  const rank = nextBoard.findIndex((e) => e === entry) + 1;

  let isNewDailyBest = false;
  let isNewAllTimeDailyBest = false;
  const nextDailyRecords: Record<string, DailyTrialRecord> = { ...(save.dailyTrialRecords ?? {}) };
  const prevAllTime = getAllTimeDailyBest(save);
  const prevAllTimeDailyBest = {
    score: prevAllTime.bestScore,
    duration: prevAllTime.bestDuration,
  };
  let nextAllTime: AllTimeDailyBest = { ...prevAllTime };
  let prevDailyBest = { score: 0, duration: 0, runs: 0 };

  if (dailyTrial) {
    const prev = nextDailyRecords[dailyTrial.dateKey];
    const prevBestScore = prev?.bestScore ?? 0;
    const prevBestDur = prev?.bestDuration ?? 0;
    prevDailyBest = {
      score: prevBestScore,
      duration: prevBestDur,
      runs: prev?.runs ?? 0,
    };
    isNewDailyBest = (roundedScore > prevBestScore || rounded > prevBestDur) && (roundedScore > 0 || rounded > 0);
    nextDailyRecords[dailyTrial.dateKey] = {
      dateKey: dailyTrial.dateKey,
      trialName: dailyTrial.trialName,
      bestDuration: Math.max(prevBestDur, rounded),
      bestScore: Math.max(prevBestScore, roundedScore),
      runs: (prev?.runs ?? 0) + 1,
    };

    isNewAllTimeDailyBest =
      (roundedScore > prevAllTime.bestScore || rounded > prevAllTime.bestDuration) &&
      (roundedScore > 0 || rounded > 0);
    nextAllTime = {
      bestDuration: Math.max(prevAllTime.bestDuration, rounded),
      bestScore: Math.max(prevAllTime.bestScore, roundedScore),
      dateKey: roundedScore >= prevAllTime.bestScore ? dailyTrial.dateKey : prevAllTime.dateKey,
      trialName: roundedScore >= prevAllTime.bestScore ? dailyTrial.trialName : prevAllTime.trialName,
    };
  }

  const updated: SaveData = {
    ...save,
    bestDuration: Math.max(save.bestDuration, rounded),
    bestScore: Math.max(save.bestScore ?? 0, roundedScore),
    bestLevel: Math.max(save.bestLevel ?? 1, Math.round(level)),
    bestStreak: Math.max(save.bestStreak ?? 0, Math.round(bestStreak)),
    leaderboard: nextBoard,
    dailyTrialRecords: nextDailyRecords,
    allTimeDailyBest: nextAllTime,
  };
  return {
    updated,
    isNewBest,
    isNewDailyBest,
    isNewAllTimeDailyBest,
    prevDailyBest,
    prevAllTimeDailyBest,
    rank,
  };
}

const VALID_GHOST_KINDS: readonly BellKind[] = ['gold', 'bronze', 'crystal', 'inverted', 'cursed'];

function encodeGhostKind(kind: BellKind): number {
  const idx = VALID_GHOST_KINDS.indexOf(kind);
  return idx >= 0 ? idx : 0;
}

function decodeGhostKind(code: unknown): BellKind {
  if (typeof code === 'number' && Number.isInteger(code) && code >= 0 && code < VALID_GHOST_KINDS.length) {
    return VALID_GHOST_KINDS[code];
  }
  return 'gold';
}

interface CompactGhostPayload {
  d: string;
  n: string;
  s: number;
  dur: number;
  iv: number;
  f: Array<[number, number, number, number[]]>; // [t, charge100, hold01, [kindCode, x10, y10, z10, ...]]
  p: Array<[number, number]>; // [t, charge100]
  c: Array<[number, number, number, number, number]>; // [t, kindCode, x10, y10, freq]
}

function packGhostRecording(rec: DailyGhostRecording): CompactGhostPayload {
  return {
    d: rec.dateKey,
    n: rec.trialName,
    s: Math.round(rec.score),
    dur: Math.round(rec.duration * 10) / 10,
    iv: rec.sampleInterval,
    f: rec.frames.slice(0, 480).map((fr) => {
      const flat: number[] = [];
      for (const b of fr.bells.slice(0, 6)) {
        flat.push(
          encodeGhostKind(b.kind),
          Math.round(b.x * 10),
          Math.round(b.y * 10),
          Math.round(b.z * 10),
        );
      }
      return [
        Math.round(fr.t * 20) / 20,
        Math.round(fr.charge * 100),
        fr.holding ? 1 : 0,
        flat,
      ];
    }),
    p: rec.pulses.slice(0, 220).map((p) => [Math.round(p.t * 50) / 50, Math.round(p.charge * 100)]),
    c: rec.chimes
      .slice(0, 240)
      .map((c) => [
        Math.round(c.t * 50) / 50,
        encodeGhostKind(c.kind),
        Math.round(c.x * 10),
        Math.round(c.y * 10),
        Math.round(c.freq),
      ]),
  };
}

function unpackGhostRecording(raw: unknown): DailyGhostRecording | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Partial<CompactGhostPayload>;
  if (typeof o.d !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.d)) return null;
  if (!Array.isArray(o.f) || o.f.length < 2) return null;

  const frames: PilgrimGhostFrame[] = [];
  for (const item of o.f.slice(0, 480)) {
    if (!Array.isArray(item) || item.length < 4) continue;
    const t = typeof item[0] === 'number' && Number.isFinite(item[0]) ? Math.max(0, item[0]) : 0;
    const charge = typeof item[1] === 'number' && Number.isFinite(item[1]) ? Math.max(0, Math.min(1, item[1] / 100)) : 0;
    const holding = item[2] === 1;
    const flat = Array.isArray(item[3]) ? item[3] : [];
    const bells: PilgrimGhostBellSample[] = [];
    for (let i = 0; i + 3 < flat.length && bells.length < 6; i += 4) {
      const x = typeof flat[i + 1] === 'number' && Number.isFinite(flat[i + 1]) ? flat[i + 1] / 10 : 0;
      const y = typeof flat[i + 2] === 'number' && Number.isFinite(flat[i + 2]) ? flat[i + 2] / 10 : 6;
      const z = typeof flat[i + 3] === 'number' && Number.isFinite(flat[i + 3]) ? flat[i + 3] / 10 : 0;
      bells.push({ kind: decodeGhostKind(flat[i]), x, y, z });
    }
    frames.push({ t, charge, holding, bells });
  }
  if (frames.length < 2) return null;

  const pulses: PilgrimGhostPulseEvent[] = [];
  if (Array.isArray(o.p)) {
    for (const item of o.p.slice(0, 220)) {
      if (!Array.isArray(item) || item.length < 2) continue;
      const t = typeof item[0] === 'number' && Number.isFinite(item[0]) ? Math.max(0, item[0]) : 0;
      const charge = typeof item[1] === 'number' && Number.isFinite(item[1]) ? Math.max(0, Math.min(1, item[1] / 100)) : 0.5;
      pulses.push({ t, charge });
    }
  }

  const chimes: PilgrimGhostChimeEvent[] = [];
  if (Array.isArray(o.c)) {
    for (const item of o.c.slice(0, 240)) {
      if (!Array.isArray(item) || item.length < 5) continue;
      const t = typeof item[0] === 'number' && Number.isFinite(item[0]) ? Math.max(0, item[0]) : 0;
      const x = typeof item[2] === 'number' && Number.isFinite(item[2]) ? item[2] / 10 : 0;
      const y = typeof item[3] === 'number' && Number.isFinite(item[3]) ? item[3] / 10 : 8;
      const freq = typeof item[4] === 'number' && Number.isFinite(item[4]) ? Math.max(80, Math.min(4000, item[4])) : 440;
      chimes.push({ t, kind: decodeGhostKind(item[1]), x, y, freq });
    }
  }

  return {
    dateKey: o.d,
    trialName: typeof o.n === 'string' && o.n.length > 0 ? o.n : 'Daily Trial',
    score: typeof o.s === 'number' && Number.isFinite(o.s) ? Math.max(0, Math.round(o.s)) : 0,
    duration: typeof o.dur === 'number' && Number.isFinite(o.dur) ? Math.max(0, o.dur) : frames[frames.length - 1].t,
    sampleInterval: typeof o.iv === 'number' && Number.isFinite(o.iv) && o.iv > 0 ? o.iv : 0.2,
    frames,
    pulses,
    chimes,
  };
}

function sanitizeGhostMap(raw: unknown): Record<string, DailyGhostRecording> {
  if (!raw || typeof raw !== 'object') return {};
  const entries = Object.entries(raw as Record<string, unknown>)
    .map(([k, v]) => [k, unpackGhostRecording(v)] as const)
    .filter((pair): pair is readonly [string, DailyGhostRecording] => Boolean(pair[1]))
    .sort((a, b) => b[0].localeCompare(a[0]))
    .slice(0, 2); // Keep at most 2 most recent Daily Trial ghosts to stay well under 64 KB quota
  const out: Record<string, DailyGhostRecording> = {};
  for (const [k, rec] of entries) {
    out[k] = rec;
  }
  return out;
}

export async function loadDailyGhostMap(): Promise<Record<string, DailyGhostRecording>> {
  const bundle = await loadCloudBundle();
  return bundle.ghosts;
}

export async function saveDailyGhostRecording(
  existingMap: Record<string, DailyGhostRecording>,
  recording: DailyGhostRecording,
): Promise<Record<string, DailyGhostRecording>> {
  const merged: Record<string, DailyGhostRecording> = {
    ...existingMap,
    [recording.dateKey]: recording,
  };
  const keys = Object.keys(merged)
    .sort((a, b) => b.localeCompare(a))
    .slice(0, 2);
  const packed: Record<string, CompactGhostPayload> = {};
  const cleanMap: Record<string, DailyGhostRecording> = {};
  for (const k of keys) {
    cleanMap[k] = merged[k];
    packed[k] = packGhostRecording(merged[k]);
  }
  cachedPackedGhosts = packed;

  if (!cloudLoadCompleted) {
    await loadCloudBundle();
    cachedPackedGhosts = packed;
  }

  const savedToYt = await ytPlayables.saveData(buildCloudEnvelopeJson());
  if (!ytPlayables.isInPlayablesEnv() || !savedToYt) {
    writeLocalFallback(GHOST_STORAGE_KEY, packed);
  }
  const storage = window.pillowfort?.storage;
  if (!ytPlayables.isInPlayablesEnv() && storage) {
    try {
      await storage.set(GHOST_STORAGE_KEY, packed);
    } catch {
      // Non-fatal
    }
  }
  return cleanMap;
}

