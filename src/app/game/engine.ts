import { AudioService } from '../core/audio.service';
import { autopilot } from './autopilot';
import { Particles } from './particles';
import { Renderer } from './renderer';
import { buildTerrain } from './terrain';
import { BikeStats, HudState, InputState, LevelDef, emptyInput } from './types';
import { GameEvent, World, WorldState } from './world';

export type EnginePhase = 'countdown' | WorldState;

export interface EngineHooks {
  hud?(h: HudState): void;
  event?(e: GameEvent): void;
  phase?(p: EnginePhase): void;
  countdown?(n: number | null): void;
  pauseRequest?(): void;
}

const H = 1 / 240;

export interface EngineOptions {
  /** Menu background: AI rides, no input, no audio. */
  demo?: boolean;
  /** Dev/QA only: the AI rides the player's bike. */
  autoRide?: boolean;
  /** Dev only: the AI attempts backflips on big jumps (for trailers). */
  stunts?: boolean;
  /** Dev only: no animation loop; frames are advanced via window.__moto.advance(dt). */
  capture?: boolean;
  /** Dev only: override the camera zoom. */
  zoom?: number;
}
const KEYMAP: Record<string, keyof InputState> = {
  ArrowUp: 'throttle',
  KeyW: 'throttle',
  Space: 'throttle',
  ArrowDown: 'brake',
  KeyS: 'brake',
  ArrowLeft: 'leanBack',
  KeyA: 'leanBack',
  ArrowRight: 'leanFwd',
  KeyD: 'leanFwd',
};

export class GameEngine {
  world!: World;
  readonly touch: InputState = emptyInput();
  private readonly keys: InputState = emptyInput();
  private readonly input: InputState = emptyInput();
  private readonly ctx: CanvasRenderingContext2D;
  private renderer: Renderer;
  private readonly particles = new Particles();
  private raf = 0;
  private last = 0;
  private acc = 0;
  private clock = 0;
  private hudTimer = 0;
  private countdown = 0;
  private lastCount = -1;
  private paused = false;
  private phase: EnginePhase = 'countdown';
  private phaseAnnounced = false;
  private readonly resizeObs: ResizeObserver;
  private gamepadPausePrev = false;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly level: LevelDef,
    private readonly stats: BikeStats,
    private readonly audio: AudioService | null,
    private readonly hooks: EngineHooks,
    private readonly opts: EngineOptions = {},
  ) {
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Canvas 2D not supported');
    this.ctx = ctx;
    this.renderer = new Renderer(ctx, level);
    this.renderer.zoomOverride = opts.zoom ?? null;
    this.resizeObs = new ResizeObserver(() => this.resize());
    this.resizeObs.observe(canvas);
    this.resize();
    this.newWorld();
    if (!opts.demo) {
      window.addEventListener('keydown', this.onKeyDown);
      window.addEventListener('keyup', this.onKeyUp);
      window.addEventListener('blur', this.onBlur);
    }
  }

  private get demo(): boolean {
    return !!this.opts.demo;
  }

  start() {
    if (this.opts.capture) {
      (window as unknown as { __moto: unknown }).__moto = {
        advance: (dt: number) => {
          this.update(dt);
          this.renderer.draw(this.world, this.particles, this.clock);
        },
        world: () => this.world,
      };
      this.renderer.draw(this.world, this.particles, this.clock);
      return;
    }
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
    if (!this.demo) this.audio?.startEngine();
  }

  destroy() {
    cancelAnimationFrame(this.raf);
    this.resizeObs.disconnect();
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    if (!this.demo) this.audio?.stopEngine();
  }

  setPaused(p: boolean) {
    this.paused = p;
    if (!p) this.last = performance.now();
    if (!this.demo) this.audio?.setEngine(0, false, !p && this.phase === 'running');
  }

  /** Restart the whole level (fresh pickups and checkpoints). */
  restart() {
    this.newWorld();
    this.setPaused(false);
  }

  /** Continue from the last checkpoint after a crash or running dry. */
  respawn() {
    this.world.respawn();
    this.world.events.length = 0;
    this.particles.clear();
    this.renderer.follow(this.world, 0, true);
    this.setPhase('running');
    this.setPaused(false);
  }

  private newWorld() {
    const terrain = buildTerrain(this.level);
    this.world = new World(this.level, terrain, this.stats);
    this.particles.clear();
    this.renderer = new Renderer(this.ctx, this.level);
    this.renderer.zoomOverride = this.opts.zoom ?? null;
    this.resize();
    this.renderer.follow(this.world, 0, true);
    this.acc = 0;
    this.countdown = this.demo ? 0 : 3.2;
    this.lastCount = -1;
    this.setPhase(this.demo ? 'running' : 'countdown');
    Object.assign(this.keys, emptyInput());
  }

  private setPhase(p: EnginePhase) {
    this.phase = p;
    this.phaseAnnounced = p === 'running' || p === 'countdown';
    if (this.phaseAnnounced) this.hooks.phase?.(p);
  }

  private resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width));
    const h = Math.max(1, Math.round(rect.height));
    if (this.canvas.width !== Math.round(w * dpr) || this.canvas.height !== Math.round(h * dpr)) {
      this.canvas.width = Math.round(w * dpr);
      this.canvas.height = Math.round(h * dpr);
    }
    this.renderer?.resize(w, h, dpr);
  }

  private readonly onKeyDown = (e: KeyboardEvent) => {
    const k = KEYMAP[e.code];
    if (k) {
      this.keys[k] = true;
      e.preventDefault();
    }
  };

  private readonly onKeyUp = (e: KeyboardEvent) => {
    const k = KEYMAP[e.code];
    if (k) {
      this.keys[k] = false;
      e.preventDefault();
    }
  };

  private readonly onBlur = () => {
    Object.assign(this.keys, emptyInput());
  };

  private readGamepad(out: InputState) {
    const pads = navigator.getGamepads?.() ?? [];
    for (const gp of pads) {
      if (!gp) continue;
      const b = (i: number) => !!gp.buttons[i]?.pressed || (gp.buttons[i]?.value ?? 0) > 0.3;
      const ax = gp.axes[0] ?? 0;
      out.throttle ||= b(7) || b(0);
      out.brake ||= b(6) || b(1) || b(2);
      out.leanBack ||= ax < -0.4 || b(14);
      out.leanFwd ||= ax > 0.4 || b(15);
      const pause = b(9);
      if (pause && !this.gamepadPausePrev) this.hooks.pauseRequest?.();
      this.gamepadPausePrev = pause;
    }
  }

  private readonly frame = (ts: number) => {
    this.raf = requestAnimationFrame(this.frame);
    const dt = Math.min(0.05, Math.max(0, (ts - this.last) / 1000));
    this.last = ts;
    if (!this.paused) this.update(dt);
    this.renderer.draw(this.world, this.particles, this.clock);
  };

  private update(dt: number) {
    this.clock += dt;
    const world = this.world;

    if (this.demo || this.opts.autoRide) {
      autopilot(world, this.input, this.demo ? 0.6 : 1, !!this.opts.stunts);
    } else {
      this.input.throttle = this.keys.throttle || this.touch.throttle;
      this.input.brake = this.keys.brake || this.touch.brake;
      this.input.leanBack = this.keys.leanBack || this.touch.leanBack;
      this.input.leanFwd = this.keys.leanFwd || this.touch.leanFwd;
      this.readGamepad(this.input);
    }

    if (this.phase === 'countdown') {
      this.countdown -= dt;
      const n = Math.ceil(this.countdown - 0.2);
      if (n !== this.lastCount) {
        this.lastCount = n;
        if (n > 0) {
          this.hooks.countdown?.(n);
          this.audio?.play('beep');
        } else {
          this.hooks.countdown?.(0);
          this.audio?.play('go');
          this.setPhase('running');
          setTimeout(() => this.hooks.countdown?.(null), 700);
        }
      }
    } else {
      this.acc += dt;
      let n = 0;
      while (this.acc >= H && n < 14) {
        world.step(H, this.input);
        this.acc -= H;
        n++;
      }
      if (n >= 14) this.acc = 0;
    }

    for (const e of world.events) this.handleEvent(e);
    world.events.length = 0;

    this.emitDust(dt);
    this.particles.update(dt);
    this.renderer.follow(world, dt);

    // state transitions are announced after a short beat so crashes can play out
    if (!this.phaseAnnounced && this.phase !== world.state) this.phase = world.state;
    if (world.state !== 'running' && this.phase === 'running') {
      this.phase = world.state;
      this.phaseAnnounced = false;
    }
    if (!this.phaseAnnounced) {
      const wait = this.phase === 'crashed' ? 1.3 : this.phase === 'finished' ? 1.4 : 0.6;
      if (world.stateTime > wait) {
        if (this.demo) {
          if (this.phase === 'finished') this.newWorld();
          else this.respawn();
        } else {
          this.phaseAnnounced = true;
          this.hooks.phase?.(this.phase);
        }
      }
    }

    if (!this.demo) {
      const sp = world.speed;
      this.audio?.setEngine(Math.min(1, sp / this.stats.maxSpeed), this.input.throttle && world.fuel > 0, this.phase === 'running' && !world.bike.crashed);
      this.hudTimer -= dt;
      if (this.hudTimer <= 0) {
        this.hudTimer = 0.08;
        this.hooks.hud?.({
          time: world.time,
          speed: sp,
          fuel: world.fuel / this.stats.fuelCapacity,
          coins: world.coins,
          progress: world.progress,
          score: world.coins * 10 + world.trickPoints,
        });
      }
    }
  }

  private handleEvent(e: GameEvent) {
    const theme = this.level.theme;
    const P = this.particles;
    switch (e.type) {
      case 'coin':
        P.burst(e.x, e.y, 8, { color: '#ffe066', kind: 'star', speed: 160, life: 0.4, size: 4 });
        this.audio?.play('coin');
        break;
      case 'fuel':
        P.burst(e.x, e.y, 14, { color: '#ff5252', kind: 'star', speed: 200, life: 0.5, size: 5 });
        P.spawn({ x: e.x, y: e.y - 30, vy: -60, life: 1, max: 1, kind: 'text', text: 'FUEL FULL', color: '#ff8a8a', size: 22 });
        this.audio?.play('fuel');
        break;
      case 'checkpoint': {
        const c = this.world.terrain.checkpoints[e.index];
        P.burst(c.x, c.y - 100, 24, { color: '#2ecc71', kind: 'star', speed: 260, life: 0.8, size: 5, gravity: 400 });
        this.audio?.play('checkpoint');
        this.hooks.event?.(e);
        break;
      }
      case 'trick': {
        const b = this.world.bike;
        P.spawn({ x: b.H.x, y: b.H.y - 40, vy: -70, life: 1.3, max: 1.3, kind: 'text', text: `+${e.points}`, color: '#ffe066', size: 26 });
        this.audio?.play('trick');
        this.hooks.event?.(e);
        break;
      }
      case 'land':
        P.burst(e.x, e.y, Math.min(20, Math.floor(e.impact / 60)), { color: theme.dust, kind: 'dust', speed: e.impact * 0.3, life: 0.6, size: 6, spread: Math.PI * 0.9 });
        this.audio?.play('land', e.impact / 900);
        break;
      case 'crash': {
        const hazard = e.reason === 'hazard';
        const color = theme.hazard === 'lava' ? '#ff7a1a' : theme.hazard === 'acid' ? '#8dff4a' : theme.hazard === 'void' ? '#888' : '#7cc4ff';
        P.burst(e.x, e.y, hazard ? 40 : 26, {
          color: hazard ? color : '#ffd166', kind: hazard ? 'drop' : 'spark', speed: hazard ? 420 : 320, life: 0.9, size: hazard ? 5 : 4, gravity: 900,
          spread: hazard ? Math.PI * 0.8 : Math.PI * 2,
        });
        this.renderer.cam.shake = 14;
        this.audio?.play(hazard && theme.hazard !== 'void' ? 'splash' : 'crash');
        this.hooks.event?.(e);
        if ('vibrate' in navigator && !this.demo) navigator.vibrate?.(120);
        break;
      }
      case 'finish': {
        const t = this.world.terrain;
        const fy = t.heightAt(t.finishX);
        for (let i = 0; i < 4; i++) {
          P.burst(t.finishX + (i - 1.5) * 50, fy - 200, 26, {
            color: ['#ff5ee6', '#5ef0ff', '#ffe066', '#7cff6b'][i], kind: 'star', speed: 380, life: 1.4, size: 6, gravity: 500,
          });
        }
        this.audio?.play('finish');
        this.hooks.event?.(e);
        break;
      }
      case 'nofuel':
        this.hooks.event?.(e);
        break;
    }
  }

  private emitDust(dt: number) {
    const b = this.world.bike;
    if (!b.rearC || b.crashed) return;
    const sp = Math.abs(b.spinR * 17);
    const rate = (this.input.throttle ? 40 : 0) + sp / 25;
    if (Math.random() > rate * dt) return;
    const tx = -b.rearC.ny, ty = b.rearC.nx;
    this.particles.spawn({
      x: b.R.x - tx * 12 + b.rearC.nx * -14,
      y: b.R.y - ty * 12 + b.rearC.ny * -14,
      vx: -tx * (60 + Math.random() * 120) + (Math.random() - 0.5) * 40,
      vy: -ty * 60 - 40 - Math.random() * 60,
      life: 0.7,
      max: 0.7,
      size: 4 + Math.random() * 4,
      color: this.level.theme.dust,
      kind: 'dust',
      gravity: -20,
    });
  }
}
