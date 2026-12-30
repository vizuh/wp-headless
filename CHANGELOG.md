# Changelog

All notable changes to this repository are documented here.
Format: [Keep a Changelog](https://keepachangelog.com/en/1.0.0/). Versioning: [semver](https://semver.org/).

**MAJOR** = breaking change to env schema, public API, or the CMS config.
**MINOR** = new file or function, fully backward compatible.
**PATCH** = docs, bug fix, no API change.

---

## [2.4.1] — 2026-12-30

### Fixed
- The drafts in the dashboard box no longer include articles that were published before and taken offline. "All drafts" still lists them.

---

## [2.4.0] — 2026-12-30

### Added
- Optional setting `dashboard_top_posts`: the five articles with the most Google clicks in the dashboard box, from the PlugnRank plugin. For people who can edit others' posts.
- Optional setting `allowed_embeds`: limits the Embed block to YouTube, Vimeo, or both.

---

## [2.3.0] — 2026-12-30

### Added
- Optional setting `allowed_blocks`: the blocks editors can add to posts. Off by default. Existing posts are not changed.

---

## [2.2.0] — 2026-12-30

### Added
- Core module `screens`, with optional settings that are off by default:
  - `dashboard` and `dashboard_help` replace the dashboard boxes with one box: write a post, drafts, recent posts and publishing steps. Site Health stays for administrators.
  - `hidden_post_columns` hides columns in the posts list until a user picks their own in Screen Options.
  - `public_post_url` sends signed-in editors who open a published post on the CMS, for example with "View", to the public article. Previews, permalinks, visitors and tools are unchanged.

---

## [2.1.0] — 2026-12-27

### Added
- **WordPress side** in `wordpress/`: the Vizuh CMS core, one must-use plugin for every headless client, with one config folder per client, a build script (`wordpress/bin/build.sh`), and behaviour tests (`wordpress/tests/`). See [README](./README.md#wordpress-side).
- `wordpress/bin/new-site.sh` creates a client folder with a starter `config.php` and `colors.css`.
- `wordpress/example-site/` is a complete client folder to copy.
- `docs/standard.md` states what a headless CMS built with this repository must do.
- GitHub Actions runs the PHP, WordPress and Next.js checks.
- `WP_HAS_VIZUH_CMS` env var (default `false`). When `true`, `getPostBySlug` also returns `editorUpdatedAt`, `editorUpdatedByName`, `editorUpdatedBySlug`, `sources`, and the author's `jobTitle`, `photoUrl`, `sameAs`, `knowsAbout`.
- `src/app/api/revalidate/route.ts` accepts `{ "slug": "..." }` and refreshes that post's page.

### Fixed
- **The revalidation webhook did not refresh pages outside the default paths.** `src/lib/wp.ts` passed `next: { revalidate, tags }` as request headers, so nothing was tagged. Results are now cached with their tags.
- A GraphQL error returned with status 200 is never cached.
- A CMS that cannot be reached is retried, as documented.
- `src/lib/metadata.ts` and `src/lib/seo.ts` imported types from a path that does not exist.
- `getPostSlugs()` returned at most 100 posts. It now pages through all of them.
- The webhook route compiles on Next 16 and answers 401 instead of 500 to a `null` body.

### Migration from v2.0.x
- Copy `src/lib/wp.ts` and `src/app/api/revalidate/route.ts`. Projects that copied an earlier `wp.ts` have the tag bug.
- Next 15 projects: call `revalidateTag(tag)` with one argument. The route in this repository uses the Next 16 form, `revalidateTag(tag, 'max')`. See [MIGRATING.md](./MIGRATING.md).

---

## [2.0.0] — 2026-05-31

Full blog archive layer and self-generated structured data.

### Added
- **Blog archive layer**: pagination, category and author archives, RSS feed, dynamic sitemap, breadcrumbs, table of contents, related posts, topic-aware image fallback, and `blog-utils` (URL helpers, excerpt and reading time, date normalisation, TOC builder).
  - `src/lib/blog-utils.ts`: `postUrl`, `blogPageUrl`, `categoryUrl`, `categoryPageUrl`, `authorUrl`, `authorPageUrl` (URL scheme is localizable), `absoluteUrl`, `rewriteCmsUrl(s)`, `toInternalHref`, `cleanExcerpt`, `readingTime`, `parsePageParam`, `paginate`, `FETCH_CAP`, `BLOG_PAGE_SIZE`, `formatDate`, `toLocaleIso(dateStr, offsetHours = -3)`, `buildArticleContent`.
  - `src/lib/blog-image-fallback.ts`: `resolveCover(post)`, a topic-scoring cover with brand-neutral gradient presets. Override `COVER_GRADIENTS` and `TOPIC_KEYWORDS`.
  - `src/lib/queries/sitemap.ts`: `getSitemapPosts`, `getSitemapCategories`, `getSitemapAuthors`. Each one catches errors and returns `[]`, so the sitemap stays up when `wp()` throws. Re-exported from `src/lib/queries/index.ts`.
  - `src/lib/queries/posts.ts`: `getRelatedPosts(categoryId, excludeDatabaseId, first?)`, re-exported from the barrel.
  - `src/components/blog/*`: `schema-script`, `breadcrumbs`, `cover`, `post-content`, `table-of-contents`, `post-card`, `post-header`, `author-box`, `related-posts`, `pagination`, `archive-layout`, `empty-state`. Neutral Tailwind utility classes. `post-content` uses `prose`, which needs `@tailwindcss/typography` or your own styles.
  - `examples/app-blog/**`: route tree reference. It covers the blog index, post, paginated index, category and author archives, `sitemap.ts`, `feed.xml/route.ts`, `robots.ts`, and `api/revalidate/route.ts`. It is generic and has `// TODO: project-specific` markers. It lives under `examples/` so the repository itself does not build those routes.
- **Self-generated Blog and CollectionPage JSON-LD** in `src/lib/seo.ts`: `blogJsonLd(posts, opts)` and `collectionPageJsonLd(posts, opts)`, using absolute URLs derived from the site URL. Existing helpers (`articleJsonLd`, `breadcrumbJsonLd`, `organizationJsonLd`, `websiteJsonLd`, `personJsonLd`) are unchanged.
- **Env vars**: `NEXT_PUBLIC_WORDPRESS_URL` (CMS public origin, used to rewrite `cms.*` URLs back to the public host) and `WP_HAS_YOAST_SEO` (Yoast opt-in gate). Both are documented in `.env.local.example`.

### Changed (BREAKING)
- **The Yoast `seo` fragment is now opt-in.** `src/lib/queries/posts.ts` adds the `seo { ... }` block to `POST_BY_SLUG_QUERY` only when `WP_HAS_YOAST_SEO === 'true'`. With the default (`'false'`), the fragment is empty and the query is valid on any CMS. Anyone who relied on `seo` always being present must set `WP_HAS_YOAST_SEO=true` and install the "Add WPGraphQL SEO" addon. Before this change, querying `seo` on a CMS without the addon was a hard GraphQL error that failed the whole fetch.

### Fixed
- **MediaItem dimensions in category and author queries.** `src/lib/queries/categories.ts` and `src/lib/queries/authors.ts` queried `width` and `height` directly on the `featuredImage` node. Many WPGraphQL installs reject that. Both files now use `mediaDetails { width height }`, as `posts.ts` and the `FeaturedImage` type do.

### Next 16 note
- The example revalidate route calls `revalidateTag(WP_CONTENT_TAG, 'max')`. Next 16 added a required cache-life profile as the second argument.

### Migration from v1.3.x
- If you query `post.seo`, set `WP_HAS_YOAST_SEO=true` in your env. Otherwise the fragment is now omitted.
- Add `NEXT_PUBLIC_WORDPRESS_URL` (optional) and `WP_HAS_YOAST_SEO` to `.env.local`.
- Copy `src/lib/blog-utils.ts`, `src/lib/blog-image-fallback.ts`, `src/lib/queries/sitemap.ts`, the new helpers in `src/lib/seo.ts`, and `src/components/blog/*` as needed.
- Adopt routes from `examples/app-blog/` into `src/app/`, replacing the `// TODO: project-specific` text.

---

## [1.3.1] — 2026-05-05

### Fixed
- `src/lib/queries/posts.ts`: `FEATURED_IMAGE_FRAGMENT` now reads `mediaDetails { width height }` instead of direct `width` and `height` fields on `MediaItem`. The direct fields are missing in some WPGraphQL versions. The query then fails validation and the page shows zero posts with no error. `mediaDetails` is supported everywhere. **No API change** for the fragment, but callers that read `node.width` or `node.height` must switch to `node.mediaDetails?.width` and `node.mediaDetails?.height`.
- `src/types/wp.ts`: `FeaturedImage.node` no longer has top-level `width` and `height`. `mediaDetails` is non-optional and nullable.
- `README.md`: added the gotcha "Query `mediaDetails { width height }`, not `width` and `height` on `MediaItem`", with a before and after query.

### Migration from v1.3.0
Change `post.featuredImage.node.width` to `post.featuredImage.node.mediaDetails?.width ?? undefined`, and the same for height.

---

## [1.3.0] — 2026-05-05

### Added
- `src/lib/seo.ts`: JSON-LD helpers `articleJsonLd`, `breadcrumbJsonLd`, `organizationJsonLd`, `websiteJsonLd`, `personJsonLd`. No external dependencies. HTML is stripped with regular expressions, not JSDOM.
- `src/lib/metadata.ts`: `generateMetadata` helpers `generatePostMetadata`, `generatePageMetadata`, `generateAuthorMetadata`, `generateCategoryMetadata`, and `metadataBase`. They use Yoast or RankMath SEO fields when present, and fall back to the post title and excerpt.
- `examples/post-page.tsx`: single post reference (`generateMetadata`, `articleJsonLd`, breadcrumbs, `generateStaticParams`).
- `examples/blog-page.tsx`: blog archive reference (pagination, metadata).
- `examples/author-page.tsx`: author archive reference (`personJsonLd`, `generateAuthorMetadata`).

### Migration from v1.2.0
All additions. No breaking changes. Copy `seo.ts` and `metadata.ts` into `src/lib/`.

---

## [1.2.0] — 2026-05-05

### Added
- `codegen.ts`: GraphQL Codegen config. It reads the schema from `HEADLESS_WP_URL` through dotenv-cli, targets the `/* GraphQL */` tagged strings in `src/lib/queries/`, and writes `src/__generated__/graphql.ts`.
- `CODEGEN.md`: setup guide covering installation, scripts, `.gitignore`, CI, the two migration paths, and troubleshooting.

### Migration from v1.1.0
Additive. No breaking changes. See [MIGRATING.md](./MIGRATING.md).

---

## [1.1.0] — 2026-05-05

### Added
- `src/types/wp.ts`: shared TypeScript types `Post`, `PostListItem`, `Author`, `AuthorWithPosts`, `Category`, `CategoryWithPosts`, `Tag`, `FeaturedImage`, `WpSeo`, `PageInfo`, `PostCollection`, `AvatarImage`. `PostListItem` is for archives. `Post` extends it with full content and SEO fields for single pages.
- `src/lib/queries/posts.ts`: `getPosts`, `getPostBySlug`, `getPostSlugs`. Cursor pagination. All queries are tagged `/* GraphQL */` for codegen.
- `src/lib/queries/authors.ts`: `getAuthors`, `getAuthorBySlug`, `getAuthorSlugs`.
- `src/lib/queries/categories.ts`: `getCategories`, `getCategoryBySlug`, `getCategorySlugs`.
- `src/lib/queries/index.ts`: barrel re-export, so `import { getPosts, getCategories } from '@/lib/queries'` works.

### Migration from v1.0.0
Additive. No breaking changes. See [MIGRATING.md](./MIGRATING.md).

---

## [1.0.0] — 2026-04-11

Initial release.

### Added
- `src/lib/env.ts`: Zod-validated environment contract. It throws at import time when a required variable is missing, so the failure shows in the build log instead of as a blank page.
- `src/lib/wp.ts`: WPGraphQL client with exponential backoff retry on 429 and 5xx, cache tags, and a typed generic `wp<T>()`.
- `src/lib/site-url.ts`: single source for the canonical public URL. Exports `SITE_URL`, `siteUrl(path)`, and `INDEXING_ALLOWED`.
- `src/app/api/revalidate/route.ts`: secret-gated GET health check and POST webhook. It accepts the secret as a query parameter, a header, or a JSON body field. It returns the revalidated tags and paths.
- `next.config.partial.mjs`: `resolveImageHosts()` for the CMS host, the Jetpack CDN, Gravatar, and extra hosts.
- `.env.local.example`: the environment contract.
- `INSTALL.md`: setup checklist.
- `README.md`: architecture rationale, design decisions, and gotchas (JSDOM imports, cache tag drift).
