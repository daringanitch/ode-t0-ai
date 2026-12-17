import { MovementId } from '../data/poem';

const AMBIENT_TRACK_URL =
  '/assets/aistudio/____THIS_IS_WHAT_HEAVEN_MUST_SOUND_LIKE__48a36162.mp3';

/**
 * Manages the Web Audio AnalyserNode attached to the narration <audio> element
 * and mixes the uploaded ethereal choral track softly beneath the voice,
 * fading cleanly to complete silence before the poem's final line.
 */
export class CinemaAudioEngine {
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private mediaSource: MediaElementAudioSourceNode | null = null;
  private connectedElement: HTMLAudioElement | null = null;

  private ambientEl: HTMLAudioElement | null = null;
  private ambientSource: MediaElementAudioSourceNode | null = null;
  private ambientFilter: BiquadFilterNode | null = null;
  private ambientGain: GainNode | null = null;

  private ambientEnabled = true;
  private ambientVolume = 0.14;
  private isPlaying = false;
  private currentMovement: MovementId = 'wonder';
  private isFinalSilence = false;
  private pauseTimeout: ReturnType<typeof setTimeout> | null = null;

  public attachAudioElement(audioEl: HTMLAudioElement): AnalyserNode | null {
    if (typeof window === 'undefined') return null;

    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }

    if (this.connectedElement !== audioEl) {
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 256;
      this.analyser.smoothingTimeConstant = 0.84;

      this.mediaSource = this.ctx.createMediaElementSource(audioEl);
      this.mediaSource.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);
      this.connectedElement = audioEl;
    }

    this.ensureAmbientNodes();
    return this.analyser;
  }

  public getAnalyser(): AnalyserNode | null {
    return this.analyser;
  }

  private ensureAmbientNodes(): void {
    if (!this.ctx || this.ambientGain) return;

    const el = new Audio(AMBIENT_TRACK_URL);
    el.loop = true;
    el.crossOrigin = 'anonymous';
    el.preload = 'auto';

    // Gentle warm low-pass veil so the ethereal choral timbre sits smoothly
    // behind the narrator's voice without masking vocal clarity
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(3200, this.ctx.currentTime);
    filter.Q.setValueAtTime(0.5, this.ctx.currentTime);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, this.ctx.currentTime);

    const source = this.ctx.createMediaElementSource(el);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);

    this.ambientEl = el;
    this.ambientSource = source;
    this.ambientFilter = filter;
    this.ambientGain = gain;
  }

  public setAmbientEnabled(enabled: boolean): void {
    this.ambientEnabled = enabled;
    if (enabled && this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      this.ensureAmbientNodes();
    }
    this.syncAmbientPlayback();
  }

  public setAmbientVolume(volume: number): void {
    this.ambientVolume = Math.max(0, Math.min(0.45, volume));
    this.syncAmbientPlayback();
  }

  public resetAmbientPosition(): void {
    if (this.ambientEl) {
      this.ambientEl.currentTime = 0;
    }
  }

  public setPlaying(
    playing: boolean,
    movement: MovementId,
    isFinalLine: boolean,
  ): void {
    this.isPlaying = playing;
    this.currentMovement = movement;
    this.isFinalSilence = isFinalLine;

    if (playing && this.ctx?.state === 'suspended') {
      void this.ctx.resume();
    }
    if (playing && this.ambientEnabled) {
      this.ensureAmbientNodes();
    }
    this.syncAmbientPlayback();
  }

  private syncAmbientPlayback(): void {
    if (!this.ctx || !this.ambientGain || !this.ambientEl || !this.ambientFilter) {
      return;
    }

    if (this.pauseTimeout) {
      clearTimeout(this.pauseTimeout);
      this.pauseTimeout = null;
    }

    const now = this.ctx.currentTime;
    const shouldAudible =
      this.ambientEnabled &&
      this.isPlaying &&
      !this.isFinalSilence &&
      this.ambientVolume > 0.001;

    if (!shouldAudible) {
      const fadeTime = this.isFinalSilence ? 0.55 : 0.18;
      this.ambientGain.gain.cancelScheduledValues(now);
      this.ambientGain.gain.setTargetAtTime(0.0001, now, fadeTime);

      const el = this.ambientEl;
      if (!this.isPlaying || !this.ambientEnabled) {
        this.pauseTimeout = setTimeout(() => {
          if (!this.isPlaying || !this.ambientEnabled) {
            el.pause();
          }
        }, 420);
      }
      return;
    }

    // Subtle tonal darkening as the poem moves from wonder toward dread
    const movementMultiplier =
      this.currentMovement === 'wonder'
        ? 1.0
        : this.currentMovement === 'unease'
          ? 0.92
          : 0.82;
    const cutoffHz =
      this.currentMovement === 'wonder'
        ? 3400
        : this.currentMovement === 'unease'
          ? 2700
          : 2100;

    if (this.ambientEl.paused) {
      void this.ambientEl.play().catch(() => {
        // Ignore autoplay rejection if not in user gesture; narration trigger retries
      });
    }

    this.ambientFilter.frequency.cancelScheduledValues(now);
    this.ambientFilter.frequency.setTargetAtTime(cutoffHz, now, 1.0);

    this.ambientGain.gain.cancelScheduledValues(now);
    this.ambientGain.gain.setTargetAtTime(
      Math.max(0.0001, this.ambientVolume * movementMultiplier),
      now,
      0.85,
    );
  }

  public dispose(): void {
    if (this.pauseTimeout) {
      clearTimeout(this.pauseTimeout);
      this.pauseTimeout = null;
    }
    try {
      this.ambientEl?.pause();
      if (this.ambientEl) {
        this.ambientEl.src = '';
      }
      void this.ctx?.close();
    } catch {
      // Ignore cleanup errors on already-closed contexts
    }
    this.ambientEl = null;
    this.ambientSource = null;
    this.ambientFilter = null;
    this.ambientGain = null;
    this.mediaSource = null;
    this.analyser = null;
    this.connectedElement = null;
    this.ctx = null;
  }
}
