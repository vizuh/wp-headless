/**
 * Query barrel — re-exports all query functions for clean single-import usage.
 *
 * @example
 *   import { getPosts, getPostBySlug, getCategories } from '@/lib/queries';
 */

export {
  getPosts,
  getPostBySlug,
  getPostSlugs,
  getRelatedPosts,
  type GetPostsVars,
} from './posts';

export {
  getAuthors,
  getAuthorBySlug,
  getAuthorSlugs,
} from './authors';

export {
  getCategories,
  getCategoryBySlug,
  getCategorySlugs,
  type GetCategoryBySlugVars,
} from './categories';

export {
  getSitemapPosts,
  getSitemapCategories,
  getSitemapAuthors,
  type SitemapPost,
  type SitemapTerm,
} from './sitemap';
