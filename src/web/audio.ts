import { Settings, SfxId } from './types';

const SAMPLE_RATE = 44100;

function shape(
  raw: Float32Array,
  attackS: number,
  decayS: number,
  sustainLevel: number
): Float32Array {
  const N = raw.length;
  const out = new Float32Array(N);
  const attackN = Math.min(N, Math.max(0, Math.floor(attackS * SAMPLE_RATE)));
  const decayN = Math.min(N, Math.max(0, Math.floor(decayS * SAMPLE_RATE)));
  for (let i = 0; i < N; i++) {
    let env = 0;
    if (i < attackN) {
      env = attackN === 0 ? 1 : i / attackN;
    } else if (i < decayN) {
      const t = decayN - attackN === 0 ? 1 : (i - attackN) / (decayN - attackN);
      env = 1 + (sustainLevel - 1) * t;
    } else {
      const t = N - decayN === 0 ? 1 : (i - decayN) / (N - decayN);
      env = sustainLevel * (1 - t);
    }
    out[i] = Math.max(-1, Math.min(1, raw[i] * env));
  }
  return out;
}

function synthSine(
  freqHz: number,
  durationS: number,
  attackS: number,
  decayS: number,
  sustain: number
): Float32Array {
  const N = Math.floor(durationS * SAMPLE_RATE);
  const raw = new Float32Array(N);
  const w = 2 * Math.PI * freqHz;
  for (let i = 0; i < N; i++) {
    raw[i] = Math.sin(w * (i / SAMPLE_RATE)) * 0.55;
  }
  return shape(raw, attackS, decayS, sustain);
}

function synthSquare(
  freqHz: number,
  durationS: number,
  attackS: number,
  decayS: number,
  sustain: number
): Float32Array {
  const N = Math.floor(durationS * SAMPLE_RATE);
  const raw = new Float32Array(N);
  const period = SAMPLE_RATE / freqHz;
  for (let i = 0; i < N; i++) {
    const phase = (i % period) / period;
    raw[i] = phase < 0.5 ? 0.45 : -0.45;
  }
  return shape(raw, attackS, decayS, sustain);
}

function synthSawtooth(
  startHz: number,
  endHz: number,
  durationS: number,
  attackS: number,
  decayS: number,
  sustain: number
): Float32Array {
  const N = Math.floor(durationS * SAMPLE_RATE);
  const raw = new Float32Array(N);
  let phase = 0;
  for (let i = 0; i < N; i++) {
    const t = i / Math.max(1, N - 1);
    const f = startHz + (endHz - startHz) * t;
    phase += (2 * Math.PI * f) / SAMPLE_RATE;
    if (phase > Math.PI) phase -= 2 * Math.PI;
    raw[i] = (phase / Math.PI) * 0.45;
  }
  return shape(raw, attackS, decayS, sustain);
}

function synthTriangle(
  freqHz: number,
  durationS: number,
  attackS: number,
  decayS: number,
  sustain: number
): Float32Array {
  const N = Math.floor(durationS * SAMPLE_RATE);
  const raw = new Float32Array(N);
  const period = SAMPLE_RATE / freqHz;
  for (let i = 0; i < N; i++) {
    const phase = (i % period) / period;
    const tri = phase < 0.5 ? phase * 2 : (1 - phase) * 2;
    raw[i] = (tri - 0.5) * 0.55;
  }
  return shape(raw, attackS, decayS, sustain);
}

function synthNoise(
  durationS: number,
  attackS: number,
  decayS: number,
  sustain: number
): Float32Array {
  const N = Math.floor(durationS * SAMPLE_RATE);
  const raw = new Float32Array(N);
  let seed = 0xa0b0c0d0 >>> 0;
  for (let i = 0; i < N; i++) {
    seed ^= (seed << 13) >>> 0;
    seed ^= seed >>> 17;
    seed ^= (seed << 5) >>> 0;
    raw[i] = ((seed / 0xffffffff) * 2 - 1) * 0.55;
  }
  return shape(raw, attackS, decayS, sustain);
}

function mixBuffers(a: Float32Array, b: Float32Array): Float32Array {
  const N = Math.max(a.length, b.length);
  const out = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const av = i < a.length ? a[i] : 0;
    const bv = i < b.length ? b[i] : 0;
    out[i] = Math.max(-1, Math.min(1, av + bv));
  }
  return out;
}

function concatBuffers(parts: Float32Array[]): Float32Array {
  const total = parts.reduce((acc, p) => acc + p.length, 0);
  const out = new Float32Array(total);
  let off = 0;
  for (const p of parts) {
    out.set(p, off);
    off += p.length;
  }
  return out;
}

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private bank = new Map<SfxId, Float32Array>();
  private audioBuffers = new Map<SfxId, AudioBuffer>();
  private sfxMute = false;
  private masterVolume = 80;
  private sfxVolume = 80;

  constructor() {
    this.buildBank();
  }

  private buildBank(): void {
    this.bank.set(SfxId.MenuMove, synthSine(440, 0.05, 0.005, 0.03, 0));
    this.bank.set(
      SfxId.MenuConfirm,
      mixBuffers(synthSine(660, 0.04, 0.005, 0.02, 0), synthSine(880, 0.04, 0.005, 0.02, 0))
    );
    this.bank.set(
      SfxId.MenuCancel,
      mixBuffers(synthSine(330, 0.03, 0.005, 0.02, 0), synthSine(220, 0.03, 0.005, 0.02, 0))
    );
    this.bank.set(SfxId.MenuBack, synthSine(220, 0.04, 0.005, 0.02, 0));
    this.bank.set(SfxId.Jump, synthSawtooth(220, 440, 0.16, 0.01, 0.13, 0));
    this.bank.set(SfxId.DoubleJump, synthSawtooth(440, 660, 0.14, 0.005, 0.11, 0));
    this.bank.set(SfxId.HitLight, synthNoise(0.06, 0.005, 0.04, 0));
    this.bank.set(
      SfxId.HitHeavy,
      mixBuffers(synthNoise(0.15, 0.005, 0.11, 0), synthSquare(110, 0.15, 0.005, 0.11, 0))
    );
    this.bank.set(SfxId.HitSpark, synthTriangle(880, 0.1, 0.005, 0.08, 0));
    this.bank.set(
      SfxId.Ko,
      mixBuffers(synthSquare(110, 0.45, 0.02, 0.4, 0), synthNoise(0.45, 0.02, 0.4, 0))
    );

    const stepStart = 0.075;
    this.bank.set(
      SfxId.MatchStart,
      concatBuffers([
        synthSine(523.25, stepStart, 0.005, stepStart, 0),
        synthSine(659.25, stepStart, 0.005, stepStart, 0),
        synthSine(783.99, stepStart, 0.005, stepStart, 0),
        synthSine(1046.5, stepStart, 0.005, stepStart, 0),
      ])
    );

    const stepRematch = 0.05;
    this.bank.set(
      SfxId.Rematch,
      concatBuffers([
        synthSine(1046.5, stepRematch, 0.005, stepRematch, 0),
        synthSine(783.99, stepRematch, 0.005, stepRematch, 0),
        synthSine(659.25, stepRematch, 0.005, stepRematch, 0),
        synthSine(523.25, stepRematch, 0.005, stepRematch, 0),
      ])
    );

    this.bank.set(SfxId.Pause, synthSine(220, 0.06, 0.005, 0.04, 0));
    this.bank.set(SfxId.Unpause, synthSine(660, 0.06, 0.005, 0.04, 0));
    this.bank.set(SfxId.LoadingTick, synthSine(1000, 0.03, 0.002, 0.02, 0));
    this.bank.set(
      SfxId.Error,
      mixBuffers(synthSine(220, 0.2, 0.01, 0.15, 0), synthSine(233, 0.2, 0.01, 0.15, 0))
    );
    this.bank.set(
      SfxId.ShieldHit,
      mixBuffers(synthTriangle(320, 0.08, 0.003, 0.06, 0), synthNoise(0.05, 0.003, 0.04, 0))
    );
    this.bank.set(
      SfxId.ShieldBreak,
      mixBuffers(synthSawtooth(620, 140, 0.28, 0.005, 0.22, 0), synthNoise(0.24, 0.005, 0.2, 0))
    );
    this.bank.set(SfxId.Dodge, synthSawtooth(360, 180, 0.09, 0.005, 0.07, 0));
    this.bank.set(
      SfxId.CounterTrigger,
      concatBuffers([
        synthSine(880, 0.045, 0.002, 0.04, 0),
        synthSine(1320, 0.08, 0.002, 0.07, 0),
      ])
    );
  }

  unlock(): void {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx({ sampleRate: SAMPLE_RATE });
      this.masterGain = this.ctx.createGain();
      this.masterGain.connect(this.ctx.destination);
      this.syncGain();
      for (const [id, samples] of this.bank.entries()) {
        const buf = this.ctx.createBuffer(1, samples.length, SAMPLE_RATE);
        buf.copyToChannel(new Float32Array(samples), 0);
        this.audioBuffers.set(id, buf);
      }
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  private syncGain(): void {
    if (!this.masterGain) return;
    const g = this.sfxMute ? 0 : (this.masterVolume / 100) * (this.sfxVolume / 100) * 0.55;
    this.masterGain.gain.value = g;
  }

  applySettings(s: Settings): void {
    this.sfxMute = s.sfxMute || s.masterMute;
    this.masterVolume = s.masterVolume;
    this.sfxVolume = s.sfxVolume;
    this.syncGain();
  }

  play(id: SfxId): void {
    if (id === SfxId.None || this.sfxMute) return;
    const gainValue = (this.masterVolume / 100) * (this.sfxVolume / 100) * 0.55;
    if (gainValue <= 0.001) return;
    if (!this.ctx) this.unlock();
    if (!this.ctx || !this.masterGain || this.ctx.state !== 'running') return;

    const buffer = this.audioBuffers.get(id);
    if (!buffer) return;

    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(this.masterGain);
    src.start();
  }
}
