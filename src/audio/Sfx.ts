// Synthesized Web Audio sound effects, proximity ambience and optional music.
// The AudioContext is created lazily on the first click or keypress.

export type SfxName =
  | 'swing'
  | 'parry'
  | 'clash'
  | 'bow'
  | 'arrowHit'
  | 'magic'
  | 'hit'
  | 'bossSlam'
  | 'chop'
  | 'pick'
  | 'anvil'
  | 'sizzle'
  | 'splash'
  | 'bite'
  | 'shear'
  | 'coin'
  | 'uiClick'
  | 'potion'
  | 'quest'
  | 'questDone'
  | 'levelup';

export interface AmbienceSnapshot {
  x: number;
  z: number;
  zone: string | null;
  waterDist: number;
  fireDist: number;
  inDungeon: boolean;
  robot: boolean;
  bossActive: boolean;
}

export type MusicTrack = 'village' | 'woods' | 'dungeon' | 'boss' | 'iron_lattice';
const MUSIC_TRACKS: MusicTrack[] = ['village', 'woods', 'dungeon', 'boss', 'iron_lattice'];

const STORAGE_KEY = 'wayward-reach:sound';
const MIX_KEY = 'wayward-reach:audio-mix';
const MUTE_KEY = 'wayward-reach:audio-muted';

interface SfxStats {
  lastPlayed: SfxName | null;
  playCount: number;
  byName: Partial<Record<SfxName, number>>;
}

interface AmbientNodes {
  water: GainNode;
  fireRumble: GainNode;
  fireCrackle: GainNode;
  wind: GainNode;
  cavern: GainNode;
  hum: GainNode;
  bird: GainNode;
}

export class Sfx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private ambienceBus: GainNode | null = null;
  private ambient: AmbientNodes | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private unlockInstalled = false;
  private lastPlayedAt: Partial<Record<SfxName, number>> = {};
  private pitchMul = 1;
  private mixLoaded = false;
  private lastAmbienceAt = 0;
  private lastSnapshot: AmbienceSnapshot | null = null;
  private nextCrackleAt = 0;
  private nextBirdAt = 0;
  private musicTracks: Partial<Record<MusicTrack, HTMLAudioElement>> = {};
  private activeMusic: MusicTrack | null = null;
  private musicProbed = false;
  readonly stats: SfxStats = { lastPlayed: null, playCount: 0, byName: {} };

  enabled: boolean;
  muted = false;
  masterVolume = 0.8;
  musicVolume = 0.7;
  sfxVolume = 0.85;

  constructor() {
    this.enabled = this.readPreference();
    this.readMix();
  }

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

  private readMix(): void {
    if (this.mixLoaded) return;
    this.mixLoaded = true;
    try {
      const raw = localStorage.getItem(MIX_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<{ master: number; music: number; sfx: number }>;
        if (typeof parsed.master === 'number') this.masterVolume = Math.min(1, Math.max(0, parsed.master));
        if (typeof parsed.music === 'number') this.musicVolume = Math.min(1, Math.max(0, parsed.music));
        if (typeof parsed.sfx === 'number') this.sfxVolume = Math.min(1, Math.max(0, parsed.sfx));
      }
      this.muted = localStorage.getItem(MUTE_KEY) === 'on';
    } catch {
      // Ignore unavailable storage.
    }
  }

  private writeMix(): void {
    try {
      localStorage.setItem(MIX_KEY, JSON.stringify({ master: this.masterVolume, music: this.musicVolume, sfx: this.sfxVolume }));
      localStorage.setItem(MUTE_KEY, this.muted ? 'on' : 'off');
    } catch {
      // Ignore unavailable storage.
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

  setMuted(muted: boolean): void {
    this.muted = Boolean(muted);
    this.writeMix();
    this.applyMix();
    if (!this.muted && this.enabled) this.ensureContext();
  }

  toggleMuted(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  setVolume(kind: 'master' | 'music' | 'sfx', value: number): void {
    const clamped = Math.min(1, Math.max(0, value));
    if (kind === 'master') this.masterVolume = clamped;
    else if (kind === 'music') this.musicVolume = clamped;
    else this.sfxVolume = clamped;
    this.writeMix();
    this.applyMix();
  }

  private applyMix(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.master) {
      const target = this.muted ? 0.0001 : Math.max(0.0001, this.masterVolume * 0.42);
      this.master.gain.setTargetAtTime(target, now, 0.025);
    }
    if (this.sfxBus) {
      this.sfxBus.gain.setTargetAtTime(this.enabled ? Math.max(0.0001, this.sfxVolume) : 0.0001, now, 0.02);
    }
  }

  get contextState(): string {
    return this.ctx ? this.ctx.state : 'uninitialized';
  }

  get loadedMusicTracks(): MusicTrack[] {
    return MUSIC_TRACKS.filter((track) => Boolean(this.musicTracks[track]));
  }

  /** Call once at startup. The context itself is only built after a real gesture. */
  installUnlock(): void {
    if (this.unlockInstalled || typeof window === 'undefined') return;
    this.unlockInstalled = true;
    const unlock = () => {
      if (!this.enabled && !this.muted) {
        // Even with SFX disabled the ambience/music mix can still be desired; keep unlock cheap.
      }
      this.ensureContext();
      this.pickMusic(this.lastSnapshot);
      this.resumeMusic();
    };
    window.addEventListener('pointerdown', unlock, { capture: true, passive: true });
    window.addEventListener('touchstart', unlock, { capture: true, passive: true });
    window.addEventListener('keydown', unlock, { capture: true });
    this.probeMusic();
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
      master.gain.value = this.muted ? 0.0001 : Math.max(0.0001, this.masterVolume * 0.42);
      master.connect(this.ctx.destination);
      this.master = master;
      const sfxBus = this.ctx.createGain();
      sfxBus.gain.value = this.enabled ? Math.max(0.0001, this.sfxVolume) : 0.0001;
      sfxBus.connect(master);
      this.sfxBus = sfxBus;
      const ambienceBus = this.ctx.createGain();
      ambienceBus.gain.value = 1;
      ambienceBus.connect(master);
      this.ambienceBus = ambienceBus;
      this.noiseBuffer = this.createNoiseBuffer(this.ctx, 2);
      this.buildAmbience(this.ctx);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {
        // Some browsers reject resume until the next gesture; the unlock listener retries.
      });
    }
    return this.ctx;
  }

  private createNoiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
    const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    // Pink-ish noise (Paul Kellet style filter) gives a softer water/wind wash than white noise.
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + white * 0.099046;
      b1 = 0.963 * b1 + white * 0.2965164;
      b2 = 0.57 * b2 + white * 1.0526913;
      data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.1848) * 0.22));
    }
    return buffer;
  }

  private makeLoop(ctx: AudioContext, destination: AudioNode, filterType: BiquadFilterType, freq: number, q: number): GainNode {
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.value = freq;
    filter.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.value = 0.0001;
    src.connect(filter);
    filter.connect(gain);
    gain.connect(destination);
    try {
      src.start(0, Math.random() * 1.6);
    } catch {
      // Start can fail in unusual browser states; ambience stays silent instead of erroring.
    }
    return gain;
  }

  private buildAmbience(ctx: AudioContext): void {
    const bus = this.ambienceBus;
    if (!bus) return;
    const water = this.makeLoop(ctx, bus, 'bandpass', 760, 0.45);
    const fireRumble = this.makeLoop(ctx, bus, 'lowpass', 170, 0.6);
    const fireCrackle = ctx.createGain();
    fireCrackle.gain.value = 1;
    fireCrackle.connect(bus);
    const wind = this.makeLoop(ctx, bus, 'bandpass', 460, 0.55);
    const cavern = this.makeLoop(ctx, bus, 'lowpass', 240, 0.4);
    const delay = ctx.createDelay(1);
    delay.delayTime.value = 0.36;
    const feedback = ctx.createGain();
    feedback.gain.value = 0.32;
    cavern.connect(delay);
    delay.connect(feedback);
    feedback.connect(delay);
    delay.connect(bus);
    const hum = ctx.createGain();
    hum.gain.value = 0.0001;
    const humOsc = ctx.createOscillator();
    humOsc.type = 'triangle';
    humOsc.frequency.value = 55;
    const humOsc2 = ctx.createOscillator();
    humOsc2.type = 'sine';
    humOsc2.frequency.value = 110.5;
    const humFilter = ctx.createBiquadFilter();
    humFilter.type = 'lowpass';
    humFilter.frequency.value = 230;
    humOsc.connect(humFilter);
    humOsc2.connect(humFilter);
    humFilter.connect(hum);
    hum.connect(bus);
    try {
      humOsc.start();
      humOsc2.start();
    } catch {
      // Ignore unavailable oscillator start.
    }
    const bird = ctx.createGain();
    bird.gain.value = 1;
    bird.connect(bus);
    this.ambient = { water, fireRumble, fireCrackle, wind, cavern, hum, bird };
  }

  private probeMusic(): void {
    if (this.musicProbed || typeof fetch !== 'function' || typeof Audio === 'undefined') return;
    this.musicProbed = true;
    for (const track of MUSIC_TRACKS) {
      const tryExt = (ext: 'mp3' | 'ogg') => {
        const url = `/audio/music/${track}.${ext}`;
        void fetch(url, { method: 'HEAD' })
          .then((res) => {
            const type = (res.headers.get('content-type') ?? '').toLowerCase();
            if (!res.ok || !(type.startsWith('audio/') || type.includes('mpeg') || type.includes('ogg'))) return;
            if (this.musicTracks[track]) return;
            const el = new Audio(url);
            el.loop = true;
            el.preload = 'auto';
            el.volume = 0;
            this.musicTracks[track] = el;
            this.pickMusic(this.lastSnapshot);
            this.resumeMusic();
          })
          .catch(() => {
            // Optional music is absent; procedural audio continues without errors.
          });
      };
      tryExt('mp3');
      tryExt('ogg');
    }
  }

  private pickMusic(snapshot: AmbienceSnapshot | null): MusicTrack {
    let chosen: MusicTrack = 'village';
    if (snapshot?.bossActive) chosen = 'boss';
    else if (snapshot?.robot) chosen = 'iron_lattice';
    else if (snapshot?.inDungeon) chosen = 'dungeon';
    else {
      const zone = snapshot?.zone ?? null;
      if (zone === 'woods' || zone === 'fen') chosen = 'woods';
      else if (zone === 'quarry' || zone === 'summit') chosen = 'dungeon';
    }
    this.activeMusic = chosen;
    return chosen;
  }

  private resumeMusic(): void {
    if (!this.activeMusic) return;
    const el = this.musicTracks[this.activeMusic];
    if (el && el.paused && !this.muted && this.musicVolume > 0) {
      void el.play().catch(() => {
        // Autoplay is still locked until the next gesture.
      });
    }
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
    const bus = this.sfxBus;
    if (!bus) return;
    const p = this.pitchMul;
    const t0 = ctx.currentTime + start;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, startFreq * p), t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq * p), t0 + duration);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, volume), t0 + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(gain);
    gain.connect(bus);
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
    const bus = this.sfxBus;
    if (!bus || !this.noiseBuffer) return;
    const p = this.pitchMul;
    const t0 = ctx.currentTime + start;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(Math.max(40, startFreq * p), t0);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq * p), t0 + duration);
    filter.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, volume), t0 + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(bus);
    const offset = Math.random() * Math.max(0.01, (this.noiseBuffer.duration - duration - 0.02));
    src.start(t0, offset, duration + 0.02);
    src.stop(t0 + duration + 0.02);
  }

  /** Plays a synthesized effect. Returns false when muted or unavailable. */
  play(name: SfxName): boolean {
    if (!this.enabled) return false;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus) return false;
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const minGap = name === 'levelup' ? 120 : 24;
    if (now - (this.lastPlayedAt[name] ?? -Infinity) < minGap) return false;
    this.lastPlayedAt[name] = now;
    this.stats.lastPlayed = name;
    this.stats.playCount += 1;
    this.stats.byName[name] = (this.stats.byName[name] ?? 0) + 1;
    // Slight randomized pitch (±6%) keeps repeated swings, chops and clicks fresh.
    this.pitchMul = 0.94 + Math.random() * 0.12;

    switch (name) {
      case 'swing':
        // Fast filtered air whoosh.
        this.noise(ctx, 0, 0.19, 0.42, 'bandpass', 1500, 340, 1.3);
        this.tone(ctx, 'sine', 170, 78, 0, 0.16, 0.12);
        break;
      case 'parry':
        this.tone(ctx, 'sine', 1760, 1700, 0, 0.32, 0.32, 0.002);
        this.tone(ctx, 'triangle', 2637, 2520, 0, 0.26, 0.16, 0.002);
        this.tone(ctx, 'sine', 3520, 3400, 0, 0.18, 0.09, 0.002);
        this.noise(ctx, 0, 0.05, 0.18, 'highpass', 3400, 3400, 0.7);
        break;
      case 'clash':
        // Metallic blade clash with a short bright ring.
        this.noise(ctx, 0, 0.07, 0.3, 'highpass', 2400, 1800, 0.9);
        this.tone(ctx, 'triangle', 1280, 1180, 0, 0.24, 0.22, 0.002);
        this.tone(ctx, 'sine', 2140, 1960, 0.01, 0.2, 0.14, 0.002);
        this.tone(ctx, 'sawtooth', 640, 520, 0, 0.05, 0.08, 0.002);
        break;
      case 'bow':
        this.tone(ctx, 'triangle', 235, 105, 0, 0.2, 0.34, 0.003);
        this.tone(ctx, 'sawtooth', 150, 82, 0, 0.14, 0.12, 0.003);
        this.noise(ctx, 0, 0.06, 0.2, 'highpass', 1900, 1200, 0.8);
        break;
      case 'arrowHit':
        this.noise(ctx, 0, 0.09, 0.36, 'lowpass', 820, 240, 0.9);
        this.tone(ctx, 'triangle', 190, 85, 0, 0.08, 0.22, 0.003);
        this.noise(ctx, 0, 0.025, 0.14, 'highpass', 2500, 2500, 0.8);
        break;
      case 'magic':
        // Shimmering spell arpeggio with an airy tail.
        this.tone(ctx, 'sine', 660, 1320, 0, 0.26, 0.18, 0.01);
        this.tone(ctx, 'triangle', 990, 1980, 0.04, 0.24, 0.1, 0.01);
        this.tone(ctx, 'sine', 1480, 2960, 0.08, 0.22, 0.08, 0.01);
        this.noise(ctx, 0, 0.28, 0.1, 'bandpass', 3200, 5200, 2.2);
        break;
      case 'hit':
        // Monster hit grunt: short noisy body with a low throaty drop.
        this.noise(ctx, 0, 0.12, 0.32, 'bandpass', 560, 260, 1.4);
        this.tone(ctx, 'sawtooth', 150, 84, 0, 0.13, 0.18, 0.004);
        break;
      case 'bossSlam':
        // Heavy bass thud with a rubble tail.
        this.tone(ctx, 'sine', 86, 36, 0, 0.42, 0.42, 0.004);
        this.noise(ctx, 0, 0.36, 0.34, 'lowpass', 420, 110, 0.9);
        this.noise(ctx, 0.04, 0.18, 0.12, 'bandpass', 1100, 420, 1.1);
        break;
      case 'chop':
        this.noise(ctx, 0, 0.11, 0.38, 'bandpass', 720, 460, 1.2);
        this.tone(ctx, 'triangle', 165, 82, 0, 0.1, 0.25, 0.003);
        break;
      case 'pick':
        this.tone(ctx, 'triangle', 1380, 1280, 0, 0.14, 0.25, 0.002);
        this.tone(ctx, 'square', 2050, 1920, 0, 0.09, 0.09, 0.002);
        this.noise(ctx, 0, 0.035, 0.18, 'highpass', 2800, 2800, 0.9);
        break;
      case 'anvil':
        // Hammer on hot iron: bright inharmonic ring.
        this.tone(ctx, 'triangle', 1240, 1160, 0, 0.38, 0.26, 0.002);
        this.tone(ctx, 'sine', 1880, 1770, 0, 0.3, 0.16, 0.002);
        this.tone(ctx, 'sine', 2660, 2500, 0, 0.22, 0.09, 0.002);
        this.noise(ctx, 0, 0.05, 0.22, 'highpass', 2600, 2000, 0.8);
        break;
      case 'sizzle':
        this.noise(ctx, 0, 0.42, 0.26, 'highpass', 3400, 5200, 0.7);
        this.noise(ctx, 0.04, 0.22, 0.15, 'bandpass', 2200, 3800, 1.4);
        break;
      case 'splash':
        this.noise(ctx, 0, 0.34, 0.34, 'lowpass', 1700, 420, 0.8);
        this.noise(ctx, 0.02, 0.2, 0.18, 'bandpass', 900, 2400, 1.1);
        this.tone(ctx, 'sine', 520, 980, 0.04, 0.16, 0.08, 0.01);
        break;
      case 'bite':
        this.noise(ctx, 0, 0.2, 0.3, 'bandpass', 1200, 460, 1.0);
        this.tone(ctx, 'triangle', 880, 1320, 0, 0.09, 0.26, 0.003);
        this.tone(ctx, 'sine', 1320, 1760, 0.09, 0.13, 0.2, 0.004);
        break;
      case 'shear':
        this.noise(ctx, 0, 0.035, 0.28, 'highpass', 3600, 4200, 0.9);
        this.noise(ctx, 0.08, 0.035, 0.24, 'highpass', 3000, 3900, 0.9);
        this.tone(ctx, 'triangle', 2400, 1900, 0, 0.04, 0.08, 0.002);
        break;
      case 'coin':
        this.tone(ctx, 'triangle', 1568, 1568, 0, 0.09, 0.24, 0.002);
        this.tone(ctx, 'triangle', 2093, 2093, 0.075, 0.16, 0.22, 0.002);
        this.tone(ctx, 'sine', 3136, 3136, 0.08, 0.12, 0.07, 0.002);
        break;
      case 'uiClick':
        this.tone(ctx, 'square', 760, 660, 0, 0.045, 0.12, 0.002);
        break;
      case 'potion':
        this.tone(ctx, 'sine', 210, 130, 0, 0.14, 0.26, 0.01);
        this.tone(ctx, 'sine', 250, 150, 0.17, 0.16, 0.22, 0.01);
        this.noise(ctx, 0.02, 0.24, 0.07, 'lowpass', 600, 260, 0.8);
        break;
      case 'quest':
        // Warm two-note horn for quest accepted/completed.
        this.tone(ctx, 'triangle', 196, 196, 0, 0.42, 0.26, 0.04);
        this.tone(ctx, 'sawtooth', 293.7, 293.7, 0.16, 0.46, 0.1, 0.05);
        this.tone(ctx, 'sine', 392, 392, 0.16, 0.4, 0.08, 0.05);
        break;
      case 'questDone':
        this.tone(ctx, 'triangle', 261.6, 261.6, 0, 0.36, 0.24, 0.04);
        this.tone(ctx, 'triangle', 392, 392, 0.14, 0.42, 0.24, 0.04);
        this.tone(ctx, 'sine', 523.3, 523.3, 0.28, 0.44, 0.14, 0.04);
        break;
      case 'levelup': {
        // Iconic ascending 4-note fanfare.
        const notes: Array<[number, number]> = [
          [523.25, 0],
          [659.25, 0.11],
          [783.99, 0.22],
          [1046.5, 0.33],
        ];
        for (const [freq, delay] of notes) {
          this.tone(ctx, 'square', freq, freq, delay, 0.3, 0.13, 0.004);
          this.tone(ctx, 'triangle', freq, freq, delay, 0.4, 0.24, 0.006);
          this.tone(ctx, 'sine', freq * 2, freq * 2, delay, 0.26, 0.08, 0.004);
        }
        this.noise(ctx, 0.36, 0.36, 0.1, 'highpass', 3800, 5200, 0.8);
        break;
      }
    }
    this.pitchMul = 1;
    return true;
  }

  /** Updates proximity ambience and music crossfades. Safe to call every frame. */
  updateAmbience(snapshot: AmbienceSnapshot): void {
    this.lastSnapshot = snapshot;
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (nowMs - this.lastAmbienceAt < 90) return;
    this.lastAmbienceAt = nowMs;
    this.pickMusic(snapshot);
    if (!this.ctx || !this.ambient || !this.master) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const amb = this.ambient;

    const waterProx = Math.min(1, Math.max(0, 1 - snapshot.waterDist / 14));
    const fireProx = Math.min(1, Math.max(0, 1 - snapshot.fireDist / 12));
    const inCavern = snapshot.inDungeon || snapshot.zone === 'quarry' || snapshot.zone === 'robot';
    const forest = snapshot.zone === 'woods' || snapshot.zone === 'fen' || snapshot.zone === 'village';
    const windTarget = snapshot.robot ? 0.015 : inCavern ? 0.045 : forest ? 0.1 : 0.06;
    const waterTarget = (waterProx * waterProx) * 0.55;
    const fireTarget = Math.pow(fireProx, 1.4) * 0.36;
    const cavernTarget = inCavern ? 0.16 : 0;
    const humTarget = snapshot.robot ? 0.14 : 0;
    amb.water.gain.setTargetAtTime(Math.max(0.0001, waterTarget), now, 0.18);
    amb.wind.gain.setTargetAtTime(Math.max(0.0001, windTarget), now, 0.5);
    amb.fireRumble.gain.setTargetAtTime(Math.max(0.0001, fireTarget), now, 0.14);
    amb.cavern.gain.setTargetAtTime(Math.max(0.0001, cavernTarget), now, 0.4);
    amb.hum.gain.setTargetAtTime(Math.max(0.0001, humTarget), now, 0.35);

    // Randomized crisp ember pops while near a fire source.
    if (fireProx > 0.04 && now >= this.nextCrackleAt) {
      this.nextCrackleAt = now + 0.12 + Math.random() * 0.55;
      this.firePop(ctx, amb.fireCrackle, now + 0.02, fireProx);
      if (Math.random() < 0.35) this.firePop(ctx, amb.fireCrackle, now + 0.12 + Math.random() * 0.2, fireProx * 0.7);
    }

    // Occasional high bird chirps in Emberwood & Whispering Woods.
    const birdsAllowed = snapshot.zone === 'village' || snapshot.zone === 'woods' || snapshot.zone === 'fen' || snapshot.zone === 'wilderness';
    if (birdsAllowed && now >= this.nextBirdAt) {
      this.nextBirdAt = now + 2.4 + Math.random() * 4.8;
      this.birdChirp(ctx, amb.bird, now + 0.05);
    }

    // Optional external music crossfade by zone/boss state.
    const masterScale = this.muted ? 0 : this.masterVolume * 0.42;
    const activeEl = this.activeMusic ? this.musicTracks[this.activeMusic] : null;
    const wantPlay = Boolean(activeEl && this.musicVolume > 0.001 && !this.muted);
    if (wantPlay && activeEl && activeEl.paused) {
      void activeEl.play().catch(() => {});
    }
    for (const track of MUSIC_TRACKS) {
      const el = this.musicTracks[track];
      if (!el) continue;
      const target = track === this.activeMusic ? this.musicVolume * masterScale * 1.1 : 0;
      el.volume = Math.min(1, Math.max(0, el.volume + (target - el.volume) * 0.12));
      if (el !== activeEl && el.volume < 0.005 && !el.paused) el.pause();
    }
  }

  private firePop(ctx: AudioContext, dest: AudioNode, at: number, strength: number): void {
    if (!this.noiseBuffer) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1400 + Math.random() * 2600;
    filter.Q.value = 2 + Math.random() * 3;
    const gain = ctx.createGain();
    const peak = Math.max(0.0002, 0.09 + Math.random() * 0.16 * strength);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(peak, at + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.035 + Math.random() * 0.07);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    src.start(at, Math.random(), 0.16);
  }

  private birdChirp(ctx: AudioContext, dest: AudioNode, at: number): void {
    const base = 2100 + Math.random() * 1600;
    const notes = 2 + Math.floor(Math.random() * 2);
    for (let i = 0; i < notes; i++) {
      const t0 = at + i * 0.11;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(base * (0.9 + i * 0.08), t0);
      osc.frequency.exponentialRampToValueAtTime(base * (1.28 + i * 0.05), t0 + 0.07);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(0.045, t0 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.09);
      osc.connect(gain);
      gain.connect(dest);
      osc.start(t0);
      osc.stop(t0 + 0.11);
    }
  }
}
