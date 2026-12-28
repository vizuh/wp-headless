/**
 * examples/app-blog/blog/[slug]/page.tsx → src/app/blog/[slug]/page.tsx
 *
 * Single post page: generateStaticParams, generateMetadata (Yoast fallback →
 * core fields), Article + BreadcrumbList JSON-LD, header, TOC, content, author
 * box, related posts.
 *
 * NOTE on breadcrumbs: the visual <Breadcrumbs> takes internal paths (next/link
 * hrefs); breadcrumbJsonLd() needs ABSOLUTE urls (siteUrl(...)). We build both.
 */
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getPostBySlug, getPostSlugs, getRelatedPosts } from '@/lib/queries';
import { buildArticleContent, categoryUrl } from '@/lib/blog-utils';
import { generatePostMetadata } from '@/lib/metadata';
import { articleJsonLd, breadcrumbJsonLd, type Crumb } from '@/lib/seo';
import { SITE_URL, siteUrl } from '@/lib/site-url';
import { SchemaScript } from '@/components/blog/schema-script';
import { Breadcrumbs } from '@/components/blog/breadcrumbs';
import { PostHeader } from '@/components/blog/post-header';
import { PostContent } from '@/components/blog/post-content';
import { TableOfContents } from '@/components/blog/table-of-contents';
import { AuthorBox } from '@/components/blog/author-box';
import { RelatedPosts } from '@/components/blog/related-posts';

export const revalidate = 1800;

type Params = { params: Promise<{ slug: string }> };

export async function generateStaticParams() {
  const slugs = await getPostSlugs();
  return slugs.map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const post = await getPostBySlug(slug);
  if (!post) return { title: 'Post not found' };
  return generatePostMetadata(post);
}

export default async function BlogPostPage({ params }: Params) {
  const { slug } = await params;
  const post = await getPostBySlug(slug);
  if (!post) notFound();

  const category = post.categories?.nodes?.[0];
  const related = category ? await getRelatedPosts(category.databaseId, post.databaseId, 3) : [];

  const { contentWithAnchors, headings } = buildArticleContent(post.content);

  const plainTitle = post.title.replace(/<[^>]*>/g, '');

  // Visual trail — internal hrefs.
  const visualCrumbs: Crumb[] = [
    { name: 'Home', url: '/' },
    { name: 'Blog', url: '/blog' },
    ...(category ? [{ name: category.name, url: categoryUrl(category.slug) }] : []),
    { name: plainTitle },
  ];

  // JSON-LD trail — absolute urls.
  const ldCrumbs: Crumb[] = [
    { name: 'Home', url: siteUrl('/') },
    { name: 'Blog', url: siteUrl('/blog') },
    ...(category ? [{ name: category.name, url: siteUrl(categoryUrl(category.slug)) }] : []),
    { name: plainTitle },
  ];

  return (
    <>
      <SchemaScript
        schema={[
          articleJsonLd(post, { siteUrl: SITE_URL }),
          breadcrumbJsonLd(ldCrumbs),
        ]}
      />

      <article className="mx-auto max-w-3xl px-6 py-24">
        <Breadcrumbs items={visualCrumbs} />
        <PostHeader post={post} />

        {headings.length >= 3 && (
          <div className="mt-10">
            <TableOfContents headings={headings} />
          </div>
        )}

        <div className="mt-10">
          <PostContent html={contentWithAnchors} />
        </div>

        {post.author?.node && (
          <div className="mt-12">
            <AuthorBox author={post.author.node} />
          </div>
        )}

        <RelatedPosts posts={related} />
      </article>
    </>
  );
}
