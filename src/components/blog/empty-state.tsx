import Link from 'next/link';

/**
 * Shown on /blog when there are no posts. Distinguishes "CMS not wired yet"
 * (HEADLESS_WP_URL unset) from "wired but nothing published".
 *
 * Copy + links are generic placeholders — localize and point them at real
 * pages for your project. // TODO: project-specific
 */
export function BlogEmptyState({ wpConfigured }: { wpConfigured: boolean }) {
  return (
    <div className="mt-16 rounded-xl border border-gray-200 bg-white px-8 py-14 text-center dark:border-gray-800 dark:bg-gray-900">
      <h2 className="text-2xl font-bold text-gray-900 dark:text-gray-100">Coming soon</h2>
      <p className="mx-auto mt-3 max-w-md text-gray-600 dark:text-gray-400">
        {wpConfigured
          ? 'No articles published yet. Check back soon.'
          : 'The blog is not connected to the CMS yet. Set HEADLESS_WP_URL to start publishing.'}
      </p>
      {!wpConfigured && (
        <div className="mt-6 flex flex-wrap justify-center gap-x-6 gap-y-2 text-sm">
          {/* TODO: project-specific — point these at real pages */}
          <Link href="/" className="text-blue-600 transition-colors hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300">
            Home
          </Link>
        </div>
      )}
    </div>
  );
}
