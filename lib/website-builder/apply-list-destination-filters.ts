/**
 * lib/website-builder/apply-list-destination-filters.ts
 *
 * Shared helper for storefront list pages (app/site/[slug]/.../products/page.tsx)
 * to support `?ids=` (multi-item promos) and `?collection=` (collection destinations).
 */

export function applyDestinationQueryFilters(
  where: Record<string, any>,
  searchParams: { ids?: string; collection?: string } | null | undefined
): { idsFilter: string; collectionFilter: string } {
  const rawIds = (searchParams?.ids || "").trim();
  const rawCollection = (searchParams?.collection || "").trim();

  if (rawIds) {
    const validIds = rawIds
      .split(",")
      .map((s) => s.trim())
      .filter((s) => /^[0-9a-fA-F]{24}$/.test(s));
    if (validIds.length > 0) {
      where.id = { in: validIds };
    }
  }

  if (rawCollection) {
    const collectionOr = /^[0-9a-fA-F]{24}$/.test(rawCollection)
      ? [
          { collectionId: rawCollection },
          { CollectionItem: { some: { collectionId: rawCollection } } },
        ]
      : [
          { Collection: { is: { slug: rawCollection } } },
          { CollectionItem: { some: { collection: { is: { slug: rawCollection } } } } },
        ];

    if (Array.isArray(where.OR)) {
      where.AND = [...(Array.isArray(where.AND) ? where.AND : []), { OR: collectionOr }];
    } else {
      where.OR = collectionOr;
    }
  }

  return { idsFilter: rawIds, collectionFilter: rawCollection };
}
