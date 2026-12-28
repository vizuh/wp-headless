/**
 * Author queries — author archive and single author pages.
 *
 * Usage:
 *   import { getAuthorBySlug, getAuthorSlugs } from '@/lib/queries/authors';
 *
 *   // Author archive page (e.g. /autores/[slug])
 *   const author = await getAuthorBySlug('jane-doe');
 *   if (!author) notFound();
 *
 *   // generateStaticParams
 *   const slugs = await getAuthorSlugs();
 *
 * Note: WPGraphQL exposes authors as `users` with the AUTHOR role.
 * The `posts` sub-field only returns published posts by that author.
 */

import { wp, type WpFetchOptions } from '../wp';
import type { Author, AuthorWithPosts, PostListItem, PageInfo } from '../../types/wp';

// ─── Queries ──────────────────────────────────────────────────────────────────

const AUTHOR_BY_SLUG_QUERY = /* GraphQL */ `
  query AuthorBySlug($slug: ID!, $first: Int!) {
    user(id: $slug, idType: SLUG) {
      name
      slug
      description
      avatar {
        url
      }
      posts(
        first: $first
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
          author {
            node {
              name
              slug
              description
              avatar { url }
            }
          }
          categories {
            nodes { name slug databaseId count }
          }
          tags {
            nodes { name slug databaseId count }
          }
        }
      }
    }
  }
`;

const AUTHORS_QUERY = /* GraphQL */ `
  query Authors($first: Int!) {
    users(
      first: $first
      where: { role: AUTHOR, hasPublishedPosts: true }
    ) {
      nodes {
        name
        slug
        description
        avatar {
          url
        }
      }
    }
  }
`;

const AUTHOR_SLUGS_QUERY = /* GraphQL */ `
  query AuthorSlugs($first: Int!) {
    users(first: $first, where: { role: AUTHOR, hasPublishedPosts: true }) {
      nodes {
        slug
      }
    }
  }
`;

// ─── Response shapes ──────────────────────────────────────────────────────────

interface AuthorBySlugResponse {
  user: (Author & {
    posts: {
      nodes: PostListItem[];
      pageInfo: PageInfo;
    };
  }) | null;
}

interface AuthorsResponse {
  users: {
    nodes: Author[];
  };
}

interface AuthorSlugsResponse {
  users: {
    nodes: { slug: string }[];
  };
}

// ─── Query functions ──────────────────────────────────────────────────────────

/**
 * Fetch a single author with their recent posts.
 * Returns null if the user is not found or has no published posts.
 */
export async function getAuthorBySlug(
  slug: string,
  opts?: WpFetchOptions & { first?: number }
): Promise<AuthorWithPosts | null> {
  const first = opts?.first ?? 10;
  const data = await wp<AuthorBySlugResponse>(
    AUTHOR_BY_SLUG_QUERY,
    { slug, first },
    opts
  );
  return data.user as AuthorWithPosts | null;
}

/**
 * Fetch all authors with at least one published post.
 * Useful for an authors listing page or sitemap generation.
 */
export async function getAuthors(
  first = 100,
  opts?: WpFetchOptions
): Promise<Author[]> {
  const data = await wp<AuthorsResponse>(AUTHORS_QUERY, { first }, opts);
  return data.users.nodes;
}

/**
 * Fetch all author slugs — for Next.js `generateStaticParams`.
 *
 * @example
 *   export async function generateStaticParams() {
 *     const slugs = await getAuthorSlugs();
 *     return slugs.map(slug => ({ slug }));
 *   }
 */
export async function getAuthorSlugs(
  first = 100,
  opts?: WpFetchOptions
): Promise<string[]> {
  const data = await wp<AuthorSlugsResponse>(
    AUTHOR_SLUGS_QUERY,
    { first },
    { revalidate: 3600, ...opts }
  );
  return data.users.nodes.map((n) => n.slug);
}
