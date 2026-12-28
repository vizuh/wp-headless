import { getPosts } from '@/lib/queries/posts';

// No webhook names this path. It refreshes only because its cached request is tagged.
export const dynamic = 'force-static';

export default async function Page() {
  const { nodes } = await getPosts({ first: 1 });
  return <p>{nodes[0]?.title}</p>;
}
