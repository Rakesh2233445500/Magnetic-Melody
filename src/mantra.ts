import type { BellKind, MantraBellKind, MantraSnapshot } from './types';

export interface MantraBellMeta {
  kind: MantraBellKind;
  label: string;
  color: string;
  glow: string;
}

export const MANTRA_BELL_META: Record<MantraBellKind, MantraBellMeta> = {
  gold: {
    kind: 'gold',
    label: 'Gold',
    color: '#ffd66b',
    glow: 'rgba(255, 214, 107, 0.72)',
  },
  crystal: {
    kind: 'crystal',
    label: 'Crystal',
    color: '#8cf4ff',
    glow: 'rgba(140, 244, 255, 0.78)',
  },
  bronze: {
    kind: 'bronze',
    label: 'Bronze',
    color: '#f29a4b',
    glow: 'rgba(242, 154, 75, 0.72)',
  },
  inverted: {
    kind: 'inverted',
    label: 'Inverted',
    color: '#8cb8ff',
    glow: 'rgba(140, 184, 255, 0.78)',
  },
};

export interface MantraMatchResult {
  matched: boolean;
  completed: boolean;
  stepIndex: number;
  sequenceLength: number;
}

const SACRED_KINDS: readonly MantraBellKind[] = ['gold', 'crystal', 'bronze', 'inverted'];

function isMantraBellKind(kind: BellKind): kind is MantraBellKind {
  return kind === 'gold' || kind === 'crystal' || kind === 'bronze' || kind === 'inverted';
}

/**
 * Optional Rhythmic Mantra Chime Mode controller.
 * Generates achievable 3–4 bell tone sequences from the active sacred bells in the shaft.
 * Matching tones in order grants a temporary +2x Divine Multiplier, triggers a golden-lotus
 * shockwave, and summons a Lotus Blessing.
 */
export class MantraController {
  private enabled = false;
  private sequence: MantraBellKind[] = ['gold', 'crystal', 'gold'];
  private stepIndex = 0;
  private completedCount = 0;
  private divineMultiplierTimer = 0;
  private readonly divineMultiplierDuration = 12.0;
  private readonly divineMultiplierBonus = 2;
  private pendingNextTimer = 0;

  public isEnabled(): boolean {
    return this.enabled;
  }

  public setEnabled(enabled: boolean, activeBellKinds?: readonly BellKind[], level = 1): void {
    this.enabled = enabled;
    if (enabled && this.sequence.length === 0) {
      this.generateNextSequence(activeBellKinds ?? [], level);
    } else if (enabled && activeBellKinds && activeBellKinds.length > 0 && this.stepIndex === 0) {
      this.generateNextSequence(activeBellKinds, level);
    }
  }

  public resetRun(activeBellKinds: readonly BellKind[] = ['gold', 'crystal'], level = 1): void {
    this.stepIndex = 0;
    this.completedCount = 0;
    this.divineMultiplierTimer = 0;
    this.pendingNextTimer = 0;
    this.generateNextSequence(activeBellKinds, level);
  }

  public getDivineBonus(): number {
    return this.enabled && this.divineMultiplierTimer > 0 ? this.divineMultiplierBonus : 0;
  }

  public getDivineRemaining(): number {
    return this.enabled ? Math.max(0, this.divineMultiplierTimer) : 0;
  }

  public getSequence(): readonly MantraBellKind[] {
    return this.sequence;
  }

  public getStepIndex(): number {
    return this.stepIndex;
  }

  public isCelebrating(): boolean {
    return this.pendingNextTimer > 0;
  }

  public update(dt: number, activeBellKinds: readonly BellKind[], level: number): boolean {
    let changed = false;
    if (this.divineMultiplierTimer > 0) {
      this.divineMultiplierTimer = Math.max(0, this.divineMultiplierTimer - dt);
      changed = true;
    }
    if (this.pendingNextTimer > 0) {
      this.pendingNextTimer -= dt;
      if (this.pendingNextTimer <= 0) {
        this.pendingNextTimer = 0;
        this.generateNextSequence(activeBellKinds, level);
        changed = true;
      }
    }
    return changed;
  }

  /**
   * Checks a player-triggered sacred bell chime against the current target step in the mantra.
   */
  public onBellChime(kind: BellKind): MantraMatchResult {
    if (!this.enabled || this.pendingNextTimer > 0 || !isMantraBellKind(kind)) {
      return {
        matched: false,
        completed: false,
        stepIndex: this.stepIndex,
        sequenceLength: this.sequence.length,
      };
    }

    const expected = this.sequence[this.stepIndex];
    if (kind !== expected) {
      return {
        matched: false,
        completed: false,
        stepIndex: this.stepIndex,
        sequenceLength: this.sequence.length,
      };
    }

    this.stepIndex++;
    if (this.stepIndex >= this.sequence.length) {
      this.completedCount++;
      this.divineMultiplierTimer = Math.min(
        this.divineMultiplierDuration + 2.0,
        Math.max(this.divineMultiplierDuration, this.divineMultiplierTimer + 6.0),
      );
      this.pendingNextTimer = 1.05;
      return {
        matched: true,
        completed: true,
        stepIndex: this.stepIndex,
        sequenceLength: this.sequence.length,
      };
    }

    return {
      matched: true,
      completed: false,
      stepIndex: this.stepIndex,
      sequenceLength: this.sequence.length,
    };
  }

  /**
   * Deterministically completes the active mantra (used by test/debug handles).
   */
  public forceComplete(): void {
    this.stepIndex = this.sequence.length;
    this.completedCount++;
    this.divineMultiplierTimer = this.divineMultiplierDuration;
    this.pendingNextTimer = 1.05;
  }

  public generateNextSequence(activeBellKinds: readonly BellKind[], level: number): void {
    const distinctActive: MantraBellKind[] = [];
    for (const k of activeBellKinds) {
      if (isMantraBellKind(k) && !distinctActive.includes(k)) {
        distinctActive.push(k);
      }
    }

    // Build an achievable pool prioritizing currently airborne sacred bells
    let pool: MantraBellKind[];
    if (distinctActive.length >= 2) {
      pool = distinctActive;
    } else if (distinctActive.length === 1) {
      // Early run (only 1 bell airborne so far): pair with Gold/Crystal which spawn immediately
      const second: MantraBellKind = distinctActive[0] === 'gold' ? 'crystal' : 'gold';
      pool = [distinctActive[0], second];
    } else {
      pool = level >= 3 ? [...SACRED_KINDS] : ['gold', 'crystal', 'bronze'];
    }

    // 3-step mantras early on, 4-step mantras as mastery & bell variety grow
    const seqLen = pool.length >= 3 && (this.completedCount >= 1 || level >= 4) ? 4 : 3;
    const nextSeq: MantraBellKind[] = [];

    // Ensure musical variety: avoid repeating the same tone consecutively when 2+ kinds are available
    for (let i = 0; i < seqLen; i++) {
      const prev = i > 0 ? nextSeq[i - 1] : null;
      const candidates = pool.length > 1 && prev ? pool.filter((k) => k !== prev) : pool;
      // Bias toward covering distinct kinds in the pool first
      const unused = candidates.filter((k) => !nextSeq.includes(k));
      const pickPool = unused.length > 0 && Math.random() < 0.78 ? unused : candidates;
      const chosen = pickPool[Math.floor(Math.random() * pickPool.length)] ?? 'gold';
      nextSeq.push(chosen);
    }

    this.sequence = nextSeq;
    this.stepIndex = 0;
  }

  public getSnapshot(): MantraSnapshot {
    return {
      enabled: this.enabled,
      sequence: [...this.sequence],
      stepIndex: this.stepIndex,
      completedCount: this.completedCount,
      divineMultiplierRemaining: Math.round(this.getDivineRemaining() * 10) / 10,
      divineMultiplierBonus: this.getDivineBonus(),
    };
  }
}
