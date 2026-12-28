import Image from 'next/image';
import { COVER_GRADIENTS, type ResolvedCover } from '@/lib/blog-image-fallback';

/**
 * Post cover. Renders the WP featured image (next/image, optimised) or a
 * deterministic gradient block when the post has no featured image.
 * Parent must establish a sized, `relative` container.
 */
export function Cover({
  cover,
  sizes,
  priority = false,
}: {
  cover: ResolvedCover;
  sizes: string;
  priority?: boolean;
}) {
  if (cover.kind === 'image' && cover.src) {
    return (
      <Image
        src={cover.src}
        alt={cover.alt}
        fill
        sizes={sizes}
        priority={priority}
        className="object-cover"
      />
    );
  }
  return (
    <div
      aria-hidden
      className="h-full w-full"
      style={{ backgroundImage: COVER_GRADIENTS[cover.preset ?? 'neutral'] }}
    />
  );
}
