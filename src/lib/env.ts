/**
 * Environment contract — zod-validated, throws loud.
 *
 * Why this exists:
 * Missing env vars used to cause silent empty-state renders. This file makes
 * the app crash at import time instead, so the failure is visible and fixable.
 *
 * Copy this file as-is into `src/lib/env.ts`. Extend the schema with project-
 * specific vars (Brevo, GTM, etc.) — do NOT weaken the required ones below.
 */
import { z } from 'zod';

const envSchema = z.object({
  // Required — app will not boot without these
  NEXT_PUBLIC_CANONICAL_SITE_URL: z.string().url(),
  HEADLESS_WP_URL: z.string().url(),
  REVALIDATE_SECRET: z.string().min(16, 'REVALIDATE_SECRET must be 16+ chars'),

  // Optional — with sensible defaults
  REVALIDATE_SECONDS: z.coerce.number().int().positive().default(300),
  NEXT_PUBLIC_FORCE_WWW: z.enum(['true', 'false']).default('false'),
  NEXT_PUBLIC_ALLOW_INDEXING: z.enum(['true', 'false']).default('false'),
  NEXT_IMAGE_REMOTE_HOSTS: z.string().default(''),
  WP_GRAPHQL_AUTH_TOKEN: z.string().optional(),

  // CMS public origin (NO /graphql) — used to rewrite cms.* URLs in post
  // content/canonical back to the public site. Falls back to HEADLESS_WP_URL's
  // origin when blank (see lib/blog-utils.ts → rewriteCmsUrl).
  NEXT_PUBLIC_WORDPRESS_URL: z.string().url().optional(),

  // Opt-in: set 'true' ONLY when "Add WPGraphQL SEO" (Yoast) is installed on
  // the CMS. When 'false' (default) the `seo { ... }` fragment is omitted from
  // queries — querying it against a CMS without the addon is a hard GraphQL
  // error ("Cannot query field 'seo' on type 'Post'"), not a null. The kit
  // self-generates metadata + JSON-LD from core fields when this is off.
  WP_HAS_YOAST_SEO: z.enum(['true', 'false']).default('false'),

  // Opt-in: set 'true' ONLY when the core in wordpress/ (vizuh-cms) runs on the
  // CMS. When 'false' (default) the editor-update, sources and author-profile
  // fields are omitted from queries — asking for them against a CMS without the
  // core is a hard GraphQL error ("Cannot query field ... on type ..."), not a null.
  WP_HAS_VIZUH_CMS: z.enum(['true', 'false']).default('false'),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const issues = parsed.error.issues
    .map((i) => `  - ${i.path.join('.')}: ${i.message}`)
    .join('\n');
  throw new Error(
    `Invalid environment variables:\n${issues}\n\n` +
      'Copy .env.local.example to .env.local and fill in real values.'
  );
}

export const env = parsed.data;

/** Utility for project-specific required vars that aren't in the schema above. */
export function requireEnv<K extends keyof typeof env>(
  key: K
): NonNullable<(typeof env)[K]> {
  const value = env[key];
  if (value === undefined || value === null || value === '') {
    throw new Error(`Missing required env var: ${key}`);
  }
  return value as NonNullable<(typeof env)[K]>;
}
