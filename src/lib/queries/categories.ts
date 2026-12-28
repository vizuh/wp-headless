/**
 * Category queries — taxonomy listing and posts filtered by category.
 *
 * Usage:
 *   import { getCategories, getCategoryBySlug, getCategorySlugs } from '@/lib/queries/categories';
 *
 *   // Categories listing / nav
 *   const categories = await getCategories();
 *
 *   // Category archive page (e.g. /categoria/[slug])
 *   const category = await getCategoryBySlug('design');
 *   if (!category) notFound();
 *
 *   // generateStaticParams
 *   const slugs = await getCategorySlugs();
 *
 * Pagination note: WPGraphQL category posts support cursor-based pagination.
 * Pass `after: pageInfo.endCursor` for subsequent pages.
 */

import { wp, type WpFetchOptions } from '../wp';
import type { Category, CategoryWithPosts, PostListItem, PageInfo } from '../../types/wp';

// ─── Queries ──────────────────────────────────────────────────────────────────

const CATEGORIES_QUERY = /* GraphQL */ `
  query Categories($first: Int!) {
    categories(
      first: $first
      where: { hideEmpty: true, orderby: NAME, order: ASC }
    ) {
      nodes {
        name
        slug
        databaseId
        count
      }
    }
  }
`;

const CATEGORY_BY_SLUG_QUERY = /* GraphQL */ `
  query CategoryBySlug($slug: ID!, $first: Int!, $after: String) {
    category(id: $slug, idType: SLUG) {
      name
      slug
      databaseId
      count
      description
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

const CATEGORY_SLUGS_QUERY = /* GraphQL */ `
  query CategorySlugs($first: Int!) {
    categories(first: $first, where: { hideEmpty: true }) {
      nodes {
        slug
      }
    }
  }
`;

// ─── Response shapes ──────────────────────────────────────────────────────────

interface CategoriesResponse {
  categories: {
    nodes: Category[];
  };
}

interface CategoryBySlugResponse {
  category: (Omit<CategoryWithPosts, 'posts'> & {
    description: string | null;
    posts: {
      nodes: PostListItem[];
      pageInfo: PageInfo;
    };
  }) | null;
}

interface CategorySlugsResponse {
  categories: {
    nodes: { slug: string }[];
  };
}

// ─── Query functions ──────────────────────────────────────────────────────────

/**
 * Fetch all non-empty categories.
 * Useful for navigation menus, sidebars, and sitemap generation.
 */
export async function getCategories(
  first = 100,
  opts?: WpFetchOptions
): Promise<Category[]> {
  const data = await wp<CategoriesResponse>(CATEGORIES_QUERY, { first }, opts);
  return data.categories.nodes;
}

export interface GetCategoryBySlugVars {
  first?: number;
  after?: string | null;
}

/**
 * Fetch a category with its published posts (paginated).
 * Returns null if category not found.
 *
 * @example
 *   const category = await getCategoryBySlug('design', { first: 12 });
 *   if (!category) notFound();
 *   // category.posts.nodes → PostListItem[]
 *   // category.posts.pageInfo.hasNextPage → boolean
 */
export async function getCategoryBySlug(
  slug: string,
  vars: GetCategoryBySlugVars = {},
  opts?: WpFetchOptions
): Promise<CategoryWithPosts | null> {
  const { first = 10, after = null } = vars;
  const data = await wp<CategoryBySlugResponse>(
    CATEGORY_BY_SLUG_QUERY,
    { slug, first, after },
    opts
  );
  return data.category as CategoryWithPosts | null;
}

/**
 * Fetch all category slugs — for Next.js `generateStaticParams`.
 *
 * @example
 *   export async function generateStaticParams() {
 *     const slugs = await getCategorySlugs();
 *     return slugs.map(slug => ({ slug }));
 *   }
 */
export async function getCategorySlugs(
  first = 100,
  opts?: WpFetchOptions
): Promise<string[]> {
  const data = await wp<CategorySlugsResponse>(
    CATEGORY_SLUGS_QUERY,
    { first },
    { revalidate: 3600, ...opts }
  );
  return data.categories.nodes.map((n) => n.slug);
}
