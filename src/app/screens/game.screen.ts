import { Component, ElementRef, isDevMode, OnDestroy, afterRenderEffect, computed, inject, input, signal, untracked, viewChild } from '@angular/core';
import { AnalyticsService } from '../core/analytics.service';
import { AudioService } from '../core/audio.service';
import { ShareService } from '../core/share.service';
import { NavService } from '../core/nav.service';
import { ProgressService } from '../core/progress.service';
import { EnginePhase, GameEngine } from '../game/engine';
import { LEVELS, parTime } from '../game/levels';
import { HudState, InputState, RunResult } from '../game/types';
import { GameEvent, bikeStatsFor } from '../game/world';
import { formatTime } from './format';

interface Toast {
  id: number;
  text: string;
  sub?: string;
  kind: 'trick' | 'info' | 'warn';
}

@Component({
  selector: 'app-game',
  template: `
    <div class="game-root" [class.touch]="showTouch()">
      <canvas #cv class="game-canvas" aria-label="Game view"></canvas>

      <div class="hud" [class.hidden]="phase() === 'finished'">
        <div class="hud-block hud-left">
          <div class="hud-level">LEVEL {{ level().id }} · {{ level().name }}</div>
          <div class="hud-time" aria-label="Elapsed time">{{ fmt(hud().time) }}</div>
        </div>
        <div class="hud-progress" aria-hidden="true">
          <div class="track">
            <div class="fill" [style.width.%]="hud().progress * 100"></div>
            @for (cp of checkpointMarks(); track $index) {
              <div class="cp" [class.reached]="hud().progress >= cp" [style.left.%]="cp * 100"></div>
            }
            <div class="rider" [style.left.%]="hud().progress * 100">🏍️</div>
            <div class="flag">🏁</div>
          </div>
        </div>
        <div class="hud-block hud-right">
          <div class="hud-coins">🪙 {{ hud().coins }}</div>
          <div class="fuel" [class.low]="hud().fuel < 0.25" aria-label="Fuel">
            <span>⛽</span>
            <div class="fuel-bar"><div [style.width.%]="hud().fuel * 100"></div></div>
          </div>
          <button class="icon-btn" (click)="togglePause()" aria-label="Pause">❚❚</button>
        </div>
      </div>

      <div class="speedo" [class.hidden]="phase() === 'finished'">
        <b>{{ kmh() }}</b><span>km/h</span>
        <em>{{ hud().score }} pts</em>
      </div>

      @if (countdown() !== null) {
        <div class="countdown" [class.go]="countdown() === 0">{{ countdown() === 0 ? 'GO!' : countdown() }}</div>
      }

      <div class="toasts" aria-live="polite">
        @for (t of toasts(); track t.id) {
          <div class="toast" [class]="'toast toast-' + t.kind">
            <b>{{ t.text }}</b>
            @if (t.sub) { <span>{{ t.sub }}</span> }
          </div>
        }
      </div>

      @if (showTouch() && phase() !== 'finished') {
        <div class="touch-controls">
          <div class="touch-group left">
            <button class="tbtn" aria-label="Lean back" (pointerdown)="press($event, 'leanBack')" (pointerup)="release($event, 'leanBack')" (pointercancel)="release($event, 'leanBack')" (lostpointercapture)="release($event, 'leanBack')">↺</button>
            <button class="tbtn" aria-label="Lean forward" (pointerdown)="press($event, 'leanFwd')" (pointerup)="release($event, 'leanFwd')" (pointercancel)="release($event, 'leanFwd')" (lostpointercapture)="release($event, 'leanFwd')">↻</button>
          </div>
          <div class="touch-group right">
            <button class="tbtn brake" aria-label="Brake" (pointerdown)="press($event, 'brake')" (pointerup)="release($event, 'brake')" (pointercancel)="release($event, 'brake')" (lostpointercapture)="release($event, 'brake')">BRAKE</button>
            <button class="tbtn gas" aria-label="Gas" (pointerdown)="press($event, 'throttle')" (pointerup)="release($event, 'throttle')" (pointercancel)="release($event, 'throttle')" (lostpointercapture)="release($event, 'throttle')">GAS</button>
          </div>
        </div>
      }

      @if (paused()) {
        <div class="overlay" role="dialog" aria-label="Paused">
          <div class="modal">
            <h2>Paused</h2>
            <p class="muted">{{ level().name }} · {{ fmt(hud().time) }}</p>
            <div class="modal-actions">
              <button class="btn btn-primary btn-lg" (click)="togglePause()" autofocus>▶ Resume</button>
              <button class="btn" (click)="restart()">↻ Restart level</button>
              <button class="btn" (click)="toggleFullscreen()">⛶ Fullscreen</button>
              <button class="btn btn-ghost" (click)="quit()">Exit to levels</button>
              <a class="btn btn-ghost" href="https://questarc.github.io/">◂ All games</a>
            </div>
          </div>
        </div>
      }

      @if (phase() === 'crashed' || phase() === 'nofuel') {
        <div class="overlay" role="dialog" aria-label="Crashed">
          <div class="modal">
            <h2 class="bad">{{ phase() === 'nofuel' ? 'Out of fuel!' : crashTitle() }}</h2>
            <p class="muted">{{ phase() === 'nofuel' ? 'Grab the red fuel cans to keep going.' : crashTip() }}</p>
            <div class="modal-actions">
              <button class="btn btn-primary btn-lg" (click)="respawn()" autofocus>↻ Retry from {{ hasCheckpoint() ? 'checkpoint' : 'start' }}</button>
              <button class="btn" (click)="restart()">Restart level</button>
              <button class="btn btn-ghost" (click)="quit()">Exit to levels</button>
            </div>
            <p class="kbd-hint">Press <kbd>Enter</kbd> to retry</p>
          </div>
        </div>
      }

      @if (result(); as r) {
        <div class="overlay" role="dialog" aria-label="Level complete">
          <div class="modal result">
            <h2>Level Complete!</h2>
            <div class="result-stars">
              @for (s of [1, 2, 3]; track s) {
                <span [class.on]="r.stars >= s" [style.animation-delay.ms]="300 + s * 250">★</span>
              }
            </div>
            <div class="result-grid">
              <div><span>Time</span><b>{{ fmt(r.time) }}</b>@if (r.newBest && !r.firstClear) { <em>NEW BEST</em> }</div>
              <div><span>3★ par</span><b>{{ fmt(par()) }}</b></div>
              <div><span>Coins</span><b>{{ r.coins }}</b></div>
              <div><span>Flips</span><b>{{ r.flips }}</b></div>
              <div><span>Crashes</span><b>{{ r.crashes }}</b></div>
              <div><span>Score</span><b>{{ r.score }}</b></div>
            </div>
            <div class="earned">+{{ r.coinsEarned }} 🪙 earned</div>
            <div class="modal-actions">
              @if (hasNext()) {
                <button class="btn btn-primary btn-lg" (click)="next()" autofocus>Next level ▶</button>
              } @else {
                <p class="muted">You conquered every world. Legend! 🏆</p>
              }
              <button class="btn btn-share" (click)="shareResult(r)">📣 Challenge friends</button>
              <button class="btn" (click)="restart()">↻ Ride again</button>
              <button class="btn" (click)="garage()">🔧 Garage</button>
              <button class="btn btn-ghost" (click)="quit()">Levels</button>
            </div>
          </div>
        </div>
      }

      <div class="rotate-hint">
        <div>📱↻</div>
        <p>Rotate your device to landscape for the best ride.</p>
      </div>
    </div>
  `,
  host: {
    '(document:keydown)': 'onKey($event)',
    '(document:visibilitychange)': 'onVisibility()',
  },
})
export class GameScreen implements OnDestroy {
  readonly levelId = input.required<number>();

  private readonly progress = inject(ProgressService);
  private readonly nav = inject(NavService);
  private readonly audio = inject(AudioService);
  private readonly analytics = inject(AnalyticsService);
  private readonly sharer = inject(ShareService);
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('cv');

  protected readonly level = computed(() => LEVELS.find((l) => l.id === this.levelId()) ?? LEVELS[0]);
  protected readonly par = computed(() => parTime(this.level()));
  protected readonly hud = signal<HudState>({ time: 0, speed: 0, fuel: 1, coins: 0, progress: 0, score: 0 });
  protected readonly phase = signal<EnginePhase>('countdown');
  protected readonly paused = signal(false);
  protected readonly countdown = signal<number | null>(null);
  protected readonly toasts = signal<Toast[]>([]);
  protected readonly result = signal<RunResult | null>(null);
  protected readonly checkpointMarks = signal<number[]>([]);
  protected readonly hasCheckpoint = signal(false);
  protected readonly crashReason = signal<'head' | 'hazard' | 'fall'>('head');
  protected readonly kmh = computed(() => Math.round(this.hud().speed * 0.09));
  protected readonly hasNext = computed(() => this.level().id < LEVELS.length);
  protected readonly fmt = formatTime;
  protected readonly showTouch = computed(() => {
    const mode = this.progress.settings().touchControls;
    if (mode === 'on') return true;
    if (mode === 'off') return false;
    return typeof matchMedia !== 'undefined' && (matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0);
  });

  private engine: GameEngine | null = null;
  private toastId = 0;

  constructor() {
    afterRenderEffect(() => {
      const level = this.level();
      untracked(() => this.load(level.id));
    });
  }

  ngOnDestroy() {
    this.engine?.destroy();
    this.engine = null;
  }

  private load(levelId: number) {
    this.engine?.destroy();
    const level = LEVELS.find((l) => l.id === levelId) ?? LEVELS[0];
    this.result.set(null);
    this.paused.set(false);
    this.toasts.set([]);
    this.hasCheckpoint.set(false);
    // Dev-only QA/capture switches, e.g. ?autopilot&stunts&capture&zoom=1.8
    const q = new URLSearchParams(location.search);
    const dev = isDevMode();
    const zoom = Number(q.get('zoom'));
    this.engine = new GameEngine(this.canvas().nativeElement, level, bikeStatsFor(this.progress.upgrades()), this.audio, {
      hud: (h) => this.hud.set(h),
      phase: (p) => this.onPhase(p),
      countdown: (n) => this.countdown.set(n),
      event: (e) => this.onEvent(e),
      pauseRequest: () => this.togglePause(),
    }, {
      autoRide: dev && q.has('autopilot'),
      stunts: dev && q.has('stunts'),
      capture: dev && q.has('capture'),
      zoom: dev && zoom > 0 ? zoom : undefined,
    });
    const t = this.engine.world.terrain;
    this.checkpointMarks.set(t.checkpoints.map((c) => (c.x - t.startX) / (t.finishX - t.startX)));
    this.engine.start();
    this.analytics.track('level_start', { level: level.id });
  }

  private onPhase(p: EnginePhase) {
    this.phase.set(p);
    const w = this.engine?.world;
    if (!w) return;
    if (p === 'crashed') {
      this.progress.noteCrash();
      this.analytics.track('crash', { level: this.level().id, reason: this.crashReason() });
    }
    if (p === 'finished' && !this.result()) {
      this.result.set(
        this.progress.completeRun({
          levelId: this.level().id,
          time: w.time,
          coins: w.coins,
          flips: w.flips,
          trickPoints: w.trickPoints,
          crashes: w.crashes,
        }),
      );
      const r = this.result()!;
      this.analytics.track('level_complete', { level: r.levelId, time: Math.round(r.time * 100) / 100, stars: r.stars, flips: r.flips, crashes: r.crashes });
    }
  }

  private onEvent(e: GameEvent) {
    switch (e.type) {
      case 'trick':
        this.toast({ text: e.label, sub: `+${e.points}`, kind: 'trick' });
        break;
      case 'checkpoint':
        this.hasCheckpoint.set(true);
        this.toast({ text: 'Checkpoint!', kind: 'info' });
        break;
      case 'crash':
        this.crashReason.set(e.reason);
        this.crashTip.set(this.pickTip(e.reason));
        break;
      case 'nofuel':
        break;
    }
  }

  private toast(t: Omit<Toast, 'id'>) {
    const id = ++this.toastId;
    this.toasts.update((l) => [...l.slice(-2), { ...t, id }]);
    setTimeout(() => this.toasts.update((l) => l.filter((x) => x.id !== id)), 1800);
  }

  protected crashTitle(): string {
    switch (this.crashReason()) {
      case 'hazard': {
        const hz = this.level().theme.hazard;
        return hz === 'lava' ? 'Toasted!' : hz === 'acid' ? 'Dissolved!' : hz === 'void' ? 'Into the abyss!' : 'Splash!';
      }
      case 'fall':
        return 'Wipeout!';
      default:
        return 'Crashed!';
    }
  }

  protected readonly crashTip = signal('');

  private pickTip(reason: 'head' | 'hazard' | 'fall'): string {
    const tips = reason === 'hazard'
      ? ['Hit the ramp at full throttle to clear the gap.', 'Keep the gas pinned on the run-up before a jump.']
      : [
          'Lean so both wheels land parallel to the ground.',
          'Lean back when going off a drop.',
          'Ease off the gas if the front wheel lifts too high.',
          'Use ↺ / ↻ in the air to line up your landing.',
        ];
    return tips[Math.floor(Math.random() * tips.length)];
  }

  // --------------------------------------------------------------- actions
  protected press(e: PointerEvent, key: keyof InputState) {
    e.preventDefault();
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    (e.target as HTMLElement).classList.add('down');
    if (this.engine) this.engine.touch[key] = true;
  }

  protected release(e: PointerEvent, key: keyof InputState) {
    (e.target as HTMLElement).classList.remove('down');
    if (this.engine) this.engine.touch[key] = false;
  }

  protected togglePause() {
    const p = this.phase();
    if (p !== 'running' && p !== 'countdown') return;
    const next = !this.paused();
    this.paused.set(next);
    this.engine?.setPaused(next);
    this.audio.play('click');
  }

  protected respawn() {
    this.audio.play('click');
    this.engine?.respawn();
  }

  protected restart() {
    this.audio.play('click');
    this.result.set(null);
    this.paused.set(false);
    this.toasts.set([]);
    this.hasCheckpoint.set(false);
    if (this.engine) {
      this.engine.restart();
      const t = this.engine.world.terrain;
      this.checkpointMarks.set(t.checkpoints.map((c) => (c.x - t.startX) / (t.finishX - t.startX)));
    }
  }

  protected async shareResult(r: RunResult) {
    const stars = '⭐'.repeat(r.stars);
    const flips = r.flips > 0 ? ` and landed ${r.flips} flip${r.flips > 1 ? 's' : ''}` : '';
    const text = `I beat ${this.level().name} in Moto Rush in ${formatTime(r.time)} ${stars}${flips}! Can you beat my time? 🏍️`;
    const outcome = await this.sharer.share(text, 'result');
    if (outcome === 'copied') this.toast({ text: 'Link copied!', sub: 'Paste it anywhere', kind: 'info' });
    else if (outcome === 'failed') this.toast({ text: 'Could not share', kind: 'warn' });
  }

  protected next() {
    this.audio.play('click');
    this.nav.play(this.level().id + 1);
  }

  protected quit() {
    this.audio.play('click');
    this.nav.go('levels');
  }

  protected garage() {
    this.audio.play('click');
    this.nav.go('garage');
  }

  protected toggleFullscreen() {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void document.documentElement.requestFullscreen?.().catch(() => undefined);
  }

  protected onKey(e: KeyboardEvent) {
    if (e.repeat) return;
    const p = this.phase();
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (p === 'running' || p === 'countdown') this.togglePause();
      return;
    }
    if ((e.code === 'Enter' || e.code === 'KeyR') && (p === 'crashed' || p === 'nofuel')) {
      e.preventDefault();
      this.respawn();
      return;
    }
    if (e.code === 'Enter' && p === 'finished' && this.result() && this.hasNext()) {
      e.preventDefault();
      this.next();
    }
  }

  protected onVisibility() {
    if (document.hidden && !this.paused() && (this.phase() === 'running' || this.phase() === 'countdown')) {
      this.togglePause();
    }
  }
}
