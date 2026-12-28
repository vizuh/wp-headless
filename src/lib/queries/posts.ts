/**
 * Post queries — blog archive, single post, and static params generation.
 *
 * Usage:
 *   import { getPosts, getPostBySlug, getPostSlugs } from '@/lib/queries/posts';
 *
 *   // Archive page
 *   const { posts } = await getPosts({ first: 10 });
 *   const { posts: nextPage } = await getPosts({ first: 10, after: posts.pageInfo.endCursor });
 *
 *   // Single post page
 *   const post = await getPostBySlug('my-post-slug');
 *
 *   // generateStaticParams
 *   const slugs = await getPostSlugs();
 */

import { wp, type WpFetchOptions } from '../wp';
import { env } from '../env';
import type { Post, PostListItem, PageInfo } from '../../types/wp';

// ─── GraphQL fragments (string constants — compose into queries below) ─────────

// NOTE: `width` and `height` are NOT reliable direct fields on MediaItem across
// WPGraphQL versions — querying them causes a GraphQL validation error on some
// installs ("Cannot query field 'width' on type 'MediaItem'"). Use mediaDetails
// instead, which is universally available. See README.md § WPGraphQL gotchas.
const FEATURED_IMAGE_FRAGMENT = /* GraphQL */ `
  featuredImage {
    node {
      sourceUrl
      altText
      mediaDetails {
        width
        height
      }
    }
  }
`;

const AUTHOR_FRAGMENT = /* GraphQL */ `
  author {
    node {
      name
      slug
      description
      avatar {
        url
      }
    }
  }
`;

// OPT-IN: vizuh-cms core fields (wordpress/mu-plugins/vizuh-cms). Empty unless
// WP_HAS_VIZUH_CMS === 'true'; querying them against a CMS without the core is
// a hard GraphQL error, not a null. Only the single-post query requests them.
const VIZUH_CMS = env.WP_HAS_VIZUH_CMS === 'true';

const EDITORIAL_FRAGMENT = VIZUH_CMS
  ? /* GraphQL */ `
  editorUpdatedAt
  editorUpdatedByName
  editorUpdatedBySlug
  sources {
    title
    publisher
    url
    accessed
  }
`
  : '';

const AUTHOR_PROFILE_FRAGMENT = VIZUH_CMS
  ? /* GraphQL */ `
      jobTitle
      photoUrl
      sameAs
      knowsAbout
`
  : '';

// Single-post author: AUTHOR_FRAGMENT plus the profile fields. Archive queries
// keep AUTHOR_FRAGMENT so list payloads do not carry the profile data.
const POST_AUTHOR_FRAGMENT = /* GraphQL */ `
  author {
    node {
      name
      slug
      description
      avatar {
        url
      }
      ${AUTHOR_PROFILE_FRAGMENT}
    }
  }
`;

const CATEGORIES_FRAGMENT = /* GraphQL */ `
  categories {
    nodes {
      name
      slug
      databaseId
      count
    }
  }
`;

const TAGS_FRAGMENT = /* GraphQL */ `
  tags {
    nodes {
      name
      slug
      databaseId
      count
    }
  }
`;

// OPT-IN: the Yoast `seo { ... }` fragment is only interpolated when
// WP_HAS_YOAST_SEO === 'true' (the "Add WPGraphQL SEO" addon is installed).
// Against a CMS WITHOUT the addon, querying `seo` is a HARD GraphQL error
// ("Cannot query field 'seo' on type 'Post'"), not a null — it kills the whole
// fetch. Default ('false') ships an empty fragment, so the query is valid
// everywhere; metadata.ts/seo.ts self-generate from core fields when seo is null.
const SEO_FRAGMENT =
  env.WP_HAS_YOAST_SEO === 'true'
    ? /* GraphQL */ `
  seo {
    title
    metaDesc
    canonical
    opengraphTitle
    opengraphDescription
    opengraphImage {
      sourceUrl
    }
    twitterTitle
    twitterDescription
    twitterImage {
      sourceUrl
    }
  }
`
    : '';

// ─── Queries ──────────────────────────────────────────────────────────────────

const POSTS_QUERY = /* GraphQL */ `
  query Posts($first: Int!, $after: String) {
    posts(
      first: $first
      after: $after
      where: { status: PUBLISH, orderby: { field: DATE, order: DESC } }
    ) {
      pageInfo {
        hasNextPage
        hasPreviousPage
        startCursor
        endCursor
      }
      nodes {
        id
        databaseId
        slug
        title
        excerpt(format: RENDERED)
        date
        modified
        ${FEATURED_IMAGE_FRAGMENT}
        ${AUTHOR_FRAGMENT}
        ${CATEGORIES_FRAGMENT}
        ${TAGS_FRAGMENT}
      }
    }
  }
`;

const POST_BY_SLUG_QUERY = /* GraphQL */ `
  query PostBySlug($slug: ID!) {
    post(id: $slug, idType: SLUG) {
      id
      databaseId
      slug
      title
      content(format: RENDERED)
      excerpt(format: RENDERED)
      date
      modified
      ${FEATURED_IMAGE_FRAGMENT}
      ${POST_AUTHOR_FRAGMENT}
      ${CATEGORIES_FRAGMENT}
      ${TAGS_FRAGMENT}
      ${SEO_FRAGMENT}
      ${EDITORIAL_FRAGMENT}
    }
  }
`;

const POST_SLUGS_QUERY = /* GraphQL */ `
  query PostSlugs($first: Int!, $after: String) {
    posts(first: $first, after: $after, where: { status: PUBLISH }) {
      nodes {
        slug
      }
      pageInfo {
        hasNextPage
        endCursor
      }
    }
  }
`;

// Related posts: same category, excluding the current post (by databaseId).
const RELATED_POSTS_QUERY = /* GraphQL */ `
  query RelatedPosts($categoryId: Int!, $notIn: [ID!], $first: Int!) {
    posts(
      first: $first
      where: {
        status: PUBLISH
        categoryId: $categoryId
        notIn: $notIn
        orderby: { field: DATE, order: DESC }
      }
    ) {
      nodes {
        id
        databaseId
        slug
        title
        excerpt(format: RENDERED)
        date
        modified
        ${FEATURED_IMAGE_FRAGMENT}
        ${AUTHOR_FRAGMENT}
        ${CATEGORIES_FRAGMENT}
        ${TAGS_FRAGMENT}
      }
    }
  }
`;

// ─── Response shapes ──────────────────────────────────────────────────────────

interface PostsResponse {
  posts: {
    nodes: PostListItem[];
    pageInfo: PageInfo;
  };
}

interface PostBySlugResponse {
  post: Post | null;
}

interface PostSlugsResponse {
  posts: {
    nodes: { slug: string }[];
    pageInfo: Pick<PageInfo, 'hasNextPage' | 'endCursor'>;
  };
}

interface RelatedPostsResponse {
  posts: {
    nodes: PostListItem[];
  };
}

// ─── Query functions ──────────────────────────────────────────────────────────

export interface GetPostsVars {
  first?: number;
  after?: string | null;
}

/**
 * Fetch a paginated list of published posts.
 * Returns the `posts` collection with `nodes` and `pageInfo`.
 */
export async function getPosts(
  vars: GetPostsVars = {},
  opts?: WpFetchOptions
): Promise<PostsResponse['posts']> {
  const { first = 10, after = null } = vars;
  const data = await wp<PostsResponse>(POSTS_QUERY, { first, after }, opts);
  return data.posts;
}

/**
 * Fetch a single post by its slug.
 * Returns null if not found (handle 404 in the calling page).
 * Includes full `content` and optional `seo` fields.
 */
export async function getPostBySlug(
  slug: string,
  opts?: WpFetchOptions
): Promise<Post | null> {
  const data = await wp<PostBySlugResponse>(POST_BY_SLUG_QUERY, { slug }, opts);
  return data.post;
}

/**
 * Fetch all published post slugs — for Next.js `generateStaticParams`.
 * Defaults to the first 1000 posts; adjust for large blogs.
 *
 * @example
 *   export async function generateStaticParams() {
 *     const slugs = await getPostSlugs();
 *     return slugs.map(slug => ({ slug }));
 *   }
 */
export async function getPostSlugs(
  first = 1000,
  opts?: WpFetchOptions
): Promise<string[]> {
  const slugs: string[] = [];
  let after: string | null = null;
  try {
    // WPGraphQL returns at most 100 items per request.
    do {
      const { posts }: PostSlugsResponse = await wp<PostSlugsResponse>(
        POST_SLUGS_QUERY,
        { first: Math.min(100, first - slugs.length), after },
        { revalidate: 3600, ...opts } // slugs list can cache longer
      );
      slugs.push(...posts.nodes.map((n) => n.slug));
      after = posts.pageInfo.hasNextPage ? posts.pageInfo.endCursor : null;
    } while (after && slugs.length < first);
    return slugs;
  } catch {
    // WP unreachable at build time — return empty so generateStaticParams
    // produces no static paths rather than crashing the build.
    return [];
  }
}

/**
 * Fetch posts in the same category as the current one, excluding it.
 * Returns [] when `categoryId` is falsy (post has no category).
 * For a "Related posts" / "Leia também" section on the single post page.
 *
 * @example
 *   const category = post.categories.nodes[0];
 *   const related = category
 *     ? await getRelatedPosts(category.databaseId, post.databaseId, 3)
 *     : [];
 */
export async function getRelatedPosts(
  categoryId: number,
  excludeDatabaseId: number,
  first = 3,
  opts?: WpFetchOptions
): Promise<PostListItem[]> {
  if (!categoryId) return [];
  const data = await wp<RelatedPostsResponse>(
    RELATED_POSTS_QUERY,
    { categoryId, notIn: [String(excludeDatabaseId)], first },
    opts
  );
  return data.posts.nodes;
}
