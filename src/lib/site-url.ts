/**
 * Canonical public URL — single source of truth.
 *
 * Why this exists:
 * When the canonical domain is repeated in layout.tsx, robots.ts, sitemap.ts
 * and the schema.org helpers, the copies drift apart. This helper is the ONLY
 * place SEO-critical code reads the public host.
 *
 * Rule: metadata, sitemap, robots, OG images, and JSON-LD must import this.
 * Never hardcode the public host anywhere else.
 */
import { env } from './env';

/** The canonical public URL, no trailing slash. */
export const SITE_URL = env.NEXT_PUBLIC_CANONICAL_SITE_URL.replace(/\/$/, '');

/** Join SITE_URL with a path. Handles leading slashes. */
export function siteUrl(path = '/'): string {
  if (!path.startsWith('/')) path = `/${path}`;
  return `${SITE_URL}${path}`;
}

/** True only when NEXT_PUBLIC_ALLOW_INDEXING=true. Gate robots + metadata with this. */
export const INDEXING_ALLOWED = env.NEXT_PUBLIC_ALLOW_INDEXING === 'true';
