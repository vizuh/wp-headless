import Link from 'next/link';
import { Cover } from './cover';
import { resolveCover } from '@/lib/blog-image-fallback';
import { categoryUrl, authorUrl, formatDate, readingTime } from '@/lib/blog-utils';
import type { Post } from '@/types/wp';

/** Single-post hero: categories, title, byline + meta, cover. */
export function PostHeader({ post }: { post: Post }) {
  const cover = resolveCover(post);
  const category = post.categories?.nodes?.[0];
  const author = post.author?.node;
  return (
    <header>
      {category && (
        <Link
          href={categoryUrl(category.slug)}
          className="text-xs font-medium uppercase tracking-wide text-blue-600 transition-colors hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
        >
          {category.name}
        </Link>
      )}
      <h1
        className="mt-3 text-3xl font-bold tracking-tight text-gray-900 md:text-4xl dark:text-gray-100"
        dangerouslySetInnerHTML={{ __html: post.title }}
      />
      <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-gray-500 dark:text-gray-400">
        {author && (
          <>
            <Link href={authorUrl(author.slug)} className="text-gray-700 transition-colors hover:text-gray-900 dark:text-gray-300 dark:hover:text-gray-100">
              {author.name}
            </Link>
            <span className="text-gray-300 dark:text-gray-600">·</span>
          </>
        )}
        <time dateTime={post.date}>{formatDate(post.date)}</time>
        <span className="text-gray-300 dark:text-gray-600">·</span>
        <span>{readingTime(post.content)}</span>
      </div>

      <div className="relative mt-8 aspect-[16/9] overflow-hidden rounded-xl bg-gray-100 dark:bg-gray-800">
        <Cover cover={cover} sizes="(max-width: 768px) 100vw, 768px" priority />
      </div>
    </header>
  );
}
