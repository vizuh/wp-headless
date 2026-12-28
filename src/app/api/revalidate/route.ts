/**
 * Revalidation webhook — secret-gated tag + path invalidation.
 *
 * Accepts the secret via any of:
 *   - ?secret=... query param
 *   - x-revalidate-secret header
 *   - JSON body { secret }
 *
 * GET: health check (returns { ok: true } if secret matches).
 * POST: invalidates WP_CONTENT_TAG + DEFAULT_PATHS, or payload-specified paths.
 *
 * Bodies sent by the vizuh-cms core (wordpress/mu-plugins/vizuh-cms/modules/revalidate.php):
 *   - {"slug":"my-post"}  refreshes WP_CONTENT_TAG, DEFAULT_PATHS and /blog/my-post
 *   - {}                  refreshes WP_CONTENT_TAG and DEFAULT_PATHS
 *   - {"type":"faq"}      refreshes WP_CONTENT_TAG and DEFAULT_PATHS
 * An explicit `paths` or `tags` payload replaces the defaults; `slug` still adds
 * its post path on top. A `slug` that is not a non-empty string is ignored.
 *
 * The tag name here (WP_CONTENT_TAG) MUST match the tag applied in src/lib/wp.ts.
 * If you add project-specific tags (e.g. 'case-studies'), update both places
 * or invalidation will no-op.
 */
import { revalidatePath, revalidateTag } from 'next/cache';
import { NextResponse } from 'next/server';
import { env } from '@/lib/env';
import { WP_CONTENT_TAG } from '@/lib/wp';
import { postUrl } from '@/lib/blog-utils';

const DEFAULT_PATHS = ['/', '/blog', '/sitemap.xml'];
const DEFAULT_TAGS = [WP_CONTENT_TAG];

function isAuthorized(request: Request, payloadSecret?: string | null): boolean {
  const url = new URL(request.url);
  const querySecret = url.searchParams.get('secret');
  const headerSecret = request.headers.get('x-revalidate-secret');
  return [payloadSecret, querySecret, headerSecret].some(
    (value) => value === env.REVALIDATE_SECRET
  );
}

export async function GET(request: Request) {
  if (!isAuthorized(request)) {
    return NextResponse.json({ ok: false, error: 'unauthorized' }, { status: 401 });
  }
  return NextResponse.json({ ok: true, endpoint: 'revalidate' });
}

export async function POST(request: Request) {
  let payload: {
    secret?: string;
    paths?: string[];
    tags?: string[];
    slug?: unknown;
  } = {};

  try {
    payload = (await request.json()) ?? {};
  } catch {
    // Body parse failures are expected for form-encoded webhooks; ignore.
  }

  if (!isAuthorized(request, payload.secret)) {
    return NextResponse.json({ ok: false, error: 'unauthorized' }, { status: 401 });
  }

  const tags = payload.tags?.length ? payload.tags : DEFAULT_TAGS;
  const basePaths = payload.paths?.length ? payload.paths : DEFAULT_PATHS;
  const paths =
    typeof payload.slug === 'string' && payload.slug.length > 0
      ? [...basePaths, postUrl(payload.slug)]
      : basePaths;

  // 'max' refreshes tagged pages in the background and keeps the old copy if the
  // CMS fails meanwhile. { expire: 0 } would turn every page into an error then.
  // The paths below are rebuilt on the next request, so the edit itself shows at once.
  for (const tag of tags) revalidateTag(tag, 'max');
  for (const path of paths) revalidatePath(path);

  return NextResponse.json({ ok: true, tags, paths });
}
