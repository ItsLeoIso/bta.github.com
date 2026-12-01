/**
 * Cosmetic-only procedural sound effects (Web Audio, no asset files).
 * Audio never feeds back into simulation state, so it cannot affect gameplay
 * or rollback determinism. Every call is a safe no-op without an AudioContext.
 */

/** Maps a resolved combat event to a sound id, or null when silent. */
export function soundIdForCombatEvent(event) {
  if (!event) return null;
  const outcome = event.outcome ?? event.resolution?.outcome ?? event.type;
  if (outcome === "guardBreak") return "guardBreak";
  if (event.type === "block" || outcome === "block") return "block";
  if (event.type !== "hit") return null;
  if (event.moveId === "arcLance" || event.moveId === "special") return "hitSpecial";
  if (event.moveId === "heavy") return "hitHeavy";
  if (event.moveId === "medium") return "hitMedium";
  return "hitLight";
}

// freq (Hz) sweeps start -> end over duration (s); noise adds a burst of hiss.
export const SOUND_PROFILES = Object.freeze({
  hitLight: { type: "square", start: 320, end: 140, duration: 0.07, gain: 0.16, noise: 0.05 },
  hitMedium: { type: "square", start: 250, end: 100, duration: 0.1, gain: 0.2, noise: 0.08 },
  hitHeavy: { type: "sawtooth", start: 180, end: 55, duration: 0.17, gain: 0.26, noise: 0.14 },
  hitSpecial: { type: "sawtooth", start: 520, end: 90, duration: 0.2, gain: 0.24, noise: 0.1 },
  block: { type: "triangle", start: 700, end: 420, duration: 0.07, gain: 0.14, noise: 0.03 },
  guardBreak: { type: "sawtooth", start: 900, end: 70, duration: 0.3, gain: 0.26, noise: 0.18 },
  projectile: { type: "sine", start: 420, end: 900, duration: 0.12, gain: 0.12, noise: 0 },
  roundEnd: { type: "triangle", start: 440, end: 220, duration: 0.45, gain: 0.2, noise: 0 }
});

export class SoundEffects {
  constructor({ createContext = defaultContextFactory } = {}) {
    this.createContext = createContext;
    this.context = null;
    this.muted = false;
    this.volume = 0.6;
    this.played = 0;
  }

  /** Browsers only allow audio after a user gesture, so create lazily. */
  unlock() {
    try {
      if (!this.context) this.context = this.createContext() ?? null;
      if (this.context?.state === "suspended") this.context.resume?.();
    } catch {
      this.context = null;
    }
    return Boolean(this.context);
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    return this.muted;
  }

  toggleMute() {
    return this.setMuted(!this.muted);
  }

  playForCombatEvent(event) {
    return this.play(soundIdForCombatEvent(event));
  }

  play(id) {
    const profile = id ? SOUND_PROFILES[id] : null;
    if (!profile || this.muted || !this.context) return false;
    try {
      const ctx = this.context;
      const now = ctx.currentTime;
      const master = ctx.createGain();
      master.gain.setValueAtTime(profile.gain * this.volume, now);
      master.gain.exponentialRampToValueAtTime(0.0001, now + profile.duration);
      master.connect(ctx.destination);

      const osc = ctx.createOscillator();
      osc.type = profile.type;
      osc.frequency.setValueAtTime(profile.start, now);
      osc.frequency.exponentialRampToValueAtTime(Math.max(1, profile.end), now + profile.duration);
      osc.connect(master);
      osc.start(now);
      osc.stop(now + profile.duration);

      if (profile.noise > 0) {
        const length = Math.max(1, Math.floor(ctx.sampleRate * profile.duration));
        const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * profile.noise / profile.gain;
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.connect(master);
        source.start(now);
      }
      this.played += 1;
      return true;
    } catch {
      return false;
    }
  }
}

function defaultContextFactory() {
  const Ctor = globalThis.AudioContext ?? globalThis.webkitAudioContext;
  return Ctor ? new Ctor() : null;
}
