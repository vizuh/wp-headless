/** Renders one or more JSON-LD graphs as a <script> tag (XSS-safe escaping). */
export function SchemaScript({ schema }: { schema: object | object[] }) {
  const json = JSON.stringify(schema).replace(/</g, '\\u003c');
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: json }} />;
}
