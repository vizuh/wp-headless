/**
 * Blog cover resolution — featured image, else a topic-aware gradient fallback.
 *
 * A post WITHOUT a featured image gets a deterministic gradient cover whose hue
 * is chosen by scoring the post's topic (category > title > excerpt) against a
 * keyword map. No external deps, no remote assets, stable per post.
 *
 * STYLE-AGNOSTIC DEFAULTS: the gradient presets below are brand-NEUTRAL slate /
 * gray. Projects SHOULD override:
 *   - COVER_GRADIENTS — swap in your brand colors / number of presets
 *   - TOPIC_KEYWORDS  — your own topics + language (defaults are generic English)
 * Keep the CoverPreset union, COVER_GRADIENTS, and TOPIC_KEYWORDS keys aligned.
 */
import type { PostListItem } from '../types/wp';

export type CoverPreset = 'cool' | 'warm' | 'neutral' | 'mixed';

export interface ResolvedCover {
  kind: 'image' | 'gradient';
  /** Present when kind === 'image'. */
  src?: string;
  alt: string;
  /** Present when kind === 'gradient'. */
  preset?: CoverPreset;
}

// Neutral slate/gray gradients. Override per brand (see header note). Consumed
// by components/blog/cover.tsx to render a fallback block.
export const COVER_GRADIENTS: Record<CoverPreset, string> = {
  // cool slate — data / technical topics
  cool: 'linear-gradient(135deg, #1e293b 0%, #334155 50%, #475569 100%)',
  // warm gray — business / outcome topics
  warm: 'linear-gradient(135deg, #292524 0%, #44403c 50%, #57534e 100%)',
  // neutral gray — generic / fallback
  neutral: 'linear-gradient(135deg, #111827 0%, #1f2937 60%, #374151 100%)',
  // mixed — cross-cutting topics
  mixed: 'linear-gradient(135deg, #334155 0%, #475569 50%, #57534e 100%)',
};

// Generic English-ish keywords — override with your own topics/language.
const TOPIC_KEYWORDS: Record<CoverPreset, string[]> = {
  cool: ['data', 'tracking', 'analytics', 'api', 'integration', 'technical', 'code'],
  warm: ['revenue', 'sales', 'growth', 'conversion', 'lead', 'roi', 'business'],
  mixed: ['guide', 'workflow', 'process', 'end-to-end', 'funnel', 'journey'],
  neutral: ['news', 'update', 'company', 'product', 'announcement', 'overview'],
};

const normalize = (s: string) =>
  s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/<[^>]*>/g, ' ');

/** Score the post against each topic and pick the best preset (deterministic). */
function pickPreset(post: PostListItem): CoverPreset {
  const cat = normalize(post.categories?.nodes?.map((c) => c.name).join(' ') ?? '');
  const title = normalize(post.title ?? '');
  const excerpt = normalize(post.excerpt ?? '');

  let best: CoverPreset = 'neutral';
  let bestScore = 0;
  for (const preset of Object.keys(TOPIC_KEYWORDS) as CoverPreset[]) {
    let score = 0;
    for (const kw of TOPIC_KEYWORDS[preset]) {
      if (cat.includes(kw)) score += 4;
      if (title.includes(kw)) score += 2;
      if (excerpt.includes(kw)) score += 1;
    }
    if (score > bestScore) {
      bestScore = score;
      best = preset;
    }
  }
  return best;
}

export function resolveCover(post: PostListItem): ResolvedCover {
  const node = post.featuredImage?.node;
  const alt = node?.altText?.trim() || post.title.replace(/<[^>]*>/g, '').trim();
  if (node?.sourceUrl) {
    return { kind: 'image', src: node.sourceUrl, alt };
  }
  return { kind: 'gradient', preset: pickPreset(post), alt };
}
