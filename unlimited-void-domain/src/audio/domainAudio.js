/**
 * Procedural 4-Beat Unlimited Void Audio Synthesizer (Web Audio API)
 * ------------------------------------------------------------------
 * Synthesizes sound effects matching each beat of the anime sequence:
 *   Beat 1 (playWarpPullback): Rising hyperspace jet-whoosh + filtered noise rush
 *   Beat 2 (playWhiteout):     High crystalline flash swell into sudden stillness
 *   Beat 3 (playBlackHole):    Deep awe-inspiring sub-bass gravity pulse
 *   Beat 4 (playInkSplash):    Crisp wet calligraphy brush-slash + living Void drone
 *   Release (playRelease):     Shattering crystalline sweep back to reality
 */
export class DomainAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.droneNodes = null;
  }

  ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
    return this.ctx;
  }

  setMuted(muted) {
    this.muted = muted;
    if (muted) {
      this.stopDrone();
    }
  }

  createNoiseBuffer(ctx, durationSec) {
    const sampleRate = ctx.sampleRate;
    const len = Math.floor(sampleRate * durationSec);
    const buf = ctx.createBuffer(1, len, sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buf;
  }

  // Beat 1: Hyperspace Pullback Rush
  playWarpPullback(durationSec = 1.65) {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Bandpass-filtered wind/hyperspace whoosh climbing in pitch
    const noise = ctx.createBufferSource();
    noise.buffer = this.createNoiseBuffer(ctx, durationSec + 0.15);

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 2.6;
    filter.frequency.setValueAtTime(180, now);
    filter.frequency.exponentialRampToValueAtTime(2800, now + durationSec);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.18, now + durationSec * 0.78);
    gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec + 0.1);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start(now);

    // Rising harmonic warp tone
    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(85, now);
    osc.frequency.exponentialRampToValueAtTime(480, now + durationSec);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(450, now);
    lp.frequency.exponentialRampToValueAtTime(2400, now + durationSec);

    oscGain.gain.setValueAtTime(0.001, now);
    oscGain.gain.linearRampToValueAtTime(0.075, now + durationSec * 0.85);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + durationSec + 0.08);

    osc.connect(lp);
    lp.connect(oscGain);
    oscGain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durationSec + 0.1);
  }

  // Beat 2: Blinding Whiteout Ring
  playWhiteout(durationSec = 0.65) {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1320, now);
    osc.frequency.exponentialRampToValueAtTime(1760, now + durationSec);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.08, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + durationSec + 0.35);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durationSec + 0.4);
  }

  // Beat 3: Massive Iridescent Black Hole Opens
  playBlackHoleOpen() {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(110, now);
    sub.frequency.exponentialRampToValueAtTime(34, now + 1.5);

    subGain.gain.setValueAtTime(0.001, now);
    subGain.gain.linearRampToValueAtTime(0.32, now + 0.06);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 1.7);

    sub.connect(subGain);
    subGain.connect(ctx.destination);
    sub.start(now);
    sub.stop(now + 1.75);
  }

  // Beat 4: Directional Sumi-e Ink Brush Slash + Living Void Ambience
  playInkSplash() {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Four crisp rapid-fire calligraphy brush-whip slashes synced to the sky strokes!
    [0.0, 0.19, 0.36, 0.54].forEach((offset, idx) => {
      const noise = ctx.createBufferSource();
      noise.buffer = this.createNoiseBuffer(ctx, 0.34);

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 2.2;
      bp.frequency.setValueAtTime(2800 - idx * 240, now + offset);
      bp.frequency.exponentialRampToValueAtTime(420, now + offset + 0.28);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, now + offset);
      g.gain.linearRampToValueAtTime(0.24, now + offset + 0.025);
      g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.30);

      noise.connect(bp);
      bp.connect(g);
      g.connect(ctx.destination);
      noise.start(now + offset);
    });

    // Ethereal Unlimited Void chord shimmer
    const freqs = [440, 659.25, 880, 1174.66];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + idx * 0.05);

      g.gain.setValueAtTime(0.0001, now + idx * 0.05);
      g.gain.linearRampToValueAtTime(0.036, now + idx * 0.05 + 0.14);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 2.8);

      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now + idx * 0.05);
      osc.stop(now + 2.9);
    });

    this.startDrone();
  }

  startDrone() {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.stopDrone();

    const now = ctx.currentTime;
    const oscA = ctx.createOscillator();
    const oscB = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    oscA.type = 'sine';
    oscB.type = 'triangle';
    oscA.frequency.value = 52;
    oscB.frequency.value = 104.35;

    filter.type = 'lowpass';
    filter.frequency.value = 280;

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.07, now + 1.5);

    oscA.connect(filter);
    oscB.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    oscA.start(now);
    oscB.start(now);

    this.droneNodes = { oscA, oscB, gain };
  }

  stopDrone() {
    if (!this.droneNodes || !this.ctx) return;
    const { oscA, oscB, gain } = this.droneNodes;
    const now = this.ctx.currentTime;
    try {
      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(Math.max(gain.gain.value, 0.0001), now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.5);
      oscA.stop(now + 0.55);
      oscB.stop(now + 0.55);
    } catch {
      // Ignore already-stopped nodes
    }
    this.droneNodes = null;
  }

  playRelease() {
    this.stopDrone();
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Glass-shatter crystalline chime + downward sweep
    [1640, 1280, 920].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.05);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.35, now + 0.75 + i * 0.05);

      g.gain.setValueAtTime(0.001, now + i * 0.05);
      g.gain.linearRampToValueAtTime(0.055, now + i * 0.05 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.8 + i * 0.05);

      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now + i * 0.05);
      osc.stop(now + 0.85 + i * 0.05);
    });
  }
}
