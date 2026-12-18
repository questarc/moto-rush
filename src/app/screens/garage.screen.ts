import { Component, ElementRef, afterRenderEffect, inject, viewChild } from '@angular/core';
import { AnalyticsService } from '../core/analytics.service';
import { AudioService } from '../core/audio.service';
import { NavService } from '../core/nav.service';
import { MAX_UPGRADE, ProgressService, UPGRADE_INFO } from '../core/progress.service';
import { LEVELS } from '../game/levels';
import { Renderer } from '../game/renderer';
import { UpgradeKey } from '../game/types';
import { Pt, bikeStatsFor } from '../game/world';

@Component({
  selector: 'app-garage',
  template: `
    <div class="screen panel-screen">
      <header class="screen-head">
        <button class="btn btn-ghost" (click)="back()">← Back</button>
        <h2>Garage</h2>
        <div class="chips"><div class="chip chip-gold">🪙 {{ progress.coins() }}</div></div>
      </header>
      <div class="garage">
        <section class="garage-bike card">
          <canvas #preview class="bike-preview" aria-label="Your bike"></canvas>
          <div class="stat-list">
            @for (s of stats(); track s.label) {
              <div class="stat">
                <span>{{ s.label }}</span>
                <div class="stat-bar"><div [style.width.%]="s.value * 100"></div></div>
                <b>{{ s.text }}</b>
              </div>
            }
          </div>
        </section>
        <section class="upgrade-list">
          @for (k of keys; track k) {
            @let lvl = progress.upgrades()[k];
            @let cost = progress.upgradeCost(k);
            <div class="upgrade card">
              <div class="upgrade-icon">{{ info[k].icon }}</div>
              <div class="upgrade-body">
                <div class="upgrade-name">{{ info[k].name }}</div>
                <div class="upgrade-desc">{{ info[k].desc }}</div>
                <div class="pips" [attr.aria-label]="'Level ' + lvl + ' of ' + max">
                  @for (i of pips; track i) { <span [class.on]="i < lvl"></span> }
                </div>
              </div>
              @if (cost !== null) {
                <button class="btn btn-buy" [class.btn-primary]="progress.coins() >= cost" (click)="buy(k)" [attr.aria-label]="'Upgrade ' + info[k].name + ' for ' + cost + ' coins'">
                  🪙 {{ cost }}
                </button>
              } @else {
                <div class="maxed">MAX</div>
              }
            </div>
          }
          <p class="hint">Earn coins by collecting them on the track, landing tricks, and earning stars.</p>
        </section>
      </div>
    </div>
  `,
})
export class GarageScreen {
  protected readonly progress = inject(ProgressService);
  private readonly nav = inject(NavService);
  private readonly audio = inject(AudioService);
  private readonly analytics = inject(AnalyticsService);
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('preview');
  protected readonly info = UPGRADE_INFO;
  protected readonly keys: UpgradeKey[] = ['engine', 'tires', 'suspension', 'fuel'];
  protected readonly max = MAX_UPGRADE;
  protected readonly pips = Array.from({ length: MAX_UPGRADE }, (_, i) => i);

  protected stats() {
    const s = bikeStatsFor(this.progress.upgrades());
    const base = bikeStatsFor({ engine: 0, tires: 0, suspension: 0, fuel: 0 });
    const top = bikeStatsFor({ engine: MAX_UPGRADE, tires: MAX_UPGRADE, suspension: MAX_UPGRADE, fuel: MAX_UPGRADE });
    const norm = (v: number, a: number, b: number) => 0.25 + (0.75 * (v - a)) / (b - a);
    return [
      { label: 'Top speed', value: norm(s.maxSpeed, base.maxSpeed, top.maxSpeed), text: `${Math.round(s.maxSpeed * 0.09)} km/h` },
      { label: 'Acceleration', value: norm(s.accel, base.accel, top.accel), text: `${Math.round((s.accel / base.accel) * 100)}%` },
      { label: 'Grip', value: norm(s.grip, base.grip, top.grip), text: `${Math.round(s.grip * 100)}%` },
      { label: 'Air control', value: norm(s.leanPower, base.leanPower, top.leanPower), text: `${Math.round((s.leanPower / base.leanPower) * 100)}%` },
      { label: 'Fuel', value: norm(s.fuelCapacity, base.fuelCapacity, top.fuelCapacity), text: `${Math.round(s.fuelCapacity)} s` },
    ];
  }

  constructor() {
    afterRenderEffect(() => {
      this.progress.upgrades();
      this.drawPreview();
    });
  }

  protected buy(k: UpgradeKey) {
    if (this.progress.buyUpgrade(k)) {
      this.audio.play('buy');
      this.analytics.track('upgrade_purchase', { upgrade: k, level: this.progress.upgrades()[k] });
    }
    else this.audio.play('error');
  }

  protected back() {
    this.audio.play('click');
    this.nav.go('menu');
  }

  private drawPreview() {
    const cv = this.canvas().nativeElement;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = cv.clientWidth || 360;
    const h = cv.clientHeight || 220;
    cv.width = w * dpr;
    cv.height = h * dpr;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    const r = new Renderer(ctx, LEVELS[0]);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const g = ctx.createRadialGradient(w / 2, h * 0.8, 10, w / 2, h * 0.8, w * 0.6);
    g.addColorStop(0, 'rgba(255,120,60,0.35)');
    g.addColorStop(1, 'rgba(255,120,60,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    const scale = Math.min(w / 170, h / 130);
    const gy = h * 0.82;
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(w / 2, gy + 2, 60 * scale, 6 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.setTransform(dpr * scale, 0, 0, dpr * scale, (dpr * w) / 2, dpr * (gy - 17 * scale));
    const pt = (x: number, y: number): Pt => ({ x, y, vx: 0, vy: 0, px: x, py: y, w: 1, r: 1 });
    r.drawBike(ctx, {
      R: pt(-36, 0), F: pt(36, 0), B: pt(-8, -40), H: pt(4, -78),
      wheelAngR: 0.3, wheelAngF: 1.1, crashed: false, compression: () => 0,
    });
  }
}
