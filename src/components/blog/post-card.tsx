import Link from 'next/link';
import { Cover } from './cover';
import { resolveCover } from '@/lib/blog-image-fallback';
import { postUrl, categoryUrl, formatDate, cleanExcerpt } from '@/lib/blog-utils';
import type { PostListItem } from '@/types/wp';

/** Grid card for archives + related lists. Neutral styling — restyle to brand. */
export function PostCard({ post, priority = false }: { post: PostListItem; priority?: boolean }) {
  const cover = resolveCover(post);
  const category = post.categories?.nodes?.[0];
  return (
    <article className="group flex flex-col overflow-hidden rounded-lg border border-gray-200 bg-white transition-colors hover:border-gray-300 dark:border-gray-800 dark:bg-gray-900 dark:hover:border-gray-700">
      <Link
        href={postUrl(post.slug)}
        className="relative block aspect-[16/9] overflow-hidden bg-gray-100 dark:bg-gray-800"
        aria-label={post.title.replace(/<[^>]*>/g, '')}
      >
        <Cover cover={cover} sizes="(max-width: 768px) 100vw, 400px" priority={priority} />
      </Link>
      <div className="flex flex-1 flex-col p-5">
        {category && (
          <Link
            href={categoryUrl(category.slug)}
            className="text-xs font-medium uppercase tracking-wide text-blue-600 transition-colors hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
          >
            {category.name}
          </Link>
        )}
        <h3 className="mt-2 text-lg font-semibold text-gray-900 transition-colors group-hover:text-blue-600 dark:text-gray-100 dark:group-hover:text-blue-400">
          <Link href={postUrl(post.slug)}>
            <span dangerouslySetInnerHTML={{ __html: post.title }} />
          </Link>
        </h3>
        <p className="mt-2 line-clamp-3 text-sm text-gray-600 dark:text-gray-400">{cleanExcerpt(post.excerpt, 140)}</p>
        <time dateTime={post.date} className="mt-4 text-xs uppercase tracking-wide text-gray-500 dark:text-gray-500">
          {formatDate(post.date)}
        </time>
      </div>
    </article>
  );
}
