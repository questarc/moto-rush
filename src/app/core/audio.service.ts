import { Injectable } from '@angular/core';

type Sfx = 'coin' | 'fuel' | 'checkpoint' | 'trick' | 'crash' | 'land' | 'finish' | 'click' | 'beep' | 'go' | 'splash' | 'buy' | 'error';

/**
 * All game audio is synthesized with WebAudio, so the game ships with no audio
 * assets. The context is created lazily on the first user gesture.
 */
@Injectable({ providedIn: 'root' })
export class AudioService {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private sfxBus!: GainNode;
  private musicBus!: GainNode;
  private engineOsc: OscillatorNode | null = null;
  private engineOsc2: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private musicTimer: ReturnType<typeof setInterval> | null = null;
  private nextNoteTime = 0;
  private step = 0;
  private sfxOn = true;
  private musicOn = true;

  configure(sfx: boolean, music: boolean) {
    this.sfxOn = sfx;
    this.musicOn = music;
    if (!this.ctx) return;
    this.sfxBus.gain.value = sfx ? 1 : 0;
    this.musicBus.gain.value = music ? 0.5 : 0;
  }

  /** Must be called from a user gesture at least once. */
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.7;
      this.master.connect(this.ctx.destination);
      this.sfxBus = this.ctx.createGain();
      this.sfxBus.connect(this.master);
      this.musicBus = this.ctx.createGain();
      this.musicBus.connect(this.master);
      this.configure(this.sfxOn, this.musicOn);
      const len = this.ctx.sampleRate;
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      this.startMusic();
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  suspend() {
    if (this.ctx && this.ctx.state === 'running') void this.ctx.suspend();
  }

  resume() {
    if (this.ctx && this.ctx.state === 'suspended') void this.ctx.resume();
  }

  // ------------------------------------------------------------ engine
  startEngine() {
    if (!this.ctx || this.engineOsc) return;
    const c = this.ctx;
    this.engineOsc = c.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc2 = c.createOscillator();
    this.engineOsc2.type = 'square';
    this.engineFilter = c.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 600;
    this.engineFilter.Q.value = 4;
    this.engineGain = c.createGain();
    this.engineGain.gain.value = 0;
    const g2 = c.createGain();
    g2.gain.value = 0.5;
    this.engineOsc.connect(this.engineFilter);
    this.engineOsc2.connect(g2).connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain).connect(this.sfxBus);
    this.engineOsc.frequency.value = 50;
    this.engineOsc2.frequency.value = 25;
    this.engineOsc.start();
    this.engineOsc2.start();
  }

  setEngine(rpm: number, throttle: boolean, running: boolean) {
    if (!this.ctx || !this.engineOsc || !this.engineOsc2 || !this.engineGain || !this.engineFilter) return;
    const t = this.ctx.currentTime;
    const f = 42 + rpm * 120 + (throttle ? 18 : 0);
    this.engineOsc.frequency.setTargetAtTime(f, t, 0.05);
    this.engineOsc2.frequency.setTargetAtTime(f * 0.5, t, 0.05);
    this.engineFilter.frequency.setTargetAtTime(throttle ? 900 + rpm * 1400 : 450 + rpm * 500, t, 0.08);
    this.engineGain.gain.setTargetAtTime(running ? (throttle ? 0.16 : 0.08) : 0, t, 0.1);
  }

  stopEngine() {
    if (!this.engineOsc) return;
    try {
      this.engineOsc.stop();
      this.engineOsc2?.stop();
    } catch {
      /* already stopped */
    }
    this.engineOsc.disconnect();
    this.engineOsc2?.disconnect();
    this.engineGain?.disconnect();
    this.engineOsc = this.engineOsc2 = null;
    this.engineGain = null;
    this.engineFilter = null;
  }

  // ------------------------------------------------------------ sfx
  play(kind: Sfx, intensity = 1) {
    const c = this.ctx;
    if (!c || !this.sfxOn) return;
    const t = c.currentTime;
    switch (kind) {
      case 'coin':
        this.tone(988, t, 0.06, 'square', 0.12);
        this.tone(1319, t + 0.06, 0.12, 'square', 0.12);
        break;
      case 'fuel':
        [523, 659, 784, 1047].forEach((f, i) => this.tone(f, t + i * 0.06, 0.1, 'triangle', 0.2));
        break;
      case 'checkpoint':
        [659, 784, 988].forEach((f, i) => this.tone(f, t + i * 0.09, 0.16, 'triangle', 0.22));
        break;
      case 'trick':
        [784, 988, 1175, 1568].forEach((f, i) => this.tone(f, t + i * 0.05, 0.12, 'square', 0.1));
        break;
      case 'beep':
        this.tone(440, t, 0.15, 'square', 0.15);
        break;
      case 'go':
        this.tone(880, t, 0.35, 'square', 0.18);
        break;
      case 'click':
        this.tone(660, t, 0.04, 'triangle', 0.15);
        break;
      case 'buy':
        [523, 784, 1047].forEach((f, i) => this.tone(f, t + i * 0.07, 0.14, 'triangle', 0.22));
        break;
      case 'error':
        this.tone(180, t, 0.18, 'sawtooth', 0.15);
        break;
      case 'land':
        this.noise(t, 0.12, 300, 0.25 * Math.min(1, intensity));
        break;
      case 'crash':
        this.noise(t, 0.5, 900, 0.5);
        this.tone(120, t, 0.35, 'sawtooth', 0.25, 40);
        break;
      case 'splash':
        this.noise(t, 0.6, 2200, 0.35);
        break;
      case 'finish':
        [523, 659, 784, 1047, 784, 1047].forEach((f, i) => this.tone(f, t + i * 0.11, 0.22, 'square', 0.14));
        break;
    }
  }

  private tone(freq: number, t: number, dur: number, type: OscillatorType, vol: number, slideTo?: number) {
    const c = this.ctx!;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.sfxBus);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  private noise(t: number, dur: number, cutoff: number, vol: number) {
    const c = this.ctx!;
    if (!this.noiseBuf) return;
    const src = c.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = cutoff;
    const g = c.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(this.sfxBus);
    src.start(t);
    src.stop(t + dur);
  }

  // ------------------------------------------------------------ music
  startMusic() {
    if (!this.ctx || this.musicTimer) return;
    this.nextNoteTime = this.ctx.currentTime + 0.1;
    this.step = 0;
    this.musicTimer = setInterval(() => this.scheduleMusic(), 100);
  }

  stopMusic() {
    if (this.musicTimer) clearInterval(this.musicTimer);
    this.musicTimer = null;
  }

  private scheduleMusic() {
    const c = this.ctx;
    if (!c) return;
    const spb = 60 / 128 / 2; // eighth notes at 128 bpm
    // A minor - F - C - G progression
    const roots = [45, 41, 48, 43];
    const arp = [0, 7, 12, 15, 12, 7, 3, 7];
    while (this.nextNoteTime < c.currentTime + 0.3) {
      const t = this.nextNoteTime;
      const bar = Math.floor(this.step / 16) % 4;
      const root = roots[bar];
      const s = this.step % 16;
      if (s % 4 === 0) this.musicTone(midi(root - 12), t, spb * 1.8, 'triangle', 0.22, true);
      if (s % 2 === 0 || this.step % 64 > 32) {
        const minorThird = bar === 0 ? 3 : 4;
        const note = root + 12 + (arp[s % 8] === 3 || arp[s % 8] === 15 ? arp[s % 8] - 3 + minorThird : arp[s % 8]);
        this.musicTone(midi(note), t, spb * 0.9, 'square', 0.035, false);
      }
      if (s % 4 === 0) this.kick(t);
      if (s % 8 === 4) this.hat(t, 0.12);
      if (s % 2 === 1) this.hat(t, 0.04);
      this.nextNoteTime += spb;
      this.step++;
    }
  }

  private musicTone(freq: number, t: number, dur: number, type: OscillatorType, vol: number, bass: boolean) {
    const c = this.ctx!;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    if (bass) {
      o.connect(g).connect(this.musicBus);
    } else {
      const f = c.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 2400;
      o.connect(f).connect(g).connect(this.musicBus);
    }
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  private kick(t: number) {
    const c = this.ctx!;
    const o = c.createOscillator();
    const g = c.createGain();
    o.frequency.setValueAtTime(140, t);
    o.frequency.exponentialRampToValueAtTime(40, t + 0.12);
    g.gain.setValueAtTime(0.35, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);
    o.connect(g).connect(this.musicBus);
    o.start(t);
    o.stop(t + 0.16);
  }

  private hat(t: number, vol: number) {
    const c = this.ctx!;
    if (!this.noiseBuf) return;
    const src = c.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = c.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 7000;
    const g = c.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    src.connect(f).connect(g).connect(this.musicBus);
    src.start(t, Math.random() * 0.5);
    src.stop(t + 0.06);
  }
}

function midi(n: number): number {
  return 440 * Math.pow(2, (n - 69) / 12);
}
