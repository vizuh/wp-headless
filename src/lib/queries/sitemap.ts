/**
 * Lightweight queries for sitemap + feed generation — slugs, dates and counts
 * only (no content/images).
 *
 * Resilient by design: the kit's wp() THROWS on GraphQL/network errors, so each
 * function wraps its fetch in try/catch and returns [] on failure. A sitemap
 * route must never crash — it should still ship its static routes when WP is
 * unconfigured or unreachable at build/ISR time.
 */
import { wp } from '../wp';

// ─── Queries ──────────────────────────────────────────────────────────────────

const SITEMAP_POSTS_QUERY = /* GraphQL */ `
  query SitemapPosts($first: Int!) {
    posts(first: $first, where: { status: PUBLISH, orderby: { field: MODIFIED, order: DESC } }) {
      nodes { slug modified date }
    }
  }
`;

const SITEMAP_CATEGORIES_QUERY = /* GraphQL */ `
  query SitemapCategories($first: Int!) {
    categories(first: $first, where: { hideEmpty: true }) {
      nodes { slug count }
    }
  }
`;

const SITEMAP_AUTHORS_QUERY = /* GraphQL */ `
  query SitemapAuthors($first: Int!) {
    users(first: $first, where: { hasPublishedPosts: POST }) {
      nodes { slug posts(where: { status: PUBLISH }) { nodes { id } } }
    }
  }
`;

// ─── Response shapes ──────────────────────────────────────────────────────────

export interface SitemapPost {
  slug: string;
  modified: string;
  date: string;
}

export interface SitemapTerm {
  slug: string;
  count: number;
}

// ─── Query functions ──────────────────────────────────────────────────────────

/**
 * All published post slugs with their modified/published dates.
 * Returns [] when WP is unconfigured or unreachable.
 */
export async function getSitemapPosts(first = 1000): Promise<SitemapPost[]> {
  try {
    const data = await wp<{ posts: { nodes: SitemapPost[] } }>(
      SITEMAP_POSTS_QUERY,
      { first },
      { revalidate: 3600 }
    );
    return data.posts.nodes;
  } catch {
    return [];
  }
}

/**
 * All non-empty categories with their post counts (for pagination math).
 * Returns [] when WP is unconfigured or unreachable.
 */
export async function getSitemapCategories(first = 200): Promise<SitemapTerm[]> {
  try {
    const data = await wp<{ categories: { nodes: { slug: string; count: number | null }[] } }>(
      SITEMAP_CATEGORIES_QUERY,
      { first },
      { revalidate: 3600 }
    );
    return data.categories.nodes.map((n) => ({ slug: n.slug, count: n.count ?? 0 }));
  } catch {
    return [];
  }
}

/**
 * All authors with published posts; `count` is the published-post total
 * (WPGraphQL exposes no `total` on the connection, so we count nodes).
 * Returns [] when WP is unconfigured or unreachable.
 */
export async function getSitemapAuthors(first = 200): Promise<SitemapTerm[]> {
  try {
    const data = await wp<{ users: { nodes: { slug: string; posts: { nodes: { id: string }[] } }[] } }>(
      SITEMAP_AUTHORS_QUERY,
      { first },
      { revalidate: 3600 }
    );
    return data.users.nodes.map((n) => ({ slug: n.slug, count: n.posts.nodes.length }));
  } catch {
    return [];
  }
}
