/**
 * lib/api/pagination.ts
 *
 * Safe pagination parser with strict lower/upper bounds and NaN guards.
 * Prevents ?limit=1000000 memory DoS or ?limit=abc NaN propagation into Prisma.
 */

export interface PaginationOptions {
  defaultPage?: number;
  defaultLimit?: number;
  maxLimit?: number;
}

export interface ParsedPagination {
  page: number;
  limit: number;
  skip: number;
}

export function clampLimit(
  rawLimit: string | number | null | undefined,
  defaultLimit = 20,
  maxLimit = 100,
): number {
  const parsed =
    typeof rawLimit === "number"
      ? rawLimit
      : Number.parseInt(String(rawLimit ?? ""), 10);
  if (!Number.isFinite(parsed) || parsed < 1) {
    return defaultLimit;
  }
  return Math.min(parsed, maxLimit);
}

export function parsePaginationParams(
  searchParams: URLSearchParams,
  options: PaginationOptions = {},
): ParsedPagination {
  const defaultPage = options.defaultPage ?? 1;
  const defaultLimit = options.defaultLimit ?? 20;
  const maxLimit = options.maxLimit ?? 100;

  const rawPage = Number.parseInt(searchParams.get("page") ?? "", 10);
  const page = Number.isFinite(rawPage) && rawPage >= 1 ? rawPage : defaultPage;

  const rawLimit =
    searchParams.get("limit") ??
    searchParams.get("take") ??
    searchParams.get("pageSize") ??
    searchParams.get("perPage");
  const limit = clampLimit(rawLimit, defaultLimit, maxLimit);

  return {
    page,
    limit,
    skip: (page - 1) * limit,
  };
}
