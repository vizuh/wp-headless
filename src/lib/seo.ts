/**
 * JSON-LD structured data helpers — Schema.org types for WP-backed pages.
 *
 * Usage (in a Next.js page or layout):
 *
 *   import { articleJsonLd, breadcrumbJsonLd } from '@/lib/seo';
 *   import { SITE_URL, siteUrl } from '@/lib/site-url';
 *
 *   // In your page component (Server Component):
 *   const jsonLd = articleJsonLd(post, { siteUrl: SITE_URL });
 *   return (
 *     <>
 *       <script
 *         type="application/ld+json"
 *         dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }}
 *       />
 *       ...
 *     </>
 *   );
 *
 * Rules:
 * - Never import JSDOM-based libraries here (ERR_REQUIRE_ESM in App Router).
 * - JSON-LD is injected as a <script> tag, not via next/head.
 * - All `url` fields must use the canonical public host (SITE_URL), not the CMS host.
 * - The last breadcrumb item omits `item` (URL) — it represents the current page.
 */

import type { Post, PostListItem, Author } from '../types/wp';

// ─── Internal utils ───────────────────────────────────────────────────────────

/** Strip HTML tags — safe regex approach (no JSDOM). */
function stripHtml(html: string | null | undefined): string {
  if (!html) return '';
  return html.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
}

/** Truncate a string to `max` chars, appending ellipsis if cut. */
function truncate(str: string, max: number): string {
  if (str.length <= max) return str;
  return str.slice(0, max - 1).trimEnd() + '…';
}

// ─── Types ────────────────────────────────────────────────────────────────────

export interface OrgConfig {
  name: string;
  url: string;
  logoUrl?: string;
  logoWidth?: number;
  logoHeight?: number;
  /** Social profile URLs for `sameAs` — LinkedIn, Instagram, etc. */
  sameAs?: string[];
}

export interface ArticleJsonLdOpts {
  /** The canonical public site URL (SITE_URL from site-url.ts). */
  siteUrl: string;
  /** URL segment for the blog archive, e.g. '/blog'. Default: '/blog' */
  blogPath?: string;
  /** URL segment for author pages, e.g. '/autores'. Default: '/autores' */
  authorsPath?: string;
  /** Publisher config — include for Google's Article rich result. */
  publisher?: OrgConfig;
}

export interface Crumb {
  name: string;
  /** Absolute URL. Omit for the last (current) crumb. */
  url?: string;
}

// ─── Article ──────────────────────────────────────────────────────────────────

/**
 * Schema.org Article — for blog post pages.
 * Satisfies Google's Article rich result requirements.
 *
 * @example
 *   const jsonLd = articleJsonLd(post, {
 *     siteUrl: SITE_URL,
 *     publisher: { name: 'My Company', url: SITE_URL, logoUrl: `${SITE_URL}/logo.png` },
 *   });
 */
export function articleJsonLd(post: Post, opts: ArticleJsonLdOpts): object {
  const { siteUrl, blogPath = '/blog', authorsPath = '/autores', publisher } = opts;
  const postUrl = `${siteUrl}${blogPath}/${post.slug}`;
  const description = truncate(
    post.seo?.metaDesc ?? stripHtml(post.excerpt),
    160
  );

  const author = post.author?.node;
  const authorEntry = author
    ? {
        '@type': 'Person',
        name: author.name,
        url: `${siteUrl}${authorsPath}/${author.slug}`,
        ...(author.avatar?.url ? { image: author.avatar.url } : {}),
      }
    : undefined;

  const image = post.featuredImage?.node
    ? {
        '@type': 'ImageObject',
        url: post.featuredImage.node.sourceUrl,
        ...(post.featuredImage.node.mediaDetails?.width ? { width: post.featuredImage.node.mediaDetails.width } : {}),
        ...(post.featuredImage.node.mediaDetails?.height ? { height: post.featuredImage.node.mediaDetails.height } : {}),
      }
    : undefined;

  const publisherEntry = publisher
    ? {
        '@type': 'Organization',
        name: publisher.name,
        url: publisher.url,
        ...(publisher.logoUrl
          ? {
              logo: {
                '@type': 'ImageObject',
                url: publisher.logoUrl,
                ...(publisher.logoWidth ? { width: publisher.logoWidth } : {}),
                ...(publisher.logoHeight ? { height: publisher.logoHeight } : {}),
              },
            }
          : {}),
      }
    : undefined;

  return {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: truncate(post.title, 110),
    ...(description ? { description } : {}),
    datePublished: post.date,
    dateModified: post.modified,
    mainEntityOfPage: { '@type': 'WebPage', '@id': postUrl },
    isPartOf: { '@type': 'WebSite', '@id': `${siteUrl}/#website` },
    ...(authorEntry ? { author: authorEntry } : {}),
    ...(image ? { image } : {}),
    ...(publisherEntry ? { publisher: publisherEntry } : {}),
  };
}

// ─── Breadcrumb ───────────────────────────────────────────────────────────────

/**
 * Schema.org BreadcrumbList — for all page types.
 * The last crumb represents the current page; omit its `url`.
 *
 * @example
 *   breadcrumbJsonLd([
 *     { name: 'Início', url: SITE_URL },
 *     { name: 'Blog', url: siteUrl('/blog') },
 *     { name: post.title },  // current page — no url
 *   ]);
 */
export function breadcrumbJsonLd(crumbs: Crumb[]): object {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: crumbs.map((crumb, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: crumb.name,
      ...(crumb.url ? { item: crumb.url } : {}),
    })),
  };
}

// ─── Organization ─────────────────────────────────────────────────────────────

/**
 * Schema.org Organization — typically in root layout.tsx.
 * Emitted once per site, not per page.
 *
 * @example
 *   organizationJsonLd({
 *     name: 'Vizuh',
 *     url: SITE_URL,
 *     logoUrl: `${SITE_URL}/logo.png`,
 *     sameAs: ['https://linkedin.com/company/vizuh', 'https://instagram.com/vizuh'],
 *   });
 */
export function organizationJsonLd(config: OrgConfig): object {
  const { name, url, logoUrl, logoWidth, logoHeight, sameAs } = config;
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name,
    url,
    ...(logoUrl
      ? {
          logo: {
            '@type': 'ImageObject',
            url: logoUrl,
            ...(logoWidth ? { width: logoWidth } : {}),
            ...(logoHeight ? { height: logoHeight } : {}),
          },
        }
      : {}),
    ...(sameAs?.length ? { sameAs } : {}),
  };
}

// ─── WebSite ──────────────────────────────────────────────────────────────────

/**
 * Schema.org WebSite — typically alongside organizationJsonLd in root layout.tsx.
 *
 * NOTE: `searchUrl` / `potentialAction SearchAction` (Sitelinks Searchbox) was
 * deprecated by Google in November 2024. Omit `searchUrl` on new sites — the
 * field is kept here only for backward compatibility with existing deployments.
 *
 * @example
 *   websiteJsonLd({ name: 'My Site', url: SITE_URL });
 */
export function websiteJsonLd(config: {
  name: string;
  url: string;
  searchUrl?: string;
}): object {
  const { name, url, searchUrl } = config;
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name,
    url,
    ...(searchUrl
      ? {
          potentialAction: {
            '@type': 'SearchAction',
            target: {
              '@type': 'EntryPoint',
              urlTemplate: searchUrl,
            },
            'query-input': 'required name=search_term_string',
          },
        }
      : {}),
  };
}

// ─── Blog (index) ───────────────────────────────────────────────────────────

export interface BlogJsonLdOpts {
  /** The canonical public site URL (SITE_URL from site-url.ts). */
  siteUrl: string;
  /** Absolute URL of the blog index, e.g. siteUrl('/blog'). */
  blogUrl: string;
  /** Blog name, e.g. 'Blog — My Site'. */
  name: string;
  description?: string;
  /** Builds the absolute URL for a post slug. Default: `${blogUrl}/${slug}`. */
  postUrlFor?: (slug: string) => string;
  /** Publisher config — reuse the site Organization. */
  publisher?: OrgConfig;
}

/**
 * Schema.org Blog — for the /blog index page. Lists up to 20 recent posts as
 * BlogPosting stubs. Self-generated; no Yoast required.
 *
 * @example
 *   blogJsonLd(posts, {
 *     siteUrl: SITE_URL,
 *     blogUrl: siteUrl('/blog'),
 *     name: 'Blog — My Site',
 *     publisher: { name: 'My Company', url: SITE_URL, logoUrl: `${SITE_URL}/logo.png` },
 *   });
 */
export function blogJsonLd(posts: PostListItem[], opts: BlogJsonLdOpts): object {
  const { blogUrl, name, description, publisher } = opts;
  const postUrlFor = opts.postUrlFor ?? ((slug: string) => `${blogUrl}/${slug}`);

  const publisherEntry = publisher
    ? {
        '@type': 'Organization',
        name: publisher.name,
        url: publisher.url,
        ...(publisher.logoUrl
          ? { logo: { '@type': 'ImageObject', url: publisher.logoUrl } }
          : {}),
      }
    : undefined;

  return {
    '@context': 'https://schema.org',
    '@type': 'Blog',
    '@id': blogUrl,
    name,
    ...(description ? { description } : {}),
    url: blogUrl,
    ...(publisherEntry ? { publisher: publisherEntry } : {}),
    blogPost: posts.slice(0, 20).map((p) => ({
      '@type': 'BlogPosting',
      headline: truncate(p.title, 110),
      url: postUrlFor(p.slug),
      datePublished: p.date,
    })),
  };
}

// ─── CollectionPage (category / author archives) ──────────────────────────────

export interface CollectionPageJsonLdOpts {
  /** Absolute URL of this archive page. */
  url: string;
  name: string;
  description?: string;
  /** Absolute URL of the blog index, for the `isPartOf` Blog link. */
  blogUrl: string;
  /** Builds the absolute URL for a post slug. Default: `${blogUrl}/${slug}`. */
  postUrlFor?: (slug: string) => string;
}

/**
 * Schema.org CollectionPage — for a category or author archive. Lists up to 20
 * member posts as BlogPosting stubs in `hasPart`. Self-generated; no Yoast.
 *
 * @example
 *   collectionPageJsonLd(category.posts.nodes, {
 *     url: siteUrl(categoryUrl(category.slug)),
 *     name: category.name,
 *     description: category.description ?? undefined,
 *     blogUrl: siteUrl('/blog'),
 *   });
 */
export function collectionPageJsonLd(
  posts: PostListItem[],
  opts: CollectionPageJsonLdOpts
): object {
  const { url, name, description, blogUrl } = opts;
  const postUrlFor = opts.postUrlFor ?? ((slug: string) => `${blogUrl}/${slug}`);
  return {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    '@id': url,
    name,
    ...(description ? { description } : {}),
    url,
    isPartOf: { '@type': 'Blog', '@id': blogUrl },
    hasPart: posts.slice(0, 20).map((p) => ({
      '@type': 'BlogPosting',
      headline: truncate(p.title, 110),
      url: postUrlFor(p.slug),
      datePublished: p.date,
    })),
  };
}

// ─── Person (author) ──────────────────────────────────────────────────────────

/**
 * Schema.org Person — for author archive pages.
 *
 * @example
 *   personJsonLd(author.node, { siteUrl: SITE_URL, authorsPath: '/autores' });
 */
export function personJsonLd(
  author: Author,
  opts: { siteUrl: string; authorsPath?: string }
): object {
  const { siteUrl, authorsPath = '/autores' } = opts;
  return {
    '@context': 'https://schema.org',
    '@type': 'Person',
    name: author.name,
    url: `${siteUrl}${authorsPath}/${author.slug}`,
    ...(author.description ? { description: author.description } : {}),
    ...(author.avatar?.url ? { image: author.avatar.url } : {}),
  };
}
