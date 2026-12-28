/**
 * Headless WordPress client — graphql-request + retry + ISR tags.
 *
 * Retries 429/5xx with exponential backoff and jitter. Throws on failure, never returns [].
 *
 * Usage:
 *   import { wp, WP_CONTENT_TAG } from '@/lib/wp';
 *   const data = await wp<{ posts: { nodes: Post[] } }>(
 *     POSTS_QUERY,
 *     { first: 10 },
 *     { tags: [WP_CONTENT_TAG] }
 *   );
 *
 * Every result is cached for REVALIDATE_SECONDS (env) under the tags you pass.
 * Revalidation routes MUST invalidate the same tags — see
 * src/app/api/revalidate/route.ts.
 */
import { GraphQLClient, type RequestDocument } from 'graphql-request';
import type { Variables } from 'graphql-request';
import { unstable_cache } from 'next/cache';
import { env } from './env';

/** Shared tag name. Any code that uses this must also be invalidated via this tag. */
export const WP_CONTENT_TAG = 'wp-content';

const RETRY_STATUSES = new Set([429, 500, 502, 503, 504]);
const MAX_RETRIES = 3;
const BASE_DELAY_MS = 300;

const client = new GraphQLClient(env.HEADLESS_WP_URL, {
  headers: env.WP_GRAPHQL_AUTH_TOKEN
    ? { Authorization: `Bearer ${env.WP_GRAPHQL_AUTH_TOKEN}` }
    : {},
});

export interface WpFetchOptions {
  /** Cache tags for this result. Default: [WP_CONTENT_TAG]. */
  tags?: string[];
  /** Override ISR seconds for this call. Default: REVALIDATE_SECONDS from env. */
  revalidate?: number;
}

/**
 * Run a GraphQL query against the headless WP endpoint.
 *
 * Throws on:
 *   - GraphQL errors (never silently returns empty)
 *   - Network failures after MAX_RETRIES
 *
 * @example
 *   const { posts } = await wp<{ posts: { nodes: Post[] } }>(POSTS_QUERY);
 */
export async function wp<T = unknown>(
  query: RequestDocument,
  variables: Variables = {},
  options: WpFetchOptions = {}
): Promise<T> {
  const tags = options.tags ?? [WP_CONTENT_TAG];
  const revalidate = options.revalidate ?? env.REVALIDATE_SECONDS;

  // Cache the parsed result, not the HTTP response: WPGraphQL reports query errors with status 200, and a cached fetch
  // would keep serving that error after the CMS recovers. unstable_cache stores nothing when the callback throws.
  return unstable_cache(
    () => requestWithRetry<T>(query, variables),
    [env.HEADLESS_WP_URL, JSON.stringify([query, variables])],
    { revalidate, tags }
  )();
}

async function requestWithRetry<T>(query: RequestDocument, variables: Variables): Promise<T> {
  let lastError: unknown;

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    try {
      return await client.request<T>(query, variables);
    } catch (err) {
      lastError = err;
      const status = extractStatus(err);
      // No status means the CMS could not be reached.
      const isRetryable = status === undefined || RETRY_STATUSES.has(status);
      if (!isRetryable || attempt === MAX_RETRIES) break;
      const delay = BASE_DELAY_MS * Math.pow(2, attempt) + Math.random() * 100;
      await sleep(delay);
    }
  }

  throw wrapError(lastError, query);
}

function extractStatus(err: unknown): number | undefined {
  if (typeof err !== 'object' || err === null) return undefined;
  const response = (err as { response?: { status?: number } }).response;
  return response?.status;
}

function wrapError(err: unknown, query: RequestDocument): Error {
  const message =
    err instanceof Error ? err.message : 'Unknown WPGraphQL error';
  const preview =
    typeof query === 'string' ? query.slice(0, 80) : '[GraphQL document]';
  return new Error(
    `WPGraphQL fetch failed after ${MAX_RETRIES} retries: ${message}\n` +
      `  Query preview: ${preview}...\n` +
      `  Endpoint: ${env.HEADLESS_WP_URL}`
  );
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
