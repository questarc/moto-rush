/**
 * Analytics configuration. Leave a value empty to disable that provider.
 *
 * - cloudflareToken: Cloudflare Web Analytics site token (free, cookieless, no
 *   consent banner needed). Create one at dash.cloudflare.com → Analytics &
 *   Logs → Web Analytics → Add a site, and copy the token from the snippet.
 * - ga4MeasurementId: Google Analytics 4 measurement ID (looks like G-XXXXXXX).
 *   Enables custom game events (level_start, level_complete, share, ...). Note
 *   that GA uses cookies, which needs a consent banner for EU/UK visitors.
 */
export const ANALYTICS_CONFIG = {
  cloudflareToken: '',
  ga4MeasurementId: '',
};
