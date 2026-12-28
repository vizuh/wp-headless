/**
 * Blog utilities — URL helpers, content cleaning, dates, and TOC extraction.
 *
 * Pure functions, no deps. Shared by blog routes, components, sitemap and feed.
 *
 * URL SCHEME IS PORTUGUESE BY DEFAULT (matches the kit's reference site):
 *   /blog · /blog/pagina/N · /blog/categoria/<slug>[/pagina/N] · /blog/autor/<slug>[/pagina/N]
 * Projects can localize these — change the URL helpers below (and the matching
 * route folders under app/) to your language. Everything else is locale-agnostic.
 */
import { SITE_URL, siteUrl } from './site-url';

/** How many posts per archive page. Used by routes + sitemap pagination math. */
export const BLOG_PAGE_SIZE = 12;

// CMS public origin (no /graphql), derived from env. Used to rewrite absolute
// cms.* links inside post content/canonical back to the public site so we never
// leak the headless host to crawlers or users.
const CMS_ORIGIN = (() => {
  const explicit = process.env.NEXT_PUBLIC_WORDPRESS_URL?.replace(/\/$/, '');
  if (explicit) return explicit;
  const endpoint = process.env.HEADLESS_WP_URL;
  if (!endpoint) return null;
  try {
    return new URL(endpoint).origin;
  } catch {
    return null;
  }
})();

// ─── URL helpers (PT by default — localize per project) ───────────────────────

export const postUrl = (slug: string) => `/blog/${slug}`;
export const blogPageUrl = (page: number) => (page <= 1 ? '/blog' : `/blog/pagina/${page}`);
export const categoryUrl = (slug: string) => `/blog/categoria/${slug}`;
export const categoryPageUrl = (slug: string, page: number) =>
  page <= 1 ? categoryUrl(slug) : `${categoryUrl(slug)}/pagina/${page}`;
export const authorUrl = (slug: string) => `/blog/autor/${slug}`;
export const authorPageUrl = (slug: string, page: number) =>
  page <= 1 ? authorUrl(slug) : `${authorUrl(slug)}/pagina/${page}`;

/** Absolute canonical URL for a site path. */
export const absoluteUrl = (path: string) => siteUrl(path);

// ─── CMS URL rewriting ──────────────────────────────────────────────────────

/** Replace the CMS origin with the public site origin in a single URL. */
export function rewriteCmsUrl(url: string | null | undefined): string {
  if (!url) return '';
  return CMS_ORIGIN ? url.replaceAll(CMS_ORIGIN, SITE_URL) : url;
}

/** Replace CMS origin with the public origin throughout an HTML string. */
export function rewriteCmsUrls(html: string | null | undefined): string {
  if (!html) return '';
  return CMS_ORIGIN ? html.replaceAll(CMS_ORIGIN, SITE_URL) : html;
}

/**
 * Convert an absolute (possibly CMS) URL to an internal href when it points at
 * our own site, else return it rewritten/untouched. Used by breadcrumbs.
 */
export function toInternalHref(url: string): string {
  if (!url) return '/';
  const rewritten = rewriteCmsUrl(url);
  try {
    const parsed = new URL(rewritten, SITE_URL);
    const site = new URL(SITE_URL);
    if (parsed.origin !== site.origin) return rewritten;
    return `${parsed.pathname}${parsed.search}${parsed.hash}` || '/';
  } catch {
    return rewritten;
  }
}

// ─── Text helpers ───────────────────────────────────────────────────────────

const stripHtml = (html: string) =>
  html
    .replace(/<[^>]*>/g, '')
    .replace(/&hellip;/g, '…')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&#8217;/g, '’')
    .replace(/\s+/g, ' ')
    .trim();

/** Plain-text excerpt, HTML stripped, truncated on a word boundary. */
export function cleanExcerpt(excerpt: string | null | undefined, maxLength = 160): string {
  if (!excerpt) return '';
  const text = stripHtml(excerpt);
  if (text.length <= maxLength) return text;
  return `${text.slice(0, maxLength).replace(/\s+\S*$/, '').trim()}…`;
}

/** "N min de leitura" — 200 wpm over the stripped content. (PT label; localize.) */
export function readingTime(content: string | null | undefined): string {
  const words = stripHtml(content ?? '').split(/\s+/).filter(Boolean).length;
  return `${Math.max(1, Math.ceil(words / 200))} min de leitura`;
}

/** Validate a `pagina/[page]` param → positive int or null. */
export function parsePageParam(value: string): number | null {
  const n = Number(value);
  return Number.isInteger(n) && n >= 1 ? n : null;
}

/**
 * Page-based slice over a fully-fetched list. WPGraphQL is cursor-based, but
 * /pagina/N URLs need offsets — for a marketing blog (tens of posts) we fetch
 * up to FETCH_CAP and slice in memory. Bump FETCH_CAP if the blog ever grows
 * past it (and switch to cursor chaining if it gets large).
 */
export const FETCH_CAP = 100;

export function paginate<T>(items: T[], page: number, pageSize = BLOG_PAGE_SIZE) {
  const totalItems = items.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const start = (page - 1) * pageSize;
  return {
    items: items.slice(start, start + pageSize),
    totalItems,
    totalPages,
    currentPage: page,
  };
}

// ─── Dates ─────────────────────────────────────────────────────────────────

const DATE_FMT = new Intl.DateTimeFormat('pt-BR', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

/** Human date, e.g. "5 de maio de 2026". Locale is pt-BR by default. */
export function formatDate(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : DATE_FMT.format(d);
}

/**
 * Normalise a WP date to an ISO string with an explicit timezone offset, for
 * JSON-LD datePublished/dateModified. WP often emits naive local time or a `Z`;
 * Google wants an explicit offset matching the audience.
 *
 * `offsetHours` defaults to -3 (Brasília). Pass e.g. 0 for UTC, 1 for CET.
 */
export function toLocaleIso(
  dateStr: string | null | undefined,
  offsetHours = -3
): string | undefined {
  if (!dateStr) return undefined;
  if (/[+-]\d{2}:\d{2}$/.test(dateStr)) return dateStr; // already offset
  const pad = (n: number) => String(n).padStart(2, '0');
  const sign = offsetHours < 0 ? '-' : '+';
  const absH = Math.floor(Math.abs(offsetHours));
  const absM = Math.round((Math.abs(offsetHours) - absH) * 60);
  const offsetLabel = `${sign}${pad(absH)}:${pad(absM)}`;
  if (dateStr.endsWith('Z')) {
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return dateStr;
    const shifted = new Date(d.getTime() + offsetHours * 60 * 60 * 1000);
    return (
      `${shifted.getUTCFullYear()}-${pad(shifted.getUTCMonth() + 1)}-${pad(shifted.getUTCDate())}` +
      `T${pad(shifted.getUTCHours())}:${pad(shifted.getUTCMinutes())}:${pad(shifted.getUTCSeconds())}${offsetLabel}`
    );
  }
  // Naive local time — assume the target offset and append it.
  return `${dateStr.replace(' ', 'T')}${offsetLabel}`;
}

// ─── Article content + table of contents ─────────────────────────────────────

export interface ArticleHeading {
  id: string;
  text: string;
  level: 2 | 3;
}

const HEADING_RE = /<h([23])([^>]*)>([\s\S]*?)<\/h\1>/gi;
const ID_ATTR_RE = /\sid=(["'])(.*?)\1/i;

const slugify = (text: string) =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 80) || 'secao';

/**
 * Rewrite post HTML so every h2/h3 has a stable, unique id, and return the
 * heading list for a table of contents. Also rewrites CMS URLs in the markup.
 */
export function buildArticleContent(html: string | null | undefined): {
  contentWithAnchors: string;
  headings: ArticleHeading[];
} {
  const source = rewriteCmsUrls(html);
  if (!source) return { contentWithAnchors: '', headings: [] };

  const headings: ArticleHeading[] = [];
  const used = new Map<string, number>();

  const contentWithAnchors = source.replace(HEADING_RE, (full, levelRaw, attrs, inner) => {
    const level = Number(levelRaw) as 2 | 3;
    const text = stripHtml(inner);
    if (!text) return full;

    const existing = (attrs as string).match(ID_ATTR_RE);
    let id = slugify(existing?.[2] || text);
    const seen = used.get(id) ?? 0;
    used.set(id, seen + 1);
    if (seen > 0) id = `${id}-${seen + 1}`;

    const nextAttrs = existing
      ? (attrs as string).replace(ID_ATTR_RE, ` id="${id}"`)
      : `${attrs} id="${id}"`;
    headings.push({ id, text, level });
    return `<h${level}${nextAttrs}>${inner}</h${level}>`;
  });

  return { contentWithAnchors, headings };
}
