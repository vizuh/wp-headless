// ============================================================
// Headless WP — remote image pattern helper.
// Paste this into your project's next.config.mjs and call
// resolveImageHosts() inside the images.remotePatterns array.
// ============================================================

function parseHostname(rawUrl) {
  if (!rawUrl) return null;
  try {
    const withProtocol = /^https?:\/\//i.test(rawUrl)
      ? rawUrl
      : `https://${rawUrl}`;
    return new URL(withProtocol).hostname;
  } catch {
    return null;
  }
}

/**
 * Build a remotePatterns array that covers:
 *   - WP Jetpack CDN (i0/i1/i2.wp.com)
 *   - Gravatar (secure.gravatar.com, www.gravatar.com)
 *   - The CMS host (auto-derived from HEADLESS_WP_URL)
 *   - Any extras listed in NEXT_IMAGE_REMOTE_HOSTS (comma-separated env var)
 *
 * Usage in next.config.mjs:
 *   import { resolveImageHosts } from './next.config.partial.mjs';
 *   export default {
 *     images: { remotePatterns: resolveImageHosts() },
 *   };
 *
 * Fallback / placeholder images (e.g. from Pexels, Unsplash):
 *   Option A — add to Vercel env: NEXT_IMAGE_REMOTE_HOSTS=images.pexels.com
 *     → Next.js optimises the image normally.
 *   Option B — pass unoptimized={isFallback} to <Image> and skip remotePatterns.
 *     → Simpler, no env change. Use a shared helper to keep the comparison DRY:
 *
 *   // src/lib/images.ts
 *   export const FALLBACK_COVER = 'https://images.pexels.com/...';
 *   export const isFallbackCover = (url: string) => url === FALLBACK_COVER;
 *
 *   // component
 *   <Image src={cover} unoptimized={isFallbackCover(cover)} ... />
 *
 * Never duplicate the fallback URL as a local constant — one file, one truth.
 */
export function resolveImageHosts() {
  const hosts = new Set([
    'i0.wp.com',
    'i1.wp.com',
    'i2.wp.com',
    'secure.gravatar.com',
    'www.gravatar.com',
  ]);

  const cmsHost = parseHostname(process.env.HEADLESS_WP_URL);
  if (cmsHost) hosts.add(cmsHost);

  (process.env.NEXT_IMAGE_REMOTE_HOSTS || '')
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean)
    .forEach((host) => hosts.add(host));

  return Array.from(hosts).map((hostname) => ({
    protocol: 'https',
    hostname,
    pathname: '/**',
  }));
}
