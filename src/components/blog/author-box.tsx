import Image from 'next/image';
import Link from 'next/link';
import { authorUrl, cleanExcerpt } from '@/lib/blog-utils';
import type { Author } from '@/types/wp';

/** Author bio card shown at the foot of a post. */
export function AuthorBox({ author }: { author: Author }) {
  return (
    <aside className="flex items-start gap-4 rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900">
      {author.avatar?.url && (
        <Image
          src={author.avatar.url}
          alt={author.name}
          width={56}
          height={56}
          className="h-14 w-14 shrink-0 rounded-full object-cover"
        />
      )}
      <div>
        <Link
          href={authorUrl(author.slug)}
          className="text-lg font-semibold text-gray-900 transition-colors hover:text-blue-600 dark:text-gray-100 dark:hover:text-blue-400"
        >
          {author.name}
        </Link>
        {author.description && (
          <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">{cleanExcerpt(author.description, 240)}</p>
        )}
      </div>
    </aside>
  );
}
