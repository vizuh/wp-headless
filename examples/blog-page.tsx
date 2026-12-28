/**
 * examples/blog-page.tsx
 *
 * Reference implementation: blog archive page.
 * Path: src/app/blog/page.tsx
 *
 * Covers:
 *   - Static metadata for the archive
 *   - getPosts() with cursor-based pagination (load-more pattern)
 *   - PostListItem rendering
 *
 * For a paginated archive (/blog?page=2), replace with searchParams-based
 * cursor tracking. The kit supports cursor pagination via `after` variable.
 */

import type { Metadata } from 'next';

import { getPosts } from '@/lib/queries';
import { generatePageMetadata } from '@/lib/metadata';
import { siteUrl, SITE_URL } from '@/lib/site-url';
import { breadcrumbJsonLd } from '@/lib/seo';

// ─── Metadata ──────────────────────────────────────────────────────────────────

export const metadata: Metadata = generatePageMetadata({
  title: 'Blog',
  description: 'Artigos e tutoriais.',
  path: '/blog',
  siteName: 'My Site',
});

// ─── Page ──────────────────────────────────────────────────────────────────────

export default async function BlogPage() {
  const posts = await getPosts({ first: 12 });

  const breadcrumbLd = breadcrumbJsonLd([
    { name: 'Início', url: SITE_URL },
    { name: 'Blog' }, // current page
  ]);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbLd) }}
      />

      <main>
        <h1>Blog</h1>

        {posts.nodes.length === 0 && <p>Nenhum post publicado ainda.</p>}

        <ul>
          {posts.nodes.map((post) => {
            const author = post.author?.node;
            const postDate = new Date(post.date).toLocaleDateString('pt-BR', {
              day: 'numeric',
              month: 'long',
              year: 'numeric',
            });

            return (
              <li key={post.slug}>
                <article>
                  {post.featuredImage?.node && (
                    <a href={siteUrl(`/blog/${post.slug}`)}>
                      {/* Use next/image in production */}
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={post.featuredImage.node.sourceUrl}
                        alt={post.featuredImage.node.altText || post.title}
                        width={post.featuredImage.node.mediaDetails?.width ?? undefined}
                        height={post.featuredImage.node.mediaDetails?.height ?? undefined}
                      />
                    </a>
                  )}

                  <h2>
                    <a href={siteUrl(`/blog/${post.slug}`)}>{post.title}</a>
                  </h2>

                  <div>
                    {author && (
                      <a href={siteUrl(`/autores/${author.slug}`)}>
                        {author.name}
                      </a>
                    )}
                    <time dateTime={post.date}>{postDate}</time>
                  </div>

                  {post.excerpt && (
                    // WordPress excerpt arrives as HTML — render it
                    <div
                      dangerouslySetInnerHTML={{ __html: post.excerpt }}
                    />
                  )}

                  <a href={siteUrl(`/blog/${post.slug}`)}>
                    Ler artigo
                  </a>
                </article>
              </li>
            );
          })}
        </ul>

        {/* Pagination — cursor-based */}
        {posts.pageInfo.hasNextPage && (
          <div>
            {/*
              For load-more: store posts.pageInfo.endCursor in state and call
              getPosts({ first: 12, after: cursor }) on click.

              For page-based (/blog?page=2): use searchParams to track cursor.
              Example using searchParams:

              const cursor = searchParams.after ?? null;
              const posts = await getPosts({ first: 12, after: cursor });

              Then link to `?after=${posts.pageInfo.endCursor}` for next page.
            */}
            <p>
              Mais posts disponíveis.{' '}
              {/* Implement load-more or pagination here */}
            </p>
          </div>
        )}
      </main>
    </>
  );
}
