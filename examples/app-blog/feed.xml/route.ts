/**
 * examples/app-blog/feed.xml/route.ts → src/app/feed.xml/route.ts
 *
 * RSS 2.0 feed of the most recent posts. Generic channel copy — replace.
 * // TODO: project-specific (channel title/description/language)
 */
import { getPosts } from '@/lib/queries';
import { SITE_URL } from '@/lib/site-url';
import { absoluteUrl, postUrl, cleanExcerpt } from '@/lib/blog-utils';

export const revalidate = 1800;

const escapeCdata = (s: string) => s.replace(/]]>/g, ']]]]><![CDATA[>');

export async function GET() {
  const { nodes: posts } = await getPosts({ first: 50 });

  const items = posts
    .map((post) => {
      const url = absoluteUrl(postUrl(post.slug));
      const pubDate = new Date(post.date);
      const category = post.categories?.nodes?.[0];
      return `    <item>
      <title><![CDATA[${escapeCdata(post.title.replace(/<[^>]*>/g, ''))}]]></title>
      <link>${url}</link>
      <guid isPermaLink="true">${url}</guid>
      <description><![CDATA[${escapeCdata(cleanExcerpt(post.excerpt, 300))}]]></description>
      <pubDate>${Number.isNaN(pubDate.getTime()) ? '' : pubDate.toUTCString()}</pubDate>${
        post.author?.node ? `\n      <dc:creator><![CDATA[${escapeCdata(post.author.node.name)}]]></dc:creator>` : ''
      }${category ? `\n      <category><![CDATA[${escapeCdata(category.name)}]]></category>` : ''}
    </item>`;
    })
    .join('\n');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:dc="http://purl.org/dc/elements/1.1/">
  <channel>
    <title>Blog</title>
    <link>${SITE_URL}/blog</link>
    <description>Latest articles.</description>
    <language>en</language>
    <atom:link href="${SITE_URL}/feed.xml" rel="self" type="application/rss+xml" />
${items}
  </channel>
</rss>`;

  return new Response(xml, {
    headers: {
      'Content-Type': 'application/rss+xml; charset=utf-8',
      'Cache-Control': 'public, s-maxage=1800, stale-while-revalidate=600',
    },
  });
}
