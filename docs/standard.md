# Headless WordPress standard

This document states what a headless WordPress site built with WP Headless must do.
It covers where code goes, the settings the CMS must have, and the checks a release must pass.
It is written for teams that run WordPress as the editor and Next.js as the public site.

The repository is a reference, not a framework. Where a rule is enforced by code, the file is named.

The last section compares it with 10up's WP Scaffold.

---

## Scope

A headless site has two deployables:

- **The CMS**: WordPress with WPGraphQL. It stores and edits content. It is not visible to the public.
- **The site**: a Next.js application. It reads content from the CMS and serves all public pages.

This standard covers both. It does not cover a classic WordPress theme, a WordPress site with a public front end, or a non-WordPress CMS.

---

## Where code goes

| Concern | Location | Rule |
|---|---|---|
| Behaviour that every client needs | `wordpress/mu-plugins/vizuh-cms/modules/` | One module per concern. Listed in `VIZUH_CMS_MODULES` |
| Settings for one client | `vizuh-cms-site/config.php` | Data only. No functions or hooks |
| Client colours and logo | `vizuh-cms-site/colors.css`, logo files | Static files, served from the plugin URL |
| Code that only one client needs | `vizuh-cms-site/extras/*.php` | Loaded after the modules. Must not duplicate a module |
| Environment values for the site | `.env.local` (from `.env.local.example`) | Validated by `src/lib/env.ts` at startup |
| Public host | `NEXT_PUBLIC_CANONICAL_SITE_URL`, read through `src/lib/site-url.ts` | No other file hard-codes the host |
| GraphQL queries | `src/lib/queries/` | Each query tagged `/* GraphQL */` so codegen finds it |
| Generated GraphQL types | `src/__generated__/` | Generated, not edited. Not committed |

Four rules follow from this table:

1. **Config over copies.** A client difference is a value in `config.php`. It is not a second copy of a module.
2. **One place for each value.** A host, a tag name, or a secret is defined once. Other files import it.
3. **The prefix never changes on a live site.** It is part of the database keys, the constants and the webhook settings.
4. **Promote on the third use.** Code starts in one client's `extras/`. It moves to the core when a third client needs it.

Third-party plugins are installed normally and never edited.

---

## What a headless CMS must do

These are the minimum settings and behaviours. Each one is enforced by the core, or by the site, as noted.

### Keep the CMS out of search

The public site is the Next.js one. An indexed CMS duplicates it.

- The core forces `blog_public` to `0` (module `guard`).
- The site sends `noindex` on staging when `NEXT_PUBLIC_ALLOW_INDEXING` is `false`.

### Keep the CMS off the public address

- `cms_url` and `frontend_url` must be different sites. The core refuses to start otherwise, because it would remove a public site from search.
- The core refuses to start when WordPress does not run at `cms_url`.

### Limit what anonymous visitors can read

- The REST user and comment routes (`/wp/v2/users`, `/wp/v2/comments`) are closed to anonymous visitors (module `guard`).
- Application passwords are limited to the logins in `app_password_users` (module `guard`).

### Turn off features the site does not use

- Comments and XML-RPC are off (module `trim`).
- Pages are hidden unless `show_pages` is `true` (module `guard`).
- Posts in `hidden_categories` are removed from WPGraphQL and REST (module `uncategorized`).

### Tell the site when content changes

- The `revalidate` module calls the site's `/api/revalidate` route when a post, FAQ, or term changes.
- The site's fetches and the route use one cache tag, `WP_CONTENT_TAG`. A webhook that uses a different tag does nothing.
- The route must answer 401 for a wrong or missing secret.
- The secret is at least 16 characters (`REVALIDATE_SECRET` in `src/lib/env.ts`).

### Keep errors visible

- The site throws at startup when a required variable is missing or invalid (`src/lib/env.ts`).
- GraphQL errors are not cached (`src/lib/wp.ts`).
- The core writes config errors to the PHP log and shows them to administrators. It loads nothing while the config has an error.

### Do not query fields that may not exist

- Optional features sit behind flags: `WP_HAS_YOAST_SEO` and `WP_HAS_VIZUH_CMS`. The site leaves those fields out of the query when the flag is `false`. Querying a missing field is a hard error, not a null.

---

## Quality gates

A release must pass each gate that applies to its change.

| Gate | Command | Covers |
|---|---|---|
| Coding standards | `cd wordpress && composer lint` | PHP style (`wordpress/phpcs.xml.dist`) |
| Static analysis | `cd wordpress && composer types` | PHPStan (`wordpress/phpstan.neon.dist`) |
| Config tests | `cd wordpress && composer test:config` | Config validation (`wordpress/tests/config-test.php`) |
| Behaviour | `wordpress/tests/run.sh <out> old=<dir>:<prefix> new=<dir>:<prefix>`, then `diff -r` | What the site does, compared with a previous build. Runs in Podman |
| Example site | `wordpress/tests/check.sh` | Builds `wordpress/example-site/` and checks the core on a throwaway WordPress. Runs in Podman |
| Types | `npm run typecheck` | TypeScript (`tsc -p .`) |
| Next.js behaviour | `npm test` | Revalidation and cache checks on a temporary Next.js app, and the editor script that limits embeds. Run `npm ci` first |
| Codegen | `npm run codegen` | GraphQL types generated from the WPGraphQL schema at `HEADLESS_WP_URL` |

`composer test` runs the first three gates together.

The behaviour gate is the one that catches regressions in the modules.
It starts a temporary WordPress, records what each build does, and reports every difference.

Each build must be compared with the build it replaces, using the same client prefix.

---

## Versions

- One version number covers the whole repository. It is written in three places: `VIZUH_CMS_VERSION` in `wordpress/mu-plugins/vizuh-cms.php`, the `Version:` line of the plugin header, and `version` in `package.json`.
- The three values must match in every release.
- The changelog records each version. The migration guide records each change that needs action in an existing project.
- The core's auto-update module installs minor and patch releases automatically. Major releases stay manual.

---

## Releases and deployment

A release is a tagged commit with green CI and a changelog entry. Live sites run tagged releases only.

Update one site at a time, in this order:

1. Compare the files on the server with the last recorded deployment. Stop if someone changed them.
2. Back up the database and the current `mu-plugins` folder.
3. Upload the new folder next to the live one and load WordPress with it in a separate process.
4. Swap the two folders in one step. Never copy files into the running folder.
5. Check the site: the login page answers 200; `/xmlrpc.php` answers 403; `/wp-json/wp/v2/users` answers 404 when signed out; the content in REST and WPGraphQL is the same as before.
6. If a check fails, swap the old folder back.

Set `WP_HAS_VIZUH_CMS=true` on the Next.js site only after the core runs on its CMS.

---

## Checklist for a new client

1. Create the client folder with `wordpress/bin/new-site.sh`, then set its colours and any extras.
2. Build the plugin folder with `wordpress/bin/build.sh`.
3. Run the behaviour gate against the previous build, if one exists.
4. Install the built folder on the CMS.
5. Check that the core loads: no "Vizuh CMS core is off" notice in the admin, and `/wp-json/wp/v2/users` answers 404 when signed out.
6. Set the site's environment values and deploy the site.
7. Check that the site reads posts, and that a published post appears after the revalidation webhook runs.

---

## Comparison with 10up's WP Scaffold

[10up/wp-scaffold](https://github.com/10up/wp-scaffold) is a starting point for WordPress projects where WordPress also renders the public pages. This standard follows the same ideas for sites where Next.js renders them.

| Same idea | Here |
|---|---|
| Business logic lives outside the theme | A must-use plugin, so no theme or admin action can switch it off |
| Coding standards and static analysis | WordPress Coding Standards and PHPStan |
| Checks on every pull request | GitHub Actions |
| A command that starts a project | `wordpress/bin/new-site.sh` |

| Different | 10up/wp-scaffold | WP Headless |
|---|---|---|
| Public pages | Classic or block theme | Next.js |
| JavaScript and CSS build | 10up Toolkit | Next.js |
| Starting a project | A copy of the scaffold with the project's names | A settings folder. The shared PHP is not copied or renamed |
| Dependencies at run time | Composer autoload | None. Composer is only for the checks |
| Tests | Linting and static analysis in CI | Also a real WordPress and a real Next.js build |
