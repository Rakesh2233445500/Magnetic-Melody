/**
 * Smooth, spring-damped camera shake, position punch, roll, and FOV impact system.
 * Designed to deliver weighty cursed-bell thuds and uplifting streak-multiplier pulses
 * while remaining subtle enough to never disorient the player during vertical bell juggling.
 */

export interface CameraImpactOutput {
  offsetX: number;
  offsetY: number;
  offsetZ: number;
  rollZ: number;
  fovDelta: number;
  goldenFlash: number;
}

interface DampedWave {
  ampX: number;
  ampY: number;
  ampZ: number;
  ampRoll: number;
  ampFov: number;
  freq: number;
  decay: number;
  age: number;
  phase: number;
}

export class CameraImpactController {
  private waves: DampedWave[] = [];
  private goldenFlash = 0;

  // Smooth spring-damped vertical punch (for weighty floor thuds or uplifting streak boosts)
  private punchY = 0;
  private punchVelY = 0;
  private punchFov = 0;
  private punchVelFov = 0;

  public reset(): void {
    this.waves = [];
    this.goldenFlash = 0;
    this.punchY = 0;
    this.punchVelY = 0;
    this.punchFov = 0;
    this.punchVelFov = 0;
  }

  /**
   * Heavy, low-frequency stone thud when an avoided Cursed Iron Bell hits the temple floor.
   * Grounded and tactile without disrupting active juggling sightlines.
   */
  public triggerCursedFloorThud(bellX = 0): void {
    const dirX = Math.sign(bellX) || (Math.random() > 0.5 ? 1 : -1);
    this.waves.push({
      ampX: 0.045 * dirX,
      ampY: 0.145,
      ampZ: 0.055,
      ampRoll: 0.0065 * dirX,
      ampFov: 0.72,
      freq: 10.5,
      decay: 4.8,
      age: 0,
      phase: 0.25,
    });
    // Subtle downward impact compression punch
    this.punchVelY -= 1.35;
    this.punchVelFov += 4.2;
  }

  /**
   * Sharp, dissonant metallic jolt when a Cursed Iron Bell is caught in the magnetic field.
   */
  public triggerCursedCatchJolt(bellX = 0): void {
    const dirX = Math.sign(bellX) || (Math.random() > 0.5 ? 1 : -1);
    this.waves.push({
      ampX: 0.17 * dirX,
      ampY: 0.12,
      ampZ: 0.08,
      ampRoll: 0.022 * dirX,
      ampFov: 1.35,
      freq: 26.0,
      decay: 5.4,
      age: 0,
      phase: 0,
    });
    this.punchVelY -= 1.05;
    this.punchVelFov += 7.5;
  }

  /**
   * Uplifting, crisp camera pulse, gentle micro-shake, and golden rim/vignette flash
   * when unlocking high streak multipliers (3x, 4x, 5x).
   */
  public triggerStreakUnlock(multiplier: number): void {
    if (multiplier < 3) return;
    const tier = Math.min(5, multiplier) - 2; // 1 for 3x, 2 for 4x, 3 for 5x
    const scale = 0.72 + tier * 0.24;

    this.waves.push({
      ampX: 0.032 * scale,
      ampY: 0.068 * scale,
      ampZ: -0.065 * scale,
      ampRoll: 0.0045 * scale * (multiplier % 2 === 0 ? 1 : -1),
      ampFov: -0.85 * scale,
      freq: 16.5,
      decay: 5.8,
      age: 0,
      phase: Math.PI * 0.5,
    });

    // Buoyant upward lift & subtle inspiring FOV breath
    this.punchVelY += 1.05 * scale;
    this.punchVelFov -= 5.8 * scale;
    this.goldenFlash = Math.min(1.0, Math.max(this.goldenFlash, 0.55 + tier * 0.16));
  }

  /**
   * Subtle, silky upward micro-impulse when releasing a charged magnetic repel pulse.
   */
  public triggerMagneticPulse(charge: number): void {
    const s = Math.max(0.2, Math.min(1.0, charge));
    this.waves.push({
      ampX: 0.014 * s,
      ampY: 0.038 * s,
      ampZ: -0.025 * s,
      ampRoll: 0,
      ampFov: -0.35 * s,
      freq: 14.0,
      decay: 7.5,
      age: 0,
      phase: 0,
    });
  }

  /**
   * Dramatic, weighty temple stone impact when a sacred bell hits the floor (Game Over).
   */
  public triggerSacredFloorImpact(): void {
    this.waves.push({
      ampX: 0.14,
      ampY: 0.22,
      ampZ: 0.09,
      ampRoll: 0.016,
      ampFov: 1.5,
      freq: 12.5,
      decay: 3.4,
      age: 0,
      phase: 0,
    });
    this.punchVelY -= 2.2;
    this.punchVelFov += 8.5;
  }

  public update(dt: number): CameraImpactOutput {
    let offsetX = 0;
    let offsetY = 0;
    let offsetZ = 0;
    let rollZ = 0;
    let fovDelta = 0;

    for (let i = this.waves.length - 1; i >= 0; i--) {
      const w = this.waves[i];
      w.age += dt;
      const env = Math.exp(-w.decay * w.age);
      if (env < 0.004) {
        this.waves.splice(i, 1);
        continue;
      }
      const s1 = Math.sin(w.age * w.freq * Math.PI * 2 + w.phase);
      const s2 = Math.cos(w.age * (w.freq * 0.77) * Math.PI * 2 + w.phase);
      offsetX += w.ampX * env * s2;
      offsetY += w.ampY * env * s1;
      offsetZ += w.ampZ * env * s1;
      rollZ += w.ampRoll * env * s2;
      fovDelta += w.ampFov * env * Math.cos(w.age * w.freq * Math.PI + w.phase);
    }

    // Critically damped spring for smooth vertical & FOV punch recovery
    const springK = 88;
    const dampK = 15.5;
    this.punchVelY += (-this.punchY * springK - this.punchVelY * dampK) * dt;
    this.punchY += this.punchVelY * dt;

    const fovSpringK = 74;
    const fovDampK = 14.0;
    this.punchVelFov += (-this.punchFov * fovSpringK - this.punchVelFov * fovDampK) * dt;
    this.punchFov += this.punchVelFov * dt;

    this.goldenFlash = Math.max(0, this.goldenFlash - dt * 1.45);

    // Hard safety clamps so camera movement always stays comfortable and never disorients
    return {
      offsetX: Math.max(-0.24, Math.min(0.24, offsetX)),
      offsetY: Math.max(-0.26, Math.min(0.26, offsetY + this.punchY)),
      offsetZ: Math.max(-0.18, Math.min(0.18, offsetZ)),
      rollZ: Math.max(-0.028, Math.min(0.028, rollZ)),
      fovDelta: Math.max(-2.2, Math.min(2.2, fovDelta + this.punchFov)),
      goldenFlash: this.goldenFlash,
    };
  }
}
