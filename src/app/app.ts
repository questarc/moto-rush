import { Component, effect, inject } from '@angular/core';
import { AnalyticsService } from './core/analytics.service';
import { AudioService } from './core/audio.service';
import { NavService } from './core/nav.service';
import { ProgressService } from './core/progress.service';
import { GameScreen } from './screens/game.screen';
import { GarageScreen } from './screens/garage.screen';
import { HowToScreen } from './screens/howto.screen';
import { LevelsScreen } from './screens/levels.screen';
import { MenuScreen } from './screens/menu.screen';
import { SettingsScreen } from './screens/settings.screen';

@Component({
  selector: 'app-root',
  imports: [MenuScreen, LevelsScreen, GarageScreen, HowToScreen, SettingsScreen, GameScreen],
  template: `
    @switch (nav.screen()) {
      @case ('menu') { <app-menu /> }
      @case ('levels') { <app-levels /> }
      @case ('garage') { <app-garage /> }
      @case ('howto') { <app-howto /> }
      @case ('settings') { <app-settings /> }
      @case ('game') { <app-game [levelId]="nav.levelId()" /> }
    }
  `,
  host: {
    '(document:pointerdown)': 'audio.unlock()',
    '(document:keydown)': 'audio.unlock()',
    '(document:visibilitychange)': 'onVisibility()',
  },
})
export class App {
  protected readonly nav = inject(NavService);
  protected readonly audio = inject(AudioService);
  private readonly progress = inject(ProgressService);

  constructor() {
    inject(AnalyticsService).init();
    effect(() => {
      const s = this.progress.settings();
      this.audio.configure(s.sfx, s.music);
    });
  }

  protected onVisibility() {
    if (document.hidden) this.audio.suspend();
    else this.audio.resume();
  }
}
