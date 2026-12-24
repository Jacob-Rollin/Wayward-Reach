// Synthesized Web Audio sound effects. No external audio files are loaded.
// The AudioContext is created lazily on the first user gesture.

export type SfxName =
  | 'swing'
  | 'parry'
  | 'bow'
  | 'arrowHit'
  | 'chop'
  | 'pick'
  | 'splash'
  | 'coin'
  | 'levelup';

const STORAGE_KEY = 'wayward-reach:sound';
const MASTER_VOLUME = 0.24;

interface SfxStats {
  lastPlayed: SfxName | null;
  playCount: number;
  byName: Partial<Record<SfxName, number>>;
}

export class Sfx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private unlockInstalled = false;
  private lastPlayedAt: Partial<Record<SfxName, number>> = {};
  readonly stats: SfxStats = { lastPlayed: null, playCount: 0, byName: {} };

  constructor() {
    this.enabled = this.readPreference();
  }

  enabled: boolean;

  private readPreference(): boolean {
    try {
      return localStorage.getItem(STORAGE_KEY) !== 'off';
    } catch {
      return true;
    }
  }

  private writePreference(): void {
    try {
      localStorage.setItem(STORAGE_KEY, this.enabled ? 'on' : 'off');
    } catch {
      // Storage can be blocked in private browsing; sound still works for this session.
    }
  }

  setEnabled(enabled: boolean): void {
    this.enabled = Boolean(enabled);
    this.writePreference();
    if (this.enabled) this.ensureContext();
  }

  setEnabledSilently(enabled: boolean): void {
    this.enabled = Boolean(enabled);
    this.writePreference();
  }

  get contextState(): string {
    return this.ctx ? this.ctx.state : 'uninitialized';
  }

  /** Call once at startup. The context itself is only built after a real gesture. */
  installUnlock(): void {
    if (this.unlockInstalled || typeof window === 'undefined') return;
    this.unlockInstalled = true;
    const unlock = () => {
      if (!this.enabled) return;
      this.ensureContext();
    };
    window.addEventListener('pointerdown', unlock, { capture: true, passive: true });
    window.addEventListener('touchstart', unlock, { capture: true, passive: true });
    window.addEventListener('keydown', unlock, { capture: true });
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const Ctor: typeof AudioContext | undefined =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      try {
        this.ctx = new Ctor();
      } catch {
        return null;
      }
      const master = this.ctx.createGain();
      master.gain.value = MASTER_VOLUME;
      master.connect(this.ctx.destination);
      this.master = master;
      this.noiseBuffer = this.createNoiseBuffer(this.ctx);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {
        // Some browsers reject resume until the next gesture; the unlock listener retries.
      });
    }
    return this.ctx;
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = Math.max(1, Math.floor(ctx.sampleRate * 1));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  private tone(
    ctx: AudioContext,
    type: OscillatorType,
    startFreq: number,
    endFreq: number,
    start: number,
    duration: number,
    volume: number,
    attack = 0.006,
  ): void {
    if (!this.master) return;
    const t0 = ctx.currentTime + start;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, startFreq), t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t0 + duration);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, volume), t0 + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + duration + 0.02);
  }

  private noise(
    ctx: AudioContext,
    start: number,
    duration: number,
    volume: number,
    filterType: BiquadFilterType,
    startFreq: number,
    endFreq = startFreq,
    q = 1,
  ): void {
    if (!this.master || !this.noiseBuffer) return;
    const t0 = ctx.currentTime + start;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(Math.max(40, startFreq), t0);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), t0 + duration);
    filter.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, volume), t0 + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    const offset = Math.random() * Math.max(0.01, (this.noiseBuffer.duration - duration - 0.02));
    src.start(t0, offset, duration + 0.02);
    src.stop(t0 + duration + 0.02);
  }

  /** Plays a synthesized effect. Returns false when muted or unavailable. */
  play(name: SfxName): boolean {
    if (!this.enabled) return false;
    const ctx = this.ensureContext();
    if (!ctx || !this.master) return false;
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const minGap = name === 'levelup' ? 120 : 24;
    if (now - (this.lastPlayedAt[name] ?? -Infinity) < minGap) return false;
    this.lastPlayedAt[name] = now;
    this.stats.lastPlayed = name;
    this.stats.playCount += 1;
    this.stats.byName[name] = (this.stats.byName[name] ?? 0) + 1;

    switch (name) {
      case 'swing':
        // Fast filtered air whoosh.
        this.noise(ctx, 0, 0.19, 0.42, 'bandpass', 1500, 340, 1.3);
        this.tone(ctx, 'sine', 170, 78, 0, 0.16, 0.12);
        break;
      case 'parry':
        // Bright metallic ping with two shimmering partials.
        this.tone(ctx, 'sine', 1760, 1700, 0, 0.32, 0.32, 0.002);
        this.tone(ctx, 'triangle', 2637, 2520, 0, 0.26, 0.16, 0.002);
        this.tone(ctx, 'sine', 3520, 3400, 0, 0.18, 0.09, 0.002);
        this.noise(ctx, 0, 0.05, 0.18, 'highpass', 3400, 3400, 0.7);
        break;
      case 'bow':
        // Bowstring twang.
        this.tone(ctx, 'triangle', 235, 105, 0, 0.2, 0.34, 0.003);
        this.tone(ctx, 'sawtooth', 150, 82, 0, 0.14, 0.12, 0.003);
        this.noise(ctx, 0, 0.06, 0.2, 'highpass', 1900, 1200, 0.8);
        break;
      case 'arrowHit':
        // Dull thud plus a short wooden tick.
        this.noise(ctx, 0, 0.09, 0.36, 'lowpass', 820, 240, 0.9);
        this.tone(ctx, 'triangle', 190, 85, 0, 0.08, 0.22, 0.003);
        this.noise(ctx, 0, 0.025, 0.14, 'highpass', 2500, 2500, 0.8);
        break;
      case 'chop':
        // Axe biting into wood.
        this.noise(ctx, 0, 0.11, 0.38, 'bandpass', 720, 460, 1.2);
        this.tone(ctx, 'triangle', 165, 82, 0, 0.1, 0.25, 0.003);
        break;
      case 'pick':
        // Pickaxe clink against ore.
        this.tone(ctx, 'triangle', 1380, 1280, 0, 0.14, 0.25, 0.002);
        this.tone(ctx, 'square', 2050, 1920, 0, 0.09, 0.09, 0.002);
        this.noise(ctx, 0, 0.035, 0.18, 'highpass', 2800, 2800, 0.9);
        break;
      case 'splash':
        // Water splash with a bubbly rise.
        this.noise(ctx, 0, 0.34, 0.34, 'lowpass', 1700, 420, 0.8);
        this.noise(ctx, 0.02, 0.2, 0.18, 'bandpass', 900, 2400, 1.1);
        this.tone(ctx, 'sine', 520, 980, 0.04, 0.16, 0.08, 0.01);
        break;
      case 'coin':
        // Two bright coin chinks.
        this.tone(ctx, 'triangle', 1568, 1568, 0, 0.09, 0.24, 0.002);
        this.tone(ctx, 'triangle', 2093, 2093, 0.075, 0.16, 0.22, 0.002);
        this.tone(ctx, 'sine', 3136, 3136, 0.08, 0.12, 0.07, 0.002);
        break;
      case 'levelup': {
        // Rising celebratory arpeggio.
        const notes: Array<[number, number]> = [
          [523.25, 0],
          [659.25, 0.085],
          [783.99, 0.17],
          [1046.5, 0.255],
          [1318.5, 0.36],
        ];
        for (const [freq, delay] of notes) {
          this.tone(ctx, 'triangle', freq, freq, delay, 0.34, 0.22, 0.006);
          this.tone(ctx, 'sine', freq * 2, freq * 2, delay, 0.22, 0.07, 0.004);
        }
        this.noise(ctx, 0.3, 0.32, 0.08, 'highpass', 3800, 5200, 0.8);
        break;
      }
    }
    return true;
  }
}
