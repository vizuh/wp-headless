import type { ArticleHeading } from '@/lib/blog-utils';

/** Static table of contents from the post's h2/h3 anchors. Hidden under 3 headings. */
export function TableOfContents({ headings }: { headings: ArticleHeading[] }) {
  if (headings.length < 3) return null;
  return (
    <nav aria-label="Table of contents" className="rounded-lg border border-gray-200 bg-gray-50 p-5 dark:border-gray-800 dark:bg-gray-900">
      <p className="text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">In this article</p>
      <ul className="mt-3 space-y-2 text-sm">
        {headings.map((h) => (
          <li key={h.id} className={h.level === 3 ? 'pl-4' : undefined}>
            <a href={`#${h.id}`} className="text-gray-600 transition-colors hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-100">
              {h.text}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
