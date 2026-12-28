/**
 * GraphQL Codegen config — generates TypeScript types from WPGraphQL schema.
 *
 * SETUP (one-time per project):
 *   npm install -D @graphql-codegen/cli @graphql-codegen/typescript \
 *                  @graphql-codegen/typescript-operations dotenv-cli
 *
 * ADD to package.json scripts:
 *   "codegen":       "dotenv -e .env.local -- graphql-codegen",
 *   "codegen:watch": "dotenv -e .env.local -- graphql-codegen --watch"
 *
 * ADD to .gitignore:
 *   src/__generated__/
 *
 * RUN:
 *   npm run codegen
 *
 * See CODEGEN.md for full setup guide.
 */

import type { CodegenConfig } from '@graphql-codegen/cli';

if (!process.env.HEADLESS_WP_URL) {
  throw new Error(
    'HEADLESS_WP_URL is not set.\n' +
    'Run codegen via: npm run codegen  (which uses dotenv-cli to load .env.local)\n' +
    'Do not run graphql-codegen directly.'
  );
}

const config: CodegenConfig = {
  // ── Schema source ─────────────────────────────────────────────────────────
  // WPGraphQL endpoint — loaded from .env.local via dotenv-cli
  schema: {
    [process.env.HEADLESS_WP_URL]: {
      headers: {
        // Include auth token if your WPGraphQL requires authentication.
        // Remove this block if your endpoint is public.
        ...(process.env.WP_GRAPHQL_AUTH_TOKEN
          ? { Authorization: `Bearer ${process.env.WP_GRAPHQL_AUTH_TOKEN}` }
          : {}),
      },
    },
  },

  // ── Query documents ───────────────────────────────────────────────────────
  // Picks up all /* GraphQL */ tagged strings in queries/*.ts
  documents: [
    'src/lib/queries/**/*.ts',
    // If you add queries elsewhere, add their paths here:
    // 'src/app/**/*.ts',
    // 'src/components/**/*.tsx',
  ],

  // ── Output ────────────────────────────────────────────────────────────────
  generates: {
    'src/__generated__/graphql.ts': {
      plugins: [
        'typescript',            // Base schema types (scalars, enums, input types)
        'typescript-operations', // Types for each query/mutation/fragment in documents
      ],
      config: {
        // Nullable fields use `T | null` to match wp.ts contracts.
        // Change to 'T | undefined' if you prefer optional fields.
        maybeValue: 'T | null',

        // Explicit null over optional: field: string | null vs field?: string
        // Pairs well with strict TypeScript — you know exactly what can be absent.
        avoidOptionals: {
          field: true,
          inputValue: false, // input vars keep ? for optional arguments
          object: false,
        },

        // WPGraphQL scalar mappings
        scalars: {
          ID: 'string',
          Upload: 'File',

          // WPGraphQL custom scalars — add more as needed
          // BlockAttributesObject: 'Record<string, unknown>',
        },

        // Prefix generated types to avoid collisions with wp.ts manual types.
        // e.g. POSTS_QUERY → PostsQuery, PostsQueryVariables
        // No prefix by default — generated names are clean.
        // typesPrefix: 'Gql',

        // Generate a unified fragment type for reusable fragments
        inlineFragmentTypes: 'combine',

        // Skip __typename by default — add it per-query if needed
        skipTypename: true,
      },
    },
  },

  // ── Watch mode ────────────────────────────────────────────────────────────
  // `npm run codegen:watch` regenerates on any query file change.
  // Useful during active development; not needed in CI.
  hooks: {
    afterAllFileWrite: ['prettier --write src/__generated__/graphql.ts'],
  },
};

export default config;
