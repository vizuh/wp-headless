/**
 * Shared WordPress content types — single source of truth across all queries.
 *
 * These types mirror the WPGraphQL schema. Keep them in sync with actual queries.
 * If you have graphql-codegen set up (Phase 2), prefer the generated types for
 * individual query responses and use these as the base contracts for components.
 *
 * SEO fields (`seo`) require the WPGraphQL SEO Pack plugin:
 *   https://wordpress.org/plugins/add-wpgraphql-seo/
 * If you're not using it, all `seo` fields are optional and will be null.
 */

// ─── Primitives ───────────────────────────────────────────────────────────────

export interface FeaturedImage {
  node: {
    sourceUrl: string;
    altText: string;
    // Use mediaDetails for dimensions — direct `width`/`height` fields on
    // MediaItem are not available in all WPGraphQL versions and cause a
    // validation error at runtime ("Cannot query field 'width' on type
    // 'MediaItem'").
    mediaDetails: {
      width: number | null;
      height: number | null;
    } | null;
  };
}

export interface AvatarImage {
  url: string;
}

// ─── SEO (WPGraphQL SEO Pack — optional plugin) ───────────────────────────────

export interface WpSeo {
  title: string | null;
  metaDesc: string | null;
  canonical: string | null;
  opengraphTitle: string | null;
  opengraphDescription: string | null;
  opengraphImage: { sourceUrl: string } | null;
  twitterTitle: string | null;
  twitterDescription: string | null;
  twitterImage: { sourceUrl: string } | null;
}

// ─── Taxonomy ─────────────────────────────────────────────────────────────────

export interface Category {
  name: string;
  slug: string;
  databaseId: number;
  count: number | null;
}

export interface Tag {
  name: string;
  slug: string;
  databaseId: number;
  count: number | null;
}

// ─── Author ───────────────────────────────────────────────────────────────────

export interface Author {
  name: string;
  slug: string;
  description: string | null;
  avatar: AvatarImage | null;
  // Author profile fields (vizuh-cms core). Only requested on single-post queries.
  jobTitle?: string | null;
  photoUrl?: string | null;
  sameAs?: string[] | null;
  knowsAbout?: string[] | null;
}

export interface AuthorWithPosts extends Author {
  posts: {
    nodes: PostListItem[];
  };
}

// ─── Posts ────────────────────────────────────────────────────────────────────

/**
 * Used in archive/listing pages (blog index, category, author archives).
 * Does NOT include full `content` — use `Post` for single post pages.
 */
export interface PostListItem {
  id: string;
  databaseId: number;
  slug: string;
  title: string;
  excerpt: string | null;
  date: string;
  modified: string;
  featuredImage: FeaturedImage | null;
  author: { node: Author } | null;
  categories: { nodes: Category[] };
  tags: { nodes: Tag[] };
}

/**
 * Full single post — used on `/blog/[slug]` pages.
 * Includes `content` and optional `seo` block.
 */
export interface Post extends PostListItem {
  content: string | null;
  seo: WpSeo | null;
  // Editorial fields (vizuh-cms core). Only requested on single-post queries.
  editorUpdatedAt?: string | null;
  editorUpdatedByName?: string | null;
  editorUpdatedBySlug?: string | null;
  sources?: PostSource[] | null;
}

/** Cited source. `accessed` is YYYY-MM-DD, or empty when not recorded. */
export interface PostSource {
  title: string;
  publisher: string;
  url: string;
  accessed: string;
}

// ─── Pagination ───────────────────────────────────────────────────────────────

export interface PageInfo {
  hasNextPage: boolean;
  hasPreviousPage: boolean;
  startCursor: string | null;
  endCursor: string | null;
}

// ─── Reusable collection shapes ───────────────────────────────────────────────

export interface PostCollection {
  nodes: PostListItem[];
  pageInfo: PageInfo;
}

export interface CategoryWithPosts extends Category {
  description: string | null;
  posts: PostCollection;
}
