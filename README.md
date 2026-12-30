# WP Headless

[![CI](https://github.com/vizuh/wp-headless/actions/workflows/ci.yml/badge.svg)](https://github.com/vizuh/wp-headless/actions/workflows/ci.yml)

**v2.4.1** · [Changelog](./CHANGELOG.md) · [Migration guide](./MIGRATING.md) · [Install](./INSTALL.md) · [Standard](./docs/standard.md)

WP Headless is a starter for sites that use WordPress as the content editor and Next.js as the public site.
It has two parts that work together:

- `src/` and `examples/`: the Next.js site. It fetches content from WordPress with WPGraphQL.
- `wordpress/`: the Vizuh CMS core, one must-use plugin for every client, plus one folder per client for its settings.

The Next.js side covers the environment contract, the GraphQL client, cache tags, the revalidation webhook, typed queries, SEO helpers, and reference pages.
The WordPress side covers the locked-down CMS settings that a headless site needs.

Every example in this repository uses the fictional client "Acme Tours" (prefix `acme`).

---

## Who it is for

Teams that build a Next.js site on top of a WordPress install, where WordPress only stores and edits content.
Typical content: blog posts, case studies, team pages, and other content that editors write in WordPress.

## When not to use it

- WordPress sites with a PHP front end. Use a normal theme instead.
- Sites that use another CMS, such as Contentful, Sanity, or Payload.
- Static MDX-only sites with no CMS.

---

## Repository layout

```
.
├── src/                    Next.js site: env, GraphQL client, queries, SEO, revalidation route
├── examples/               Reference pages and the blog route tree
├── wordpress/
│   ├── mu-plugins/         Vizuh CMS core (one plugin for every client)
│   ├── example-site/       A client folder to start from
│   ├── bin/                new-site.sh creates a client folder, build.sh builds the plugin folder
│   ├── tests/              Behaviour tests on a temporary WordPress in Podman
│   └── composer.json       Coding standards, static analysis, config tests
├── tests/next/             Webhook and cache test on a temporary Next.js app
├── docs/standard.md        What a headless CMS built with this repository must do
├── .github/workflows/      The same checks, run on every pull request
├── codegen.ts              GraphQL Codegen config (copy into a project)
├── next.config.partial.mjs Image host resolver (copy into a project)
└── .env.local.example      Environment contract
```

---

## Quick start

1. Create the client folder for the WordPress side:

   ```bash
   wordpress/bin/new-site.sh acme-site acme "Acme Tours" Acme https://cms.acmetours.com https://acmetours.com
   ```

2. Build the installable plugin folder:

   ```bash
   wordpress/bin/build.sh acme-site /tmp/acme-build
   ```

3. Install the built folder as `wp-content/mu-plugins`. On a live site, back up first and swap whole folders.

4. Copy the Next.js files into your project. See [INSTALL.md](./INSTALL.md) for the full checklist.

---

## WordPress side

`wordpress/mu-plugins/` is one plugin for every client. Client differences live in a small client folder, so no PHP is copied or renamed.

| Module | What it does |
|---|---|
| `guard` | Keeps the CMS out of search engines, blocks anonymous user and comment lists, limits application passwords to named logins, hides Pages |
| `trim` | Turns off comments and XML-RPC, hides screens a headless site does not use |
| `uncategorized` | Hides posts in chosen categories from WPGraphQL and REST |
| `autoupdate` | Installs minor and patch plugin updates automatically. Major versions stay manual |
| `notices` | Hides the PlugnRank setup notice |
| `smtp` | Sends mail through `<PREFIX>_SMTP_*` constants |
| `brand` | Client colours and logo in the admin and on the login page |
| `editorial` | "Updated by an editor" flag, sources and author details, in WPGraphQL |
| `revalidate` | Calls the Next.js `/api/revalidate` route when content changes, using `<PREFIX>_REVALIDATE_URL` and `<PREFIX>_REVALIDATE_SECRET` |
| `screens` | Optional simpler screens for editors: one dashboard box, fewer columns in the posts list, "View" links that lead to the public article, and a limit on the blocks they can add to posts. Each part is off until its setting is used |

Every module is on unless the client config lists it in `disabled_modules`.

### Client folder

| File | Needed | Content |
|---|---|---|
| `config.php` | Yes | Settings, below |
| `colors.css` | Yes | Admin colour scheme |
| `login.css`, logo | No | Login page |
| `extras/*.php` | No | Code that only this client needs |

`config.php` returns an array:

```php
return array(
	'prefix'             => 'acme',                    // Used in database keys. Never change it on a live site.
	'name'               => 'Acme Tours',
	'graphql_prefix'     => 'Acme',                    // Gives the AcmeSource type.
	'cms_url'            => 'https://cms.acmetours.com',
	'frontend_url'       => 'https://acmetours.com',
	'scheme_colors'      => array( '#142D45', '#FCC042', '#1C3F60', '#2A5A8A' ),
	// Optional, with their defaults:
	'hidden_categories'  => array( 'uncategorized' ),
	'show_pages'         => false,
	'app_password_users' => array(),                   // Logins allowed to have an application password.
	'dashboard'          => false,                     // true: one box to write, find drafts and see recent posts.
	'dashboard_help'     => array(),                   // "How to publish" steps in that box, one text per step.
	'dashboard_top_posts' => false,                    // true: articles with the most Google clicks. Needs PlugnRank.
	'hidden_post_columns' => array(),                  // Posts list columns hidden until a user picks their own.
	'public_post_url'    => '',                        // For example 'https://acmetours.com/blog/%postname%'.
	'allowed_blocks'     => array(),                   // Blocks editors can add to posts, see below. Empty: all.
	'allowed_embeds'     => array(),                   // array( 'youtube', 'vimeo' ), or one of them. Empty: all.
	'disabled_modules'   => array(),
);
```

Required keys: `prefix`, `name`, `graphql_prefix`, `cms_url`, `frontend_url`, `scheme_colors`.
Unknown keys are an error.

`allowed_blocks` limits what can be added to posts, for example `array( 'core/paragraph', 'core/heading', 'core/list', 'core/list-item', 'core/image' )`. Existing posts are not changed. Before setting it, check what the public site renders and what the posts already use:

- `core/list` needs `core/list-item`.
- "Convert to blocks" on an old post does nothing when the result needs a block that is not in the list. Posts with leftover HTML need `core/html`.
- `allowed_embeds` needs `core/embed` in the list. With it, other addresses stay text when pasted, the Embed block refuses them on every editing screen, and published posts show them as links.

### When it refuses to start

The core loads nothing, writes the reason to the PHP log, and shows it to administrators when:

- the config is missing or has an error;
- WordPress is not running at `cms_url`, or `cms_url` and `frontend_url` are the same site. The core forces `noindex`, so on a public site it would remove the site from Google;
- old copies of its files are still in `mu-plugins/`.

While the core is off, its protection is off too. After installing, check the login page and `/wp-json/wp/v2/users` (404 when signed out).

### Build and test

```bash
wordpress/bin/build.sh <client-site-folder> <empty-output-folder>
wordpress/tests/run.sh /tmp/out old=<mu-plugins-folder>:acme new=<output-folder>:acme
diff -r /tmp/out/old /tmp/out/new        # shows every behaviour difference
```

`build.sh` copies `wordpress/mu-plugins/` and places the client folder under `vizuh-cms-site/`.
The output folder must be empty or absent.

`run.sh` starts a temporary WordPress in Podman. It records what the site does for each label, then compares them.
Optional environment variables: `WORDPRESS_VERSION`, `WPGRAPHQL_VERSION`, `PLUGNRANK_DIR`.

Config tests and checks, run in `wordpress/`:

```bash
composer install
composer test        # coding standards (lint), static analysis (types), config tests
```

The example site check runs in Podman, like `run.sh`:

```bash
wordpress/tests/check.sh [out-dir]
```

On a live site, swap whole folders by renaming them. Do not copy files over a running folder.

On the Next.js side, set `WP_HAS_VIZUH_CMS=true` only after the core runs on that CMS.

---

## Blog layer

The blog layer is a drop-in archive for posts, authors, and categories. Its styling is neutral. Restyle it for each project.

| File | Purpose |
|---|---|
| `src/lib/blog-utils.ts` | URL helpers, `cleanExcerpt`, `readingTime`, `paginate`, `formatDate`, `toLocaleIso`, `buildArticleContent` (table of contents and CMS URL rewrite), `FETCH_CAP`, `BLOG_PAGE_SIZE` |
| `src/lib/blog-image-fallback.ts` | `resolveCover(post)`: the featured image, or a gradient chosen by topic. Override `COVER_GRADIENTS` and `TOPIC_KEYWORDS` for your brand |
| `src/lib/queries/sitemap.ts` | `getSitemapPosts`, `getSitemapCategories`, `getSitemapAuthors`. Each returns `[]` on failure |
| `src/lib/queries/posts.ts` | Adds `getRelatedPosts(categoryId, excludeDatabaseId, first?)` |
| `src/lib/seo.ts` | Adds `blogJsonLd` and `collectionPageJsonLd` |
| `src/components/blog/*` | Archive layout, post card, post header and content, cover, breadcrumbs, table of contents, author box, related posts, pagination, empty state, schema script |
| `examples/app-blog/**` | Route tree: index, post, paginated index, category and author archives, sitemap, `feed.xml`, `robots`, revalidate. Copy into `src/app/` and replace the `// TODO: project-specific` text |

Notes:

- `post-content` uses the `prose` class. Install `@tailwindcss/typography`, or write your own `.prose` styles.
- The example revalidate route calls `revalidateTag(tag, 'max')`, the two-argument form used by Next.js 16.

### `WP_HAS_YOAST_SEO` is opt-in

The Yoast `seo { ... }` fragment in `src/lib/queries/posts.ts` is included only when `WP_HAS_YOAST_SEO=true`,
which means the "Add WPGraphQL SEO" addon is installed on the CMS.

With the default (`false`), the fragment is left out. Querying `seo` on a CMS without the addon is a hard GraphQL error that stops the fetch. It does not return null.
With it off, `metadata.ts` and `seo.ts` build metadata and JSON-LD from core fields.

If your code relied on `post.seo` always being present, set `WP_HAS_YOAST_SEO=true` after you install the addon.

---

## Design decisions

**Zod, and throw at startup.** A missing variable that returns an empty list gives a blank page with no error. Zod validation at import time makes the failure visible in the build log.

**`CANONICAL_SITE_URL` separate from `HEADLESS_WP_URL`.** The public host often appears in several files, and the values drift apart. The kit keeps one variable and one helper (`site-url.ts`). No host is hard-coded elsewhere.

**`graphql-request` over bare `fetch`.** The client is simpler and its responses are typed. Retry logic and the Next.js cache wrap it in `wp.ts`.

**Retry on 429 and 5xx.** Builds, cron jobs, and page traffic can all reach the WordPress host at once. Exponential backoff with jitter handles most of these failures.

**Tag every fetch with `WP_CONTENT_TAG`.** A webhook that revalidates a tag does nothing if the fetches never set it. The kit uses one tag name in the fetches and in the revalidate route.

**No JSDOM anywhere.** `isomorphic-dompurify` starts JSDOM when it is imported. In Next.js 15 App Router, that import fails inside Server Components. `seo.ts` and `metadata.ts` strip HTML with regular expressions instead.

---

## File reference

### `src/lib/env.ts`

A Zod schema that validates the environment.

**Required** (the app does not start without them):
- `NEXT_PUBLIC_CANONICAL_SITE_URL`: public site URL, used for sitemaps, canonical links, and schema
- `HEADLESS_WP_URL`: full GraphQL endpoint, for example `https://cms.acmetours.com/graphql`
- `REVALIDATE_SECRET`: at least 16 characters

**Optional** (with defaults):
- `REVALIDATE_SECONDS`: cache lifetime, default 300
- `NEXT_PUBLIC_FORCE_WWW`: default `false`
- `NEXT_PUBLIC_ALLOW_INDEXING`: default `false`, which keeps staging sites out of search
- `NEXT_IMAGE_REMOTE_HOSTS`: comma-separated extra image hosts
- `WP_GRAPHQL_AUTH_TOKEN`: only if WPGraphQL requires authentication
- `NEXT_PUBLIC_WORDPRESS_URL`: CMS public origin without `/graphql`. Used to rewrite `cms.*` links in post content. Defaults to the origin of `HEADLESS_WP_URL`
- `WP_HAS_YOAST_SEO`: `true` when the Yoast addon is installed. See above
- `WP_HAS_VIZUH_CMS`: `true` when the CMS runs the core in `wordpress/`. Adds the editorial fields to the single-post query

Add project-specific variables to the schema. Do not weaken the three required ones.

### `src/lib/site-url.ts`

Exports:
- `SITE_URL`: the canonical host, without a trailing slash
- `siteUrl('/path')`: joins `SITE_URL` with a path
- `INDEXING_ALLOWED`: boolean gate for robots and metadata

Every metadata, sitemap, robots, Open Graph, and JSON-LD file imports from here. Do not hard-code the public host.

### `src/lib/wp.ts`

Exports:
- `wp<T>(query, variables?, options?)`: typed GraphQL fetcher with retry
- `WP_CONTENT_TAG`: default cache tag, used by the revalidate route

Every successful result is cached for `REVALIDATE_SECONDS` under `WP_CONTENT_TAG`. Override either value with options.
Errors are never cached.

`wp()` throws on GraphQL errors and after the last retry. It does not return an empty list.

### `src/lib/queries/`

Typed query functions built on `wp<T>()`. Import them from the barrel:

```ts
import { getPosts, getPostBySlug, getAuthorBySlug, getCategories } from '@/lib/queries';
```

Every query is tagged with `/* GraphQL */`, so codegen can find it.

### `src/lib/seo.ts`

JSON-LD helpers with no external dependencies. HTML is stripped with regular expressions, so the helpers are safe in Server Components.

```ts
articleJsonLd(post, { siteUrl, blogPath, authorsPath, publisher })  // Article
breadcrumbJsonLd(crumbs)                                             // BreadcrumbList
organizationJsonLd({ name, url, logoUrl, sameAs })                  // Organization
websiteJsonLd({ name, url })                                         // WebSite
personJsonLd(author, { siteUrl, authorsPath })                       // Person (author pages)
```

Render with `<script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld) }} />`.

### `src/lib/metadata.ts`

Helpers for Next.js `generateMetadata`. They use the Yoast fields when `post.seo` is present, and fall back to the post title and excerpt.

```ts
generatePostMetadata(post, { blogPath, authorsPath, siteName })  // single post
generateAuthorMetadata(author, { authorsPath, siteName })        // author archive
generateCategoryMetadata(category, { categoriesPath, siteName }) // category archive
generatePageMetadata({ title, description, path, siteName })     // any other page
metadataBase()                                                   // for the root layout
```

Every helper respects `INDEXING_ALLOWED`. Staging environments get `noindex` automatically.

### `src/app/api/revalidate/route.ts`

- `GET`: health check. Returns 200 when the secret matches.
- `POST`: invalidates `WP_CONTENT_TAG` and the default paths `/`, `/blog`, `/sitemap.xml`.
- Accepts the secret as `?secret=`, as the `x-revalidate-secret` header, or in the JSON body as `secret`.
- Accepts a payload with `paths` and `tags` for narrower invalidation.
- Accepts the bodies the Vizuh CMS core sends: `{ "slug": "..." }`, `{ "type": "faq" }`, and `{}`.

The tag name here must match the tag in `src/lib/wp.ts`. If you add a project tag, change both files.

### `next.config.partial.mjs`

`resolveImageHosts()` builds the `remotePatterns` array for `next.config.mjs`. It covers:
- the Jetpack CDN (`i0`, `i1`, `i2.wp.com`)
- Gravatar
- the CMS host, derived from `HEADLESS_WP_URL`
- any host in `NEXT_IMAGE_REMOTE_HOSTS`

---

## WPGraphQL gotchas

These errors are silent or break the build. They recur across projects.

### Do not use `isomorphic-dompurify` or any JSDOM library in a Server Component

`isomorphic-dompurify` starts JSDOM when it is imported. In Next.js 15 App Router, the import fails during server render with `ERR_REQUIRE_ESM`. The build succeeds, and every affected page returns 500 at runtime.

WordPress content comes from your own CMS. Render it directly:

```tsx
// WRONG: fails in a Server Component on Next.js 15
import DOMPurify from 'isomorphic-dompurify';
const html = DOMPurify.sanitize(content, { ... });

// CORRECT: trusted CMS source, no sanitisation step
<div dangerouslySetInnerHTML={{ __html: content }} />
```

If user-generated content needs sanitising, use a pure-JavaScript library with no DOM dependency, or sanitise in a Client Component.

### Query `mediaDetails { width height }`, not `width` and `height` on `MediaItem`

`width` and `height` are not direct fields on `MediaItem` in every WPGraphQL version. The query fails at runtime, and the build does not report it.

The symptom is `fetchAllPostsNormalized: 0 posts returned`. The GraphQL error makes `fetchGraphQL` return `null`, the cursor loop finds no nodes, and the page is empty with no stack trace.

```graphql
# WRONG
featuredImage {
  node {
    sourceUrl
    altText
    width    # Cannot query field 'width' on type 'MediaItem'
    height
  }
}

# CORRECT
featuredImage {
  node {
    sourceUrl
    altText
    mediaDetails {
      width
      height
    }
  }
}
```

The WPGraphQL error suggests `id` as an alternative. That is misleading. Use `mediaDetails`.
`FEATURED_IMAGE_FRAGMENT` and the `FeaturedImage` type use `mediaDetails`.

Quick check: `grep -rn "width\|height" src/lib/queries` should show these fields only inside a `mediaDetails { }` block.

### `user(id:, idType: SLUG)` takes `ID!`, not `String!`

WPGraphQL types the `id` argument as `ID!`. A `String!` variable fails validation during the `generateStaticParams` prerender.

```graphql
# WRONG
query AuthorBySlug($slug: String!) {
  user(id: $slug, idType: SLUG) { ... }
}

# CORRECT
query AuthorBySlug($slug: ID!) {
  user(id: $slug, idType: SLUG) { ... }
}
```

The same applies to `post(id:, idType: SLUG)` and any other single-node query that looks up a slug.

### `UserToPostConnectionPageInfo` has no `total`

`pageInfo` on a `User` to `posts` connection has `hasNextPage`, `hasPreviousPage`, `startCursor`, and `endCursor`. It has no `total`. Count on the client instead:

```graphql
posts(first: 100, where: { status: PUBLISH }) {
  nodes { id }
}
```

The same limit applies to `CategoryToPostConnection` and other connections. Check each `pageInfo` field in GraphiQL before you query it.

### Wrap `wp()` calls in try and catch at page level

`wp()` throws after the retries run out. Without a catch, an async Server Component returns 500 with no fallback.

```tsx
let post: Post | null = null;
try {
  post = await getPostBySlug(slug);
} catch {
  notFound();
}
if (!post) notFound();
```

For non-critical data, such as related posts or a sidebar, catch the error and render a fallback instead of calling `notFound()`.

### `generateStaticParams` must paginate

WPGraphQL returns at most 100 items per request, so one `first: 1000` call silently leaves out every later post. `getPostSlugs()` pages through them:

```ts
export async function generateStaticParams() {
  return (await getPostSlugs()).map((slug) => ({ slug }));
}
```

For your own queries, select `pageInfo { hasNextPage endCursor }` and loop. See [INSTALL.md](./INSTALL.md).

---

## Examples

`examples/` has complete reference pages to adapt:

- `examples/post-page.tsx`: single post, with `generateStaticParams`, `generateMetadata`, `articleJsonLd`, `breadcrumbJsonLd`, and `notFound`
- `examples/blog-page.tsx`: blog archive, with `getPosts`, cursor pagination, and `breadcrumbJsonLd`
- `examples/author-page.tsx`: author archive, with `generateAuthorMetadata`, `personJsonLd`, a bio, and a posts list

---

## Automated checks

GitHub Actions runs all of these on every pull request, and once a week against the latest WordPress and WPGraphQL.

- WordPress side: `cd wordpress && composer install && composer test`. This runs the coding standards, the static analysis, and the config tests.
- Example site: `wordpress/tests/check.sh`. It builds `wordpress/example-site/` and checks the core on a throwaway WordPress in Podman.
- Behaviour: `wordpress/tests/run.sh` (see [Build and test](#build-and-test)).
- Next.js side: `npm run typecheck` runs `tsc -p .`. `npm test` runs `wordpress/tests/embeds-test.mjs` (the editor script that limits embeds) and `tests/next/run.sh`, which checks revalidation and caching on a temporary Next.js app. Run `npm ci` first.

---

## Licence

- The repository is licensed under the MIT licence. See [LICENSE](./LICENSE).
- `wordpress/` is GPL-2.0-or-later. It runs inside WordPress, which is GPL. See [wordpress/LICENSE](./wordpress/LICENSE).

---

## Related

- [CONTRIBUTING.md](./CONTRIBUTING.md): checks and release steps
- [INSTALL.md](./INSTALL.md): copy-paste setup checklist
- [CODEGEN.md](./CODEGEN.md): GraphQL Codegen setup
- [CHANGELOG.md](./CHANGELOG.md): version history
- [MIGRATING.md](./MIGRATING.md): upgrade checklists for existing projects
- [docs/standard.md](./docs/standard.md): what a headless CMS built with this repository must do
