/** Facts for search engines. "<" is escaped so no name or description can end the script element. */
export function JsonLd({ data }) {
  const json = JSON.stringify({ "@context": "https://schema.org", ...data });
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: json.replace(/</g, "\\u003c") }}
    />
  );
}

/** The path to a page, e.g. [["Restaurants", "https://.../restaurants"], ...]. */
export const breadcrumbs = (steps) => ({
  "@type": "BreadcrumbList",
  itemListElement: steps.map(([name, item], i) => ({
    "@type": "ListItem",
    position: i + 1,
    name,
    item,
  })),
});
