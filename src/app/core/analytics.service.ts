import { Injectable, isDevMode } from '@angular/core';
import { ANALYTICS_CONFIG } from './analytics.config';

type Params = Record<string, string | number | boolean>;

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

/**
 * Privacy-friendly, opt-in analytics. Nothing loads unless a provider is
 * configured in analytics.config.ts, and nothing loads in development builds.
 */
@Injectable({ providedIn: 'root' })
export class AnalyticsService {
  private started = false;

  init() {
    if (this.started || isDevMode()) return;
    this.started = true;
    const { cloudflareToken, ga4MeasurementId } = ANALYTICS_CONFIG;

    if (cloudflareToken) {
      const s = document.createElement('script');
      s.defer = true;
      s.src = 'https://static.cloudflareinsights.com/beacon.min.js';
      s.setAttribute('data-cf-beacon', JSON.stringify({ token: cloudflareToken }));
      document.head.appendChild(s);
    }

    if (ga4MeasurementId) {
      const s = document.createElement('script');
      s.async = true;
      s.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(ga4MeasurementId)}`;
      document.head.appendChild(s);
      window.dataLayer = window.dataLayer || [];
      window.gtag = function gtag() {
        // gtag expects the arguments object itself
        // eslint-disable-next-line prefer-rest-params
        window.dataLayer!.push(arguments);
      };
      window.gtag('js', new Date());
      window.gtag('config', ga4MeasurementId, { anonymize_ip: true });
    }
  }

  /** Records a custom game event (sent to GA4 when configured). */
  track(event: string, params: Params = {}) {
    if (isDevMode()) return;
    window.gtag?.('event', event, params);
  }
}
