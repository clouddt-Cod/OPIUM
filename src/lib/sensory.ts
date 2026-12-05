export interface SalonTrack {
  id: string;
  title: string;
  src: string;
  /** Per-track loudness calibration factor (measured RMS + presence trim) */
  gain: number;
}

export const SALON_TRACKS: SalonTrack[] = [
  {
    id: 'desolate-slow',
    title: 'Desolate (Slowed)',
    src: '/audio/desolate-slow.mp3',
    // Calm felt-piano baseline (-20.5 dB mean)
    gain: 0.95,
  },
  {
    id: 'days-and-nights',
    title: 'Days and Nights',
    src: '/audio/days-and-nights.mp3',
    // Automatically stepped down while playing so its richer midrange stays whisper-calm
    gain: 0.36,
  },
  {
    id: 'private-gallery-hours',
    title: 'Private Gallery Hours',
    src: '/audio/private-gallery-hours.mp3',
    gain: 0.42,
  },
  {
    id: 'midday-at-the-gallery',
    title: 'Midday at the Gallery',
    src: '/audio/midday-at-the-gallery.mp3',
    gain: 0.42,
  },
];

export type AudioPreset = 'quiet' | 'lounge' | 'cinema';

export const AUDIO_LEVEL_PRESETS: Array<{ id: AudioPreset; label: string; volume: number }> = [
  { id: 'quiet', label: 'Quiet', volume: 0.22 },
  { id: 'lounge', label: 'Lounge', volume: 0.34 },
  { id: 'cinema', label: 'Cinema', volume: 0.5 },
];

export interface GalleryAudioSnapshot {
  initialized: boolean;
  playing: boolean;
  muted: boolean;
  trackIndex: number;
  track: SalonTrack;
  trackTitle: string;
  transitioning: boolean;
  masterVolume: number;
}

type AudioListener = (snapshot: GalleryAudioSnapshot) => void;

const MUTE_STORAGE_KEY = 'opium_audio_muted_v1';
const VOLUME_STORAGE_KEY = 'opium_audio_level_v1';
const DEFAULT_MASTER_VOLUME = 0.22;
const INITIAL_BLOOM_MS = 2600;
const MANUAL_DIP_MS = 420;
const MANUAL_BREATH_MS = 120;
const MANUAL_BLOOM_MS = 1500;
const TAIL_FADE_LEAD_SECONDS = 3.2;
const TAIL_FADE_MS = 2800;
const REEL_BREATH_MS = 550;

/** Perceptual dB dimmer curve so audio emerges imperceptibly from silence */
function applyPerceptualTaper(linearGain: number): number {
  const clamped = Math.max(0, Math.min(1, linearGain));
  return Math.pow(clamped, 2.15);
}

/** Generate a zero-asset 1.4s velvet room impulse response buffer for warm acoustics */
function buildVelvetRoomImpulse(ctx: AudioContext): AudioBuffer {
  const durationSec = 1.4;
  const length = Math.floor(ctx.sampleRate * durationSec);
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch += 1) {
    const data = buffer.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < length; i += 1) {
      const progress = i / length;
      const envelope = Math.pow(1 - progress, 3.4) * Math.min(1, i / (ctx.sampleRate * 0.015));
      const white = Math.random() * 2 - 1;
      // Warm analog single-pole absorption so tails never sound metallic
      lp = lp * 0.72 + white * 0.28;
      data[i] = lp * envelope * 0.36;
    }
  }
  return buffer;
}

class SensoryEngine {
  private lastTick = 0;

  // Web Audio Mastering Chain + HTMLAudio fallback for zero-glitch iOS & Desktop audio
  private audio: HTMLAudioElement | null = null;
  private audioCtx: AudioContext | null = null;
  private sourceNode: MediaElementAudioSourceNode | null = null;
  private masterGainNode: GainNode | null = null;
  private analyserNode: AnalyserNode | null = null;
  private analyserBins: Uint8Array<ArrayBuffer> | null = null;
  private webAudioActive = false;

  private trackIndex = 0;
  private initialized = false;
  private playing = false;
  private muted = false;
  private transitioning = false;
  private focusDucked = false;
  private masterVolume = DEFAULT_MASTER_VOLUME;
  private currentLinearVol = 0;
  private pausedByVisibility = false;
  private unlockAttached = false;
  private rafId: number | null = null;
  private breathRafId: number | null = null;
  private smoothedBreath = 0;
  private rampDoneTimer: number | null = null;
  private breathTimer: number | null = null;
  private monitorTimer: number | null = null;
  private listeners = new Set<AudioListener>();
  private cleanupListeners: Array<() => void> = [];

  private isTouchDevice(): boolean {
    if (typeof window === 'undefined') return false;
    return window.matchMedia?.('(pointer: coarse)').matches ?? 'ontouchstart' in window;
  }

  private vibrate(pattern: number | number[]) {
    if (!this.isTouchDevice()) return;
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(pattern);
      } catch {
        // Ignore browser vibration restrictions
      }
    }
  }

  public hapticDetent() {
    this.vibrate(6);
  }

  public hapticStep() {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (now - this.lastTick < 42) return;
    this.lastTick = now;
    this.vibrate(4);
  }

  public hapticInspect() {
    this.vibrate([8, 22, 12]);
  }

  public hapticDisc() {
    this.vibrate([10, 18, 6]);
  }

  public hapticFlip() {
    this.vibrate(8);
  }

  private readSavedMute(): boolean {
    if (typeof window === 'undefined') return false;
    try {
      return window.localStorage.getItem(MUTE_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  }

  private persistMute(muted: boolean) {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(MUTE_STORAGE_KEY, muted ? '1' : '0');
    } catch {
      // Ignore storage errors in private mode
    }
  }

  private readSavedVolume(): number {
    if (typeof window === 'undefined') return DEFAULT_MASTER_VOLUME;
    try {
      const raw = Number.parseFloat(window.localStorage.getItem(VOLUME_STORAGE_KEY) ?? '');
      if (Number.isFinite(raw) && raw >= 0.08 && raw <= 0.85) {
        return raw;
      }
      return DEFAULT_MASTER_VOLUME;
    } catch {
      return DEFAULT_MASTER_VOLUME;
    }
  }

  private persistVolume(volume: number) {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(VOLUME_STORAGE_KEY, volume.toFixed(2));
    } catch {
      // Ignore storage errors
    }
  }

  private targetTrackGain(index: number): number {
    const track = SALON_TRACKS[index] ?? SALON_TRACKS[0];
    const duckMultiplier = this.focusDucked ? 0.72 : 1;
    return Math.max(0, Math.min(1, this.masterVolume * track.gain * duckMultiplier));
  }

  public getState(): GalleryAudioSnapshot {
    const track = SALON_TRACKS[this.trackIndex] ?? SALON_TRACKS[0];
    return {
      initialized: this.initialized,
      playing: this.playing,
      muted: this.muted,
      trackIndex: this.trackIndex,
      track,
      trackTitle: track.title,
      transitioning: this.transitioning,
      masterVolume: this.masterVolume,
    };
  }

  public subscribe(listener: AudioListener): () => void {
    this.listeners.add(listener);
    listener(this.getState());
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit() {
    const snapshot = this.getState();
    for (const listener of this.listeners) {
      listener(snapshot);
    }
  }

  private ensureAudio(): HTMLAudioElement | null {
    if (typeof Audio === 'undefined') return null;
    if (!this.audio) {
      const el = new Audio();
      el.preload = 'auto';
      el.loop = false;
      el.crossOrigin = 'anonymous';
      el.volume = 0;
      this.audio = el;
    }
    return this.audio;
  }

  /** Lazily wires HTMLAudioElement -> Low-Shelf -> Felt High-Shelf -> Dry/Velvet Room Convolver -> Glue Compressor -> Master Gain -> Analyser */
  private ensureMasteringGraph(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const el = this.ensureAudio();
    if (!el) return null;
    if (this.audioCtx && this.webAudioActive) return this.audioCtx;

    const AudioCtxCtor =
      window.AudioContext ??
      (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtxCtor) return null;

    try {
      const ctx = this.audioCtx ?? new AudioCtxCtor();
      this.audioCtx = ctx;

      if (!this.sourceNode) {
        this.sourceNode = ctx.createMediaElementSource(el);

        const lowWarmth = ctx.createBiquadFilter();
        lowWarmth.type = 'lowshelf';
        lowWarmth.frequency.value = 110;
        lowWarmth.gain.value = 1.8;

        const feltAir = ctx.createBiquadFilter();
        feltAir.type = 'highshelf';
        feltAir.frequency.value = 7500;
        feltAir.gain.value = -2.4;

        const dryGain = ctx.createGain();
        dryGain.gain.value = 0.91;

        const preDelay = ctx.createDelay(0.1);
        preDelay.delayTime.value = 0.018;

        const wetTone = ctx.createBiquadFilter();
        wetTone.type = 'lowpass';
        wetTone.frequency.value = 2600;

        const convolver = ctx.createConvolver();
        convolver.buffer = buildVelvetRoomImpulse(ctx);

        const wetGain = ctx.createGain();
        wetGain.gain.value = 0.09;

        const glueCompressor = ctx.createDynamicsCompressor();
        glueCompressor.threshold.value = -16;
        glueCompressor.knee.value = 18;
        glueCompressor.ratio.value = 2.4;
        glueCompressor.attack.value = 0.02;
        glueCompressor.release.value = 0.25;

        const masterGain = ctx.createGain();
        masterGain.gain.value = applyPerceptualTaper(this.currentLinearVol);

        const analyser = ctx.createAnalyser();
        analyser.fftSize = 64;
        analyser.smoothingTimeConstant = 0.85;

        this.sourceNode.connect(lowWarmth);
        lowWarmth.connect(feltAir);

        feltAir.connect(dryGain);
        dryGain.connect(glueCompressor);

        feltAir.connect(preDelay);
        preDelay.connect(wetTone);
        wetTone.connect(convolver);
        convolver.connect(wetGain);
        wetGain.connect(glueCompressor);

        glueCompressor.connect(masterGain);
        masterGain.connect(analyser);
        analyser.connect(ctx.destination);

        this.masterGainNode = masterGain;
        this.analyserNode = analyser;
        this.analyserBins = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
      }

      // iOS Safari treats el.volume as read-only; keep el.volume at 1 and attenuate cleanly via masterGainNode
      el.volume = 1;
      this.webAudioActive = true;
      return ctx;
    } catch {
      this.webAudioActive = false;
      return null;
    }
  }

  private async resumeAudioContextIfNeeded() {
    const ctx = this.ensureMasteringGraph();
    if (ctx && ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch {
        // Ignore resume failure outside direct gesture
      }
    }
  }

  private startBreathMeter() {
    if (typeof window === 'undefined' || this.breathRafId !== null) return;
    let lastEmit = 0;
    const tick = (now: number) => {
      if (!this.playing || this.muted) {
        this.smoothedBreath = 0;
        document.documentElement.style.setProperty('--audio-breath', '0');
        this.breathRafId = null;
        return;
      }
      if (now - lastEmit >= 45 && this.analyserNode && this.analyserBins) {
        lastEmit = now;
        this.analyserNode.getByteFrequencyData(this.analyserBins);
        let sum = 0;
        const binCount = Math.min(12, this.analyserBins.length);
        for (let i = 0; i < binCount; i += 1) {
          sum += this.analyserBins[i];
        }
        const instant = binCount > 0 ? sum / (binCount * 255) : 0;
        this.smoothedBreath += (instant - this.smoothedBreath) * 0.14;
        document.documentElement.style.setProperty(
          '--audio-breath',
          Math.min(1, Math.max(0, this.smoothedBreath * 1.45)).toFixed(3),
        );
      }
      this.breathRafId = requestAnimationFrame(tick);
    };
    this.breathRafId = requestAnimationFrame(tick);
  }

  private clearPendingMotion() {
    if (this.rafId !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.rampDoneTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.rampDoneTimer);
      this.rampDoneTimer = null;
    }
    if (this.breathTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.breathTimer);
      this.breathTimer = null;
    }
  }

  private rampLinearVolume(
    fromGain: number,
    toGain: number,
    durationMs: number,
    onDone?: () => void,
  ) {
    const el = this.audio;
    if (!el) return;
    this.clearPendingMotion();
    this.currentLinearVol = fromGain;

    // Sample-accurate Web Audio automation (works reliably even on iOS & backgrounded tabs)
    if (this.webAudioActive && this.audioCtx && this.masterGainNode) {
      const ctx = this.audioCtx;
      const gainParam = this.masterGainNode.gain;
      const now = ctx.currentTime;
      const startVal = applyPerceptualTaper(fromGain);
      const endVal = applyPerceptualTaper(toGain);

      try {
        gainParam.cancelScheduledValues(now);
        gainParam.setValueAtTime(startVal, now);

        if (durationMs <= 20) {
          gainParam.setValueAtTime(endVal, now);
          this.currentLinearVol = toGain;
          onDone?.();
          return;
        }

        const steps = 28;
        const curve = new Float32Array(steps);
        for (let i = 0; i < steps; i += 1) {
          const t = i / (steps - 1);
          const ease = 0.5 - 0.5 * Math.cos(Math.PI * t);
          curve[i] = applyPerceptualTaper(fromGain + (toGain - fromGain) * ease);
        }
        gainParam.setValueCurveAtTime(curve, now, durationMs / 1000);
        this.currentLinearVol = toGain;

        if (onDone) {
          this.rampDoneTimer = window.setTimeout(() => {
            this.rampDoneTimer = null;
            onDone();
          }, durationMs + 15);
        }
        return;
      } catch {
        // Fall through cleanly to HTMLAudio fallback if Safari rejects curve overlap
      }
    }

    if (typeof requestAnimationFrame !== 'function' || durationMs <= 0) {
      this.currentLinearVol = toGain;
      el.volume = applyPerceptualTaper(toGain);
      onDone?.();
      return;
    }

    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / durationMs);
      const ease = 0.5 - 0.5 * Math.cos(Math.PI * t);
      const currentLinear = fromGain + (toGain - fromGain) * ease;
      this.currentLinearVol = currentLinear;
      el.volume = applyPerceptualTaper(currentLinear);

      if (t < 1) {
        this.rafId = requestAnimationFrame(step);
      } else {
        this.rafId = null;
        onDone?.();
      }
    };

    this.rafId = requestAnimationFrame(step);
  }

  private currentLinearGain(): number {
    if (this.webAudioActive) return this.currentLinearVol;
    if (!this.audio || this.audio.volume <= 0) return 0;
    return Math.pow(this.audio.volume, 1 / 2.15);
  }

  private startMonitor() {
    if (this.monitorTimer !== null || typeof window === 'undefined') return;
    this.monitorTimer = window.setInterval(() => {
      const el = this.audio;
      if (!el || !this.playing || this.muted || this.transitioning) return;
      const duration = el.duration;
      if (!Number.isFinite(duration) || duration <= TAIL_FADE_LEAD_SECONDS + 1) return;
      const remaining = duration - el.currentTime;
      if (remaining <= TAIL_FADE_LEAD_SECONDS && remaining > 0.15) {
        void this.transitionToIndex(
          (this.trackIndex + 1) % SALON_TRACKS.length,
          TAIL_FADE_MS,
          REEL_BREATH_MS,
          INITIAL_BLOOM_MS,
        );
      }
    }, 200);
  }

  private async playTrackFromStart(bloomMs = INITIAL_BLOOM_MS): Promise<boolean> {
    const el = this.ensureAudio();
    if (!el) return false;
    await this.resumeAudioContextIfNeeded();

    const track = SALON_TRACKS[this.trackIndex] ?? SALON_TRACKS[0];
    if (!el.src.endsWith(track.src)) {
      el.src = track.src;
      el.currentTime = 0;
    }
    el.onended = () => {
      if (!this.transitioning && this.playing && !this.muted) {
        void this.transitionToIndex(
          (this.trackIndex + 1) % SALON_TRACKS.length,
          0,
          REEL_BREATH_MS,
          INITIAL_BLOOM_MS,
        );
      }
    };

    try {
      this.currentLinearVol = 0;
      if (!this.webAudioActive) el.volume = 0;
      await el.play();
      this.playing = true;
      this.transitioning = false;
      this.rampLinearVolume(0, this.targetTrackGain(this.trackIndex), bloomMs);
      this.startMonitor();
      this.startBreathMeter();
      this.emit();
      return true;
    } catch {
      this.playing = false;
      this.emit();
      return false;
    }
  }

  /**
   * Tail-Decay -> Quiet Reel Breath -> Velvet Bloom Transition.
   */
  public async transitionToIndex(
    nextIndex: number,
    fadeOutMs = MANUAL_DIP_MS,
    breathMs = MANUAL_BREATH_MS,
    bloomMs = MANUAL_BLOOM_MS,
  ): Promise<boolean> {
    const el = this.ensureAudio();
    if (!el) return false;
    await this.resumeAudioContextIfNeeded();

    const safeIndex = ((nextIndex % SALON_TRACKS.length) + SALON_TRACKS.length) % SALON_TRACKS.length;
    this.transitioning = true;
    this.muted = false;
    this.persistMute(false);

    const startNext = async () => {
      this.trackIndex = safeIndex;
      const nextTrack = SALON_TRACKS[safeIndex];
      el.pause();
      el.src = nextTrack.src;
      el.currentTime = 0;
      this.currentLinearVol = 0;
      if (!this.webAudioActive) el.volume = 0;
      this.emit();

      try {
        await el.play();
        this.playing = true;
        this.transitioning = false;
        this.rampLinearVolume(0, this.targetTrackGain(safeIndex), bloomMs);
        this.startMonitor();
        this.startBreathMeter();
        this.emit();
        return true;
      } catch {
        this.playing = false;
        this.transitioning = false;
        this.emit();
        return false;
      }
    };

    if (!this.playing || fadeOutMs <= 0) {
      el.pause();
      this.currentLinearVol = 0;
      if (!this.webAudioActive) el.volume = 0;
      this.trackIndex = safeIndex;
      this.emit();
      return new Promise((resolve) => {
        this.breathTimer = window.setTimeout(() => {
          this.breathTimer = null;
          void startNext().then(resolve);
        }, breathMs);
      });
    }

    const startGain = this.currentLinearGain();
    return new Promise((resolve) => {
      this.rampLinearVolume(startGain, 0, fadeOutMs, () => {
        el.pause();
        this.breathTimer = window.setTimeout(() => {
          this.breathTimer = null;
          void startNext().then(resolve);
        }, breathMs);
      });
    });
  }

  public setMasterVolume(nextVolume: number) {
    const clamped = Math.max(0.08, Math.min(0.85, nextVolume));
    this.masterVolume = clamped;
    this.persistVolume(clamped);
    this.emit();

    if (this.audio && this.playing && !this.muted && !this.transitioning) {
      this.rampLinearVolume(this.currentLinearGain(), this.targetTrackGain(this.trackIndex), 450);
    }
  }

  /** Softly dim salon music by ~28% while inspecting a book or reading overlays */
  public setRoomFocusDuck(ducked: boolean) {
    if (this.focusDucked === ducked) return;
    this.focusDucked = ducked;
    if (this.audio && this.playing && !this.muted && !this.transitioning) {
      this.rampLinearVolume(this.currentLinearGain(), this.targetTrackGain(this.trackIndex), 700);
    }
  }

  public initGalleryAudio(): () => void {
    if (typeof window === 'undefined' || this.initialized) {
      return () => undefined;
    }

    this.initialized = true;
    this.trackIndex = 0; // Always open with Desolate (Slowed)
    this.muted = this.readSavedMute();
    this.masterVolume = this.readSavedVolume();
    this.ensureAudio();
    this.emit();

    const tryAutoUnlock = () => {
      if (this.muted || this.playing) return;
      void this.playTrackFromStart(INITIAL_BLOOM_MS).then((started) => {
        if (started) {
          detachUnlock();
        }
      });
    };

    const detachUnlock = () => {
      if (!this.unlockAttached) return;
      this.unlockAttached = false;
      window.removeEventListener('pointerdown', tryAutoUnlock, true);
      window.removeEventListener('touchend', tryAutoUnlock, true);
      window.removeEventListener('keydown', tryAutoUnlock, true);
      window.removeEventListener('click', tryAutoUnlock, true);
    };

    if (!this.muted) {
      this.unlockAttached = true;
      window.addEventListener('pointerdown', tryAutoUnlock, { capture: true, passive: true });
      window.addEventListener('touchend', tryAutoUnlock, { capture: true, passive: true });
      window.addEventListener('keydown', tryAutoUnlock, { capture: true, passive: true });
      window.addEventListener('click', tryAutoUnlock, { capture: true, passive: true });
    }

    const onVisibilityChange = () => {
      const el = this.audio;
      if (!el) return;
      if (document.hidden) {
        if (this.playing && !this.muted) {
          this.pausedByVisibility = true;
          this.rampLinearVolume(this.currentLinearGain(), 0, 650, () => {
            el.pause();
          });
        }
      } else if (this.pausedByVisibility && !this.muted) {
        this.pausedByVisibility = false;
        void this.resumeAudioContextIfNeeded().then(() =>
          el
            .play()
            .then(() => {
              this.playing = true;
              this.rampLinearVolume(0, this.targetTrackGain(this.trackIndex), 1600);
              this.startBreathMeter();
              this.emit();
            })
            .catch(() => undefined),
        );
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    this.cleanupListeners.push(detachUnlock);
    this.cleanupListeners.push(() => document.removeEventListener('visibilitychange', onVisibilityChange));

    return () => {
      for (const cleanup of this.cleanupListeners.splice(0)) {
        cleanup();
      }
      if (this.monitorTimer !== null) {
        window.clearInterval(this.monitorTimer);
        this.monitorTimer = null;
      }
      if (this.breathRafId !== null && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(this.breathRafId);
        this.breathRafId = null;
      }
      this.initialized = false;
    };
  }

  public async toggleMusic(): Promise<'playing' | 'muted'> {
    if (!this.initialized) {
      this.initGalleryAudio();
    }

    const el = this.audio;
    if (this.playing && !this.muted && el) {
      this.muted = true;
      this.playing = false;
      this.pausedByVisibility = false;
      this.transitioning = false;
      this.persistMute(true);
      this.emit();

      this.rampLinearVolume(this.currentLinearGain(), 0, 950, () => {
        el.pause();
      });
      return 'muted';
    }

    this.muted = false;
    this.persistMute(false);
    const ok = await this.playTrackFromStart(1800);
    return ok ? 'playing' : 'muted';
  }

  public async nextTrack() {
    if (!this.initialized) {
      this.initGalleryAudio();
    }
    await this.transitionToIndex(
      (this.trackIndex + 1) % SALON_TRACKS.length,
      MANUAL_DIP_MS,
      MANUAL_BREATH_MS,
      MANUAL_BLOOM_MS,
    );
  }

  public async prevTrack() {
    if (!this.initialized) {
      this.initGalleryAudio();
    }
    await this.transitionToIndex(
      (this.trackIndex - 1 + SALON_TRACKS.length) % SALON_TRACKS.length,
      MANUAL_DIP_MS,
      MANUAL_BREATH_MS,
      MANUAL_BLOOM_MS,
    );
  }
}

export const sensory = new SensoryEngine();
