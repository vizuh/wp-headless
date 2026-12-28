/**
 * examples/app-blog/blog/categoria/[slug]/pagina/[page]/page.tsx
 *   → src/app/blog/categoria/[slug]/pagina/[page]/page.tsx
 *
 * Paginated category archive (page 2…N). Page 1 redirects to the base category.
 */
import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import { getCategoryBySlug } from '@/lib/queries';
import { FETCH_CAP, paginate, parsePageParam, categoryPageUrl, categoryUrl, cleanExcerpt } from '@/lib/blog-utils';
import { generatePageMetadata } from '@/lib/metadata';
import { ArchiveLayout } from '@/components/blog/archive-layout';

export const revalidate = 1800;

type Params = { params: Promise<{ slug: string; page: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug, page } = await params;
  const pageNumber = parsePageParam(page) ?? 1;
  const category = await getCategoryBySlug(slug, { first: 1 });
  if (!category) return { title: 'Category not found' };
  return generatePageMetadata({
    title: pageNumber > 1 ? `${category.name} — Page ${pageNumber}` : category.name,
    description: cleanExcerpt(category.description, 160) || undefined,
    path: categoryPageUrl(slug, pageNumber),
  });
}

export default async function CategoryPaginatedPage({ params }: Params) {
  const { slug, page } = await params;
  const pageNumber = parsePageParam(page);
  if (!pageNumber) notFound();
  if (pageNumber === 1) permanentRedirect(categoryUrl(slug));

  const category = await getCategoryBySlug(slug, { first: FETCH_CAP });
  if (!category) notFound();

  const { items, totalPages, currentPage } = paginate(category.posts.nodes, pageNumber);
  if (!items.length || pageNumber > totalPages) notFound();

  return (
    <ArchiveLayout
      eyebrow="Category"
      title={category.name}
      description={cleanExcerpt(category.description, 200) || undefined}
      breadcrumbs={[
        { name: 'Blog', url: '/blog' },
        { name: category.name, url: categoryUrl(slug) },
        { name: `Page ${currentPage}` },
      ]}
      posts={items}
      currentPage={currentPage}
      totalPages={totalPages}
      hrefForPage={(p) => categoryPageUrl(slug, p)}
    />
  );
}
