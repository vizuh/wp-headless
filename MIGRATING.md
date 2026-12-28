# Migration guide

How to apply repository updates to existing projects.
Apply the sections in order. Each one is independent and safe to ship on its own.

Updates from v1.0.0 to v1.3.1 were additive, with one exception: v1.3.1 changed how callers read `width` and `height` on a featured image. See that section.

---

## v1.0.0 → v1.1.0 (Content types layer)

**What changed:** New `src/types/wp.ts` and `src/lib/queries/`: typed query functions in place of raw GraphQL strings. Nothing in v1.0.0 changed.

### Per-project checklist

```
□ Copy src/types/wp.ts into the project
□ Copy src/lib/queries/ (posts.ts, authors.ts, categories.ts, index.ts) into the project
□ Replace custom Post, Author, and Category types with imports from @/types/wp
□ Replace raw POSTS_QUERY and fetch calls with getPosts() and getPostBySlug()
□ Replace custom author queries with getAuthorBySlug() and getAuthors()
□ Replace custom category queries with getCategoryBySlug() and getCategories()
□ Replace generateStaticParams slug queries with getPostSlugs(), getAuthorSlugs(), and getCategorySlugs()
□ Check that TypeScript passes. The types are stricter than before
□ Smoke test: the blog archive loads, a single post loads, no TypeScript errors
```

### Projects that do not use TypeScript

Copy only the query strings from `src/lib/queries/` as reference and adapt them. The typed layer needs TypeScript. Moving to TypeScript is a separate decision.

### Existing revalidation routes

The revalidation route in this repository is a reference. If a project has its own route that works, keep it. The queries layer does not depend on the revalidation route.

---

## v1.1.0 → v1.2.0 (Codegen)

**What changed:** `codegen.ts` at the repository root and the `CODEGEN.md` guide. Nothing in the existing `src/` changes. The generated output goes to `src/__generated__/`.

### Per-project checklist

```
□ Copy codegen.ts to the project root
□ npm install -D @graphql-codegen/cli @graphql-codegen/typescript \
               @graphql-codegen/typescript-operations dotenv-cli
□ Add to package.json scripts:
    "codegen":       "dotenv -e .env.local -- graphql-codegen",
    "codegen:watch": "dotenv -e .env.local -- graphql-codegen --watch"
□ Add src/__generated__/ to .gitignore
□ Check that HEADLESS_WP_URL is in .env.local
□ Run: npm run codegen
□ Check that src/__generated__/graphql.ts was created with no errors
□ Optional: run npm run codegen in CI before next build
```

Codegen needs TypeScript. Projects without it gain little from it.

### Generated types and manual types

The generated types in `src/__generated__/graphql.ts` sit next to `src/types/wp.ts`. There is no need to switch at once. See [CODEGEN.md](./CODEGEN.md#option-b-keep-wpts-as-the-component-contract) for the gradual path.

---

## v1.2.0 → v1.3.0 (SEO layer)

**What changed:** `src/lib/seo.ts` (JSON-LD helpers) and `src/lib/metadata.ts` (`generateMetadata` helpers). Nothing existing changes.

### Per-project checklist

```
□ Copy src/lib/seo.ts into the project
□ Copy src/lib/metadata.ts into the project
□ In each blog post page (app/blog/[slug]/page.tsx):
    - Replace the custom generateMetadata with generatePostMetadata(post)
    - Add an articleJsonLd(post, { siteUrl: SITE_URL }) script tag
    - Add a breadcrumbJsonLd([...crumbs]) script tag
□ In each author page:
    - Replace the custom generateMetadata with generateAuthorMetadata(author.node)
    - Add a personJsonLd(author.node, { siteUrl: SITE_URL }) script tag
□ In each category page:
    - Replace the custom generateMetadata with generateCategoryMetadata(category)
□ In the root layout.tsx:
    - Add metadataBase: metadataBase()
    - Add an organizationJsonLd({ name, url, logoUrl, sameAs }) script tag
    - Add a websiteJsonLd({ name, url }) script tag
□ Remove hard-coded JSON-LD strings and custom metadata functions that the helpers now cover
□ Check at least one post URL with the Google Rich Results Test
□ After deploy, check the URL in Google Search Console (URL Inspection)
```

### Public host in several files

If the public host appears in `layout.tsx`, `robots.ts`, and `sitemap.ts` as separate strings, import it from `site-url.ts` in all three. `metadata.ts` always uses `SITE_URL`, so once the old custom functions are gone, the canonical URLs follow one value.

### HTML stripping

`seo.ts` and `metadata.ts` strip HTML with regular expressions. They do not need a DOM library. If the project still imports `isomorphic-dompurify` in a Server Component, remove it. See the WPGraphQL gotchas in [README.md](./README.md#wpgraphql-gotchas).

---

## v1.3.1 (bug fix: featured image dimensions)

**What changed:** `FEATURED_IMAGE_FRAGMENT` in `src/lib/queries/posts.ts` reads `mediaDetails { width height }`. Direct `width` and `height` fields on `MediaItem` are missing in some WPGraphQL versions, and the query then fails.

### Per-project checklist

```
□ Search for "width" and "height" in components that read featured images
□ Replace node.width with node.mediaDetails?.width ?? undefined
□ Replace node.height with node.mediaDetails?.height ?? undefined
□ Replace any copied query that selects width or height on MediaItem with mediaDetails { width height }
```

Callers that read `width` and `height` from the node need this change. The fragment itself changes no types.

---

## v1.3.x → v2.0.0 (Blog layer and Yoast opt-in)

**What changed:**
- The blog archive layer: `src/lib/blog-utils.ts`, `src/lib/blog-image-fallback.ts`, `src/lib/queries/sitemap.ts`, the blog components, and the example route tree under `examples/app-blog/`.
- Blog and CollectionPage JSON-LD helpers in `src/lib/seo.ts`.
- New env vars: `NEXT_PUBLIC_WORDPRESS_URL` and `WP_HAS_YOAST_SEO`.
- **Breaking:** the Yoast `seo { ... }` fragment in `POST_BY_SLUG_QUERY` is included only when `WP_HAS_YOAST_SEO=true`.

### Per-project checklist

```
□ If the project reads post.seo, set WP_HAS_YOAST_SEO=true in .env.local
    (and install the "Add WPGraphQL SEO" addon on the CMS)
□ Otherwise, leave WP_HAS_YOAST_SEO unset or false. The fragment is then omitted
□ Add NEXT_PUBLIC_WORDPRESS_URL to .env.local if CMS links must point to the public host
□ Copy the blog files you need from the repository (blog-utils.ts, blog-image-fallback.ts,
    queries/sitemap.ts, the new seo.ts helpers, components/blog/*)
□ Adopt the routes from examples/app-blog/ into src/app/, replacing the TODO markers
□ Check that the blog archive, a post, a category page, and an author page all load
```

### Next 15 and Next 16 revalidation

The revalidation route in this repository calls `revalidateTag(WP_CONTENT_TAG, 'max')`. The second argument is the cache-life profile required by Next 16.
On Next 15, change that call to `revalidateTag(WP_CONTENT_TAG)` with one argument.

---

## v2.0.x → v2.1.0 (WordPress side and tag fix)

**What changed:**
- The `wordpress/` folder: the Vizuh CMS core and the build and test scripts. It is optional for the Next.js site.
- `docs/standard.md`.
- Fix: `src/lib/wp.ts` now caches results with their tags. Earlier copies did not refresh pages outside the default paths when the webhook fired.
- Fix: `src/lib/metadata.ts` and `src/lib/seo.ts` import types from the correct path.

### Next.js side checklist

```
□ Copy src/lib/wp.ts from the repository. Earlier copies have the tag bug
□ Copy src/app/api/revalidate/route.ts
□ Next 15 only: change revalidateTag(tag, 'max') to revalidateTag(tag)
□ Fix any import of metadata.ts or seo.ts that points to a missing path
□ Add WP_HAS_VIZUH_CMS=true to .env.local only after the CMS runs the core (see below)
```

### CMS side checklist

Do this only if the project should use the Vizuh CMS core.

```
□ Create a client folder: config.php, colors.css, and extras/ if needed.
    See the "Client folder" section of README.md
□ Build the plugin folder:
    wordpress/bin/build.sh <client-site-folder> <empty-output-folder>
□ Optional: compare the build with the previous one, using wordpress/tests/run.sh
□ Install the built folder on the CMS, replacing the old copies of the core
□ Check the login page and /wp-json/wp/v2/users (a 404 when signed out)
□ Set WP_HAS_VIZUH_CMS=true on the site, if the editorial fields are needed
```

The core refuses to load when its config is wrong or when old copies of its modules remain in `mu-plugins/`. Remove the old copies before you expect the new core to run.

---

## Adding a new project

No migration needed. Follow [INSTALL.md](./INSTALL.md). The full repository is available from the start.

```
□ Run the INSTALL.md steps
□ Copy src/types/wp.ts and src/lib/queries/ (v1.1.0)
□ Copy codegen.ts and install the codegen dependencies (v1.2.0)
□ Copy src/lib/seo.ts and src/lib/metadata.ts (v1.3.0)
□ Copy the blog layer if the site has posts and archives (v2.0.0)
□ See examples/ for reference pages
```
