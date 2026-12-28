/**
 * examples/app-blog/blog/page.tsx → src/app/blog/page.tsx
 *
 * Blog index (page 1). Uses the kit's query + metadata + seo helpers and the
 * blog components. Generic copy — replace the marketing strings.
 * // TODO: project-specific (title/description/siteName)
 */
import type { Metadata } from 'next';
import { getPosts } from '@/lib/queries';
import { FETCH_CAP, paginate, blogPageUrl } from '@/lib/blog-utils';
import { generatePageMetadata } from '@/lib/metadata';
import { blogJsonLd } from '@/lib/seo';
import { SITE_URL, siteUrl } from '@/lib/site-url';
import { ArchiveLayout } from '@/components/blog/archive-layout';
import { BlogEmptyState } from '@/components/blog/empty-state';
import { SchemaScript } from '@/components/blog/schema-script';

export const revalidate = 1800;

export const metadata: Metadata = generatePageMetadata({
  title: 'Blog',
  description: 'Articles and guides.', // TODO: project-specific
  path: '/blog',
  // siteName: 'My Site',
});

export default async function BlogIndexPage() {
  const wpConfigured = Boolean(process.env.HEADLESS_WP_URL);
  const { nodes } = await getPosts({ first: FETCH_CAP });
  const { items, totalPages, currentPage } = paginate(nodes, 1);

  if (!items.length) {
    return (
      <div className="mx-auto max-w-3xl px-6 py-24">
        <h1 className="text-3xl font-bold tracking-tight text-gray-900 md:text-4xl dark:text-gray-100">Blog</h1>
        <BlogEmptyState wpConfigured={wpConfigured} />
      </div>
    );
  }

  return (
    <>
      <SchemaScript
        schema={blogJsonLd(items, {
          siteUrl: SITE_URL,
          blogUrl: siteUrl('/blog'),
          name: 'Blog', // TODO: project-specific
        })}
      />
      <ArchiveLayout
        eyebrow="Blog"
        title="Blog" // TODO: project-specific
        description="Articles and guides." // TODO: project-specific
        posts={items}
        currentPage={currentPage}
        totalPages={totalPages}
        hrefForPage={blogPageUrl}
      />
    </>
  );
}
