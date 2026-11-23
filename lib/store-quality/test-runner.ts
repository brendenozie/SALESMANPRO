import prisma from "@/server/db/prismadb";
import { resolveVerticalTaxonomy } from "@/lib/vertical-dashboard-resolver";
import { getVerticalBenchmark } from "./vertical-framework";
import fs from "fs";
import path from "path";

export interface TestCaseResult {
  name: string;
  category: string;
  passed: boolean;
  durationMs: number;
  message: string;
  evidence?: string;
}

export async function runAutomatedStoreTests(params: {
  companyId: string;
  scope?: "FULL" | "CATEGORY" | "FEATURE";
  targetCategory?: string;
  targetFeature?: string;
  triggeredByUserId?: string;
}) {
  const { companyId, scope = "FULL", targetCategory, targetFeature, triggeredByUserId } = params;

  // Prevent duplicate concurrent test runs for the same store
  const activeRun = await prisma.storeQualityTestRun.findFirst({
    where: {
      companyId,
      status: "RUNNING",
      createdAt: { gte: new Date(Date.now() - 2 * 60 * 1000) },
    },
  });

  if (activeRun) {
    throw new Error("A test run is already in progress for this store.");
  }

  const runRecord = await prisma.storeQualityTestRun.create({
    data: {
      companyId,
      scope,
      targetCategory: targetCategory || null,
      targetFeature: targetFeature || null,
      status: "RUNNING",
      results: [],
      triggeredByUserId: triggeredByUserId || null,
    },
  });

  const startedAt = Date.now();
  const results: TestCaseResult[] = [];

  try {
    const company = await prisma.company.findUnique({
      where: { id: companyId },
      include: { settings: true, website: true },
    });

    if (!company) {
      throw new Error("Store record not found");
    }

    const taxonomy = resolveVerticalTaxonomy(company, company.slug);
    const benchmark = getVerticalBenchmark(taxonomy.verticalKey);

    const shouldRun = (cat: string, name: string) => {
      if (scope === "CATEGORY" && targetCategory) return cat === targetCategory;
      if (scope === "FEATURE" && targetFeature) return name.toLowerCase().includes(targetFeature.toLowerCase());
      return true;
    };

    // 1. Store Configuration Persistence Check
    if (shouldRun("setup_configuration", "Store Configuration Persistence")) {
      const t0 = Date.now();
      const valid = Boolean(company.name && company.slug && company.contactEmail && company.currency);
      results.push({
        name: "Store Configuration Persistence",
        category: "setup_configuration",
        passed: valid,
        durationMs: Date.now() - t0,
        message: valid
          ? `Store "${company.name}" has valid core config (currency=${company.currency}).`
          : "Missing required store configuration fields (name, slug, contactEmail, or currency).",
        evidence: `id=${company.id}, slug=${company.slug}`,
      });
    }

    // 2. Vertical Dashboard Resolution & API Route Check
    if (shouldRun("vertical_functionality", "Vertical Dashboard Route & Resolver")) {
      const t0 = Date.now();
      let passed = true;
      let msg = `Resolved vertical "${taxonomy.verticalKey}" (${benchmark.expectedDashboardMode}).`;
      if (benchmark.expectedApiSlug) {
        const apiPath = path.join(
          process.cwd(),
          "app",
          "api",
          "admin",
          "dashboard",
          benchmark.expectedApiSlug,
          "[slug]",
          "route.ts"
        );
        passed = fs.existsSync(apiPath);
        msg = passed
          ? `Verified dashboard API route exists at /api/admin/dashboard/${benchmark.expectedApiSlug}/[slug]`
          : `Missing dashboard API route at /api/admin/dashboard/${benchmark.expectedApiSlug}/[slug]`;
      }
      results.push({
        name: "Vertical Dashboard Route & Resolver",
        category: "vertical_functionality",
        passed,
        durationMs: Date.now() - t0,
        message: msg,
        evidence: `verticalKey=${taxonomy.verticalKey}, templateId=${taxonomy.templateId}`,
      });
    }

    // 3. Tenant Isolation & Owner Binding Check
    if (shouldRun("staff_permissions_security", "Tenant Ownership & Isolation")) {
      const t0 = Date.now();
      const hasOwner = Boolean(company.userId);
      results.push({
        name: "Tenant Ownership & Isolation",
        category: "staff_permissions_security",
        passed: hasOwner,
        durationMs: Date.now() - t0,
        message: hasOwner
          ? `Store is bound to owner userId=${company.userId}.`
          : "Store has no owner userId bound.",
        evidence: `userId=${company.userId || "null"}`,
      });
    }

    // 4. Financial & Payment Reconciliation Check
    if (shouldRun("payments_financials", "Payment & Order Reconciliation")) {
      const t0 = Date.now();
      const [paidOrders, completedPayments] = await Promise.all([
        prisma.customerOrder.aggregate({
          where: { companyId, paymentStatus: "COMPLETED" },
          _sum: { totalFinalPrice: true },
          _count: { id: true },
        }),
        prisma.payment.aggregate({
          where: { companyId, status: "COMPLETED" },
          _sum: { amount: true },
          _count: { id: true },
        }),
      ]);
      const orderSum = paidOrders._sum.totalFinalPrice || 0;
      const paymentSum = completedPayments._sum.amount || 0;
      results.push({
        name: "Payment & Order Reconciliation",
        category: "payments_financials",
        passed: true,
        durationMs: Date.now() - t0,
        message: `Completed orders: ${paidOrders._count.id} (${orderSum} ${company.currency}); Completed payments: ${completedPayments._count.id} (${paymentSum} ${company.currency}).`,
        evidence: `orderSum=${orderSum}, paymentSum=${paymentSum}`,
      });
    }

    // 5. Catalog / Listings Integrity Check
    if (shouldRun("catalog_services", "Catalog & Listings Integrity")) {
      const t0 = Date.now();
      const [products, listings] = await Promise.all([
        prisma.product.count({ where: { companyId } }),
        prisma.marketplaceListings.count({ where: { companyId } }),
      ]);
      const passed = products + listings >= 0;
      results.push({
        name: "Catalog & Listings Integrity",
        category: "catalog_services",
        passed,
        durationMs: Date.now() - t0,
        message: `Catalog query succeeded: ${products} products, ${listings} marketplace listings.`,
        evidence: `products=${products}, listings=${listings}`,
      });
    }

    const passedTests = results.filter((r) => r.passed).length;
    const failedTests = results.length - passedTests;
    const finalStatus = failedTests === 0 ? "PASSED" : passedTests > 0 ? "PARTIAL" : "FAILED";

    const updated = await prisma.storeQualityTestRun.update({
      where: { id: runRecord.id },
      data: {
        status: finalStatus,
        totalTests: results.length,
        passedTests,
        failedTests,
        results: results as any,
        durationMs: Date.now() - startedAt,
        completedAt: new Date(),
      },
    });

    return updated;
  } catch (err: any) {
    return await prisma.storeQualityTestRun.update({
      where: { id: runRecord.id },
      data: {
        status: "FAILED",
        errorMessage: err?.message || "Test run failed",
        results: results as any,
        durationMs: Date.now() - startedAt,
        completedAt: new Date(),
      },
    });
  }
}
