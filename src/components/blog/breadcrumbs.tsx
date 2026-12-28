import Link from 'next/link';
import type { Crumb } from '@/lib/seo';

/**
 * Visual breadcrumb trail. The matching BreadcrumbList JSON-LD is emitted
 * separately by the page via breadcrumbJsonLd() + <SchemaScript>.
 *
 * Neutral styling — restyle to your brand.
 */
export function Breadcrumbs({ items }: { items: Crumb[] }) {
  if (!items.length) return null;
  return (
    <nav aria-label="Breadcrumb" className="mb-6">
      <ol className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-gray-500 dark:text-gray-400">
        {items.map((item, i) => {
          const last = i === items.length - 1;
          return (
            <li key={`${item.name}-${i}`} className="flex items-center gap-x-2">
              {item.url && !last ? (
                <Link href={item.url} className="transition-colors hover:text-gray-900 dark:hover:text-gray-100">
                  {item.name}
                </Link>
              ) : (
                <span aria-current={last ? 'page' : undefined} className={last ? 'text-gray-700 dark:text-gray-300' : undefined}>
                  {item.name}
                </span>
              )}
              {!last && <span className="text-gray-300 dark:text-gray-600">/</span>}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
