export type SoundPlayer = {
  playClick(): void;
  playStamp(): void;
  playAccept(): void;
  playReject(): void;
  playTokenClink(): void;
  playRevealSwell(): void;
  playJam(): void;
  setEnabled(enabled: boolean): void;
  unlock(): void;
};

export type AudioCtxLike = {
  readonly state: string;
  readonly currentTime: number;
  readonly sampleRate: number;
  readonly destination: AudioNode;
  resume(): Promise<void>;
  createGain(): GainNode;
  createOscillator(): OscillatorNode;
  createBiquadFilter(): BiquadFilterNode;
  createBufferSource(): AudioBufferSourceNode;
  createBuffer(
    numOfChannels: number,
    length: number,
    sampleRate: number
  ): AudioBuffer;
};

export function createSoundEngine(
  createContext?: () => AudioCtxLike | null
): SoundPlayer {
  let ctx: AudioCtxLike | null = null;
  let master: GainNode | null = null;
  let enabled = true;
  let unlocked = false;

  const ensureCtx = (): { ctx: AudioCtxLike; master: GainNode } | null => {
    if (!enabled || !unlocked) return null;
    if (!ctx) {
      const factory =
        createContext ??
        (() => {
          if (typeof window === 'undefined') return null;
          const W = window as unknown as {
            AudioContext?: new () => AudioCtxLike;
            webkitAudioContext?: new () => AudioCtxLike;
          };
          const Ctor = W.AudioContext ?? W.webkitAudioContext;
          return Ctor ? new Ctor() : null;
        });
      ctx = factory();
      if (!ctx) return null;
      master = ctx.createGain();
      master.gain.value = 0.35;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => undefined);
    }
    return master ? { ctx, master } : null;
  };

  const makeNoise = (
    c: AudioCtxLike,
    durationSec: number
  ): AudioBufferSourceNode => {
    const length = Math.max(1, Math.floor(c.sampleRate * durationSec));
    const buffer = c.createBuffer(1, length, c.sampleRate);
    const channel = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      channel[i] = Math.random() * 2 - 1;
    }
    const src = c.createBufferSource();
    src.buffer = buffer;
    return src;
  };

  const playAccept = (): void => {
    const engine = ensureCtx();
    if (!engine) return;
    const { ctx: c, master: m } = engine;
    const now = c.currentTime;
    const freqs = [880, 1318];
    freqs.forEach((freq, i) => {
      const t0 = now + i * 0.012;
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.linearRampToValueAtTime(0.22, t0 + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.42);
      osc.connect(gain);
      gain.connect(m);
      osc.start(t0);
      osc.stop(t0 + 0.43);
    });
  };

  return {
    setEnabled(next: boolean) {
      enabled = next;
    },
    unlock() {
      unlocked = true;
      ensureCtx();
    },
    playClick() {
      const engine = ensureCtx();
      if (!engine) return;
      const { ctx: c, master: m } = engine;
      const now = c.currentTime;
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(1800, now);
      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.008);
      osc.connect(gain);
      gain.connect(m);
      osc.start(now);
      osc.stop(now + 0.01);
    },
    playStamp() {
      const engine = ensureCtx();
      if (!engine) return;
      const { ctx: c, master: m } = engine;
      const now = c.currentTime;

      const noise = makeNoise(c, 0.04);
      const bp = c.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(800, now);
      const ng = c.createGain();
      ng.gain.setValueAtTime(0.5, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.035);
      noise.connect(bp);
      bp.connect(ng);
      ng.connect(m);
      noise.start(now);

      const osc = c.createOscillator();
      const og = c.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(95, now);
      og.gain.setValueAtTime(0.5, now);
      og.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      osc.connect(og);
      og.connect(m);
      osc.start(now);
      osc.stop(now + 0.15);
    },
    playAccept,
    playReject() {
      const engine = ensureCtx();
      if (!engine) return;
      const { ctx: c, master: m } = engine;
      const now = c.currentTime;

      const osc = c.createOscillator();
      const og = c.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(120, now);
      osc.frequency.linearRampToValueAtTime(70, now + 0.16);
      og.gain.setValueAtTime(0.35, now);
      og.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.connect(og);
      og.connect(m);
      osc.start(now);
      osc.stop(now + 0.17);

      const noise = makeNoise(c, 0.065);
      const lp = c.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(500, now);
      const ng = c.createGain();
      ng.gain.setValueAtTime(0.35, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
      noise.connect(lp);
      lp.connect(ng);
      ng.connect(m);
      noise.start(now);
    },
    playTokenClink() {
      const engine = ensureCtx();
      if (!engine) return;
      const { ctx: c, master: m } = engine;
      const now = c.currentTime;
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(2400, now);
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
      osc.connect(gain);
      gain.connect(m);
      osc.start(now);
      osc.stop(now + 0.065);
    },
    playRevealSwell() {
      const engine = ensureCtx();
      if (!engine) return;
      const { ctx: c, master: m } = engine;
      const now = c.currentTime;
      const osc = c.createOscillator();
      const lp = c.createBiquadFilter();
      const gain = c.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(110, now);
      osc.frequency.linearRampToValueAtTime(220, now + 0.9);
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(400, now);
      lp.frequency.linearRampToValueAtTime(2400, now + 0.9);
      gain.gain.setValueAtTime(0.01, now);
      gain.gain.linearRampToValueAtTime(0.18, now + 0.75);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.92);
      osc.connect(lp);
      lp.connect(gain);
      gain.connect(m);
      osc.start(now);
      osc.stop(now + 0.93);
      setTimeout(() => {
        playAccept();
      }, 880);
    },
    playJam() {
      const engine = ensureCtx();
      if (!engine) return;
      const { ctx: c, master: m } = engine;
      const now = c.currentTime;
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.linearRampToValueAtTime(147, now + 0.55);
      gain.gain.setValueAtTime(0.28, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.6);
      osc.connect(gain);
      gain.connect(m);
      osc.start(now);
      osc.stop(now + 0.62);
    },
  };
}

export const soundEngine = createSoundEngine();
