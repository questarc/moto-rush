import { Component, ElementRef, OnDestroy, afterNextRender, inject, signal, viewChild } from '@angular/core';
import { NavService } from '../core/nav.service';
import { ProgressService } from '../core/progress.service';
import { AudioService } from '../core/audio.service';
import { ShareService } from '../core/share.service';
import { GameEngine } from '../game/engine';
import { LEVELS } from '../game/levels';
import { bikeStatsFor } from '../game/world';

@Component({
  selector: 'app-menu',
  template: `
    <div class="screen menu-screen">
      <canvas #bg class="bg-canvas" aria-hidden="true"></canvas>
      <div class="menu-shade"></div>
      <header class="topbar">
        <a class="chip chip-btn chip-home" href="https://questarc.github.io/" aria-label="Back to QuestArc Arcade, all games">◂ All games</a>
        <button class="chip chip-btn" (click)="share()" aria-label="Share Moto Rush">📣 Share</button>
        <div class="chip" title="Coins">🪙 {{ progress.coins() }}</div>
        <div class="chip" title="Stars">★ {{ progress.totalStars() }} / {{ progress.maxStars }}</div>
      </header>
      @if (copied()) { <div class="copied-toast" role="status">Link copied! Paste it anywhere 🔗</div> }
      <main class="menu-main">
        <h1 class="logo" aria-label="Moto Rush"><span>MOTO</span><span class="accent">RUSH</span></h1>
        <p class="tagline">Physics motocross across 12 wild worlds</p>
        <nav class="menu-buttons">
          <button class="btn btn-primary btn-xl" (click)="go('levels')" autofocus>▶&nbsp; Play</button>
          <button class="btn" (click)="go('garage')">🔧&nbsp; Garage</button>
          <button class="btn" (click)="go('howto')">🎮&nbsp; How to Play</button>
          <button class="btn" (click)="go('settings')">⚙️&nbsp; Settings</button>
        </nav>
      </main>
      <footer class="menu-footer">Keyboard, touch &amp; gamepad supported · Progress saves automatically</footer>
    </div>
  `,
})
export class MenuScreen implements OnDestroy {
  protected readonly nav = inject(NavService);
  protected readonly progress = inject(ProgressService);
  private readonly audio = inject(AudioService);
  private readonly sharer = inject(ShareService);
  protected readonly copied = signal(false);
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('bg');
  private engine: GameEngine | null = null;

  constructor() {
    afterNextRender(() => {
      const unlocked = Math.min(this.progress.unlocked(), LEVELS.length);
      const level = LEVELS[Math.floor(Math.random() * unlocked)];
      this.engine = new GameEngine(this.canvas().nativeElement, level, bikeStatsFor(this.progress.upgrades()), null, {}, { demo: true });
      this.engine.start();
    });
  }

  protected go(screen: 'levels' | 'garage' | 'howto' | 'settings') {
    this.audio.play('click');
    this.nav.go(screen);
  }

  protected async share() {
    const outcome = await this.sharer.share('Moto Rush: a free physics motocross game you can play right in your browser. 12 worlds, flips and big air! 🏍️', 'menu');
    if (outcome === 'copied') {
      this.copied.set(true);
      setTimeout(() => this.copied.set(false), 2000);
    }
  }

  ngOnDestroy() {
    this.engine?.destroy();
  }
}
