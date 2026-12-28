/**
 * examples/author-page.tsx
 *
 * Reference implementation: author archive page.
 * Path: src/app/autores/[slug]/page.tsx
 *
 * Covers:
 *   - generateStaticParams for author slugs
 *   - generateAuthorMetadata
 *   - personJsonLd injection
 *   - Author bio + posts list
 */

import { notFound } from 'next/navigation';
import type { Metadata } from 'next';

import { getAuthorBySlug, getAuthorSlugs } from '@/lib/queries';
import { generateAuthorMetadata } from '@/lib/metadata';
import { personJsonLd, breadcrumbJsonLd } from '@/lib/seo';
import { SITE_URL, siteUrl } from '@/lib/site-url';

// ─── Static params ─────────────────────────────────────────────────────────────

export async function generateStaticParams() {
  const slugs = await getAuthorSlugs();
  return slugs.map((slug) => ({ slug }));
}

// ─── Metadata ──────────────────────────────────────────────────────────────────

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const author = await getAuthorBySlug(slug);
  if (!author) return {};
  return generateAuthorMetadata(author, {
    authorsPath: '/autores',
    siteName: 'My Site',
  });
}

// ─── Page ──────────────────────────────────────────────────────────────────────

export default async function AuthorPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const author = await getAuthorBySlug(slug, { first: 10 });

  if (!author) notFound();

  const personLd = personJsonLd(author, {
    siteUrl: SITE_URL,
    authorsPath: '/autores',
  });

  const breadcrumbLd = breadcrumbJsonLd([
    { name: 'Início', url: SITE_URL },
    { name: 'Blog', url: siteUrl('/blog') },
    { name: author.name }, // current page
  ]);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(personLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbLd) }}
      />

      <main>
        {/* Author bio */}
        <header>
          {author.avatar?.url && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={author.avatar.url}
              alt={author.name}
              width={80}
              height={80}
            />
          )}
          <h1>{author.name}</h1>
          {author.description && (
            <div
              dangerouslySetInnerHTML={{ __html: author.description }}
            />
          )}
        </header>

        {/* Posts by this author */}
        {author.posts.nodes.length > 0 && (
          <section aria-label={`Artigos de ${author.name}`}>
            <h2>Artigos</h2>
            <ul>
              {author.posts.nodes.map((post) => {
                const postDate = new Date(post.date).toLocaleDateString('pt-BR', {
                  day: 'numeric',
                  month: 'long',
                  year: 'numeric',
                });
                return (
                  <li key={post.slug}>
                    <article>
                      <h3>
                        <a href={siteUrl(`/blog/${post.slug}`)}>
                          {post.title}
                        </a>
                      </h3>
                      <time dateTime={post.date}>{postDate}</time>
                      {post.excerpt && (
                        <div
                          dangerouslySetInnerHTML={{ __html: post.excerpt }}
                        />
                      )}
                    </article>
                  </li>
                );
              })}
            </ul>

            {/* If the author has more posts than the first: 10 fetched above,
                add pagination here using the same cursor pattern as blog-page.tsx */}
          </section>
        )}
      </main>
    </>
  );
}
