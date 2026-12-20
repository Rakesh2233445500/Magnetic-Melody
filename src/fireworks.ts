import type { DailyTrialTierId } from './types';

interface FireworkRocket {
  x: number;
  y: number;
  vx: number;
  vy: number;
  targetY: number;
  color: string;
  trail: Array<{ x: number; y: number }>;
  grand: boolean;
}

interface FireworkSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  size: number;
  age: number;
  maxAge: number;
  drag: number;
  gravity: number;
  twinkle: number;
}

const TIER_PALETTES: Record<DailyTrialTierId, readonly string[]> = {
  bronze: ['#f0a96a', '#ffd59c', '#ff9457', '#fff0d2'],
  silver: ['#dce8f7', '#a8d4ff', '#ffffff', '#ffe6a6'],
  gold: ['#ffe066', '#ffb838', '#fff8cc', '#7effd4', '#ffd166'],
  celestial: ['#8ef8ff', '#ffe985', '#e0a8ff', '#74ffd4', '#ffffff', '#ff9ee0'],
};

/**
 * Lightweight 2D canvas celebratory fireworks overlay for the Daily Vertical Bell Trials
 * completion screen. Scales burst density, palette vibrancy, and cascade duration with
 * the earned Daily Trial tier and New Personal Best achievement.
 */
export class CelebratoryFireworks {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D | null;
  private active = false;
  private tier: DailyTrialTierId = 'bronze';
  private isNewBest = false;
  private elapsed = 0;
  private launchTimer = 0;
  private rockets: FireworkRocket[] = [];
  private sparks: FireworkSpark[] = [];
  private width = 1280;
  private height = 720;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.resize();
  }

  public resize(): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = Math.max(1, window.innerWidth);
    this.height = Math.max(1, window.innerHeight);
    this.canvas.width = Math.floor(this.width * dpr);
    this.canvas.height = Math.floor(this.height * dpr);
    if (this.ctx) {
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }

  public start(tier: DailyTrialTierId, isNewBest: boolean): void {
    this.tier = tier;
    this.isNewBest = isNewBest;
    this.active = true;
    this.elapsed = 0;
    this.launchTimer = 0.08;
    this.rockets = [];
    this.sparks = [];
    this.canvas.classList.add('active');
    this.resize();

    // Immediate opening salvo on left & right flanks of the completion panel
    const grand = tier === 'gold' || tier === 'celestial' || isNewBest;
    this.spawnBurst(this.width * 0.2, this.height * 0.26, grand);
    this.spawnBurst(this.width * 0.8, this.height * 0.26, grand);
    if (grand) {
      this.spawnBurst(this.width * 0.5, this.height * 0.16, true);
    }
  }

  public stop(): void {
    this.active = false;
    this.rockets = [];
    this.sparks = [];
    this.canvas.classList.remove('active');
    if (this.ctx) {
      this.ctx.clearRect(0, 0, this.width, this.height);
    }
  }

  private pickColor(): string {
    const pal = TIER_PALETTES[this.tier];
    return pal[Math.floor(Math.random() * pal.length)];
  }

  private launchRocket(): void {
    const grand = this.tier === 'gold' || this.tier === 'celestial' || this.isNewBest;
    // Favor left/right edges and upper sky so fireworks frame the center completion panel beautifully
    const lane = Math.random();
    const x =
      lane < 0.42
        ? this.width * (0.08 + Math.random() * 0.22)
        : lane < 0.84
          ? this.width * (0.7 + Math.random() * 0.22)
          : this.width * (0.34 + Math.random() * 0.32);
    const targetY = this.height * (0.14 + Math.random() * 0.28);
    this.rockets.push({
      x,
      y: this.height + 12,
      vx: (Math.random() - 0.5) * 44,
      vy: -(480 + Math.random() * 190),
      targetY,
      color: this.pickColor(),
      trail: [],
      grand,
    });
  }

  private spawnBurst(cx: number, cy: number, grand: boolean): void {
    const baseCount = grand ? 56 : 32;
    const primary = this.pickColor();
    const secondary = this.pickColor();
    const isRing = grand && Math.random() > 0.45;

    for (let i = 0; i < baseCount; i++) {
      const ang = (Math.PI * 2 * i) / baseCount + (Math.random() - 0.5) * (isRing ? 0.08 : 0.22);
      const speed = isRing
        ? 145 + Math.random() * 48
        : 60 + Math.random() * (grand ? 210 : 145);
      const col = i % 3 === 0 ? '#ffffff' : i % 2 === 0 ? primary : secondary;
      this.sparks.push({
        x: cx,
        y: cy,
        vx: Math.cos(ang) * speed,
        vy: Math.sin(ang) * speed,
        color: col,
        size: grand ? 2.2 + Math.random() * 2.2 : 1.7 + Math.random() * 1.6,
        age: 0,
        maxAge: (grand ? 1.15 : 0.88) + Math.random() * 0.55,
        drag: 0.968,
        gravity: 115,
        twinkle: Math.random() * Math.PI * 2,
      });
    }

    // Secondary inner golden heart burst for Gold / Celestial / New PB
    if (grand) {
      for (let i = 0; i < 18; i++) {
        const ang = (Math.PI * 2 * i) / 18;
        const speed = 42 + Math.random() * 52;
        this.sparks.push({
          x: cx,
          y: cy,
          vx: Math.cos(ang) * speed,
          vy: Math.sin(ang) * speed,
          color: '#fff8d4',
          size: 2.0 + Math.random() * 1.4,
          age: 0,
          maxAge: 0.72 + Math.random() * 0.35,
          drag: 0.955,
          gravity: 75,
          twinkle: Math.random() * Math.PI * 2,
        });
      }
    }
  }

  public update(dt: number): void {
    if (!this.active || !this.ctx) return;
    const ctx = this.ctx;
    this.elapsed += dt;

    const grand = this.tier === 'gold' || this.tier === 'celestial' || this.isNewBest;
    const cadence = this.tier === 'celestial' ? 0.42 : grand ? 0.58 : 0.95;
    const maxShowDuration = grand ? 14.0 : 8.0;

    if (this.elapsed < maxShowDuration) {
      this.launchTimer -= dt;
      if (this.launchTimer <= 0) {
        this.launchRocket();
        if (this.tier === 'celestial' && Math.random() > 0.52) {
          this.launchRocket();
        }
        this.launchTimer = cadence * (0.75 + Math.random() * 0.5);
      }
    }

    ctx.clearRect(0, 0, this.width, this.height);
    ctx.globalCompositeOperation = 'lighter';

    // Update & render ascending rockets
    for (let i = this.rockets.length - 1; i >= 0; i--) {
      const r = this.rockets[i];
      r.trail.push({ x: r.x, y: r.y });
      if (r.trail.length > 7) r.trail.shift();

      r.x += r.vx * dt;
      r.y += r.vy * dt;
      r.vy += 190 * dt;

      if (r.y <= r.targetY || r.vy >= -40) {
        this.spawnBurst(r.x, r.y, r.grand);
        this.rockets.splice(i, 1);
        continue;
      }

      ctx.strokeStyle = r.color;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      for (let t = 0; t < r.trail.length; t++) {
        const pt = r.trail[t];
        if (t === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      }
      ctx.lineTo(r.x, r.y);
      ctx.stroke();
    }

    // Update & render glowing sparks
    const stepDragScale = Math.pow(0.968, dt * 60);
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i];
      s.age += dt;
      if (s.age >= s.maxAge) {
        this.sparks.splice(i, 1);
        continue;
      }
      const prevX = s.x;
      const prevY = s.y;
      s.vx *= stepDragScale;
      s.vy = s.vy * stepDragScale + s.gravity * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;

      const life = 1 - s.age / s.maxAge;
      const shimmer = 0.72 + 0.28 * Math.sin(this.elapsed * 18 + s.twinkle);
      ctx.globalAlpha = Math.max(0, Math.min(1, life * life * shimmer));

      // Crisp comet tail
      ctx.strokeStyle = s.color;
      ctx.lineWidth = Math.max(0.8, s.size * life);
      ctx.beginPath();
      ctx.moveTo(prevX, prevY);
      ctx.lineTo(s.x, s.y);
      ctx.stroke();

      // Bright spark core
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(s.x, s.y, Math.max(0.8, s.size * (0.55 + life * 0.55)), 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }
}
