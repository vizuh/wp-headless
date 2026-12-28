/**
 * examples/app-blog/blog/autor/[slug]/pagina/[page]/page.tsx
 *   → src/app/blog/autor/[slug]/pagina/[page]/page.tsx
 *
 * Paginated author archive (page 2…N). Page 1 redirects to the base author.
 */
import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import { getAuthorBySlug } from '@/lib/queries';
import { FETCH_CAP, paginate, parsePageParam, authorPageUrl, authorUrl, cleanExcerpt } from '@/lib/blog-utils';
import { generatePageMetadata } from '@/lib/metadata';
import { ArchiveLayout } from '@/components/blog/archive-layout';

export const revalidate = 1800;

type Params = { params: Promise<{ slug: string; page: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug, page } = await params;
  const pageNumber = parsePageParam(page) ?? 1;
  const author = await getAuthorBySlug(slug, { first: 1 });
  if (!author) return { title: 'Author not found' };
  return generatePageMetadata({
    title: pageNumber > 1 ? `${author.name} — Page ${pageNumber}` : author.name,
    description: cleanExcerpt(author.description, 160) || undefined,
    path: authorPageUrl(slug, pageNumber),
    ...(author.avatar?.url ? { ogImageUrl: author.avatar.url } : {}),
  });
}

export default async function AuthorPaginatedPage({ params }: Params) {
  const { slug, page } = await params;
  const pageNumber = parsePageParam(page);
  if (!pageNumber) notFound();
  if (pageNumber === 1) permanentRedirect(authorUrl(slug));

  const author = await getAuthorBySlug(slug, { first: FETCH_CAP });
  if (!author) notFound();

  const { items, totalPages, currentPage } = paginate(author.posts.nodes, pageNumber);
  if (!items.length || pageNumber > totalPages) notFound();

  return (
    <ArchiveLayout
      eyebrow="Author"
      title={author.name}
      description={cleanExcerpt(author.description, 200) || undefined}
      breadcrumbs={[
        { name: 'Blog', url: '/blog' },
        { name: author.name, url: authorUrl(slug) },
        { name: `Page ${currentPage}` },
      ]}
      posts={items}
      currentPage={currentPage}
      totalPages={totalPages}
      hrefForPage={(p) => authorPageUrl(slug, p)}
    />
  );
}
