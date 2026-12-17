import { Component, inject, signal } from '@angular/core';
import { AudioService } from '../core/audio.service';
import { NavService } from '../core/nav.service';
import { ProgressService, Settings } from '../core/progress.service';

@Component({
  selector: 'app-settings',
  template: `
    <div class="screen panel-screen">
      <header class="screen-head">
        <button class="btn btn-ghost" (click)="back()">← Back</button>
        <h2>Settings</h2>
        <div></div>
      </header>
      <div class="settings">
        <section class="card">
          <h3>Audio</h3>
          <label class="toggle">
            <span>Sound effects</span>
            <input type="checkbox" [checked]="s().sfx" (change)="set({ sfx: !s().sfx })" />
            <i></i>
          </label>
          <label class="toggle">
            <span>Music</span>
            <input type="checkbox" [checked]="s().music" (change)="set({ music: !s().music })" />
            <i></i>
          </label>
        </section>
        <section class="card">
          <h3>Controls</h3>
          <div class="segmented" role="radiogroup" aria-label="On-screen touch controls">
            <span>Touch controls</span>
            <div>
              @for (opt of touchOpts; track opt) {
                <button role="radio" [attr.aria-checked]="s().touchControls === opt" [class.active]="s().touchControls === opt" (click)="set({ touchControls: opt })">
                  {{ opt === 'auto' ? 'Auto' : opt === 'on' ? 'Always' : 'Off' }}
                </button>
              }
            </div>
          </div>
        </section>
        <section class="card">
          <h3>Statistics</h3>
          <div class="stat-grid">
            <div><b>{{ progress.stats().runs }}</b><span>Levels finished</span></div>
            <div><b>{{ progress.stats().flips }}</b><span>Flips landed</span></div>
            <div><b>{{ progress.stats().coinsCollected }}</b><span>Coins collected</span></div>
            <div><b>{{ progress.stats().crashes }}</b><span>Crashes</span></div>
          </div>
        </section>
        <section class="card danger-zone">
          <h3>Progress</h3>
          @if (!confirming()) {
            <button class="btn btn-danger" (click)="confirming.set(true)">Reset all progress</button>
          } @else {
            <p>This erases levels, stars, coins and upgrades. Are you sure?</p>
            <div class="row">
              <button class="btn btn-danger" (click)="reset()">Yes, reset</button>
              <button class="btn" (click)="confirming.set(false)">Cancel</button>
            </div>
          }
        </section>
      </div>
    </div>
  `,
})
export class SettingsScreen {
  protected readonly progress = inject(ProgressService);
  private readonly nav = inject(NavService);
  private readonly audio = inject(AudioService);
  protected readonly s = this.progress.settings;
  protected readonly confirming = signal(false);
  protected readonly touchOpts: Settings['touchControls'][] = ['auto', 'on', 'off'];

  protected set(patch: Partial<Settings>) {
    this.progress.updateSettings(patch);
    this.audio.play('click');
  }

  protected reset() {
    this.progress.reset();
    this.confirming.set(false);
    this.audio.play('error');
  }

  protected back() {
    this.audio.play('click');
    this.nav.go('menu');
  }
}
