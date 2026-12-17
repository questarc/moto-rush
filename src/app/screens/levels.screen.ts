import { Component, inject } from '@angular/core';
import { AudioService } from '../core/audio.service';
import { NavService } from '../core/nav.service';
import { ProgressService } from '../core/progress.service';
import { LEVELS, parTime } from '../game/levels';
import { LevelDef } from '../game/types';
import { formatTime } from './format';

@Component({
  selector: 'app-levels',
  template: `
    <div class="screen panel-screen">
      <header class="screen-head">
        <button class="btn btn-ghost" (click)="back()" aria-label="Back">← Back</button>
        <h2>Select Level</h2>
        <div class="chips">
          <div class="chip">★ {{ progress.totalStars() }} / {{ progress.maxStars }}</div>
          <div class="chip">🪙 {{ progress.coins() }}</div>
        </div>
      </header>
      <div class="level-grid">
        @for (l of levels; track l.id) {
          @let rec = progress.record(l.id);
          @let open = progress.isUnlocked(l.id);
          <button
            class="level-card"
            [class.locked]="!open"
            [disabled]="!open"
            (click)="play(l)"
            [style.--sky1]="l.theme.skyTop"
            [style.--sky2]="l.theme.skyBottom"
            [style.--ground]="l.theme.groundTop"
            [style.--earth]="l.theme.groundA"
            [style.--far]="l.theme.mid"
            [attr.aria-label]="'Level ' + l.id + ': ' + l.name + (open ? '' : ' (locked)')"
          >
            <div class="level-art">
              <div class="art-hills"></div>
              <div class="art-ground"></div>
              <span class="level-num">{{ l.id }}</span>
              @if (!open) { <span class="lock">🔒</span> }
            </div>
            <div class="level-info">
              <div class="level-name">{{ l.name }}</div>
              <div class="level-tag">{{ l.tagline }}</div>
              <div class="level-meta">
                <span class="stars" [attr.aria-label]="(rec?.stars ?? 0) + ' stars'">
                  @for (s of [1, 2, 3]; track s) {
                    <span [class.on]="(rec?.stars ?? 0) >= s">★</span>
                  }
                </span>
                <span class="best">{{ rec ? formatTime(rec.time) : '--:--.--' }}</span>
              </div>
              <div class="level-par">3★ under {{ formatTime(par(l)) }} · {{ difficulty(l) }}</div>
            </div>
          </button>
        }
      </div>
    </div>
  `,
})
export class LevelsScreen {
  protected readonly progress = inject(ProgressService);
  private readonly nav = inject(NavService);
  private readonly audio = inject(AudioService);
  protected readonly levels = LEVELS;
  protected readonly formatTime = formatTime;
  protected readonly par = parTime;

  protected difficulty(l: LevelDef): string {
    if (l.difficulty < 0.2) return 'Easy';
    if (l.difficulty < 0.45) return 'Medium';
    if (l.difficulty < 0.7) return 'Hard';
    return 'Extreme';
  }

  protected play(l: LevelDef) {
    this.audio.play('click');
    this.nav.play(l.id);
  }

  protected back() {
    this.audio.play('click');
    this.nav.go('menu');
  }
}
