/**
 * Renders WP post HTML. The markup is already anchored + CMS-URL-rewritten by
 * buildArticleContent(). Server component — no client JS.
 *
 * Styling uses the `prose` class. Projects need EITHER @tailwindcss/typography
 * (provides `.prose`) OR their own `.prose` styles in globals.css. Without one
 * of those, the content renders unstyled (but correct).
 */
export function PostContent({ html }: { html: string }) {
  return <div className="prose dark:prose-invert max-w-none" dangerouslySetInnerHTML={{ __html: html }} />;
}
