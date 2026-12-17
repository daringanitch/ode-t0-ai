import { MovementId } from '../data/poem';

/**
 * Manages the Web Audio AnalyserNode attached to the HTMLAudioElement and an
 * optional, ultra-restrained dark harmonic drone that drops cleanly to zero
 * before the poem's final line so the ending lands in stark silence.
 */
export class CinemaAudioEngine {
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private mediaSource: MediaElementAudioSourceNode | null = null;
  private connectedElement: HTMLAudioElement | null = null;

  private droneGain: GainNode | null = null;
  private droneFilter: BiquadFilterNode | null = null;
  private oscLow: OscillatorNode | null = null;
  private oscFifth: OscillatorNode | null = null;
  private droneEnabled = false;
  private isPlaying = false;

  public attachAudioElement(audioEl: HTMLAudioElement): AnalyserNode | null {
    if (typeof window === 'undefined') return null;

    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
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

    return this.analyser;
  }

  public getAnalyser(): AnalyserNode | null {
    return this.analyser;
  }

  private ensureDroneNodes(): void {
    if (!this.ctx || this.droneGain) return;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(115, this.ctx.currentTime);
    filter.Q.setValueAtTime(0.8, this.ctx.currentTime);

    const masterGain = this.ctx.createGain();
    masterGain.gain.setValueAtTime(0.0001, this.ctx.currentTime);

    // D1 (36.71 Hz) fundamental + slightly detuned A1 (55.0 Hz) fifth
    const osc1 = this.ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(36.71, this.ctx.currentTime);

    const osc2 = this.ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(55.0, this.ctx.currentTime);
    osc2.detune.setValueAtTime(-4, this.ctx.currentTime);

    const osc2Gain = this.ctx.createGain();
    osc2Gain.gain.setValueAtTime(0.32, this.ctx.currentTime);

    osc1.connect(filter);
    osc2.connect(osc2Gain);
    osc2Gain.connect(filter);
    filter.connect(masterGain);
    masterGain.connect(this.ctx.destination);

    osc1.start();
    osc2.start();

    this.droneFilter = filter;
    this.droneGain = masterGain;
    this.oscLow = osc1;
    this.oscFifth = osc2;
  }

  public setDroneEnabled(enabled: boolean): void {
    this.droneEnabled = enabled;
    if (enabled && this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      this.ensureDroneNodes();
    }
    this.updateDroneState('wonder', false);
  }

  public setPlaying(playing: boolean, movement: MovementId, isFinalLine: boolean): void {
    this.isPlaying = playing;
    if (playing && this.ctx?.state === 'suspended') {
      void this.ctx.resume();
    }
    if (playing && this.droneEnabled) {
      this.ensureDroneNodes();
    }
    this.updateDroneState(movement, isFinalLine);
  }

  public updateDroneState(movement: MovementId, isFinalLine: boolean): void {
    if (!this.ctx || !this.droneGain || !this.droneFilter) return;

    const now = this.ctx.currentTime;
    // Cut completely to silence before/during the final line and when paused or disabled
    if (!this.droneEnabled || !this.isPlaying || isFinalLine) {
      this.droneGain.gain.cancelScheduledValues(now);
      this.droneGain.gain.setTargetAtTime(0.0001, now, isFinalLine ? 0.35 : 0.25);
      return;
    }

    const targetGain =
      movement === 'wonder' ? 0.032 : movement === 'unease' ? 0.044 : 0.056;
    const targetCutoff =
      movement === 'wonder' ? 110 : movement === 'unease' ? 135 : 165;

    this.droneGain.gain.cancelScheduledValues(now);
    this.droneGain.gain.setTargetAtTime(targetGain, now, 1.1);
    this.droneFilter.frequency.cancelScheduledValues(now);
    this.droneFilter.frequency.setTargetAtTime(targetCutoff, now, 1.2);
  }

  public dispose(): void {
    try {
      this.oscLow?.stop();
      this.oscFifth?.stop();
      void this.ctx?.close();
    } catch {
      // Ignore cleanup errors on already-closed contexts
    }
    this.oscLow = null;
    this.oscFifth = null;
    this.droneGain = null;
    this.droneFilter = null;
    this.mediaSource = null;
    this.analyser = null;
    this.connectedElement = null;
    this.ctx = null;
  }
}
