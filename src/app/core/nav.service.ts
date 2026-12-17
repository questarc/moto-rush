import { Injectable, signal } from '@angular/core';

export type Screen = 'menu' | 'levels' | 'garage' | 'howto' | 'settings' | 'game';

/** Lightweight screen navigation (the game is a single page with no deep links). */
@Injectable({ providedIn: 'root' })
export class NavService {
  readonly screen = signal<Screen>('menu');
  readonly levelId = signal(1);

  go(screen: Screen) {
    this.screen.set(screen);
  }

  play(levelId: number) {
    this.levelId.set(levelId);
    this.screen.set('game');
  }
}
