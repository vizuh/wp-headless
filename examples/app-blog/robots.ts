/**
 * examples/app-blog/robots.ts → src/app/robots.ts
 *
 * Staging/preview (NEXT_PUBLIC_ALLOW_INDEXING != 'true') → disallow all,
 * matching the noindex metadata so previews never get crawled.
 */
import type { MetadataRoute } from 'next';
import { siteUrl, INDEXING_ALLOWED } from '@/lib/site-url';

export default function robots(): MetadataRoute.Robots {
  if (!INDEXING_ALLOWED) {
    return { rules: { userAgent: '*', disallow: '/' } };
  }
  return {
    rules: { userAgent: '*', allow: '/', disallow: ['/api/'] },
    sitemap: siteUrl('/sitemap.xml'),
    host: siteUrl('/'),
  };
}
