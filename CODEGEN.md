# Codegen setup

Generates TypeScript types from the WPGraphQL schema. This removes hand-written types that fall out of date when the schema changes.

**Prerequisite:** the content types layer is in place (`src/types/wp.ts` and `src/lib/queries/`). See [MIGRATING.md](./MIGRATING.md#v110--v120-codegen).

Paths are relative to the root of this repository. Replace `<project>` with the path of your Next.js project.

---

## What codegen does

It reads the GraphQL schema from the WPGraphQL endpoint. It reads the query documents in `src/lib/queries/*.ts`, which are the strings tagged with `/* GraphQL */`. It writes `src/__generated__/graphql.ts` with:

- Base schema types: enums, scalars, and every WordPress type exposed by WPGraphQL.
- Response types for each query: `PostsQuery`, `PostBySlugQuery`, and so on.
- Variable types for each query: `PostsQueryVariables`, `PostBySlugQueryVariables`, and so on.

---

## Setup (once per project)

### 1. Install dependencies

```bash
npm install -D \
  @graphql-codegen/cli \
  @graphql-codegen/typescript \
  @graphql-codegen/typescript-operations \
  dotenv-cli
```

`dotenv-cli` loads `.env.local` when codegen runs. `HEADLESS_WP_URL` is then available without writing its value into CI or `package.json`.

### 2. Copy `codegen.ts` to the project root

```bash
cp codegen.ts <project>/codegen.ts
```

No edits are needed. The file reads `HEADLESS_WP_URL` and, when set, `WP_GRAPHQL_AUTH_TOKEN` from `.env.local`.

### 3. Add scripts to `package.json`

```json
{
  "scripts": {
    "codegen":       "dotenv -e .env.local -- graphql-codegen",
    "codegen:watch": "dotenv -e .env.local -- graphql-codegen --watch"
  }
}
```

### 4. Add the output folder to `.gitignore`

```
# GraphQL codegen output. Regenerate with: npm run codegen
src/__generated__/
```

The generated file is not committed. Each developer and each CI run executes `npm run codegen` after `npm install`. In CI, run it before `next build`.

### 5. Run codegen for the first time

```bash
npm run codegen
```

The command prints progress and writes `src/__generated__/graphql.ts`.

---

## Using the generated types

### Option A: use the query types directly

This is the most precise option. The types match the schema exactly.

```ts
// src/lib/queries/posts.ts
import type { PostsQuery, PostsQueryVariables } from '../../__generated__/graphql';

// Replaces the manual PostsResponse interface
const data = await wp<PostsQuery>(POSTS_QUERY, variables);
//                    ^^^^^^^^^^
//                    Generated type. It matches the schema exactly.
```

### Option B: keep `wp.ts` as the component contract

Use this option to migrate gradually. The queries do not change. The generated types only check that `src/types/wp.ts` still matches the schema:

```ts
// src/types/wp.ts: add at the end of the file
import type { PostsQuery } from '../__generated__/graphql';

// TypeScript reports an error if Post stops matching PostsQuery['posts']['nodes'][0]
type _PostCheck = PostsQuery['posts']['nodes'][0] extends import('./wp').PostListItem
  ? true
  : 'MISMATCH: PostListItem is out of sync with the schema. Fix wp.ts';
```

**Recommendation:** start with Option B, which changes no queries. Move to Option A one query at a time, once you trust the generated types.

---

## When to run codegen

| Situation | Action |
|-----------|--------|
| The WordPress schema changed (new plugin or new post type) | `npm run codegen` |
| A new query is added under `queries/` | `npm run codegen` |
| Active work on queries | `npm run codegen:watch` |
| CI (before `next build`) | `npm run codegen` in the build step |
| First `npm install` on a new machine | `npm run codegen` after the install |

---

## Running codegen in CI and on Vercel

If the build host cannot reach the WPGraphQL endpoint, for example because the endpoint is private, run codegen on your machine and commit the output. Remove `src/__generated__/` from `.gitignore` in that case.

If the endpoint is reachable from the build host, run codegen as part of the build:

```json
// vercel.json
{
  "buildCommand": "npm run codegen && next build"
}
```

Or in `package.json`:

```json
{
  "scripts": {
    "build": "npm run codegen && next build"
  }
}
```

---

## Troubleshooting

### `HEADLESS_WP_URL is not set`

`graphql-codegen` ran without `dotenv-cli`. Always run codegen with `npm run codegen`.

### `Cannot read schema from endpoint`

- Check that the endpoint answers: `curl <HEADLESS_WP_URL>` should return JSON.
- Check that WPGraphQL is active on the WordPress site.
- If the endpoint needs authentication, check that `WP_GRAPHQL_AUTH_TOKEN` is set in `.env.local`.

### `No documents found`

The queries do not have the `/* GraphQL */` tag. Every query string in `src/lib/queries/*.ts` should use this form:

```ts
const MY_QUERY = /* GraphQL */ `
  query MyQuery { ... }
`;
```

### A generated type has extra or missing fields

The schema depends on the installed plugins. Codegen generates what the schema exposes. Add or remove fields in the queries to match what you need.

### `prettier: command not found` after codegen

`codegen.ts` runs `prettier --write` on the output after every write, not only in watch mode. Install prettier with `npm install -D prettier`, or remove the `hooks` block from `codegen.ts`.

---

## Project layout after codegen

```
src/
  __generated__/
    graphql.ts          ← GENERATED. Do not edit by hand
  lib/
    queries/
      posts.ts          ← /* GraphQL */ tags here feed codegen
      authors.ts
      categories.ts
      index.ts
    env.ts
    site-url.ts
    wp.ts
  types/
    wp.ts               ← types for components. Lives next to __generated__
```

---

## Related

- [README.md](./README.md): overview of the repository
- [INSTALL.md](./INSTALL.md): install checklist for a new project
- [MIGRATING.md](./MIGRATING.md): how to apply each version to an existing project
- `src/types/wp.ts`: base types (content types layer)
- `src/lib/queries/`: the queries that feed codegen
