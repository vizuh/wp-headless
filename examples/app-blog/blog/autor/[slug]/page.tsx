/**
 * examples/app-blog/blog/autor/[slug]/page.tsx
 *   → src/app/blog/autor/[slug]/page.tsx
 *
 * Author archive (page 1). Person + CollectionPage JSON-LD + ArchiveLayout.
 * The `/autor/` segment is PT by default — localize via blog-utils.ts.
 */
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getAuthorBySlug, getAuthorSlugs } from '@/lib/queries';
import { FETCH_CAP, paginate, authorPageUrl, cleanExcerpt } from '@/lib/blog-utils';
import { generateAuthorMetadata } from '@/lib/metadata';
import { collectionPageJsonLd, personJsonLd } from '@/lib/seo';
import { SITE_URL, siteUrl } from '@/lib/site-url';
import { ArchiveLayout } from '@/components/blog/archive-layout';
import { SchemaScript } from '@/components/blog/schema-script';

export const revalidate = 1800;

type Params = { params: Promise<{ slug: string }> };

export async function generateStaticParams() {
  const slugs = await getAuthorSlugs();
  return slugs.map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const author = await getAuthorBySlug(slug, { first: 1 });
  if (!author) return { title: 'Author not found' };
  // generateAuthorMetadata defaults authorsPath to '/autores'; this kit's blog
  // uses '/blog/autor'. Pass the matching path so the canonical lines up.
  return generateAuthorMetadata(author, { authorsPath: '/blog/autor' });
}

export default async function AuthorPage({ params }: Params) {
  const { slug } = await params;
  const author = await getAuthorBySlug(slug, { first: FETCH_CAP });
  if (!author) notFound();

  const { items, totalPages, currentPage } = paginate(author.posts.nodes, 1);

  return (
    <>
      <SchemaScript
        schema={[
          personJsonLd(author, { siteUrl: SITE_URL, authorsPath: '/blog/autor' }),
          collectionPageJsonLd(items, {
            url: siteUrl(authorPageUrl(slug, 1)),
            name: `Posts by ${author.name}`,
            blogUrl: siteUrl('/blog'),
          }),
        ]}
      />
      <ArchiveLayout
        eyebrow="Author"
        title={author.name}
        description={cleanExcerpt(author.description, 200) || undefined}
        breadcrumbs={[{ name: 'Blog', url: '/blog' }, { name: author.name }]}
        posts={items}
        currentPage={currentPage}
        totalPages={totalPages}
        hrefForPage={(p) => authorPageUrl(slug, p)}
      />
    </>
  );
}
