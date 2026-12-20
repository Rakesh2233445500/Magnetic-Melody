import type { BellKind, BellSize } from './types';

export interface PentatonicChordVoicing {
  name: string;
  rootHz: number;
  // 8 lane frequencies aligned with LANE_DEFS registers:
  // [0: mid gold, 1: high crystal, 2: low bronze, 3: mid inverted, 4: high crystal, 5: deep bronze, 6: mid-high inverted, 7: high gold]
  laneFreqs: readonly [number, number, number, number, number, number, number, number];
}

const PENTATONIC_CHORDS: readonly PentatonicChordVoicing[] = [
  {
    // D Minor Pentatonic (D, F, G, A, C) — Warm meditative sandstone foundation
    name: 'D Minor Pentatonic',
    rootHz: 73.42,
    laneFreqs: [293.66, 880.0, 146.83, 349.23, 659.25, 110.0, 523.25, 783.99],
  },
  {
    // F Major 9 Pentatonic (F, G, A, C, D) — Radiant ascending warmth
    name: 'F Major9 Pentatonic',
    rootHz: 87.31,
    laneFreqs: [349.23, 1046.5, 174.61, 392.0, 783.99, 130.81, 587.33, 880.0],
  },
  {
    // G Sus4 Pentatonic (G, A, C, D, E) — Expansive temple resonance
    name: 'G Sus4 Pentatonic',
    rootHz: 98.0,
    laneFreqs: [392.0, 1174.66, 196.0, 440.0, 880.0, 146.83, 659.25, 987.77],
  },
  {
    // A Minor 9 Pentatonic (A, C, D, E, G) — Ethereal silver-violet harmony
    name: 'A Minor9 Pentatonic',
    rootHz: 110.0,
    laneFreqs: [440.0, 1318.51, 220.0, 523.25, 987.77, 164.81, 783.99, 1046.5],
  },
  {
    // C Major 9 Pentatonic (C, D, E, G, A) — Triumphant celestial zenith
    name: 'C Major9 Pentatonic',
    rootHz: 65.41,
    laneFreqs: [523.25, 1318.51, 261.63, 587.33, 1046.5, 130.81, 783.99, 1174.66],
  },
];

export function getActivePentatonicChord(multiplier: number, level: number): PentatonicChordVoicing {
  const stageOffset = level >= 41 ? 3 : level >= 26 ? 2 : level >= 11 ? 1 : 0;
  const multOffset = Math.max(0, Math.min(4, Math.floor(multiplier) - 1));
  const idx = (stageOffset + multOffset) % PENTATONIC_CHORDS.length;
  return PENTATONIC_CHORDS[idx];
}

/**
 * Procedural musical temple bell synthesizer with cathedral-grade vertical stone shaft
 * convolver reverb, stereo ping-pong temple echo, crystal shimmer delay, dynamic
 * pentatonic chord harmonic engine, and magnetic field audio.
 * Uses Web Audio API started strictly after the first user gesture.
 */
export class TempleAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;

  // Spatial temple acoustic sends
  private reverbNode: ConvolverNode | null = null;
  private reverbSend: GainNode | null = null;
  private cavernReverbNode: ConvolverNode | null = null;
  private cavernReverbSend: GainNode | null = null;
  private cosmicCavernNode: ConvolverNode | null = null;
  private cosmicCavernSend: GainNode | null = null;
  private crystallineTailSend: GainNode | null = null;
  private crystallineFbL: GainNode | null = null;
  private crystallineFbR: GainNode | null = null;
  private crystallineFbC: GainNode | null = null;
  private wetSafetyBus: GainNode | null = null;
  private vaultEarlySend: GainNode | null = null;
  private echoSend: GainNode | null = null;
  private shimmerSend: GainNode | null = null;
  private currentAltitudeScale = 0;

  // Active chime timestamps for polyphony-aware headroom scaling (prevents clipping at 5x streaks)
  private recentChimeTimes: number[] = [];

  // Continuous magnetic charge hum nodes
  private humOsc1: OscillatorNode | null = null;
  private humOsc2: OscillatorNode | null = null;
  private humOsc3: OscillatorNode | null = null;
  private humFilter: BiquadFilterNode | null = null;
  private humGain: GainNode | null = null;
  private humShimmerGain: GainNode | null = null;

  // Looping ambient background audio
  private ambientEl: HTMLAudioElement | null = null;
  private ambientStarted = false;

  private muted = false;
  private unlocked = false;

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.88, this.ctx.currentTime, 0.04);
    }
    if (this.ambientEl) {
      this.ambientEl.muted = muted;
      this.ambientEl.volume = muted ? 0 : 0.26;
      if (!muted && this.unlocked && this.ctx?.state === 'running' && this.ambientEl.paused) {
        void this.ambientEl.play().catch(() => {});
      }
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public suspend(): void {
    if (this.humGain && this.ctx) {
      this.humGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.03);
    }
    if (this.ambientEl && !this.ambientEl.paused) {
      this.ambientEl.pause();
    }
    if (this.ctx && this.ctx.state === 'running') {
      void this.ctx.suspend().catch(() => {});
    }
  }

  public resume(): void {
    if (!this.unlocked) return;
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.88, this.ctx.currentTime, 0.04);
    }
    if (this.ambientEl && this.ambientStarted && !this.muted && this.ambientEl.paused) {
      void this.ambientEl.play().catch(() => {});
    }
  }

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.88;

      // Smooth musical glue compressor + fast peak safety limiter so 6+ overlapping bells at 5x stay clean without clipping
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -12;
      comp.knee.value = 18;
      comp.ratio.value = 3.5;
      comp.attack.value = 0.006;
      comp.release.value = 0.2;

      const limiter = this.ctx.createDynamicsCompressor();
      limiter.threshold.value = -1.8;
      limiter.knee.value = 3;
      limiter.ratio.value = 18;
      limiter.attack.value = 0.001;
      limiter.release.value = 0.075;

      this.masterGain.connect(comp);
      comp.connect(limiter);
      limiter.connect(this.ctx.destination);

      // 1. Deep Vertical Stone Temple Convolver Reverb (4.4s with stone early reflections)
      this.reverbNode = this.ctx.createConvolver();
      this.reverbNode.buffer = this.createTempleShaftImpulse(this.ctx, 4.4, 2.3);

      const reverbHp = this.ctx.createBiquadFilter();
      reverbHp.type = 'highpass';
      reverbHp.frequency.value = 38;

      const reverbWarmth = this.ctx.createBiquadFilter();
      reverbWarmth.type = 'lowshelf';
      reverbWarmth.frequency.value = 220;
      reverbWarmth.gain.value = 2.6;

      this.reverbSend = this.ctx.createGain();
      this.reverbSend.gain.value = 0.56;
      this.reverbSend.connect(this.reverbNode);
      this.reverbNode.connect(reverbHp);
      reverbHp.connect(reverbWarmth);
      reverbWarmth.connect(this.masterGain);

      // 1b. Upper-Vault Cavernous Convolver Reverb (7.6s spacious cathedral dome tail for ascending bells)
      this.cavernReverbNode = this.ctx.createConvolver();
      this.cavernReverbNode.buffer = this.createCavernousVaultImpulse(this.ctx, 7.6, 1.72);

      const cavernHp = this.ctx.createBiquadFilter();
      cavernHp.type = 'highpass';
      cavernHp.frequency.value = 55;

      // Warm air absorption roll-off paired with gentle upper-air sheen
      const cavernAir = this.ctx.createBiquadFilter();
      cavernAir.type = 'peaking';
      cavernAir.frequency.value = 2800;
      cavernAir.Q.value = 0.7;
      cavernAir.gain.value = 2.2;

      const cavernLp = this.ctx.createBiquadFilter();
      cavernLp.type = 'lowpass';
      cavernLp.frequency.value = 6200;

      const cavernPreDelay = this.ctx.createDelay(0.25);
      cavernPreDelay.delayTime.value = 0.048; // Base vertical shaft round-trip pre-delay

      this.cavernReverbSend = this.ctx.createGain();
      this.cavernReverbSend.gain.value = 0.68;
      this.cavernReverbSend.connect(cavernPreDelay);
      cavernPreDelay.connect(this.cavernReverbNode);
      this.cavernReverbNode.connect(cavernHp);
      cavernHp.connect(cavernAir);
      cavernAir.connect(cavernLp);
      cavernLp.connect(this.masterGain);

      // 1c. Upper-Vault Stereo Early Reflections Diffuser (widens stereo image as bells soar higher)
      this.setupVaultEarlyReflections(this.ctx);

      // 1d. Dedicated Wet-Bus Safety Compressor (keeps expansive cosmic cavern & crystalline tails clean during 6-bell chords)
      const wetComp = this.ctx.createDynamicsCompressor();
      wetComp.threshold.value = -15;
      wetComp.knee.value = 16;
      wetComp.ratio.value = 4.2;
      wetComp.attack.value = 0.008;
      wetComp.release.value = 0.24;
      this.wetSafetyBus = this.ctx.createGain();
      this.wetSafetyBus.gain.value = 0.86;
      this.wetSafetyBus.connect(wetComp);
      wetComp.connect(this.masterGain);

      // 1e. Expansive Cosmic Cavern Convolver Reverb (10.5s lush stereo cathedral/cosmic abyss tail for upper shaft)
      this.cosmicCavernNode = this.ctx.createConvolver();
      this.cosmicCavernNode.buffer = this.createCosmicCavernImpulse(this.ctx, 10.5, 1.48);

      const cosmicHp = this.ctx.createBiquadFilter();
      cosmicHp.type = 'highpass';
      cosmicHp.frequency.value = 120; // Keeps low-end mud out of multi-bell cosmic chords

      const cosmicAir = this.ctx.createBiquadFilter();
      cosmicAir.type = 'highshelf';
      cosmicAir.frequency.value = 4200;
      cosmicAir.gain.value = 2.6;

      const cosmicLp = this.ctx.createBiquadFilter();
      cosmicLp.type = 'lowpass';
      cosmicLp.frequency.value = 9200;

      const cosmicPreDelay = this.ctx.createDelay(0.3);
      cosmicPreDelay.delayTime.value = 0.072;

      this.cosmicCavernSend = this.ctx.createGain();
      this.cosmicCavernSend.gain.value = 0.22; // Dynamically expands with altitude via updateAltitudeAcoustics
      this.cosmicCavernSend.connect(cosmicPreDelay);
      cosmicPreDelay.connect(this.cosmicCavernNode);
      this.cosmicCavernNode.connect(cosmicHp);
      cosmicHp.connect(cosmicAir);
      cosmicAir.connect(cosmicLp);
      cosmicLp.connect(this.wetSafetyBus);

      // 2. Stereo Ping-Pong Temple Shaft Echo (stone wall reflections)
      this.setupStereoTempleEcho(this.ctx);

      // 3. High-Frequency Crystal Shimmer Delay (for Crystal Chimes, high-altitude airiness, & upper harmonics)
      this.setupCrystalShimmerEcho(this.ctx);

      // 3b. Altitude-Driven Crystalline Echo Tail Network (3-tap prime-ratio stereo shimmer delay)
      this.setupCrystallineEchoTails(this.ctx);

      // 4. Continuous Magnetic Field Charge Drone
      this.setupMagneticHum();
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }

    if (!this.ambientStarted) {
      this.ambientStarted = true;
      try {
        const audio = new Audio('assets/audio/temple_ambient.mp3');
        audio.loop = true;
        audio.volume = this.muted ? 0 : 0.26;
        audio.muted = this.muted;
        this.ambientEl = audio;
        void audio.play().catch(() => {
          this.ambientStarted = false;
        });
      } catch {
        // Ignore if audio unavailable
      }
    }

    this.unlocked = true;
  }

  /**
   * Builds a stereo impulse response simulating a tall cylindrical stone temple shaft:
   * discrete early stone-wall reflections followed by a lush, frequency-damped late tail.
   */
  private createTempleShaftImpulse(ctx: AudioContext, duration: number, decay: number): AudioBuffer {
    const sampleRate = ctx.sampleRate;
    const length = Math.floor(sampleRate * duration);
    const buffer = ctx.createBuffer(2, length, sampleRate);

    // Early stone wall bounces (seconds, amplitude, channel bias)
    const earlyTaps: Array<[number, number, number]> = [
      [0.026, 0.42, -0.35],
      [0.048, 0.36, 0.4],
      [0.079, 0.31, -0.25],
      [0.114, 0.26, 0.32],
      [0.158, 0.22, -0.18],
      [0.212, 0.17, 0.22],
    ];

    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      let lp1 = 0;
      let lp2 = 0;
      const chSign = ch === 0 ? -1 : 1;

      for (let i = 0; i < length; i++) {
        const t = i / length;
        // Two-stage exponential decay: warm early bloom + long lingering stone tail
        const env = 0.65 * Math.pow(1 - t, decay) + 0.35 * Math.pow(1 - t, decay * 0.58);
        const white = (Math.random() * 2 - 1) * env;
        // Progressive high-frequency absorption over time (air + stone damping)
        const alpha = 0.26 * (1 - t * 0.72) + 0.05;
        lp1 = lp1 * (1 - alpha) + white * alpha;
        lp2 = lp2 * 0.68 + lp1 * 0.32;
        data[i] = lp2 * 0.62;
      }

      // Inject crisp early stone reflections
      for (const [tapSec, amp, pan] of earlyTaps) {
        const idx = Math.floor(tapSec * sampleRate);
        const sideGain = 1 + pan * chSign * 0.5;
        for (let k = 0; k < 24 && idx + k < length; k++) {
          const w = Math.exp(-k / 6) * (k === 0 ? 1 : (Math.random() * 2 - 1) * 0.5);
          data[idx + k] += w * amp * sideGain * 0.45;
        }
      }
    }
    return buffer;
  }

  /**
   * Builds a spacious, airy upper-vault impulse response simulating sound rising
   * into the cavernous heights of the temple shaft: wide stereo-decorrelated vault
   * early/late reflections and a long, luminous cathedral tail that blooms as bells ascend higher.
   */
  private createCavernousVaultImpulse(ctx: AudioContext, duration: number, decay: number): AudioBuffer {
    const sampleRate = ctx.sampleRate;
    const length = Math.floor(sampleRate * duration);
    const buffer = ctx.createBuffer(2, length, sampleRate);

    // Wide stereo vaulted reflections with opposing channel offsets & descending stone-wall bounces
    const vaultTaps: Array<[number, number, number]> = [
      [0.056, 0.36, -0.68],
      [0.094, 0.33, 0.66],
      [0.148, 0.29, -0.58],
      [0.214, 0.25, 0.56],
      [0.295, 0.21, -0.48],
      [0.392, 0.18, 0.46],
      [0.51, 0.15, -0.38],
      [0.645, 0.12, 0.35],
    ];

    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      let lp1 = 0;
      let lp2 = 0;
      const chSign = ch === 0 ? -1 : 1;

      for (let i = 0; i < length; i++) {
        const t = i / length;
        // Soft cathedral bloom-in over the first 55ms followed by a lush, lingering cavernous tail
        const bloomIn = Math.min(1, i / (sampleRate * 0.055));
        const env =
          bloomIn * (0.42 * Math.pow(1 - t, decay) + 0.58 * Math.pow(1 - t, decay * 0.44));
        // Subtle slow air modulation in the tail for organic stereo spaciousness
        const mod = 0.92 + 0.08 * Math.sin(t * 26.0 + ch * 1.9);
        const white = (Math.random() * 2 - 1) * env * mod;
        // Progressive warm air absorption over time while preserving airy upper-mid sheen
        const alpha = 0.34 * (1 - t * 0.68) + 0.055;
        lp1 = lp1 * (1 - alpha) + white * alpha;
        lp2 = lp2 * 0.6 + lp1 * 0.4;
        data[i] = lp2 * 0.56;
      }

      for (const [tapSec, amp, pan] of vaultTaps) {
        const idx = Math.floor(tapSec * sampleRate);
        const sideGain = 1 + pan * chSign * 0.72;
        for (let k = 0; k < 56 && idx + k < length; k++) {
          const w = Math.exp(-k / 16) * (Math.random() * 2 - 1) * 0.68;
          data[idx + k] += w * amp * sideGain * 0.4;
        }
      }
    }
    return buffer;
  }

  /**
   * Wide stereo upper-vault early reflection diffuser: creates crisp, warm stone-vault
   * reflections that open up stereo width as bells ascend higher into the temple shaft.
   */
  private setupVaultEarlyReflections(ctx: AudioContext): void {
    if (!this.masterGain || !this.cavernReverbSend) return;

    this.vaultEarlySend = ctx.createGain();
    this.vaultEarlySend.gain.value = 0.48;

    const dL = ctx.createDelay(0.25);
    const dR = ctx.createDelay(0.25);
    dL.delayTime.value = 0.034;
    dR.delayTime.value = 0.051;

    const lpL = ctx.createBiquadFilter();
    lpL.type = 'lowpass';
    lpL.frequency.value = 3800;

    const lpR = ctx.createBiquadFilter();
    lpR.type = 'lowpass';
    lpR.frequency.value = 3400;

    const panL = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    const panR = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (panL) panL.pan.value = -0.84;
    if (panR) panR.pan.value = 0.84;

    const outGain = ctx.createGain();
    outGain.gain.value = 0.44;

    this.vaultEarlySend.connect(dL);
    this.vaultEarlySend.connect(dR);
    dL.connect(lpL);
    dR.connect(lpR);

    if (panL && panR) {
      lpL.connect(panL);
      lpR.connect(panR);
      panL.connect(outGain);
      panR.connect(outGain);
    } else {
      lpL.connect(outGain);
      lpR.connect(outGain);
    }

    outGain.connect(this.masterGain);
    // Gently feed early vault reflections into the late cavernous convolver for seamless cohesion
    const toCavern = ctx.createGain();
    toCavern.gain.value = 0.32;
    outGain.connect(toCavern);
    toCavern.connect(this.cavernReverbSend);
  }

  private setupStereoTempleEcho(ctx: AudioContext): void {
    if (!this.masterGain || !this.reverbSend) return;

    this.echoSend = ctx.createGain();
    this.echoSend.gain.value = 0.42;

    const delayL = ctx.createDelay(1.0);
    const delayR = ctx.createDelay(1.0);
    delayL.delayTime.value = 0.235;
    delayR.delayTime.value = 0.355;

    const filterL = ctx.createBiquadFilter();
    filterL.type = 'lowpass';
    filterL.frequency.value = 2400;

    const filterR = ctx.createBiquadFilter();
    filterR.type = 'lowpass';
    filterR.frequency.value = 2100;

    const fbL = ctx.createGain();
    const fbR = ctx.createGain();
    fbL.gain.value = 0.36;
    fbR.gain.value = 0.34;

    const panL = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    const panR = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (panL) panL.pan.value = -0.62;
    if (panR) panR.pan.value = 0.62;

    const wetOut = ctx.createGain();
    wetOut.gain.value = 0.55;

    // Cross-coupled stereo ping-pong echo
    this.echoSend.connect(delayL);
    this.echoSend.connect(delayR);

    delayL.connect(filterL);
    filterL.connect(fbL);
    fbL.connect(delayR);

    delayR.connect(filterR);
    filterR.connect(fbR);
    fbR.connect(delayL);

    if (panL && panR) {
      filterL.connect(panL);
      filterR.connect(panR);
      panL.connect(wetOut);
      panR.connect(wetOut);
    } else {
      filterL.connect(wetOut);
      filterR.connect(wetOut);
    }

    wetOut.connect(this.masterGain);
    // Feed a touch of the echo back into the convolver so echoes melt into the stone shaft
    const echoToReverb = ctx.createGain();
    echoToReverb.gain.value = 0.38;
    wetOut.connect(echoToReverb);
    echoToReverb.connect(this.reverbSend);
  }

  private setupCrystalShimmerEcho(ctx: AudioContext): void {
    if (!this.masterGain || !this.reverbSend) return;

    this.shimmerSend = ctx.createGain();
    this.shimmerSend.gain.value = 0.52;

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 1100;

    const d1 = ctx.createDelay(1.0);
    const d2 = ctx.createDelay(1.0);
    d1.delayTime.value = 0.165;
    d2.delayTime.value = 0.275;

    const fb1 = ctx.createGain();
    const fb2 = ctx.createGain();
    fb1.gain.value = 0.44;
    fb2.gain.value = 0.4;

    const pan1 = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    const pan2 = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (pan1) pan1.pan.value = -0.78;
    if (pan2) pan2.pan.value = 0.78;

    const shimmerOut = ctx.createGain();
    shimmerOut.gain.value = 0.48;

    this.shimmerSend.connect(hp);
    hp.connect(d1);
    hp.connect(d2);

    d1.connect(fb1);
    fb1.connect(d2);
    d2.connect(fb2);
    fb2.connect(d1);

    if (pan1 && pan2) {
      d1.connect(pan1);
      d2.connect(pan2);
      pan1.connect(shimmerOut);
      pan2.connect(shimmerOut);
    } else {
      d1.connect(shimmerOut);
      d2.connect(shimmerOut);
    }

    shimmerOut.connect(this.masterGain);
    shimmerOut.connect(this.reverbSend);
  }

  /**
   * Builds a lush 10.5s stereo cosmic cavern impulse response with soft bloom-in,
   * wide stereo-decorrelated vault reflections, and shimmering harmonic upper-air diffusion
   * that opens up as bells ascend into the upper temple shaft.
   */
  private createCosmicCavernImpulse(ctx: AudioContext, duration: number, decay: number): AudioBuffer {
    const sampleRate = ctx.sampleRate;
    const length = Math.floor(sampleRate * duration);
    const buffer = ctx.createBuffer(2, length, sampleRate);

    // Wide opposing stereo cavern reflections
    const cosmicTaps: Array<[number, number, number]> = [
      [0.088, 0.34, -0.82],
      [0.146, 0.31, 0.8],
      [0.232, 0.27, -0.74],
      [0.345, 0.23, 0.72],
      [0.485, 0.19, -0.64],
      [0.655, 0.16, 0.62],
      [0.86, 0.13, -0.54],
      [1.12, 0.1, 0.5],
    ];

    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      let lp1 = 0;
      let lp2 = 0;
      const chSign = ch === 0 ? -1 : 1;

      for (let i = 0; i < length; i++) {
        const t = i / length;
        // Smooth 95ms ethereal bloom-in + dual-slope cosmic tail
        const bloomIn = Math.min(1, i / (sampleRate * 0.095));
        const env =
          bloomIn * (0.34 * Math.pow(1 - t, decay) + 0.66 * Math.pow(1 - t, decay * 0.42));
        // Slow stereo-decorrelated shimmer undulation
        const mod = 0.88 + 0.12 * Math.sin(t * 34.0 + ch * 2.35) * Math.cos(t * 15.0 - ch * 1.1);
        const white = (Math.random() * 2 - 1) * env * mod;
        // Preserve crystalline upper-air clarity longer than lower stone reverb
        const alpha = 0.44 * (1 - t * 0.6) + 0.075;
        lp1 = lp1 * (1 - alpha) + white * alpha;
        lp2 = lp2 * 0.52 + lp1 * 0.48;
        data[i] = lp2 * 0.48;
      }

      for (const [tapSec, amp, pan] of cosmicTaps) {
        const idx = Math.floor(tapSec * sampleRate);
        const sideGain = 1 + pan * chSign * 0.78;
        for (let k = 0; k < 72 && idx + k < length; k++) {
          const w = Math.exp(-k / 20) * (Math.random() * 2 - 1) * 0.62;
          data[idx + k] += w * amp * sideGain * 0.34;
        }
      }
    }
    return buffer;
  }

  /**
   * 3-tap prime-ratio stereo Crystalline Echo Tail network with gentle LFO delay modulation
   * and altitude-driven feedback scaling. Routed through the dedicated wetSafetyBus so
   * dense multi-bell chords stay shimmering, spacious, and non-clipping.
   */
  private setupCrystallineEchoTails(ctx: AudioContext): void {
    if (!this.wetSafetyBus || !this.cosmicCavernSend) return;

    this.crystallineTailSend = ctx.createGain();
    this.crystallineTailSend.gain.value = 0.44;

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 1350;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 8400;

    // Prime-ratio delay taps (L, R, Center-Wide) for non-metallic crystalline diffusion
    const dL = ctx.createDelay(1.2);
    const dR = ctx.createDelay(1.2);
    const dC = ctx.createDelay(1.2);
    dL.delayTime.value = 0.213;
    dR.delayTime.value = 0.347;
    dC.delayTime.value = 0.529;

    // Subtle slow chorus LFO on delay times for shimmering suspended crystal dust texture
    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 0.42;
    const lfoDepthL = ctx.createGain();
    const lfoDepthR = ctx.createGain();
    lfoDepthL.gain.value = 0.0022;
    lfoDepthR.gain.value = -0.0026;
    lfo.connect(lfoDepthL);
    lfo.connect(lfoDepthR);
    lfoDepthL.connect(dL.delayTime);
    lfoDepthR.connect(dR.delayTime);
    lfo.start();

    // Cross-coupled feedback gains (dynamically scaled by altitude up to safe 0.54 ceiling)
    this.crystallineFbL = ctx.createGain();
    this.crystallineFbR = ctx.createGain();
    this.crystallineFbC = ctx.createGain();
    this.crystallineFbL.gain.value = 0.3;
    this.crystallineFbR.gain.value = 0.28;
    this.crystallineFbC.gain.value = 0.26;

    // Gentle damping filter inside feedback loop so echo tails soften organically
    const fbLp = ctx.createBiquadFilter();
    fbLp.type = 'lowpass';
    fbLp.frequency.value = 6200;

    const panL = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    const panR = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (panL) panL.pan.value = -0.88;
    if (panR) panR.pan.value = 0.88;

    const tailOut = ctx.createGain();
    tailOut.gain.value = 0.42;

    this.crystallineTailSend.connect(hp);
    hp.connect(lp);
    lp.connect(dL);
    lp.connect(dR);
    lp.connect(dC);

    // Circular cross-feedback: L -> R -> C -> L
    dL.connect(this.crystallineFbL);
    this.crystallineFbL.connect(dR);

    dR.connect(this.crystallineFbR);
    this.crystallineFbR.connect(dC);

    dC.connect(fbLp);
    fbLp.connect(this.crystallineFbC);
    this.crystallineFbC.connect(dL);

    if (panL && panR) {
      dL.connect(panL);
      dR.connect(panR);
      panL.connect(tailOut);
      panR.connect(tailOut);
      dC.connect(tailOut);
    } else {
      dL.connect(tailOut);
      dR.connect(tailOut);
      dC.connect(tailOut);
    }

    tailOut.connect(this.wetSafetyBus);
    // Feed a whisper of crystalline echoes into the cosmic cavern convolver for vast depth
    const toCosmic = ctx.createGain();
    toCosmic.gain.value = 0.34;
    tailOut.connect(toCosmic);
    toCosmic.connect(this.cosmicCavernSend);
  }

  /**
   * Continuously scales the Cosmic Cavern reverb depth and Crystalline Echo Tail feedback
   * based on the active sacred bells' altitude in the vertical temple shaft.
   */
  public updateAltitudeAcoustics(avgHeightNorm: number, maxHeightNorm: number): number {
    const avgH = Math.max(0, Math.min(1, avgHeightNorm));
    const maxH = Math.max(0, Math.min(1, maxHeightNorm));
    const targetScale = Math.max(0, Math.min(1, avgH * 0.45 + maxH * 0.55));
    this.currentAltitudeScale += (targetScale - this.currentAltitudeScale) * 0.08;

    if (!this.unlocked || !this.ctx || this.muted) {
      return Math.round(this.currentAltitudeScale * 100) / 100;
    }

    const now = this.ctx.currentTime;
    const alt = this.currentAltitudeScale;
    const altCurve = Math.pow(alt, 1.15);

    if (this.cosmicCavernSend) {
      this.cosmicCavernSend.gain.setTargetAtTime(0.18 + altCurve * 0.66, now, 0.18);
    }
    if (this.crystallineTailSend) {
      this.crystallineTailSend.gain.setTargetAtTime(0.28 + altCurve * 0.46, now, 0.16);
    }
    if (this.crystallineFbL && this.crystallineFbR && this.crystallineFbC) {
      // Safe bounded feedback (<= 0.54) for sparkling infinite-feel tails without runaway buildup
      this.crystallineFbL.gain.setTargetAtTime(0.26 + altCurve * 0.28, now, 0.2);
      this.crystallineFbR.gain.setTargetAtTime(0.24 + altCurve * 0.27, now, 0.2);
      this.crystallineFbC.gain.setTargetAtTime(0.22 + altCurve * 0.24, now, 0.2);
    }
    return Math.round(this.currentAltitudeScale * 100) / 100;
  }

  private setupMagneticHum(): void {
    if (!this.ctx || !this.masterGain) return;
    const ctx = this.ctx;

    this.humGain = ctx.createGain();
    this.humGain.gain.value = 0.0001;

    this.humFilter = ctx.createBiquadFilter();
    this.humFilter.type = 'lowpass';
    this.humFilter.frequency.value = 180;
    this.humFilter.Q.value = 4.0;

    this.humOsc1 = ctx.createOscillator();
    this.humOsc1.type = 'sine';
    this.humOsc1.frequency.value = 73.42; // D2 warm fundamental

    this.humOsc2 = ctx.createOscillator();
    this.humOsc2.type = 'triangle';
    this.humOsc2.frequency.value = 110.0; // A2 harmonic fifth

    // High harmonic shimmer layer that blooms near full charge
    this.humOsc3 = ctx.createOscillator();
    this.humOsc3.type = 'sine';
    this.humOsc3.frequency.value = 293.66; // D4 resonance
    this.humShimmerGain = ctx.createGain();
    this.humShimmerGain.gain.value = 0.0001;

    const osc2Gain = ctx.createGain();
    osc2Gain.gain.value = 0.36;

    this.humOsc1.connect(this.humFilter);
    this.humOsc2.connect(osc2Gain);
    osc2Gain.connect(this.humFilter);
    this.humFilter.connect(this.humGain);

    this.humOsc3.connect(this.humShimmerGain);
    this.humShimmerGain.connect(this.humGain);

    this.humGain.connect(this.masterGain);
    if (this.reverbSend) {
      this.humGain.connect(this.reverbSend);
    }

    this.humOsc1.start();
    this.humOsc2.start();
    this.humOsc3.start();
  }

  public updateChargeHum(isHolding: boolean, charge: number, multiplier = 1, level = 1): void {
    if (
      !this.unlocked ||
      !this.ctx ||
      !this.humGain ||
      !this.humFilter ||
      !this.humOsc1 ||
      !this.humOsc2 ||
      !this.humOsc3 ||
      !this.humShimmerGain
    ) {
      return;
    }
    const now = this.ctx.currentTime;
    const chord = getActivePentatonicChord(multiplier, level);
    const root = chord.rootHz;
    if (isHolding && !this.muted) {
      const targetGain = 0.048 + charge * 0.13;
      this.humGain.gain.setTargetAtTime(targetGain, now, 0.045);
      this.humFilter.frequency.setTargetAtTime(165 + charge * 740 + (multiplier - 1) * 45, now, 0.05);
      this.humOsc1.frequency.setTargetAtTime(root + charge * (root * 0.25), now, 0.08);
      this.humOsc2.frequency.setTargetAtTime(root * 1.498 + charge * (root * 0.5), now, 0.08);
      this.humOsc3.frequency.setTargetAtTime(root * 4.0 + charge * (root * 2.0), now, 0.08);
      const shimmerAmt = Math.max(0.0001, (charge - 0.3) * (0.26 + (multiplier - 1) * 0.05));
      this.humShimmerGain.gain.setTargetAtTime(shimmerAmt, now, 0.06);
    } else {
      this.humGain.gain.setTargetAtTime(0.0001, now, 0.07);
      this.humShimmerGain.gain.setTargetAtTime(0.0001, now, 0.06);
    }
  }

  /**
   * Plays a rich resonant bell chime tailored to the bell archetype (gold, heavy bronze,
   * crystal chime, or inverted indigo) with dynamic pentatonic chord tuning, height-based
   * cavernous shaft reverb (higher altitude = richer cavernous reverb, wider stereo image,
   * warm air-absorbed echoes, and ethereal octave shimmer tail), and crisp 3D stereo panning.
   */
  public playBellChime(
    freq: number,
    size: BellSize,
    kind: BellKind,
    intensity = 0.85,
    pan = 0,
    multiplier = 1,
    level = 1,
    laneIndex = -1,
    heightNorm = 0.35,
    depthNorm = 0,
  ): {
    heightNorm: number;
    reverbSend: number;
    cavernSend: number;
    pan: number;
    stereoWidth: number;
    shimmerSend: number;
    cosmicCavernSend: number;
    crystallineTailSend: number;
    altitudeAcousticScale: number;
  } {
    const hNorm = Math.max(0, Math.min(1, heightNorm));
    // Crisp 3D stereo stage: horizontal pan modulated by depth, with stereo width opening smoothly at altitude
    const depthWidth = 1.0 - Math.max(-0.5, Math.min(0.5, -depthNorm)) * 0.24;
    const stereoWidth = Math.min(1.38, 0.78 + hNorm * 0.56);
    const effectivePan = Math.max(-0.9, Math.min(0.9, pan * depthWidth * (0.94 + hNorm * 0.16)));

    const multTier = Math.max(1, Math.min(5, Math.floor(multiplier)));
    const multRevBoost = 1 + (multTier - 1) * 0.055;
    const baseRev = kind === 'bronze' ? 1.24 : kind === 'crystal' ? 1.06 : 0.94;
    // Smooth altitude curve: lower shaft = intimate stone resonance, upper shaft = vast cosmic cavern
    const computedRevSend = baseRev * multRevBoost * (0.84 + hNorm * 0.82);
    const computedCavernSend =
      (kind === 'cursed' ? 0.12 : 0.08 + Math.pow(hNorm, 1.15) * 1.28) * (1 + (multTier - 1) * 0.05);
    const computedShimmerSend =
      kind === 'crystal'
        ? 0.82 + hNorm * 0.56
        : kind === 'cursed'
          ? 0
          : Math.min(0.82, (multTier >= 3 ? 0.18 + (multTier - 3) * 0.12 : 0) + Math.pow(hNorm, 1.35) * 0.62);
    const computedCosmicCavernSend =
      kind === 'cursed' ? 0.04 : Math.min(1.35, Math.pow(hNorm, 1.3) * 1.24 * (1 + (multTier - 1) * 0.05));
    const computedCrystallineTailSend =
      kind === 'cursed'
        ? 0
        : Math.min(1.15, (kind === 'crystal' ? 0.34 : 0.06) + Math.pow(hNorm, 1.2) * 0.82);

    const telemetry = {
      heightNorm: Math.round(hNorm * 100) / 100,
      reverbSend: Math.round(computedRevSend * 100) / 100,
      cavernSend: Math.round(computedCavernSend * 100) / 100,
      pan: Math.round(effectivePan * 100) / 100,
      stereoWidth: Math.round(stereoWidth * 100) / 100,
      shimmerSend: Math.round(computedShimmerSend * 100) / 100,
      cosmicCavernSend: Math.round(computedCosmicCavernSend * 100) / 100,
      crystallineTailSend: Math.round(computedCrystallineTailSend * 100) / 100,
      altitudeAcousticScale: Math.round(this.currentAltitudeScale * 100) / 100,
    };

    if (!this.unlocked || !this.ctx || !this.masterGain || this.muted) return telemetry;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    // Polyphony-aware headroom scaling: gently tames overlapping voices during rapid 5x streak cascades
    const windowSec = 1.15;
    this.recentChimeTimes = this.recentChimeTimes.filter((t) => now - t < windowSec);
    const recentCount = this.recentChimeTimes.length;
    this.recentChimeTimes.push(now);
    const polyHeadroom = 1 / Math.sqrt(1 + recentCount * 0.24);

    const chord = getActivePentatonicChord(multTier, level);

    // Dynamically tune sacred bells to the active pentatonic chord voicing
    let tunedFreq = freq;
    if (kind !== 'cursed') {
      if (laneIndex >= 0 && laneIndex < chord.laneFreqs.length) {
        tunedFreq = chord.laneFreqs[laneIndex];
      } else {
        // Quantize to closest frequency in the active pentatonic chord
        let bestDist = Infinity;
        for (const f of chord.laneFreqs) {
          const d = Math.abs(Math.log2(freq / f));
          if (d < bestDist) {
            bestDist = d;
            tunedFreq = f;
          }
        }
      }
    }

    const panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (panner) {
      panner.pan.value = effectivePan;
    }

    const bellBus = ctx.createGain();
    const volScale = kind === 'bronze' ? 1.14 : kind === 'crystal' ? 0.92 : 1.0;
    const vol = Math.min(0.34, (0.14 + intensity * 0.165) * volScale) * polyHeadroom;
    bellBus.gain.setValueAtTime(vol, now);

    // Subtle elevation air-presence filter: high-altitude bells sound slightly farther and warmer in the dry mix
    const airFilter = ctx.createBiquadFilter();
    airFilter.type = 'lowpass';
    airFilter.frequency.setValueAtTime(15000 - hNorm * 5200, now);
    bellBus.connect(airFilter);

    const outNode: AudioNode = panner ?? airFilter;
    if (panner) {
      airFilter.connect(panner);
    }

    // Dry presence pulls back smoothly with altitude so wet cavernous acoustics blossom up high
    const dryGain = ctx.createGain();
    dryGain.gain.value = 1.0 - hNorm * 0.36;
    outNode.connect(dryGain);
    dryGain.connect(this.masterGain);

    // Altitude-expanded stereo width: subtle warm opposing-channel stone reflection that widens as bells ascend
    if (hNorm > 0.12 && ctx.createStereoPanner) {
      const oppDelay = ctx.createDelay(0.12);
      oppDelay.delayTime.value = 0.018 + hNorm * 0.03;
      const oppLp = ctx.createBiquadFilter();
      oppLp.type = 'lowpass';
      oppLp.frequency.value = 5200 - hNorm * 2300;
      const oppPan = ctx.createStereoPanner();
      oppPan.pan.value = Math.max(-0.9, Math.min(0.9, -effectivePan * (0.58 + hNorm * 0.38)));
      const oppGain = ctx.createGain();
      oppGain.gain.value = hNorm * 0.24;
      airFilter.connect(oppDelay);
      oppDelay.connect(oppLp);
      oppLp.connect(oppPan);
      oppPan.connect(oppGain);
      oppGain.connect(this.masterGain);
    }

    // Primary stone shaft reverb send (increases smoothly with height)
    if (this.reverbSend) {
      const revAmount = ctx.createGain();
      revAmount.gain.value = computedRevSend * (0.88 + polyHeadroom * 0.12);
      outNode.connect(revAmount);
      revAmount.connect(this.reverbSend);
    }

    // Upper-vault early reflections (blooms stereo spaciousness as bell climbs into upper shaft)
    if (this.vaultEarlySend && kind !== 'cursed' && hNorm > 0.14) {
      const earlyAmt = ctx.createGain();
      earlyAmt.gain.value = Math.pow(hNorm, 1.1) * 0.72 * polyHeadroom;
      outNode.connect(earlyAmt);
      earlyAmt.connect(this.vaultEarlySend);
    }

    // Upper-vault cavernous reverb send with altitude-scaled pre-delay & warm low-pass air absorption
    if (this.cavernReverbSend) {
      const altPreDelay = ctx.createDelay(0.15);
      altPreDelay.delayTime.value = 0.012 + hNorm * 0.046;
      const altAirLp = ctx.createBiquadFilter();
      altAirLp.type = 'lowpass';
      altAirLp.frequency.value = 7800 - hNorm * 4200; // Warm air absorption on high-altitude distant reflections
      const cavernAmount = ctx.createGain();
      cavernAmount.gain.value = computedCavernSend * (0.85 + polyHeadroom * 0.15);
      outNode.connect(altPreDelay);
      altPreDelay.connect(altAirLp);
      altAirLp.connect(cavernAmount);
      cavernAmount.connect(this.cavernReverbSend);
    }

    // Stereo ping-pong temple shaft echo with warm low-pass air absorption on distant bounces
    if (this.echoSend) {
      const echoAirLp = ctx.createBiquadFilter();
      echoAirLp.type = 'lowpass';
      echoAirLp.frequency.value = 6400 - hNorm * 3100;
      const echoAmount = ctx.createGain();
      const multEchoBoost = 1 + (multTier - 1) * 0.06;
      const heightEchoBoost = 0.82 + hNorm * 0.72;
      echoAmount.gain.value =
        (kind === 'bronze' ? 0.92 : kind === 'crystal' ? 0.72 : 0.8) *
        multEchoBoost *
        heightEchoBoost *
        (0.85 + polyHeadroom * 0.15);
      outNode.connect(echoAirLp);
      echoAirLp.connect(echoAmount);
      echoAmount.connect(this.echoSend);
    }

    // Airy high-shaft shimmer send (blooms for crystal bells, 3x+ streaks, and high-altitude chimes)
    if (this.shimmerSend && computedShimmerSend > 0.02) {
      const shimmerAmt = ctx.createGain();
      shimmerAmt.gain.value = computedShimmerSend * (0.85 + polyHeadroom * 0.15);
      outNode.connect(shimmerAmt);
      shimmerAmt.connect(this.shimmerSend);
    }

    // Expansive Cosmic Cavern send (scales with altitude for vast cathedral/cosmic reverberation)
    if (this.cosmicCavernSend && computedCosmicCavernSend > 0.04) {
      const cosmicAmt = ctx.createGain();
      cosmicAmt.gain.value = computedCosmicCavernSend * (0.78 + polyHeadroom * 0.22);
      outNode.connect(cosmicAmt);
      cosmicAmt.connect(this.cosmicCavernSend);
    }

    // Crystalline Echo Tail send (3-tap stereo shimmer delay network scaled by altitude)
    if (this.crystallineTailSend && computedCrystallineTailSend > 0.04) {
      const crysAmt = ctx.createGain();
      crysAmt.gain.value = computedCrystallineTailSend * (0.78 + polyHeadroom * 0.22);
      outNode.connect(crysAmt);
      crysAmt.connect(this.crystallineTailSend);
    }

    // High-altitude airy octave/fifth shimmer tail + staggered crystalline overtone echo taps
    if (kind !== 'cursed' && hNorm > 0.24 && (this.shimmerSend || this.cavernReverbSend || this.crystallineTailSend)) {
      const airStrength = Math.pow((hNorm - 0.24) / 0.76, 1.15);
      const tailBus = ctx.createGain();
      tailBus.gain.setValueAtTime(0.0001, now);
      const tailPeak = Math.min(0.105, (0.04 + airStrength * 0.065) * intensity) * polyHeadroom;
      tailBus.gain.linearRampToValueAtTime(tailPeak, now + 0.065 + hNorm * 0.045);
      const tailDur = 1.7 + hNorm * 1.55;
      tailBus.gain.exponentialRampToValueAtTime(0.0001, now + tailDur);

      const tailPan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      if (tailPan) {
        tailPan.pan.value = Math.max(-0.88, Math.min(0.88, -effectivePan * (0.65 + hNorm * 0.22)));
      }

      const octOsc = ctx.createOscillator();
      octOsc.type = 'sine';
      octOsc.frequency.setValueAtTime(Math.min(10800, tunedFreq * 2.002), now);
      octOsc.connect(tailBus);
      octOsc.start(now + 0.02);
      octOsc.stop(now + tailDur + 0.08);

      if (hNorm > 0.45) {
        const fifthOsc = ctx.createOscillator();
        const fifthG = ctx.createGain();
        fifthOsc.type = 'sine';
        fifthOsc.frequency.setValueAtTime(Math.min(11200, tunedFreq * 2.997), now);
        fifthG.gain.value = 0.42 * ((hNorm - 0.45) / 0.55);
        fifthOsc.connect(fifthG);
        fifthG.connect(tailBus);
        fifthOsc.start(now + 0.045);
        fifthOsc.stop(now + tailDur + 0.08);
      }

      const tailOut: AudioNode = tailPan ?? tailBus;
      if (tailPan) tailBus.connect(tailPan);
      if (this.shimmerSend) tailOut.connect(this.shimmerSend);
      if (this.cavernReverbSend) tailOut.connect(this.cavernReverbSend);
      if (this.cosmicCavernSend) tailOut.connect(this.cosmicCavernSend);

      // Staggered crystalline echo overtone taps in the upper shaft (pure wet, headroom-safe)
      if (hNorm > 0.34 && this.crystallineTailSend) {
        const tapSpecs: Array<[number, number, number, number]> = [
          [0.18, 2.003, 0.038, -effectivePan * 0.75],
          [0.39, 2.998, 0.028, effectivePan * 0.82],
        ];
        if (hNorm > 0.64) {
          tapSpecs.push([0.64, 4.004, 0.022, -effectivePan * 0.6]);
        }
        for (const [delaySec, ratio, baseAmp, tapPanVal] of tapSpecs) {
          const t0 = now + delaySec;
          const tapDur = 1.15 + hNorm * 0.95;
          const tapOsc = ctx.createOscillator();
          const tapG = ctx.createGain();
          tapOsc.type = 'sine';
          tapOsc.frequency.setValueAtTime(Math.min(11600, tunedFreq * ratio), t0);
          tapG.gain.setValueAtTime(0.0001, t0);
          tapG.gain.linearRampToValueAtTime(baseAmp * airStrength * intensity * polyHeadroom, t0 + 0.028);
          tapG.gain.exponentialRampToValueAtTime(0.0001, t0 + tapDur);

          const tapPan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
          tapOsc.connect(tapG);
          if (tapPan) {
            tapPan.pan.value = Math.max(-0.88, Math.min(0.88, tapPanVal));
            tapG.connect(tapPan);
            tapPan.connect(this.crystallineTailSend);
          } else {
            tapG.connect(this.crystallineTailSend);
          }
          tapOsc.start(t0);
          tapOsc.stop(t0 + tapDur + 0.06);
        }
      }
    }

    // Archetype-specific harmonic partials [freqRatio, amp, decayMultiplier, waveType]
    // Higher-altitude bells linger with a slightly longer, airier tail
    const decayBase =
      (kind === 'bronze'
        ? 4.6
        : kind === 'crystal'
          ? 2.8
          : size === 'large'
            ? 3.4
            : size === 'medium'
              ? 2.55
              : 1.95) *
      (1 + (multTier - 1) * 0.05) *
      (1 + hNorm * 0.28);

    let partials: Array<[number, number, number, OscillatorType]>;
    if (kind === 'bronze') {
      // Heavy cast-bronze temple bell: deep sub-hum + rich minor-third tierce + lingering bass resonance
      partials = [
        [0.5, 0.55, 1.18, 'sine'],
        [1.0, 1.0, 1.0, 'sine'],
        [1.189, 0.34, 0.74, 'triangle'],
        [1.5, 0.28, 0.62, 'sine'],
        [2.0, 0.42, 0.58, 'triangle'],
        [2.756, 0.22, 0.36, 'sine'],
      ];
    } else if (kind === 'crystal') {
      // Iridescent crystal chime: pure sparkling high harmonics with stereo beating shimmer
      partials = [
        [1.0, 0.95, 1.0, 'sine'],
        [1.003, 0.48, 0.92, 'sine'],
        [2.0, 0.52, 0.78, 'sine'],
        [3.01, 0.3, 0.54, 'sine'],
        [4.04, 0.18, 0.38, 'triangle'],
        [6.02, 0.09, 0.22, 'sine'],
      ];
    } else if (kind === 'inverted') {
      // Ethereal sapphire-indigo inverted bell
      partials = [
        [1.0, 0.95, 1.08, 'sine'],
        [1.5, 0.36, 0.74, 'triangle'],
        [2.4, 0.28, 0.52, 'sine'],
        [3.82, 0.18, 0.32, 'triangle'],
      ];
    } else {
      // Warm gold temple bell
      partials = [
        [1.0, 1.0, 1.0, 'sine'],
        [2.0, 0.48, 0.7, 'triangle'],
        [2.756, 0.3, 0.46, 'sine'],
        [4.07, 0.15, 0.26, 'triangle'],
      ];
    }

    // Dynamic streak multiplier harmonic enrichment:
    // 2x adds warm harmonic fifth, 3x adds radiant octave shimmer, 4x adds pentatonic 9th, 5x adds celestial bloom
    if (kind !== 'cursed') {
      if (multTier >= 2) {
        partials.push([1.498, 0.16 + (multTier - 2) * 0.035, 0.84, 'sine']);
      }
      if (multTier >= 3) {
        partials.push([2.004, 0.15 + (multTier - 3) * 0.04, 0.76, 'sine']);
      }
      if (multTier >= 4) {
        partials.push([2.245, 0.12 + (multTier - 4) * 0.04, 0.68, 'sine']); // consonant major 9th overtone
      }
      if (multTier >= 5) {
        partials.push([2.997, 0.11, 0.62, 'sine']); // crystalline octave + fifth shimmer
      }
    }

    for (const [ratio, amp, durMult, wave] of partials) {
      const dur = decayBase * durMult;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = wave;
      osc.frequency.setValueAtTime(Math.min(11500, tunedFreq * ratio), now);
      osc.detune.setValueAtTime((Math.random() - 0.5) * (kind === 'crystal' ? 5.5 : 3.5), now);

      const attack = kind === 'bronze' ? 0.014 : kind === 'crystal' ? 0.004 : 0.008;
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(amp, now + attack);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

      osc.connect(g);
      g.connect(bellBus);
      osc.start(now);
      osc.stop(now + dur + 0.06);
    }

    // At 5x transcendence, trigger a soft staggered sympathetic chord bloom (fifth + octave)
    if (kind !== 'cursed' && multTier >= 5) {
      const sympRatios = [1.498, 2.0];
      sympRatios.forEach((ratio, idx) => {
        const t0 = now + 0.028 + idx * 0.024;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(Math.min(9800, tunedFreq * ratio), t0);
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(0.095, t0 + 0.018);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.45);
        osc.connect(g);
        g.connect(bellBus);
        osc.start(t0);
        osc.stop(t0 + 1.52);
      });
    }

    // Clapper / striker transient tailored to material
    const strikeOsc = ctx.createOscillator();
    const strikeGain = ctx.createGain();
    strikeOsc.type = 'sine';
    if (kind === 'bronze') {
      // Warm heavy mallet thud
      strikeOsc.frequency.setValueAtTime(tunedFreq * 2.8, now);
      strikeOsc.frequency.exponentialRampToValueAtTime(tunedFreq * 0.85, now + 0.075);
      strikeGain.gain.setValueAtTime(0.24 * intensity, now);
      strikeGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
    } else if (kind === 'crystal') {
      // Crisp crystalline ping sparkle
      strikeOsc.frequency.setValueAtTime(Math.min(6800, tunedFreq * 4.5), now);
      strikeOsc.frequency.exponentialRampToValueAtTime(Math.min(4200, tunedFreq * 3.0), now + 0.04);
      strikeGain.gain.setValueAtTime(0.22 * intensity, now);
      strikeGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);
    } else {
      strikeOsc.frequency.setValueAtTime(Math.min(7200, tunedFreq * 5.2), now);
      strikeOsc.frequency.exponentialRampToValueAtTime(Math.min(4200, tunedFreq * 2.1), now + 0.045);
      strikeGain.gain.setValueAtTime(0.18 * intensity, now);
      strikeGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);
    }
    strikeOsc.connect(strikeGain);
    strikeGain.connect(bellBus);
    strikeOsc.start(now);
    strikeOsc.stop(now + 0.11);
    return telemetry;
  }

  /**
   * Crisp, responsive magnetic repel pulse whoosh + resonant sub-thump on release.
   */
  public playMagneticPulse(charge: number): void {
    if (!this.unlocked || !this.ctx || !this.masterGain || this.muted) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const strength = Math.max(0.25, Math.min(1, charge));

    // Resonant rising harmonic sweep
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(110 + strength * 42, now);
    osc.frequency.exponentialRampToValueAtTime(380 + strength * 290, now + 0.16);
    osc.frequency.exponentialRampToValueAtTime(145, now + 0.42);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.16 + strength * 0.15, now + 0.016);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.44);

    osc.connect(gain);
    gain.connect(this.masterGain);
    if (this.reverbSend) gain.connect(this.reverbSend);
    if (this.echoSend) gain.connect(this.echoSend);
    osc.start(now);
    osc.stop(now + 0.46);

    // Warm tactile sub-bass magnetic release thump
    const subOsc = ctx.createOscillator();
    const subGain = ctx.createGain();
    subOsc.type = 'sine';
    subOsc.frequency.setValueAtTime(92 + strength * 24, now);
    subOsc.frequency.exponentialRampToValueAtTime(48, now + 0.18);
    subGain.gain.setValueAtTime(0.001, now);
    subGain.gain.linearRampToValueAtTime(0.14 + strength * 0.12, now + 0.012);
    subGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
    subOsc.connect(subGain);
    subGain.connect(this.masterGain);
    subOsc.start(now);
    subOsc.stop(now + 0.24);

    // Filtered airy whoosh noise burst
    const bufLen = Math.floor(ctx.sampleRate * 0.32);
    const noiseBuf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < bufLen; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuf;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(340, now);
    filter.frequency.exponentialRampToValueAtTime(1950 + strength * 950, now + 0.15);
    filter.Q.value = 2.0;

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.001, now);
    nGain.gain.linearRampToValueAtTime(0.08 + strength * 0.09, now + 0.025);
    nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.3);

    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(this.masterGain);
    if (this.reverbSend) nGain.connect(this.reverbSend);
    noise.start(now);
    noise.stop(now + 0.32);
  }

  /**
   * Dramatic deep temple gong + stone impact when a bell touches the ground.
   */
  public playFloorImpact(): void {
    if (!this.unlocked || !this.ctx || !this.masterGain || this.muted) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const freqs = [65.41, 110.0, 146.83, 211.5];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = idx === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(f * 0.93, now + 2.8);

      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.25 / (idx + 1), now + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 2.9);

      osc.connect(g);
      g.connect(this.masterGain!);
      if (this.reverbSend) g.connect(this.reverbSend);
      if (this.echoSend) g.connect(this.echoSend);
      osc.start(now);
      osc.stop(now + 3.0);
    });
  }

  /**
   * Dissonant low weathered-iron clang when a Cursed Iron Bell is caught or struck.
   * Uses inharmonic tritone & minor-second metallic partials + gritty noise transient.
   */
  public playCursedClang(pan = 0): void {
    if (!this.unlocked || !this.ctx || !this.masterGain || this.muted) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (panner) panner.pan.value = Math.max(-0.75, Math.min(0.75, pan));

    const bus = ctx.createGain();
    bus.gain.setValueAtTime(0.32, now);
    const out: AudioNode = panner ?? bus;
    if (panner) bus.connect(panner);
    out.connect(this.masterGain);
    if (this.reverbSend) out.connect(this.reverbSend);

    // Dissonant iron bell partials (tritone + minor second metallic clash)
    const ironPartials: Array<[number, number, number, OscillatorType]> = [
      [77.78, 0.85, 1.85, 'sawtooth'],  // D#2 dark rumble
      [110.0, 0.72, 1.55, 'triangle'],  // A2 tritone clash
      [116.54, 0.62, 1.35, 'sawtooth'], // Bb2 harsh minor-second beat
      [219.5, 0.36, 0.95, 'square'],
      [311.13, 0.24, 0.72, 'triangle'],
    ];

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1650, now);
    lp.frequency.exponentialRampToValueAtTime(340, now + 1.4);
    lp.Q.value = 3.2;
    lp.connect(bus);

    for (const [f, amp, dur, wave] of ironPartials) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = wave;
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(f * 0.94, now + dur);

      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(amp * 0.34, now + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

      osc.connect(g);
      g.connect(lp);
      osc.start(now);
      osc.stop(now + dur + 0.05);
    }

    // Metallic iron clank noise burst
    const bufLen = Math.floor(ctx.sampleRate * 0.22);
    const noiseBuf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < bufLen; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.05));
    }
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 680;
    bp.Q.value = 4.5;
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.32, now);
    nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
    noise.connect(bp);
    bp.connect(nGain);
    nGain.connect(bus);
    noise.start(now);
    noise.stop(now + 0.24);
  }

  /**
   * Bright emerald-gold harmonic chime when Cursed Ward purifies a Cursed Iron Bell.
   */
  public playShieldPurify(pan = 0): void {
    if (!this.unlocked || !this.ctx || !this.masterGain || this.muted) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const notes = [587.33, 880.0, 1174.66]; // D5, A5, D6 pure fifths
    notes.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      const t0 = now + idx * 0.045;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t0);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(0.16, t0 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.15);
      const panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      if (panner) {
        panner.pan.value = Math.max(-0.7, Math.min(0.7, pan));
        osc.connect(g);
        g.connect(panner);
        panner.connect(this.masterGain!);
        if (this.shimmerSend) panner.connect(this.shimmerSend);
        if (this.reverbSend) panner.connect(this.reverbSend);
      } else {
        osc.connect(g);
        g.connect(this.masterGain!);
        if (this.shimmerSend) g.connect(this.shimmerSend);
      }
      osc.start(t0);
      osc.stop(t0 + 1.25);
    });
  }

  /**
   * Ethereal floating spirit harmonic chord when a Wandering Temple Spirit grants a power-up.
   */
  public playSpiritBlessing(kind: 'shield' | 'slowmo' | 'widefield'): void {
    if (!this.unlocked || !this.ctx || !this.masterGain || this.muted) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const chord =
      kind === 'shield'
        ? [440.0, 587.33, 659.25, 880.0]
        : kind === 'slowmo'
          ? [392.0, 523.25, 659.25, 987.77]
          : [440.0, 659.25, 880.0, 1318.5];

    chord.forEach((freq, idx) => {
      const t0 = now + idx * 0.065;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(0.12, t0 + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.65);

      osc.connect(g);
      g.connect(this.masterGain!);
      if (this.reverbSend) g.connect(this.reverbSend);
      if (this.shimmerSend) g.connect(this.shimmerSend);
      osc.start(t0);
      osc.stop(t0 + 1.75);
    });
  }

  /**
   * Celebratory ascending temple pentatonic arpeggio on Level-Up.
   */
  public playLevelUp(level: number): void {
    if (!this.unlocked || !this.ctx || !this.masterGain || this.muted) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const octaveShift = level >= 25 ? 1.122 : 1.0; // gentle brilliance lift at high levels
    const notes = [293.66, 349.23, 440.0, 587.33, 880.0];

    notes.forEach((baseFreq, idx) => {
      const t0 = now + idx * 0.055;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseFreq * octaveShift, t0);

      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(0.13, t0 + 0.014);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.45);

      osc.connect(g);
      g.connect(this.masterGain!);
      if (this.reverbSend) g.connect(this.reverbSend);
      if (this.echoSend) g.connect(this.echoSend);
      if (idx >= 3 && this.shimmerSend) g.connect(this.shimmerSend);
      osc.start(t0);
      osc.stop(t0 + 1.55);
    });
  }

  /**
   * Ominous low weathered-iron drone cue when a Cursed Iron Bell descends into the temple shaft.
   */
  public playCursedSpawnDrone(pan = 0): void {
    if (!this.unlocked || !this.ctx || !this.masterGain || this.muted) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (panner) panner.pan.value = Math.max(-0.7, Math.min(0.7, pan));

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(420, now);
    lp.frequency.exponentialRampToValueAtTime(160, now + 1.9);
    lp.Q.value = 3.8;

    const bus = ctx.createGain();
    bus.gain.setValueAtTime(0.0001, now);
    bus.gain.linearRampToValueAtTime(0.22, now + 0.24);
    bus.gain.exponentialRampToValueAtTime(0.0001, now + 2.1);

    lp.connect(bus);
    const out: AudioNode = panner ?? bus;
    if (panner) bus.connect(panner);
    out.connect(this.masterGain);
    if (this.reverbSend) out.connect(this.reverbSend);

    // Dark beating tritone drone (Bb1 + E2 + slightly detuned ghost)
    const freqs: Array<[number, OscillatorType, number]> = [
      [58.27, 'sawtooth', 0.55],
      [82.41, 'triangle', 0.42],
      [60.1, 'sine', 0.48],
    ];
    for (const [f, type, amp] of freqs) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(f * 0.92, now + 2.0);
      g.gain.value = amp;
      osc.connect(g);
      g.connect(lp);
      osc.start(now);
      osc.stop(now + 2.15);
    }
  }

  /**
   * Shimmering ascending chord celebrating a new Streak Multiplier tier (x2..x5),
   * voiced from the active pentatonic chord palette for seamless harmonic continuity.
   */
  public playStreakMilestone(multiplier: number, level = 1): void {
    if (!this.unlocked || !this.ctx || !this.masterGain || this.muted) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const chord = getActivePentatonicChord(multiplier, level);
    const tier = Math.min(5, Math.max(2, multiplier));
    // Build an ascending arpeggio from the active pentatonic chord's mid-to-high lanes
    const baseOrder = [
      chord.laneFreqs[0],
      chord.laneFreqs[3],
      chord.laneFreqs[6],
      chord.laneFreqs[4],
      chord.laneFreqs[1],
    ];
    const notes = baseOrder.slice(0, tier === 2 ? 3 : tier === 3 ? 4 : 5);
    if (tier >= 5) {
      notes.push(chord.laneFreqs[1] * 1.498); // radiant fifth crown at 5x
    }
    notes.forEach((freq, idx) => {
      const t0 = now + idx * 0.042;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(Math.min(4800, freq), t0);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(0.115, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.25);
      osc.connect(g);
      g.connect(this.masterGain!);
      if (this.reverbSend) g.connect(this.reverbSend);
      if (this.shimmerSend) g.connect(this.shimmerSend);
      osc.start(t0);
      osc.stop(t0 + 1.35);
    });
  }

  /**
   * Heavy, low-frequency stone thud when an avoided Cursed Iron Bell hits the temple floor.
   */
  public playCursedFloorThud(pan = 0): void {
    if (!this.unlocked || !this.ctx || !this.masterGain || this.muted) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (panner) panner.pan.value = Math.max(-0.7, Math.min(0.7, pan));

    const bus = ctx.createGain();
    bus.gain.setValueAtTime(0.32, now);
    const out: AudioNode = panner ?? bus;
    if (panner) bus.connect(panner);
    out.connect(this.masterGain);
    if (this.reverbSend) out.connect(this.reverbSend);

    // Deep sub-bass iron-on-stone thud
    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(64, now);
    sub.frequency.exponentialRampToValueAtTime(28, now + 0.28);
    subGain.gain.setValueAtTime(0.001, now);
    subGain.gain.linearRampToValueAtTime(0.78, now + 0.01);
    subGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);
    sub.connect(subGain);
    subGain.connect(bus);
    sub.start(now);
    sub.stop(now + 0.45);

    // Dull iron overtone decay
    const body = ctx.createOscillator();
    const bodyGain = ctx.createGain();
    body.type = 'triangle';
    body.frequency.setValueAtTime(112, now);
    body.frequency.exponentialRampToValueAtTime(68, now + 0.22);
    bodyGain.gain.setValueAtTime(0.001, now);
    bodyGain.gain.linearRampToValueAtTime(0.28, now + 0.008);
    bodyGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
    body.connect(bodyGain);
    bodyGain.connect(bus);
    body.start(now);
    body.stop(now + 0.32);

    // Short muffled stone dust impact burst
    const bufLen = Math.floor(ctx.sampleRate * 0.16);
    const noiseBuf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < bufLen; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.04));
    }
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuf;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 340;
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.35, now);
    nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
    noise.connect(lp);
    lp.connect(nGain);
    nGain.connect(bus);
    noise.start(now);
    noise.stop(now + 0.18);
  }

  /**
   * Soft, atmospheric distant rolling thunder rumble for Monsoon stage lightning flashes.
   */
  public playDistantThunder(): void {
    if (!this.unlocked || !this.ctx || !this.masterGain || this.muted) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const dur = 2.6;
    const bufLen = Math.floor(ctx.sampleRate * dur);
    const noiseBuf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < bufLen; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.035 * white) / 1.035; // brownian low-rumble noise
      const t = i / bufLen;
      const env = Math.sin(Math.min(1, t * 4.5) * Math.PI * 0.5) * Math.pow(1 - t, 1.45);
      const swell = 0.72 + 0.28 * Math.sin(t * 14.0);
      data[i] = last * 5.2 * env * swell;
    }

    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(195, now);
    lp.frequency.exponentialRampToValueAtTime(75, now + dur);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.18, now);

    src.connect(lp);
    lp.connect(g);
    g.connect(this.masterGain);
    if (this.reverbSend) g.connect(this.reverbSend);
    src.start(now);
    src.stop(now + dur + 0.05);
  }

  /**
   * Gentle, luminous jade-gold harmonic lotus chime arpeggio when a wall Lotus Shrine blooms,
   * spatially panned and routed into the upper-vault cavernous reverb & crystal shimmer.
   * Escalates with additional shimmering upper harmonics as Lotus Chains climb (2x, 3x, 4x+).
   */
  public playLotusBloom(pan = 0, heightNorm = 0.5, multiplier = 1, level = 1, lotusChain = 1): void {
    if (!this.unlocked || !this.ctx || !this.masterGain || this.muted) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const hNorm = Math.max(0, Math.min(1, heightNorm));
    const chord = getActivePentatonicChord(multiplier, level);
    const chainTier = Math.max(1, Math.min(5, lotusChain));

    // Rising pentatonic bloom voiced from the active chord's upper registers + extra crown notes for chains
    const notes = [
      chord.laneFreqs[0] * 1.0,
      chord.laneFreqs[3] * 1.0,
      chord.laneFreqs[4] * 1.0,
      chord.laneFreqs[1] * 1.0,
    ];
    if (chainTier >= 2) notes.push(chord.laneFreqs[7] * 1.498);
    if (chainTier >= 3) notes.push(chord.laneFreqs[1] * 2.0);
    if (chainTier >= 4) notes.push(chord.laneFreqs[4] * 2.996);

    const panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (panner) {
      panner.pan.value = Math.max(-0.78, Math.min(0.78, pan));
    }

    const lotusBus = ctx.createGain();
    lotusBus.gain.setValueAtTime(0.85 + (chainTier - 1) * 0.05, now);

    const out: AudioNode = panner ?? lotusBus;
    if (panner) lotusBus.connect(panner);
    out.connect(this.masterGain);
    if (this.reverbSend) out.connect(this.reverbSend);
    if (this.cavernReverbSend) {
      const cavAmt = ctx.createGain();
      cavAmt.gain.value = 0.45 + hNorm * 0.65 + (chainTier - 1) * 0.08;
      out.connect(cavAmt);
      cavAmt.connect(this.cavernReverbSend);
    }
    if (this.shimmerSend) {
      const shimAmt = ctx.createGain();
      shimAmt.gain.value = 0.68 + (chainTier - 1) * 0.1;
      out.connect(shimAmt);
      shimAmt.connect(this.shimmerSend);
    }

    notes.forEach((freq, idx) => {
      const t0 = now + idx * (0.054 - Math.min(0.014, (chainTier - 1) * 0.003));
      const dur = 1.85 + idx * 0.22 + hNorm * 0.45;
      const osc = ctx.createOscillator();
      const harm = ctx.createOscillator();
      const g = ctx.createGain();
      const hg = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(Math.min(6200, freq), t0);
      harm.type = 'triangle';
      harm.frequency.setValueAtTime(Math.min(10400, freq * 2.002), t0);

      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(0.11, t0 + 0.018);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

      hg.gain.setValueAtTime(0.0001, t0);
      hg.gain.linearRampToValueAtTime(0.038 + (chainTier - 1) * 0.006, t0 + 0.012);
      hg.gain.exponentialRampToValueAtTime(0.0001, t0 + dur * 0.62);

      osc.connect(g);
      harm.connect(hg);
      g.connect(lotusBus);
      hg.connect(lotusBus);

      osc.start(t0);
      harm.start(t0);
      osc.stop(t0 + dur + 0.08);
      harm.stop(t0 + dur * 0.68 + 0.08);
    });
  }

  /**
   * Lush, meditative harmonic chord shimmer when 2+ sacred bells ring simultaneously near the
   * summit sanctuary: warm fifths, octaves, and gentle crystalline overtone bloom routed cleanly
   * into the cavernous upper-vault reverb and shimmer buses with headroom-aware gain scaling.
   */
  public playHarmonicResonance(
    freqs: readonly number[],
    pan = 0,
    bellCount = 2,
    multiplier = 1,
    level = 1,
  ): void {
    if (!this.unlocked || !this.ctx || !this.masterGain || this.muted) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const chord = getActivePentatonicChord(multiplier, level);

    // Headroom-aware scaling so simultaneous bell chimes + resonance bloom never clip
    const recentCount = this.recentChimeTimes.filter((t) => now - t < 1.15).length;
    const headroom = 1 / Math.sqrt(1 + recentCount * 0.28);
    const tierBoost = Math.min(1.22, 1.0 + Math.max(0, bellCount - 2) * 0.1);

    const panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (panner) {
      panner.pan.value = Math.max(-0.72, Math.min(0.72, pan));
    }

    const resBus = ctx.createGain();
    resBus.gain.setValueAtTime(0.62 * headroom * tierBoost, now);

    // Warm air-sheen filter so the shimmer melts into the cavernous reverb
    const airLp = ctx.createBiquadFilter();
    airLp.type = 'lowpass';
    airLp.frequency.setValueAtTime(7400, now);
    airLp.frequency.exponentialRampToValueAtTime(3600, now + 3.2);

    resBus.connect(airLp);
    const out: AudioNode = panner ?? airLp;
    if (panner) airLp.connect(panner);

    // Subtle dry presence + lush wet sends into cavernous vault & crystal shimmer
    const dryG = ctx.createGain();
    dryG.gain.value = 0.42;
    out.connect(dryG);
    dryG.connect(this.masterGain);

    if (this.reverbSend) {
      const rG = ctx.createGain();
      rG.gain.value = 0.72;
      out.connect(rG);
      rG.connect(this.reverbSend);
    }
    if (this.cavernReverbSend) {
      const cG = ctx.createGain();
      cG.gain.value = 1.05;
      out.connect(cG);
      cG.connect(this.cavernReverbSend);
    }
    if (this.shimmerSend) {
      const sG = ctx.createGain();
      sG.gain.value = 0.92;
      out.connect(sG);
      sG.connect(this.shimmerSend);
    }

    // Derive resonant foundation from average bell pitch + active pentatonic chord
    const avgFreq =
      freqs.length > 0
        ? freqs.reduce((acc, f) => acc + f, 0) / freqs.length
        : chord.laneFreqs[0];
    const baseRoot = Math.max(146.83, Math.min(587.33, avgFreq * 0.5));

    // Warm meditative pad voices: root, pure fifth (1.498x), octave (2.0x), and high fifth/octave crystalline bloom
    const shimmerVoices: Array<[number, number, number, number, OscillatorType]> = [
      [baseRoot, 0.085, 0.09, 2.8, 'sine'],
      [baseRoot * 1.498, 0.075, 0.11, 2.95, 'sine'],
      [baseRoot * 2.0, 0.068, 0.08, 2.75, 'triangle'],
      [baseRoot * 2.997, 0.048, 0.14, 2.55, 'sine'],
      [baseRoot * 4.004, 0.032, 0.18, 2.25, 'sine'],
    ];

    if (bellCount >= 3) {
      // Extra celestial major-9th / high-octave sparkle for 3+ resonating bells
      shimmerVoices.push([chord.laneFreqs[1] * 1.498, 0.036, 0.16, 2.6, 'sine']);
    }

    shimmerVoices.forEach(([f, peak, attack, dur, wave], idx) => {
      const t0 = now + idx * 0.032;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = wave;
      osc.frequency.setValueAtTime(Math.min(9600, f), t0);
      osc.detune.setValueAtTime((idx % 2 === 0 ? 1 : -1) * 3.2, t0);

      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(peak, t0 + attack);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

      osc.connect(g);
      g.connect(resBus);
      osc.start(t0);
      osc.stop(t0 + dur + 0.08);
    });
  }

  /**
   * Soft, luminous cradling harmonic chime right as an Ancestral Spirit Guide catches
   * a falling bell and begins the slow-cradle spiral before launch.
   */
  public playAncestralCradleChime(pan = 0, multiplier = 1, level = 1): void {
    if (!this.unlocked || !this.ctx || !this.masterGain || this.muted) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const chord = getActivePentatonicChord(multiplier, level);

    const panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (panner) {
      panner.pan.value = Math.max(-0.75, Math.min(0.75, pan));
    }

    const bus = ctx.createGain();
    bus.gain.setValueAtTime(0.68, now);
    const out: AudioNode = panner ?? bus;
    if (panner) bus.connect(panner);
    out.connect(this.masterGain);
    if (this.reverbSend) out.connect(this.reverbSend);
    if (this.shimmerSend) out.connect(this.shimmerSend);

    const notes = [chord.laneFreqs[0], chord.laneFreqs[3], chord.laneFreqs[4]];
    notes.forEach((freq, idx) => {
      const t0 = now + idx * 0.055;
      const dur = 1.15 + idx * 0.15;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(Math.min(6000, freq), t0);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(0.085, t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(g);
      g.connect(bus);
      osc.start(t0);
      osc.stop(t0 + dur + 0.06);
    });
  }

  /**
   * Warm, transcendent celestial harp & choir-like harmonic swell when an Ancestral Spirit Guide
   * cradles and launches a falling sacred bell back upward.
   */
  public playAncestralRescue(pan = 0, multiplier = 1, level = 1): void {
    if (!this.unlocked || !this.ctx || !this.masterGain || this.muted) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const chord = getActivePentatonicChord(multiplier, level);

    const panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (panner) {
      panner.pan.value = Math.max(-0.75, Math.min(0.75, pan));
    }

    const rescueBus = ctx.createGain();
    rescueBus.gain.setValueAtTime(0.86, now);
    const out: AudioNode = panner ?? rescueBus;
    if (panner) rescueBus.connect(panner);
    out.connect(this.masterGain);
    if (this.reverbSend) out.connect(this.reverbSend);
    if (this.cavernReverbSend) out.connect(this.cavernReverbSend);
    if (this.shimmerSend) out.connect(this.shimmerSend);

    // Warm cradling low fifth foundation + soaring pentatonic ascending rescue sweep + crystalline crown
    const notes = [
      chord.laneFreqs[2],
      chord.laneFreqs[0],
      chord.laneFreqs[3],
      chord.laneFreqs[6],
      chord.laneFreqs[4],
      chord.laneFreqs[1],
      chord.laneFreqs[1] * 1.498,
      chord.laneFreqs[1] * 2.0,
    ];
    notes.forEach((freq, idx) => {
      const t0 = now + idx * 0.044;
      const dur = 2.25 + idx * 0.15;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = idx < 2 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(Math.min(7200, freq), t0);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(idx < 2 ? 0.115 : idx === notes.length - 1 ? 0.06 : 0.09, t0 + 0.024);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(g);
      g.connect(rescueBus);
      osc.start(t0);
      osc.stop(t0 + dur + 0.08);
    });
  }

  /**
   * Subtle ascending meditative crystal overtone confirmation when matching a step
   * in the active Rhythmic Mantra sequence.
   */
  public playMantraStep(stepIndex: number, pan = 0, multiplier = 1, level = 1): void {
    if (!this.unlocked || !this.ctx || !this.masterGain || this.muted) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const chord = getActivePentatonicChord(multiplier, level);
    const stepNotes = [chord.laneFreqs[0], chord.laneFreqs[3], chord.laneFreqs[6], chord.laneFreqs[1]];
    const freq = stepNotes[Math.min(stepNotes.length - 1, Math.max(0, stepIndex - 1))];

    const panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (panner) panner.pan.value = Math.max(-0.65, Math.min(0.65, pan));

    const bus = ctx.createGain();
    bus.gain.setValueAtTime(0.55, now);
    const out: AudioNode = panner ?? bus;
    if (panner) bus.connect(panner);
    out.connect(this.masterGain);
    if (this.reverbSend) out.connect(this.reverbSend);
    if (this.shimmerSend) out.connect(this.shimmerSend);

    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(Math.min(5400, freq * 2.0), now);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.08, now + 0.014);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.72);
    osc.connect(g);
    g.connect(bus);
    osc.start(now);
    osc.stop(now + 0.78);
  }

  /**
   * Radiant golden-lotus divine blessing chord when completing a full Rhythmic Mantra sequence.
   */
  public playMantraComplete(multiplier = 1, level = 1): void {
    if (!this.unlocked || !this.ctx || !this.masterGain || this.muted) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const chord = getActivePentatonicChord(multiplier, level);

    const bus = ctx.createGain();
    bus.gain.setValueAtTime(0.84, now);
    bus.connect(this.masterGain);
    if (this.reverbSend) bus.connect(this.reverbSend);
    if (this.cavernReverbSend) bus.connect(this.cavernReverbSend);
    if (this.shimmerSend) bus.connect(this.shimmerSend);

    const notes = [
      chord.laneFreqs[2],
      chord.laneFreqs[0],
      chord.laneFreqs[3],
      chord.laneFreqs[4],
      chord.laneFreqs[1],
      chord.laneFreqs[7] * 1.498,
    ];
    notes.forEach((freq, idx) => {
      const t0 = now + idx * 0.048;
      const dur = 2.3 + idx * 0.16;
      const osc = ctx.createOscillator();
      const overtone = ctx.createOscillator();
      const g = ctx.createGain();
      const og = ctx.createGain();

      osc.type = idx === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(Math.min(6800, freq), t0);
      overtone.type = 'sine';
      overtone.frequency.setValueAtTime(Math.min(9600, freq * 2.001), t0);

      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(idx === 0 ? 0.11 : 0.088, t0 + 0.022);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

      og.gain.setValueAtTime(0.0001, t0);
      og.gain.linearRampToValueAtTime(0.036, t0 + 0.018);
      og.gain.exponentialRampToValueAtTime(0.0001, t0 + dur * 0.65);

      osc.connect(g);
      overtone.connect(og);
      g.connect(bus);
      og.connect(bus);
      osc.start(t0);
      overtone.start(t0);
      osc.stop(t0 + dur + 0.08);
      overtone.stop(t0 + dur * 0.7 + 0.08);
    });
  }

  /**
   * Subtle directional stereo wind-gust whoosh for Daily Vertical Bell Trials.
   * Sweeps a soft bandpass-filtered air noise burst across the stereo field in the wind's direction.
   */
  public playWindGustWhoosh(directionX = 1, intensity = 1.0): void {
    if (!this.unlocked || !this.ctx || !this.masterGain || this.muted) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const dur = 2.35;
    const len = Math.floor(ctx.sampleRate * dur);

    // Soft pink-ish air noise buffer
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      data[i] = (b0 + b1 + b2 + white * 0.08) * 0.55;
    }

    const src = ctx.createBufferSource();
    src.buffer = buf;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 1.6;
    bp.frequency.setValueAtTime(240, now);
    bp.frequency.exponentialRampToValueAtTime(780, now + dur * 0.42);
    bp.frequency.exponentialRampToValueAtTime(290, now + dur);

    const env = ctx.createGain();
    const peak = Math.min(0.14, 0.065 + intensity * 0.055);
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(peak, now + dur * 0.36);
    env.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    const panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    const dir = directionX >= 0 ? 1 : -1;
    if (panner) {
      panner.pan.setValueAtTime(-dir * 0.72, now);
      panner.pan.linearRampToValueAtTime(dir * 0.72, now + dur);
    }

    src.connect(bp);
    bp.connect(env);
    if (panner) {
      env.connect(panner);
      panner.connect(this.masterGain);
      if (this.reverbSend) panner.connect(this.reverbSend);
    } else {
      env.connect(this.masterGain);
      if (this.reverbSend) env.connect(this.reverbSend);
    }

    src.start(now);
    src.stop(now + dur + 0.05);
  }

  /**
   * Deep resonant stone-bell & crystalline overtone chord when an upper-tier Ancient Mystic Altar awakens.
   */
  public playMysticAltarAwaken(pan = 0, heightNorm = 0.72, multiplier = 1, level = 1): void {
    if (!this.unlocked || !this.ctx || !this.masterGain || this.muted) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const chord = getActivePentatonicChord(multiplier, level);

    const panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (panner) panner.pan.value = Math.max(-0.72, Math.min(0.72, pan));

    const bus = ctx.createGain();
    bus.gain.setValueAtTime(0.78, now);
    const out: AudioNode = panner ?? bus;
    if (panner) bus.connect(panner);
    out.connect(this.masterGain);
    if (this.reverbSend) out.connect(this.reverbSend);
    if (this.cavernReverbSend) out.connect(this.cavernReverbSend);
    if (this.shimmerSend && heightNorm > 0.45) out.connect(this.shimmerSend);

    // Deep resonant obsidian monolith fundamental + ascending mystic triad
    const freqs = [
      chord.rootHz * 1.5,
      chord.laneFreqs[2],
      chord.laneFreqs[0],
      chord.laneFreqs[4],
      chord.laneFreqs[1],
    ];
    freqs.forEach((f, i) => {
      const t0 = now + i * 0.055;
      const dur = 2.4 + i * 0.18;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = i < 2 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(Math.min(7200, f), t0);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(i === 0 ? 0.14 : 0.085, t0 + 0.025);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(g);
      g.connect(bus);
      osc.start(t0);
      osc.stop(t0 + dur + 0.08);
    });
  }

  /**
   * Celebratory ascending temple chime fanfare when completing a Daily Vertical Bell Trial.
   */
  public playDailyTrialFanfare(tierId: 'bronze' | 'silver' | 'gold' | 'celestial', isNewBest: boolean): void {
    if (!this.unlocked || !this.ctx || !this.masterGain || this.muted) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const bus = ctx.createGain();
    bus.gain.setValueAtTime(0.72, now);
    bus.connect(this.masterGain);
    if (this.reverbSend) bus.connect(this.reverbSend);
    if (this.cavernReverbSend) bus.connect(this.cavernReverbSend);
    if (this.shimmerSend) bus.connect(this.shimmerSend);

    const baseNotes =
      tierId === 'celestial'
        ? [261.63, 329.63, 392.0, 523.25, 659.25, 783.99, 1046.5]
        : tierId === 'gold'
          ? [293.66, 369.99, 440.0, 587.33, 739.99, 880.0]
          : tierId === 'silver'
            ? [293.66, 349.23, 440.0, 587.33]
            : [293.66, 349.23, 440.0];

    const notes = isNewBest ? [...baseNotes, baseNotes[baseNotes.length - 1] * 1.5] : baseNotes;
    notes.forEach((freq, idx) => {
      const t0 = now + idx * 0.075;
      const dur = 1.9 + idx * 0.14;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = idx === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(Math.min(7600, freq), t0);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(idx === notes.length - 1 ? 0.12 : 0.085, t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(g);
      g.connect(bus);
      osc.start(t0);
      osc.stop(t0 + dur + 0.08);
    });
  }

  /**
   * Soft, muted, distant bell echo for the translucent Daily Trial Pilgrim Ghost.
   * Heavily low-pass filtered and wet-routed so it evokes a quiet memory of the player's
   * personal best run without ever confusing or obscuring active bell chimes.
   */
  public playGhostBellChime(freq: number, kind: BellKind, pan = 0, heightNorm = 0.45): void {
    if (!this.unlocked || !this.ctx || !this.masterGain || this.muted) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const hNorm = Math.max(0, Math.min(1, heightNorm));

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(kind === 'crystal' ? 2100 : 1450, now);
    lp.Q.value = 0.7;

    const bus = ctx.createGain();
    bus.gain.setValueAtTime(0.042, now);

    const panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (panner) {
      panner.pan.value = Math.max(-0.72, Math.min(0.72, pan * 0.85));
    }

    lp.connect(bus);
    const out: AudioNode = panner ?? bus;
    if (panner) bus.connect(panner);

    // Whisper-quiet dry level + soft distant reverb/cavern send
    const dryG = ctx.createGain();
    dryG.gain.value = 0.25;
    out.connect(dryG);
    dryG.connect(this.masterGain);

    if (this.reverbSend) {
      const rG = ctx.createGain();
      rG.gain.value = 0.65;
      out.connect(rG);
      rG.connect(this.reverbSend);
    }
    if (this.cosmicCavernSend && hNorm > 0.25) {
      const cG = ctx.createGain();
      cG.gain.value = 0.45 + hNorm * 0.4;
      out.connect(cG);
      cG.connect(this.cosmicCavernSend);
    }

    const clampedFreq = Math.max(110, Math.min(2600, freq));
    const dur = 1.35 + hNorm * 0.55;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(clampedFreq, now);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.85, now + 0.032);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(g);
    g.connect(lp);
    osc.start(now);
    osc.stop(now + dur + 0.06);

    const overtone = ctx.createOscillator();
    const og = ctx.createGain();
    overtone.type = 'sine';
    overtone.frequency.setValueAtTime(Math.min(4800, clampedFreq * 2.002), now);
    og.gain.setValueAtTime(0.0001, now);
    og.gain.linearRampToValueAtTime(0.28, now + 0.045);
    og.gain.exponentialRampToValueAtTime(0.0001, now + dur * 0.72);
    overtone.connect(og);
    og.connect(lp);
    overtone.start(now);
    overtone.stop(now + dur * 0.78);
  }

  /**
   * Subtle, luminous celestial harp/celesta chord chime when a Night-Sky Mystic Constellation
   * illuminates in the upper temple shaft. Routed gently into the cosmic cavern & crystalline tails.
   */
  public playConstellationChime(constellationIndex = 0, pan = 0, multiplier = 1, level = 1): void {
    if (!this.unlocked || !this.ctx || !this.masterGain || this.muted) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const chord = getActivePentatonicChord(multiplier, level);

    const panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (panner) {
      panner.pan.value = Math.max(-0.78, Math.min(0.78, pan));
    }

    const bus = ctx.createGain();
    bus.gain.setValueAtTime(0.54, now);
    const out: AudioNode = panner ?? bus;
    if (panner) bus.connect(panner);

    const dryG = ctx.createGain();
    dryG.gain.value = 0.45;
    out.connect(dryG);
    dryG.connect(this.masterGain);

    if (this.cosmicCavernSend) {
      const cG = ctx.createGain();
      cG.gain.value = 0.85;
      out.connect(cG);
      cG.connect(this.cosmicCavernSend);
    }
    if (this.crystallineTailSend) {
      const crG = ctx.createGain();
      crG.gain.value = 0.78;
      out.connect(crG);
      crG.connect(this.crystallineTailSend);
    }

    // Rotate voicing slightly per constellation so each star pattern has its own celestial signature
    const shift = constellationIndex % 3;
    const baseNotes = [
      chord.laneFreqs[3],
      chord.laneFreqs[6],
      chord.laneFreqs[4],
      chord.laneFreqs[1],
      chord.laneFreqs[1] * (shift === 0 ? 1.498 : shift === 1 ? 1.667 : 2.0),
    ];

    baseNotes.forEach((freq, idx) => {
      const t0 = now + idx * 0.068;
      const dur = 2.05 + idx * 0.22;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(Math.min(7200, freq * (idx >= 3 ? 1.0 : 2.0)), t0);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(0.068 - idx * 0.005, t0 + 0.024);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(g);
      g.connect(bus);
      osc.start(t0);
      osc.stop(t0 + dur + 0.08);
    });
  }
}
