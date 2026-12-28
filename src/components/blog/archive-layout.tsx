import { Breadcrumbs } from './breadcrumbs';
import { PostCard } from './post-card';
import { Pagination } from './pagination';
import type { Crumb } from '@/lib/seo';
import type { PostListItem } from '@/types/wp';

/** Shared shell for blog index, category, and author archives. */
export function ArchiveLayout({
  eyebrow,
  title,
  description,
  breadcrumbs,
  posts,
  currentPage,
  totalPages,
  hrefForPage,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  breadcrumbs?: Crumb[];
  posts: PostListItem[];
  currentPage: number;
  totalPages: number;
  hrefForPage: (page: number) => string;
}) {
  return (
    <div className="mx-auto max-w-6xl px-6 py-24">
      {breadcrumbs && <Breadcrumbs items={breadcrumbs} />}
      {eyebrow && <p className="text-xs font-medium uppercase tracking-wide text-blue-600 dark:text-blue-400">{eyebrow}</p>}
      <h1 className="mt-2 text-3xl font-bold tracking-tight text-gray-900 md:text-4xl dark:text-gray-100">{title}</h1>
      {description && <p className="mt-3 max-w-2xl text-lg text-gray-600 dark:text-gray-400">{description}</p>}

      <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {posts.map((post, i) => (
          <PostCard key={post.id} post={post} priority={i < 3} />
        ))}
      </div>

      <Pagination currentPage={currentPage} totalPages={totalPages} hrefForPage={hrefForPage} />
    </div>
  );
}
