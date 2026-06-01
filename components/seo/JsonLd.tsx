/**
 * [LAYER: UI]
 *
 * Tiny server component that renders a JSON-LD <script> block for SEO.
 * Use anywhere a page needs structured data (Organization, WebSite,
 * SoftwareApplication, BreadcrumbList, etc.). Pass any object that
 * conforms to schema.org — `data` is serialized verbatim.
 */

interface JsonLdProps {
  data: Record<string, unknown> | Record<string, unknown>[];
  id?: string;
}

export function JsonLd({ data, id }: JsonLdProps) {
  return (
    <script
      type="application/ld+json"
      id={id}
      // The payload is developer-controlled, never user-controlled.
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data) }}
    />
  );
}
