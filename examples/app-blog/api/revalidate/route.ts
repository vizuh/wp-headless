/**
 * examples/app-blog/api/revalidate/route.ts → src/app/api/revalidate/route.ts
 *
 * Blog-aware revalidation webhook. Wire it in WordPress on publish/update so
 * edits go live without a redeploy. Accepts the secret via:
 *   - ?secret=... query param
 *   - x-revalidate-secret header
 *   - JSON body { secret }
 *
 * GET: health check (returns { ok: true } when the secret matches).
 * POST: always busts WP_CONTENT_TAG (every wp() fetch is tagged with it, so this
 *   refreshes ALL blog data) plus the base paths. When the payload names a
 *   specific post/category/author, those exact archive paths are refreshed too.
 *
 * The tag name (WP_CONTENT_TAG) MUST match the tag applied in src/lib/wp.ts.
 */
import { revalidatePath, revalidateTag } from 'next/cache';
import { NextResponse } from 'next/server';
import { env } from '@/lib/env';
import { WP_CONTENT_TAG } from '@/lib/wp';
import { postUrl, categoryUrl, authorUrl, blogPageUrl } from '@/lib/blog-utils';

const BASE_PATHS = ['/', '/blog', '/sitemap.xml', '/feed.xml'];
const PAGINATION_WINDOW = 3; // refresh /blog/pagina/2..3 on every hit

function isAuthorized(request: Request, payloadSecret?: string | null): boolean {
  const secret = env.REVALIDATE_SECRET;
  if (!secret) return false;
  const url = new URL(request.url);
  const querySecret = url.searchParams.get('secret');
  const headerSecret = request.headers.get('x-revalidate-secret');
  return [payloadSecret, querySecret, headerSecret].some((v) => v === secret);
}

export async function GET(request: Request) {
  if (!isAuthorized(request)) {
    return NextResponse.json({ ok: false, error: 'unauthorized' }, { status: 401 });
  }
  return NextResponse.json({ ok: true, endpoint: 'revalidate' });
}

interface RevalidatePayload {
  secret?: string;
  paths?: string[];
  slug?: string;
  categorySlug?: string;
  authorSlug?: string;
}

export async function POST(request: Request) {
  let payload: RevalidatePayload = {};
  try {
    payload = await request.json();
  } catch {
    // Form-encoded webhooks — ignore parse failure
  }

  if (!isAuthorized(request, payload.secret)) {
    return NextResponse.json({ ok: false, error: 'unauthorized' }, { status: 401 });
  }

  const paths = new Set<string>([...BASE_PATHS, ...(payload.paths ?? [])]);
  for (let p = 2; p <= PAGINATION_WINDOW; p++) paths.add(blogPageUrl(p));
  if (payload.slug) paths.add(postUrl(payload.slug));
  if (payload.categorySlug) paths.add(categoryUrl(payload.categorySlug));
  if (payload.authorSlug) paths.add(authorUrl(payload.authorSlug));

  // Tag bust covers every wp() fetch; path bust refreshes the rendered routes.
  // 'max' refreshes in the background and keeps the old copy if the CMS fails meanwhile.
  revalidateTag(WP_CONTENT_TAG, 'max');
  for (const path of paths) revalidatePath(path);

  return NextResponse.json({ ok: true, tag: WP_CONTENT_TAG, paths: [...paths] });
}
