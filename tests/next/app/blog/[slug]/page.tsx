import { getPostBySlug } from '@/lib/queries/posts';

export const dynamic = 'force-static';

export async function generateStaticParams() {
  return [{ slug: 'alpha' }];
}

export default async function Page({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const post = await getPostBySlug(slug);
  if (!post) return <p>missing</p>;
  return <p>{`${post.title}|${post.sources?.[0]?.title ?? ''}`}</p>;
}
