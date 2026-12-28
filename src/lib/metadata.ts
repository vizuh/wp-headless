/**
 * Next.js metadata helpers — typed `generateMetadata` for WP-backed pages.
 *
 * Usage in a page file:
 *
 *   import { generatePostMetadata, generatePageMetadata } from '@/lib/metadata';
 *   import { getPostBySlug } from '@/lib/queries';
 *
 *   export async function generateMetadata({ params }): Promise<Metadata> {
 *     const post = await getPostBySlug(params.slug);
 *     if (!post) return {};
 *     return generatePostMetadata(post);
 *   }
 *
 * Rules:
 * - All canonical URLs use SITE_URL (never the CMS host).
 * - `INDEXING_ALLOWED` gates robots — false = noindex everywhere (staging-safe).
 * - Yoast/RankMath SEO fields (post.seo) are used when present; falls back to
 *   post.title + post.excerpt otherwise.
 * - HTML is stripped from excerpts via regex — no JSDOM dependency.
 */

import type { Metadata } from 'next';
import { SITE_URL, siteUrl, INDEXING_ALLOWED } from './site-url';
import type { Post, PostListItem, Category, Author } from '../types/wp';

// ─── Internal utils ───────────────────────────────────────────────────────────

function stripHtml(html: string | null | undefined): string {
  if (!html) return '';
  return html.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
}

function truncate(str: string, max: number): string {
  if (str.length <= max) return str;
  return str.slice(0, max - 1).trimEnd() + '…';
}

const noIndex: Metadata['robots'] = {
  index: false,
  follow: false,
  googleBot: { index: false, follow: false },
};

const allowIndex: Metadata['robots'] = {
  index: true,
  follow: true,
  googleBot: { index: true, follow: true, 'max-image-preview': 'large' },
};

// ─── Post metadata ────────────────────────────────────────────────────────────

export interface PostMetaOpts {
  /** URL segment for the blog, e.g. '/blog'. Default: '/blog' */
  blogPath?: string;
  /** URL segment for author pages, e.g. '/autores'. Default: '/autores' */
  authorsPath?: string;
  /** Site name appended to the title, e.g. '| My Site'. Default: none. */
  siteName?: string;
}

/**
 * Generate Next.js `Metadata` for a single blog post page.
 * Uses Yoast/RankMath SEO fields (post.seo) when present.
 *
 * @example
 *   export async function generateMetadata({ params }): Promise<Metadata> {
 *     const post = await getPostBySlug(params.slug);
 *     if (!post) return {};
 *     return generatePostMetadata(post, { siteName: 'My Company' });
 *   }
 */
export function generatePostMetadata(post: Post, opts: PostMetaOpts = {}): Metadata {
  const { blogPath = '/blog', authorsPath = '/autores', siteName } = opts;

  const title = post.seo?.title ?? post.title;
  const fullTitle = siteName ? `${title} | ${siteName}` : title;

  const rawDescription = post.seo?.metaDesc ?? stripHtml(post.excerpt);
  const description = truncate(rawDescription, 160) || undefined;

  const canonical = post.seo?.canonical ?? siteUrl(`${blogPath}/${post.slug}`);

  // OG image — prefer Yoast OG image, then featured image
  const ogImageUrl =
    post.seo?.opengraphImage?.sourceUrl ??
    post.featuredImage?.node.sourceUrl;

  const ogImages = ogImageUrl
    ? [
        {
          url: ogImageUrl,
          ...(post.featuredImage?.node.mediaDetails?.width
            ? { width: post.featuredImage.node.mediaDetails.width }
            : {}),
          ...(post.featuredImage?.node.mediaDetails?.height
            ? { height: post.featuredImage.node.mediaDetails.height }
            : {}),
          alt: post.title,
        },
      ]
    : undefined;

  const authorNode = post.author?.node;
  const authorUrl = authorNode
    ? siteUrl(`${authorsPath}/${authorNode.slug}`)
    : undefined;

  const twitterImageUrl =
    post.seo?.twitterImage?.sourceUrl ?? ogImageUrl;

  return {
    title: fullTitle,
    ...(description ? { description } : {}),
    robots: INDEXING_ALLOWED ? allowIndex : noIndex,
    alternates: {
      canonical,
    },
    openGraph: {
      type: 'article',
      title: post.seo?.opengraphTitle ?? title,
      ...(description ? { description: post.seo?.opengraphDescription ?? description } : {}),
      url: canonical,
      publishedTime: post.date,
      modifiedTime: post.modified,
      ...(authorUrl ? { authors: [authorUrl] } : {}),
      ...(ogImages ? { images: ogImages } : {}),
    },
    twitter: {
      card: 'summary_large_image',
      title: post.seo?.twitterTitle ?? title,
      ...(description
        ? { description: post.seo?.twitterDescription ?? description }
        : {}),
      ...(twitterImageUrl ? { images: [twitterImageUrl] } : {}),
    },
  };
}

// ─── Generic page metadata ────────────────────────────────────────────────────

export interface PageMetaOpts {
  title: string;
  description?: string;
  path: string;
  /** OG image absolute URL. Defaults to none. */
  ogImageUrl?: string;
  /** Override canonical URL. Defaults to siteUrl(path). */
  canonical?: string;
  siteName?: string;
  /** Allow search engine indexing. Defaults to INDEXING_ALLOWED. */
  indexing?: boolean;
}

/**
 * Generate Next.js `Metadata` for a static or dynamically-generated page.
 * Use for: homepage, about, contact, category archive, author archive.
 *
 * @example
 *   // Category archive
 *   export async function generateMetadata({ params }): Promise<Metadata> {
 *     const category = await getCategoryBySlug(params.slug);
 *     if (!category) return {};
 *     return generatePageMetadata({
 *       title: category.name,
 *       description: category.description ?? undefined,
 *       path: `/categoria/${category.slug}`,
 *       siteName: 'My Company',
 *     });
 *   }
 */
export function generatePageMetadata(opts: PageMetaOpts): Metadata {
  const { title, description, path, ogImageUrl, siteName, indexing } = opts;

  const fullTitle = siteName ? `${title} | ${siteName}` : title;
  const canonical = opts.canonical ?? siteUrl(path);
  const shouldIndex = indexing ?? INDEXING_ALLOWED;

  const ogImages = ogImageUrl
    ? [{ url: ogImageUrl, alt: title }]
    : undefined;

  return {
    title: fullTitle,
    ...(description ? { description } : {}),
    robots: shouldIndex ? allowIndex : noIndex,
    alternates: {
      canonical,
    },
    openGraph: {
      type: 'website',
      title: fullTitle,
      ...(description ? { description } : {}),
      url: canonical,
      ...(ogImages ? { images: ogImages } : {}),
    },
    twitter: {
      card: ogImageUrl ? 'summary_large_image' : 'summary',
      title: fullTitle,
      ...(description ? { description } : {}),
      ...(ogImageUrl ? { images: [ogImageUrl] } : {}),
    },
  };
}

// ─── Author page metadata ─────────────────────────────────────────────────────

export interface AuthorMetaOpts {
  authorsPath?: string;
  siteName?: string;
}

/**
 * Generate Next.js `Metadata` for an author archive page.
 *
 * @example
 *   return generateAuthorMetadata(author.node, { siteName: 'My Blog' });
 */
export function generateAuthorMetadata(
  author: Author,
  opts: AuthorMetaOpts = {}
): Metadata {
  const { authorsPath = '/autores', siteName } = opts;
  const title = author.name;
  const description = author.description
    ? truncate(stripHtml(author.description), 160)
    : undefined;

  return generatePageMetadata({
    title,
    description,
    path: `${authorsPath}/${author.slug}`,
    ...(author.avatar?.url ? { ogImageUrl: author.avatar.url } : {}),
    siteName,
  });
}

// ─── Category page metadata ───────────────────────────────────────────────────

export interface CategoryMetaOpts {
  categoriesPath?: string;
  siteName?: string;
}

/**
 * Generate Next.js `Metadata` for a category archive page.
 *
 * @example
 *   return generateCategoryMetadata(category, { siteName: 'My Blog' });
 */
export function generateCategoryMetadata(
  category: Category & { description?: string | null },
  opts: CategoryMetaOpts = {}
): Metadata {
  const { categoriesPath = '/categoria', siteName } = opts;
  const description = category.description
    ? truncate(stripHtml(category.description), 160)
    : undefined;

  return generatePageMetadata({
    title: category.name,
    description,
    path: `${categoriesPath}/${category.slug}`,
    siteName,
  });
}

// ─── Site defaults (metadataBase) ─────────────────────────────────────────────

/**
 * `metadataBase` for your root `layout.tsx`.
 * Required for relative OG image URLs to resolve correctly.
 *
 * @example
 *   // src/app/layout.tsx
 *   export const metadata: Metadata = {
 *     metadataBase: metadataBase(),
 *     title: { template: '%s | My Site', default: 'My Site' },
 *   };
 */
export function metadataBase(): URL {
  return new URL(SITE_URL);
}
