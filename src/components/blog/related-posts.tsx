import { PostCard } from './post-card';
import type { PostListItem } from '@/types/wp';

/** Related posts grid. Renders nothing when empty. */
export function RelatedPosts({ posts }: { posts: PostListItem[] }) {
  if (!posts.length) return null;
  return (
    <section className="mt-16 border-t border-gray-200 pt-12 dark:border-gray-800">
      <h2 className="text-2xl font-bold text-gray-900 dark:text-gray-100">Related posts</h2>
      <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {posts.map((post) => (
          <PostCard key={post.id} post={post} />
        ))}
      </div>
    </section>
  );
}
