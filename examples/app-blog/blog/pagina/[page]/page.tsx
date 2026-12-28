/**
 * examples/app-blog/blog/pagina/[page]/page.tsx → src/app/blog/pagina/[page]/page.tsx
 *
 * Paginated blog index (page 2…N). Page 1 redirects to /blog. Generic copy.
 * Localize the `/pagina/` segment if you change the URL scheme in blog-utils.ts.
 */
import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import { getPosts } from '@/lib/queries';
import { FETCH_CAP, paginate, parsePageParam, blogPageUrl } from '@/lib/blog-utils';
import { generatePageMetadata } from '@/lib/metadata';
import { ArchiveLayout } from '@/components/blog/archive-layout';

export const revalidate = 1800;

type Params = { params: Promise<{ page: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { page } = await params;
  const n = parsePageParam(page) ?? 1;
  return generatePageMetadata({
    title: n > 1 ? `Blog — Page ${n}` : 'Blog', // TODO: project-specific
    path: blogPageUrl(n),
  });
}

export default async function BlogPaginatedPage({ params }: Params) {
  const { page } = await params;
  const pageNumber = parsePageParam(page);
  if (!pageNumber) notFound();
  if (pageNumber === 1) permanentRedirect('/blog');

  const { nodes } = await getPosts({ first: FETCH_CAP });
  const { items, totalPages, currentPage } = paginate(nodes, pageNumber);
  if (!items.length || pageNumber > totalPages) notFound();

  return (
    <ArchiveLayout
      eyebrow="Blog"
      title="Blog" // TODO: project-specific
      breadcrumbs={[{ name: 'Blog', url: '/blog' }, { name: `Page ${currentPage}` }]}
      posts={items}
      currentPage={currentPage}
      totalPages={totalPages}
      hrefForPage={blogPageUrl}
    />
  );
}
