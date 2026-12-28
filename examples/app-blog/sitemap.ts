/**
 * examples/app-blog/sitemap.ts → src/app/sitemap.ts
 *
 * Dynamic sitemap: static marketing routes + enumerated posts, category and
 * author archives (with pagination). Resilient — the blog surface is empty when
 * WP is unconfigured/unreachable, but the static routes always ship.
 */
import type { MetadataRoute } from 'next';
import { siteUrl } from '@/lib/site-url';
import {
  getSitemapPosts,
  getSitemapCategories,
  getSitemapAuthors,
} from '@/lib/queries';
import {
  BLOG_PAGE_SIZE,
  postUrl,
  blogPageUrl,
  categoryUrl,
  categoryPageUrl,
  authorUrl,
  authorPageUrl,
} from '@/lib/blog-utils';

// ISR so newly-published posts enter the sitemap without a redeploy.
export const revalidate = 1800;

const now = new Date();
const u = (path: string) => siteUrl(path);
const pagesFor = (count: number) => Math.max(1, Math.ceil(count / BLOG_PAGE_SIZE));

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // ── Static marketing surface ──────────────────────────────────────────────
  // TODO: project-specific — list your real static routes here.
  const staticRoutes: MetadataRoute.Sitemap = [
    { url: u('/'), lastModified: now, changeFrequency: 'weekly', priority: 1 },
    { url: u('/blog'), lastModified: now, changeFrequency: 'weekly', priority: 0.7 },
  ];

  // ── Dynamic blog surface (empty when WP unwired/unreachable) ────────────────
  const [posts, categories, authors] = await Promise.all([
    getSitemapPosts(),
    getSitemapCategories(),
    getSitemapAuthors(),
  ]);

  const blogRoutes: MetadataRoute.Sitemap = [];

  // Paginated blog index (page 2…N).
  for (let p = 2; p <= pagesFor(posts.length); p++) {
    blogRoutes.push({ url: u(blogPageUrl(p)), lastModified: now, changeFrequency: 'weekly', priority: 0.5 });
  }
  // Individual posts.
  for (const post of posts) {
    const last = new Date(post.modified || post.date);
    blogRoutes.push({
      url: u(postUrl(post.slug)),
      lastModified: Number.isNaN(last.getTime()) ? now : last,
      changeFrequency: 'monthly',
      priority: 0.7,
    });
  }
  // Category archives + their pagination.
  for (const cat of categories) {
    blogRoutes.push({ url: u(categoryUrl(cat.slug)), lastModified: now, changeFrequency: 'weekly', priority: 0.5 });
    for (let p = 2; p <= pagesFor(cat.count); p++) {
      blogRoutes.push({ url: u(categoryPageUrl(cat.slug, p)), lastModified: now, changeFrequency: 'weekly', priority: 0.4 });
    }
  }
  // Author archives + their pagination.
  for (const author of authors) {
    blogRoutes.push({ url: u(authorUrl(author.slug)), lastModified: now, changeFrequency: 'weekly', priority: 0.4 });
    for (let p = 2; p <= pagesFor(author.count); p++) {
      blogRoutes.push({ url: u(authorPageUrl(author.slug, p)), lastModified: now, changeFrequency: 'weekly', priority: 0.3 });
    }
  }

  return [...staticRoutes, ...blogRoutes];
}
