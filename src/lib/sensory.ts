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

class SensoryEngine {
  private lastTick = 0;

  // Single-deck sequential velvet dimmer engine (zero key/tempo clash between tracks)
  private audio: HTMLAudioElement | null = null;
  private trackIndex = 0;
  private initialized = false;
  private playing = false;
  private muted = false;
  private transitioning = false;
  private focusDucked = false;
  private masterVolume = DEFAULT_MASTER_VOLUME;
  private pausedByVisibility = false;
  private unlockAttached = false;
  private rafId: number | null = null;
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
      el.volume = 0;
      this.audio = el;
    }
    return this.audio;
  }

  private clearPendingMotion() {
    if (this.rafId !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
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

    if (typeof requestAnimationFrame !== 'function' || durationMs <= 0) {
      el.volume = applyPerceptualTaper(toGain);
      onDone?.();
      return;
    }

    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / durationMs);
      // Raised-cosine S-curve smoothed through perceptual-dB taper
      const ease = 0.5 - 0.5 * Math.cos(Math.PI * t);
      const currentLinear = fromGain + (toGain - fromGain) * ease;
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

  /** Estimate current linear gain from Audio.volume by inverting the perceptual exponent */
  private currentLinearGain(): number {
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
      el.volume = 0;
      await el.play();
      this.playing = true;
      this.transitioning = false;
      this.rampLinearVolume(0, this.targetTrackGain(this.trackIndex), bloomMs);
      this.startMonitor();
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
   * Prevents harmonic clash while making every track change feel like shifting a fresh vinyl side.
   */
  public async transitionToIndex(
    nextIndex: number,
    fadeOutMs = MANUAL_DIP_MS,
    breathMs = MANUAL_BREATH_MS,
    bloomMs = MANUAL_BLOOM_MS,
  ): Promise<boolean> {
    const el = this.ensureAudio();
    if (!el) return false;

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
      el.volume = 0;
      this.emit();

      try {
        await el.play();
        this.playing = true;
        this.transitioning = false;
        this.rampLinearVolume(0, this.targetTrackGain(safeIndex), bloomMs);
        this.startMonitor();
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
      el.volume = 0;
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
      window.removeEventListener('keydown', tryAutoUnlock, true);
      window.removeEventListener('wheel', tryAutoUnlock, true);
    };

    if (!this.muted) {
      void this.playTrackFromStart(INITIAL_BLOOM_MS).then((started) => {
        if (!started && !this.unlockAttached) {
          this.unlockAttached = true;
          window.addEventListener('pointerdown', tryAutoUnlock, { capture: true, passive: true });
          window.addEventListener('keydown', tryAutoUnlock, { capture: true, passive: true });
          window.addEventListener('wheel', tryAutoUnlock, { capture: true, passive: true });
        }
      });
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
        void el
          .play()
          .then(() => {
            this.playing = true;
            this.rampLinearVolume(0, this.targetTrackGain(this.trackIndex), 1600);
            this.emit();
          })
          .catch(() => undefined);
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
