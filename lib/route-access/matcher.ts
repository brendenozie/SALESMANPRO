/**
 * lib/route-access/matcher.ts
 *
 * High-speed compiled route pattern matcher supporting Next.js App Router segments:
 * - Static segments (/admin/orders)
 * - Dynamic parameters (/admin/[slug]/orders, /api/orders/[id])
 * - Catch-all ([...path]) and optional catch-all ([[...path]])
 * - Route group normalization and trailing-slash normalization
 * - HTTP method specificity (exact method before ALL, static before dynamic)
 */

import { normalizePathnameEdge } from "./edge";
import { RoutePolicyRecord } from "./types";

interface CompiledRoutePattern {
  route: RoutePolicyRecord;
  segments: string[];
  hasCatchAll: boolean;
  hasOptionalCatchAll: boolean;
  /** Specificity tuple: higher = more specific */
  score: number;
}

export class CompiledRouteIndex {
  private exactMap = new Map<string, RoutePolicyRecord>();
  private dynamicByMethod = new Map<string, CompiledRoutePattern[]>();
  private allRoutesById = new Map<string, RoutePolicyRecord>();

  constructor(routes: RoutePolicyRecord[]) {
    for (const route of routes) {
      this.allRoutesById.set(route.routeId, route);
      const method = (route.httpMethod || "GET").toUpperCase();
      const normPattern = normalizePathnameEdge(route.pathPattern);

      if (!route.isDynamic && !normPattern.includes("[")) {
        this.exactMap.set(`${method}:${normPattern}`, route);
      } else {
        const compiled = compilePattern(route, normPattern);
        if (!this.dynamicByMethod.has(method)) {
          this.dynamicByMethod.set(method, []);
        }
        this.dynamicByMethod.get(method)!.push(compiled);
      }
    }

    // Sort dynamic patterns once by descending specificity
    for (const list of this.dynamicByMethod.values()) {
      list.sort((a, b) => b.score - a.score);
    }
  }

  getById(routeId: string): RoutePolicyRecord | null {
    return this.allRoutesById.get(routeId) || null;
  }

  match(pathname: string, httpMethod: string = "GET"): RoutePolicyRecord | null {
    const normPath = normalizePathnameEdge(pathname);
    const method = httpMethod.toUpperCase();

    // 1. O(1) exact match for requested HTTP method, then ALL
    const exactDirect = this.exactMap.get(`${method}:${normPath}`);
    if (exactDirect) return exactDirect;

    const exactAll = this.exactMap.get(`ALL:${normPath}`);
    if (exactAll) return exactAll;

    // 2. Dynamic pattern match for requested HTTP method, then ALL
    const pathSegments = normPath === "/" ? [] : normPath.slice(1).split("/").filter(Boolean);

    const methodCandidates = this.dynamicByMethod.get(method) || [];
    for (const candidate of methodCandidates) {
      if (matchCompiledSegments(candidate, pathSegments)) {
        return candidate.route;
      }
    }

    const allCandidates = this.dynamicByMethod.get("ALL") || [];
    for (const candidate of allCandidates) {
      if (matchCompiledSegments(candidate, pathSegments)) {
        return candidate.route;
      }
    }

    // 3. For HEAD requests fallback to GET route policy if explicit HEAD wasn't defined
    if (method === "HEAD") {
      return this.match(normPath, "GET");
    }

    return null;
  }
}

function compilePattern(route: RoutePolicyRecord, normPattern: string): CompiledRoutePattern {
  const segments =
    normPattern === "/" ? [] : normPattern.slice(1).split("/").filter(Boolean);

  let hasCatchAll = false;
  let hasOptionalCatchAll = false;
  let score = 0;

  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    if (seg.startsWith("[[...") && seg.endsWith("]]")) {
      hasOptionalCatchAll = true;
      score += 1;
    } else if (seg.startsWith("[...") && seg.endsWith("]")) {
      hasCatchAll = true;
      score += 2;
    } else if (seg.startsWith("[") && seg.endsWith("]")) {
      score += 10;
    } else {
      score += 100;
    }
  }

  // Prefer patterns with more concrete segments
  score += segments.length * 5;

  return {
    route,
    segments,
    hasCatchAll,
    hasOptionalCatchAll,
    score,
  };
}

function matchCompiledSegments(compiled: CompiledRoutePattern, pathSegments: string[]): boolean {
  const patternSegs = compiled.segments;

  if (!compiled.hasCatchAll && !compiled.hasOptionalCatchAll) {
    if (patternSegs.length !== pathSegments.length) return false;
    for (let i = 0; i < patternSegs.length; i++) {
      const p = patternSegs[i];
      if (p.startsWith("[") && p.endsWith("]")) {
        if (!pathSegments[i]) return false;
        continue;
      }
      if (p !== pathSegments[i]) return false;
    }
    return true;
  }

  for (let i = 0; i < patternSegs.length; i++) {
    const p = patternSegs[i];
    if (p.startsWith("[[...") && p.endsWith("]]")) {
      return true;
    }
    if (p.startsWith("[...") && p.endsWith("]")) {
      return pathSegments.length > i;
    }
    if (i >= pathSegments.length) return false;
    if (p.startsWith("[") && p.endsWith("]")) continue;
    if (p !== pathSegments[i]) return false;
  }

  return patternSegs.length === pathSegments.length;
}

/**
 * Normalizes pattern matching without compiling a full index (single pattern check).
 */
export function doesPathMatchPattern(pathname: string, pathPattern: string): boolean {
  const normPath = normalizePathnameEdge(pathname);
  const normPat = normalizePathnameEdge(pathPattern);
  if (!normPat.includes("[")) return normPath === normPat;
  const compiled = compilePattern(
    { pathPattern: normPat } as RoutePolicyRecord,
    normPat
  );
  const pathSegments = normPath === "/" ? [] : normPath.slice(1).split("/").filter(Boolean);
  return matchCompiledSegments(compiled, pathSegments);
}
