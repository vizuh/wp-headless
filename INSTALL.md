# Install

Copy-paste checklist for a new Next.js project that reads from a WordPress CMS.
Paths are relative to the root of this repository. Replace `<project>` with the path of your Next.js project.

Examples use the fictional client "Acme Tours" (prefix `acme`).

## 1. Install dependencies

```bash
npm install graphql-request zod
```

`graphql-request` is the GraphQL client. `zod` validates the environment.

**Do not install `isomorphic-dompurify`, `jsdom`, `happy-dom`, or any other JSDOM-based library.** They start a DOM at import time and fail in Next.js 15 App Router Server Components with `ERR_REQUIRE_ESM`. See [README: WPGraphQL gotchas](./README.md#do-not-use-isomorphic-dompurify-or-any-jsdom-library-in-a-server-component).

## 2. Copy files into the project

| Source | Destination |
|---|---|
| `.env.local.example` | `<project>/.env.local.example` |
| `src/lib/env.ts` | `<project>/src/lib/env.ts` |
| `src/lib/site-url.ts` | `<project>/src/lib/site-url.ts` |
| `src/lib/wp.ts` | `<project>/src/lib/wp.ts` |
| `src/app/api/revalidate/route.ts` | `<project>/src/app/api/revalidate/route.ts` |
| `next.config.partial.mjs` | merge into `<project>/next.config.mjs` (see step 4) |

If the project does not use a `src/` folder, drop the `src/` prefix in the destinations.

The revalidate route calls `revalidateTag(WP_CONTENT_TAG, 'max')`, which is the Next 16 form. On Next 15, change the call to `revalidateTag(WP_CONTENT_TAG)`.

## 3. Create `.env.local`

```bash
cp .env.local.example .env.local
```

Fill in the values for your environment. The required ones are:

- `NEXT_PUBLIC_CANONICAL_SITE_URL`: the production URL of the site, for example `https://acmetours.com`
- `HEADLESS_WP_URL`: the GraphQL endpoint of the CMS, for example `https://cms.acmetours.com/graphql`
- `REVALIDATE_SECRET`: at least 16 characters. Use a random value.

Generate a random secret:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

The 64-character output is longer than the 16-character minimum. Keep the longer value.

## 4. Wire up `next.config.mjs`

```js
import { resolveImageHosts } from './next.config.partial.mjs';

/** @type {import('next').NextConfig} */
const config = {
  images: {
    remotePatterns: resolveImageHosts(),
  },
  // ...rest of your config
};

export default config;
```

If the project has no `next.config.mjs`, rename `next.config.partial.mjs` to `next.config.mjs` and add your project config around it.

## 5. Set env vars on the host

Set the same values in the Production and Preview environments:

- `NEXT_PUBLIC_CANONICAL_SITE_URL`
- `HEADLESS_WP_URL`
- `REVALIDATE_SECRET`
- Any project-specific variables you added to the schema

After you change env vars, trigger a new deployment. Most hosts do not apply env changes to a running build.

## 6. Configure the CMS webhook

1. Install the Vizuh CMS core on the CMS. See [README: WordPress side](./README.md#wordpress-side). The core sends the webhook itself, so no webhook plugin is needed.
2. In `wp-config.php`, define the two constants with the client prefix in capitals. For the Acme Tours example:

   ```php
   define( 'ACME_REVALIDATE_URL', 'https://acmetours.com/api/revalidate' );
   define( 'ACME_REVALIDATE_SECRET', '<the same value as REVALIDATE_SECRET>' );
   ```

   The core also reads these values from the environment. See the `revalidate` module in the README.
3. Test: publish a post and check that `/blog` shows it within seconds.

## 7. Smoke test

From the project root:

```bash
npm run dev
```

Then, in a second terminal:

```bash
# Health check. Returns { "ok": true, "endpoint": "revalidate" }
curl "http://localhost:3000/api/revalidate?secret=<your-secret>"

# Trigger revalidation. Returns the revalidated tags and paths
curl -X POST "http://localhost:3000/api/revalidate" \
  -H "Content-Type: application/json" \
  -H "x-revalidate-secret: <your-secret>" \
  -d '{}'
```

A wrong or missing secret returns 401.

## 8. Use `wp()` in your pages

```ts
import { wp } from '@/lib/wp';

const POSTS_QUERY = `
  query Posts($first: Int!) {
    posts(first: $first) {
      nodes { id title slug excerpt }
    }
  }
`;

export default async function BlogPage() {
  const data = await wp<{ posts: { nodes: Post[] } }>(POSTS_QUERY, { first: 10 });
  return <ul>{data.posts.nodes.map(p => <li key={p.id}>{p.title}</li>)}</ul>;
}
```

## 9. Use `siteUrl()` for every canonical URL

Use these helpers in every `generateMetadata`, `sitemap.ts`, `robots.ts`, JSON-LD component, and OG image:

```ts
import { SITE_URL, siteUrl, INDEXING_ALLOWED } from '@/lib/site-url';

export const metadata = {
  metadataBase: new URL(SITE_URL),
  alternates: { canonical: siteUrl('/blog') },
  robots: INDEXING_ALLOWED ? undefined : { index: false, follow: false },
};
```

## 10. Render WordPress content

WordPress sends HTML. Render it directly. The content comes from your own CMS, so it needs no sanitising step:

```tsx
// src/components/post-content.tsx
export default function PostContent({ content }: { content: string | null }) {
  if (!content?.trim()) return null;
  return (
    <div
      className="prose prose-lg max-w-none"
      dangerouslySetInnerHTML={{ __html: content }}
    />
  );
}
```

If some content may be plain text or Markdown, convert it with a pure JavaScript Markdown library. The library must not start a DOM, so it is safe in Server Components. For example, with `marked`:

```tsx
import { marked } from 'marked';

function isHtml(s: string) { return s.includes('<') && s.includes('>'); }

const html = isHtml(content) ? content : (marked.parse(content, { async: false }) as string);
```

## 11. WPGraphQL type rules for authors

Two rules cause build errors:

**`user(id:)` takes `ID!`, not `String!`.**

```graphql
# WRONG: GraphQL validation error at build time
query AuthorBySlug($slug: String!) {
  user(id: $slug, idType: SLUG) { name }
}

# CORRECT
query AuthorBySlug($slug: ID!) {
  user(id: $slug, idType: SLUG) { name }
}
```

**`UserToPostConnectionPageInfo` has no `total` field.** Count the nodes instead.

```graphql
# WRONG: "Cannot query field total on type UserToPostConnectionPageInfo"
posts(first: 1) { pageInfo { total } }

# CORRECT
posts(first: 100, where: { status: PUBLISH }) { nodes { id } }
```

Author listing:

```graphql
query Authors {
  users(first: 50, where: { hasPublishedPosts: POST }) {
    nodes {
      name slug description url
      avatar { url }
      posts(first: 100, where: { status: PUBLISH }) {
        nodes { id }
      }
    }
  }
}
```

Author detail:

```graphql
query AuthorBySlug($slug: ID!) {
  user(id: $slug, idType: SLUG) {
    name slug description url
    avatar { url }
    posts(first: 50, where: { status: PUBLISH, orderby: { field: DATE, order: DESC } }) {
      nodes {
        id slug title date excerpt
        featuredImage { node { sourceUrl altText } }
        categories { nodes { id name slug } }
      }
    }
  }
}
```

## 12. Wrap `wp()` in try and catch on every page

`wp()` throws on errors. An uncaught throw in an async Server Component returns a 500 with no fallback. Wrap every page-level `wp()` call.

```tsx
// src/app/blog/[slug]/page.tsx

// Critical fetch: 404 on error
let post: WpPost | null = null;
try {
  const data = await wp<{ post: WpPost | null }>(POST_BY_SLUG_QUERY, { slug });
  post = data.post;
} catch {
  notFound();
}
if (!post) notFound();

// Non-critical fetch: render without it
let related: WpPost[] = [];
try {
  const data = await wp<{ posts: PostsConnection }>(POSTS_QUERY, { first: 6, after: null });
  related = data.posts?.nodes ?? [];
} catch {
  // The page renders without related posts
}
```

## 13. `generateStaticParams`: paginate

A single `first: 100` call leaves every post after the hundredth without a static path. Paginate with the cursor:

```ts
type SlugPage = {
  posts: {
    nodes: { slug: string }[];
    pageInfo: { hasNextPage: boolean; endCursor: string | null };
  };
};

// Declare the type outside the function. An inline generic inside the loop makes TypeScript infer `any`.
export async function generateStaticParams() {
  const slugs: { slug: string }[] = [];
  let after: string | null = null;
  try {
    while (true) {
      const data: SlugPage = await wp<SlugPage>(ALL_POST_SLUGS_QUERY, { first: 100, after });
      slugs.push(...data.posts.nodes.map((p) => ({ slug: p.slug })));
      if (!data.posts.pageInfo.hasNextPage) break;
      after = data.posts.pageInfo.endCursor ?? null;
      if (!after) break;
    }
  } catch {
    // Return the slugs collected so far. Missing slugs fall back to dynamic rendering
  }
  return slugs;
}
```

The query must select `pageInfo { hasNextPage endCursor }`:

```graphql
query AllPostSlugs($first: Int!, $after: String) {
  posts(first: $first, after: $after, where: { status: PUBLISH }) {
    nodes { slug }
    pageInfo { hasNextPage endCursor }
  }
}
```

## Troubleshooting

**`Invalid environment variables` at startup.** The schema found a missing or malformed variable. The error names the variable and the problem.

**`/api/revalidate` returns 401.** The secret does not match. Check all three places it can be sent: the query string, the header, and the JSON body.

**The blog is empty but there are no errors.** Read the `npm run dev` output. `wp.ts` logs the failed query and the endpoint. Open `HEADLESS_WP_URL` in a browser and check that GraphiQL loads.

**Images return 404 from the CMS host.** Check that `next.config.mjs` calls `resolveImageHosts()`, and that the CMS host appears in the built `remotePatterns`.

**Tag revalidation does nothing.** Every fetch must use the tag that the webhook invalidates. The default is `WP_CONTENT_TAG`. If you add custom tags, update both the fetch and `route.ts`.

**Blog posts return 500 at runtime with `ERR_REQUIRE_ESM` or `@csstools/css-calc`.** A JSDOM-based package is in the bundle. Both steps are needed:

1. Remove the package from `package.json`.
2. Run `npm install` locally to regenerate `package-lock.json`, then commit the lockfile.

Editing `package.json` alone is not enough. If the lockfile still pins the package, the host's install step installs it, and the bundle includes it.

**`Cannot query field "total" on type "…PageInfo"`.** WPGraphQL connection `pageInfo` types have no `total` field. Count the nodes with `nodes { id }`. See [README: WPGraphQL gotchas](./README.md#wpgraphql-gotchas).

**`Variable "$slug" of type "String!" used in position expecting type "ID!"`.** The `id` argument of `user(id:, idType: SLUG)` is `ID!`. Change the variable type.

**`generateStaticParams` returns only 100 slugs.** Add cursor pagination. See step 13.
