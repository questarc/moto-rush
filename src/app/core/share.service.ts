import { Injectable, inject } from '@angular/core';
import { AnalyticsService } from './analytics.service';

export type ShareOutcome = 'shared' | 'copied' | 'cancelled' | 'failed';

/** Shares the game link via the native share sheet, falling back to the clipboard. */
@Injectable({ providedIn: 'root' })
export class ShareService {
  private readonly analytics = inject(AnalyticsService);

  /** Public URL of the game, derived from the document's base href (works on any host/path). */
  get gameUrl(): string {
    return new URL('./', document.baseURI).href;
  }

  async share(text: string, context: string): Promise<ShareOutcome> {
    const url = this.gameUrl;
    const data: ShareData = { title: 'Moto Rush', text, url };
    try {
      if (navigator.share && (!navigator.canShare || navigator.canShare(data))) {
        await navigator.share(data);
        this.analytics.track('share', { method: 'native', context });
        return 'shared';
      }
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return 'cancelled';
    }
    try {
      await navigator.clipboard.writeText(`${text} ${url}`);
      this.analytics.track('share', { method: 'clipboard', context });
      return 'copied';
    } catch {
      return 'failed';
    }
  }
}
