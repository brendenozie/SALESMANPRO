/**
 * tests/pagination-bounds.test.ts
 *
 * Verifies Stage 2 Pagination Bounds Helper (clampLimit & parsePaginationParams):
 * - Enforces maxLimit upper bound against ?limit=1000000 DoS
 * - Guards against NaN (?limit=abc) and non-positive values (?limit=-5, ?limit=0)
 * - Supports limit, take, pageSize, and perPage query parameter aliases
 */

import assert from "node:assert";
import { clampLimit, parsePaginationParams } from "@/lib/api/pagination";

function run() {
  console.log("==================================================================");
  console.log("STAGE 2 PAGINATION BOUNDS VERIFICATION SUITE");
  console.log("==================================================================");

  let passed = 0;
  function test(name: string, fn: () => void) {
    try {
      fn();
      console.log(`[PASS] ${name}`);
      passed++;
    } catch (err: any) {
      console.error(`[FAIL] ${name}: ${err.message}`);
      process.exit(1);
    }
  }

  test("Clamps excessive limit (?limit=1000000) down to maxLimit (100)", () => {
    assert.strictEqual(clampLimit("1000000", 20, 100), 100);
  });

  test("Falls back to defaultLimit on NaN (?limit=abc)", () => {
    assert.strictEqual(clampLimit("abc", 20, 100), 20);
  });

  test("Falls back to defaultLimit on zero or negative values", () => {
    assert.strictEqual(clampLimit("0", 15, 100), 15);
    assert.strictEqual(clampLimit("-50", 15, 100), 15);
    assert.strictEqual(clampLimit(null, 15, 100), 15);
  });

  test("Preserves valid limit within bounds", () => {
    assert.strictEqual(clampLimit("42", 20, 100), 42);
  });

  test("parsePaginationParams clamps page & limit and computes skip", () => {
    const sp = new URLSearchParams("page=3&limit=5000");
    const res = parsePaginationParams(sp, { defaultLimit: 10, maxLimit: 100 });
    assert.deepStrictEqual(res, { page: 3, limit: 100, skip: 200 });
  });

  test("parsePaginationParams handles invalid page=xyz and perPage alias", () => {
    const sp = new URLSearchParams("page=xyz&perPage=25");
    const res = parsePaginationParams(sp, { defaultLimit: 10, maxLimit: 100 });
    assert.deepStrictEqual(res, { page: 1, limit: 25, skip: 0 });
  });

  console.log(`\nALL ${passed} / ${passed} PAGINATION BOUNDS CHECKS PASSED!\n`);
  process.exit(0);
}

run();
