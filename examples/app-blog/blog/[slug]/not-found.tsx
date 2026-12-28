/**
 * examples/app-blog/blog/[slug]/not-found.tsx → src/app/blog/[slug]/not-found.tsx
 * Generic copy — localize. // TODO: project-specific
 */
import Link from 'next/link';

export default function PostNotFound() {
  return (
    <div className="mx-auto max-w-3xl px-6 py-32 text-center">
      <p className="text-xs font-medium uppercase tracking-wide text-blue-600 dark:text-blue-400">404</p>
      <h1 className="mt-3 text-3xl font-bold text-gray-900 dark:text-gray-100">Post not found</h1>
      <p className="mx-auto mt-3 max-w-md text-gray-600 dark:text-gray-400">
        This article may have been moved or is not published yet.
      </p>
      <Link
        href="/blog"
        className="mt-8 inline-flex items-center gap-2 text-sm font-medium uppercase tracking-wide text-blue-600 transition-colors hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
      >
        ← Back to blog
      </Link>
    </div>
  );
}
