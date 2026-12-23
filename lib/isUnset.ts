type UnsetFilter<F extends string> = {
  OR: [{ [K in F]: { isSet: false } }, { [K in F]: null }];
};

/**
 * A `where` condition for "this optional field has no value".
 *
 * MongoDB stores no field at all when a value was never set, and Prisma's `{ field: null }` skips those records.
 * Use it under `AND` so it cannot collide with another `OR`: `where: { companyId, AND: isUnset("deletedAt") }`.
 * Not for required fields or lists: Prisma rejects both.
 */
export function isUnset<F extends string>(field: F): UnsetFilter<F> {
  return { OR: [{ [field]: { isSet: false } }, { [field]: null }] } as UnsetFilter<F>;
}
