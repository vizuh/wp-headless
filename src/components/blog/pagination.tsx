import Link from 'next/link';

/** Build a compact page list: 1 … (c-1) c (c+1) … last. */
function pageWindow(current: number, total: number): (number | '…')[] {
  const pages = new Set<number>([1, total, current, current - 1, current + 1]);
  const sorted = [...pages].filter((p) => p >= 1 && p <= total).sort((a, b) => a - b);
  const out: (number | '…')[] = [];
  let prev = 0;
  for (const p of sorted) {
    if (prev && p - prev > 1) out.push('…');
    out.push(p);
    prev = p;
  }
  return out;
}

/**
 * Numbered pagination. `hrefForPage` maps a page number to its URL — pass a
 * builder from the page (server → server, no client boundary).
 */
export function Pagination({
  currentPage,
  totalPages,
  hrefForPage,
}: {
  currentPage: number;
  totalPages: number;
  hrefForPage: (page: number) => string;
}) {
  if (totalPages <= 1) return null;
  const items = pageWindow(currentPage, totalPages);
  const base =
    'inline-flex h-9 min-w-9 items-center justify-center rounded-md px-2 text-sm transition-colors';

  return (
    <nav aria-label="Pagination" className="mt-12 flex items-center justify-center gap-1.5">
      {currentPage > 1 && (
        <Link href={hrefForPage(currentPage - 1)} rel="prev" className={`${base} border border-gray-200 text-gray-600 hover:border-gray-300 hover:text-gray-900 dark:border-gray-700 dark:text-gray-400 dark:hover:text-gray-100`}>
          ← Previous
        </Link>
      )}
      {items.map((item, i) =>
        item === '…' ? (
          <span key={`gap-${i}`} className="px-1 text-gray-400 dark:text-gray-600">
            …
          </span>
        ) : item === currentPage ? (
          <span key={item} aria-current="page" className={`${base} bg-blue-600 text-white`}>
            {item}
          </span>
        ) : (
          <Link key={item} href={hrefForPage(item)} className={`${base} text-gray-600 hover:bg-gray-100 hover:text-gray-900 dark:text-gray-400 dark:hover:bg-gray-800 dark:hover:text-gray-100`}>
            {item}
          </Link>
        )
      )}
      {currentPage < totalPages && (
        <Link href={hrefForPage(currentPage + 1)} rel="next" className={`${base} border border-gray-200 text-gray-600 hover:border-gray-300 hover:text-gray-900 dark:border-gray-700 dark:text-gray-400 dark:hover:text-gray-100`}>
          Next →
        </Link>
      )}
    </nav>
  );
}
