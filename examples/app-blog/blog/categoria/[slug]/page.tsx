/**
 * examples/app-blog/blog/categoria/[slug]/page.tsx
 *   → src/app/blog/categoria/[slug]/page.tsx
 *
 * Category archive (page 1). CollectionPage JSON-LD + ArchiveLayout.
 * The `/categoria/` segment is PT by default — localize via blog-utils.ts.
 */
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getCategoryBySlug, getCategorySlugs } from '@/lib/queries';
import { FETCH_CAP, paginate, categoryPageUrl, cleanExcerpt } from '@/lib/blog-utils';
import { generatePageMetadata } from '@/lib/metadata';
import { collectionPageJsonLd } from '@/lib/seo';
import { siteUrl } from '@/lib/site-url';
import { ArchiveLayout } from '@/components/blog/archive-layout';
import { SchemaScript } from '@/components/blog/schema-script';

export const revalidate = 1800;

type Params = { params: Promise<{ slug: string }> };

export async function generateStaticParams() {
  const slugs = await getCategorySlugs();
  return slugs.map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const category = await getCategoryBySlug(slug, { first: 1 });
  if (!category) return { title: 'Category not found' };
  return generatePageMetadata({
    title: category.name,
    description: cleanExcerpt(category.description, 160) || undefined,
    path: categoryPageUrl(slug, 1),
  });
}

export default async function CategoryPage({ params }: Params) {
  const { slug } = await params;
  const category = await getCategoryBySlug(slug, { first: FETCH_CAP });
  if (!category) notFound();

  const { items, totalPages, currentPage } = paginate(category.posts.nodes, 1);

  return (
    <>
      <SchemaScript
        schema={collectionPageJsonLd(items, {
          url: siteUrl(categoryPageUrl(slug, 1)),
          name: category.name,
          description: cleanExcerpt(category.description, 200) || undefined,
          blogUrl: siteUrl('/blog'),
        })}
      />
      <ArchiveLayout
        eyebrow="Category"
        title={category.name}
        description={cleanExcerpt(category.description, 200) || undefined}
        breadcrumbs={[{ name: 'Blog', url: '/blog' }, { name: category.name }]}
        posts={items}
        currentPage={currentPage}
        totalPages={totalPages}
        hrefForPage={(p) => categoryPageUrl(slug, p)}
      />
    </>
  );
}
