/**
 * examples/post-page.tsx
 *
 * Reference implementation: single blog post page.
 * Path: src/app/blog/[slug]/page.tsx
 *
 * Covers:
 *   - generateStaticParams (build-time slug list)
 *   - generateMetadata (Yoast SEO fallback → post title/excerpt)
 *   - articleJsonLd + breadcrumbJsonLd injection
 *   - WP HTML content rendering (no JSDOM)
 *   - notFound() on missing slug
 *
 * Adapt:
 *   - Replace '/blog' and '/autores' with your actual route segments
 *   - Replace 'My Site' and publisher config with real values
 *   - Add your own PostContent component (see INSTALL.md step 10)
 */

import { notFound } from 'next/navigation';
import type { Metadata } from 'next';

import { getPostBySlug, getPostSlugs } from '@/lib/queries';
import { generatePostMetadata } from '@/lib/metadata';
import { articleJsonLd, breadcrumbJsonLd } from '@/lib/seo';
import { SITE_URL, siteUrl } from '@/lib/site-url';

// ─── Static params ─────────────────────────────────────────────────────────────

export async function generateStaticParams() {
  const slugs = await getPostSlugs(1000);
  return slugs.map((slug) => ({ slug }));
}

// ─── Metadata ──────────────────────────────────────────────────────────────────

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const post = await getPostBySlug(slug);
  if (!post) return {};
  return generatePostMetadata(post, {
    blogPath: '/blog',
    authorsPath: '/autores',
    siteName: 'My Site',
  });
}

// ─── Page ──────────────────────────────────────────────────────────────────────

export default async function PostPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const post = await getPostBySlug(slug);

  if (!post) notFound();

  // JSON-LD — Article + BreadcrumbList
  const articleLd = articleJsonLd(post, {
    siteUrl: SITE_URL,
    blogPath: '/blog',
    authorsPath: '/autores',
    publisher: {
      name: 'My Company',
      url: SITE_URL,
      // logoUrl: `${SITE_URL}/logo.png`,
      // logoWidth: 200,
      // logoHeight: 60,
    },
  });

  const breadcrumbLd = breadcrumbJsonLd([
    { name: 'Início', url: SITE_URL },
    { name: 'Blog', url: siteUrl('/blog') },
    { name: post.title }, // current page — no url
  ]);

  const author = post.author?.node;
  const postDate = new Date(post.date).toLocaleDateString('pt-BR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  return (
    <>
      {/* JSON-LD */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(articleLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbLd) }}
      />

      <article>
        {/* Header */}
        <header>
          <h1>{post.title}</h1>

          <div>
            {author && (
              <a href={siteUrl(`/autores/${author.slug}`)}>
                {author.avatar?.url && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={author.avatar.url}
                    alt={author.name}
                    width={40}
                    height={40}
                  />
                )}
                <span>{author.name}</span>
              </a>
            )}
            <time dateTime={post.date}>{postDate}</time>
          </div>

          {/* Featured image */}
          {post.featuredImage?.node && (
            // Use next/image in production — keeping plain img here to avoid
            // next/image import in a template file without next config context.
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={post.featuredImage.node.sourceUrl}
              alt={post.featuredImage.node.altText || post.title}
              width={post.featuredImage.node.mediaDetails?.width ?? undefined}
              height={post.featuredImage.node.mediaDetails?.height ?? undefined}
            />
          )}
        </header>

        {/* WordPress HTML content — trusted CMS source, no sanitisation needed */}
        {post.content && (
          <div
            className="prose prose-lg max-w-none"
            dangerouslySetInnerHTML={{ __html: post.content }}
          />
        )}

        {/* Categories */}
        {post.categories.nodes.length > 0 && (
          <footer>
            <ul aria-label="Categorias">
              {post.categories.nodes.map((cat) => (
                <li key={cat.slug}>
                  <a href={siteUrl(`/categoria/${cat.slug}`)}>{cat.name}</a>
                </li>
              ))}
            </ul>
          </footer>
        )}
      </article>
    </>
  );
}
