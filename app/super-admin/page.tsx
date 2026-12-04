import React from "react";
import prisma from "@/server/db/prismadb";
import { getAuthSession } from "@/lib/auth";
import {
  SuperAdminOverviewClient,
  type OverviewMetrics,
  type PortalItem,
  type RecentCompanyItem,
} from "./SuperAdminOverviewClient";

export const dynamic = "force-dynamic";

export default async function SuperAdminOverviewPage() {
  const session = await getAuthSession();
  const userRole = ((session?.user as any)?.role || "SUPER_ADMIN").toUpperCase();

  const now = new Date();
  const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const fourteenDaysAgo = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000);

  const [
    totalCompanies,
    newCompanies7d,
    totalUsers,
    newUsers7d,
    totalOrders,
    orders7d,
    pendingOrders,
    gmvAgg,
    gmvLast7dAgg,
    gmvPrev7dAgg,
    recentCompaniesRaw,
  ] = await Promise.all([
    prisma.company.count().catch(() => 0),
    prisma.company.count({ where: { createdAt: { gte: sevenDaysAgo } } }).catch(() => 0),
    prisma.user.count().catch(() => 0),
    prisma.user.count({ where: { createdAt: { gte: sevenDaysAgo } } }).catch(() => 0),
    prisma.customerOrder.count().catch(() => 0),
    prisma.customerOrder.count({ where: { createdAt: { gte: sevenDaysAgo } } }).catch(() => 0),
    prisma.customerOrder
      .count({ where: { status: { in: ["PENDING", "PROCESSING"] } } })
      .catch(() => 0),
    prisma.customerOrder
      .aggregate({
        where: { status: { notIn: ["CANCELLED", "FAILED"] } },
        _sum: { totalFinalPrice: true },
      })
      .catch(() => ({ _sum: { totalFinalPrice: 0 } })),
    prisma.customerOrder
      .aggregate({
        where: {
          status: { notIn: ["CANCELLED", "FAILED"] },
          createdAt: { gte: sevenDaysAgo },
        },
        _sum: { totalFinalPrice: true },
      })
      .catch(() => ({ _sum: { totalFinalPrice: 0 } })),
    prisma.customerOrder
      .aggregate({
        where: {
          status: { notIn: ["CANCELLED", "FAILED"] },
          createdAt: { gte: fourteenDaysAgo, lt: sevenDaysAgo },
        },
        _sum: { totalFinalPrice: true },
      })
      .catch(() => ({ _sum: { totalFinalPrice: 0 } })),
    prisma.company
      .findMany({
        take: 8,
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          name: true,
          slug: true,
          category: true,
          createdAt: true,
        },
      })
      .catch(() => []),
  ]);

  const platformGMV = gmvAgg._sum.totalFinalPrice || 0;
  const gmvLast7d = gmvLast7dAgg._sum.totalFinalPrice || 0;
  const gmvPrev7d = gmvPrev7dAgg._sum.totalFinalPrice || 0;
  const gmvDeltaPct =
    gmvPrev7d > 0 ? ((gmvLast7d - gmvPrev7d) / gmvPrev7d) * 100 : gmvLast7d > 0 ? 100 : 0;

  const metrics: OverviewMetrics = {
    platformGMV,
    gmvDeltaPct,
    totalCompanies,
    newCompanies7d,
    totalUsers,
    newUsers7d,
    totalOrders,
    orders7d,
    pendingOrders,
    lastSyncedAt: now.toISOString(),
  };

  const recentCompanies: RecentCompanyItem[] = recentCompaniesRaw.map((company) => ({
    id: company.id,
    name: company.name,
    slug: company.slug,
    category: company.category,
    createdAt: company.createdAt ? company.createdAt.toISOString() : "",
  }));

  const portals: PortalItem[] = [
    {
      id: "payments",
      title: "Payments Intelligence",
      description:
        "Gateway volume, M-Pesa/Stripe splits, Ghuba marketplace fees, and platform settlements.",
      href: "/super-admin/payments",
      category: "commerce",
      badge: "Finance",
      accent: {
        iconWrap:
          "text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/20",
        hoverBorder: "hover:border-emerald-500/40",
        glow: "emerald",
      },
    },
    {
      id: "observability",
      title: "System Observability",
      description:
        "Real-time service health, Prisma DB latencies, Redis queue states, and error streams.",
      href: "/super-admin/observability",
      category: "ai-infra",
      badge: "Telemetry",
      accent: {
        iconWrap:
          "text-sky-600 dark:text-sky-400 bg-sky-50 dark:bg-sky-500/10 border-sky-200 dark:border-sky-500/20",
        hoverBorder: "hover:border-sky-500/40",
        glow: "sky",
      },
    },
    {
      id: "ai-workforce",
      title: "AI Workforce Orchestrator",
      description:
        "Autonomous worker agents, background task queues, job concurrency, and dispatchers.",
      href: "/super-admin/ai-workforce",
      category: "ai-infra",
      badge: "Agents",
      accent: {
        iconWrap:
          "text-purple-600 dark:text-purple-400 bg-purple-50 dark:bg-purple-500/10 border-purple-200 dark:border-purple-500/20",
        hoverBorder: "hover:border-purple-500/40",
        glow: "purple",
      },
    },
    {
      id: "ai",
      title: "AI Studio & Models",
      description:
        "Gemini / OpenAI API routing, multimodal content pipelines, prompt templates, and quotas.",
      href: "/super-admin/ai",
      category: "ai-infra",
      badge: "Models",
      accent: {
        iconWrap:
          "text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-500/10 border-indigo-200 dark:border-indigo-500/20",
        hoverBorder: "hover:border-indigo-500/40",
        glow: "indigo",
      },
    },
    {
      id: "etims",
      title: "eTIMS Tax Engine",
      description:
        "KRA eTIMS VSCU middleware, invoice signing, QR code generation, and audit compliance.",
      href: "/super-admin/etims",
      category: "compliance",
      badge: "KRA",
      accent: {
        iconWrap:
          "text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-500/10 border-amber-200 dark:border-amber-500/20",
        hoverBorder: "hover:border-amber-500/40",
        glow: "amber",
      },
    },
    {
      id: "ads",
      title: "Ads & Promotion Network",
      description:
        "Global sponsored listings, impression tracking, tenant campaign budgets, and conversions.",
      href: "/super-admin/ads",
      category: "commerce",
      badge: "Growth",
      accent: {
        iconWrap:
          "text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-500/10 border-rose-200 dark:border-rose-500/20",
        hoverBorder: "hover:border-rose-500/40",
        glow: "rose",
      },
    },
    {
      id: "seo",
      title: "SEO Operations",
      description:
        "Sitemap regeneration, search indexing robots, canonical URLs, and metadata coverage.",
      href: "/super-admin/seo",
      category: "commerce",
      badge: "Indexing",
      accent: {
        iconWrap:
          "text-teal-600 dark:text-teal-400 bg-teal-50 dark:bg-teal-500/10 border-teal-200 dark:border-teal-500/20",
        hoverBorder: "hover:border-teal-500/40",
        glow: "teal",
      },
    },
    {
      id: "email",
      title: "Email Infrastructure",
      description:
        "SMTP relays, transactional delivery health, bounces, spam scores, and template cache.",
      href: "/super-admin/email",
      category: "commerce",
      badge: "Messaging",
      accent: {
        iconWrap:
          "text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-500/10 border-blue-200 dark:border-blue-500/20",
        hoverBorder: "hover:border-blue-500/40",
        glow: "blue",
      },
    },
    {
      id: "stores",
      title: "Store Showcase Approvals",
      description:
        "Merchant storefront verification, onboarding review queue, and marketplace publishing.",
      href: "/super-admin/stores",
      category: "commerce",
      badge: "Merchants",
      accent: {
        iconWrap:
          "text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-500/10 border-amber-200 dark:border-amber-500/20",
        hoverBorder: "hover:border-amber-500/40",
        glow: "amber",
      },
    },
    {
      id: "store-quality",
      title: "Store Quality & QA",
      description:
        "Automated store audits, listing quality checks, and trust & safety compliance reviews.",
      href: "/super-admin/store-quality",
      category: "compliance",
      badge: "QA",
      accent: {
        iconWrap:
          "text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/20",
        hoverBorder: "hover:border-emerald-500/40",
        glow: "emerald",
      },
    },
    {
      id: "deliveries",
      title: "Riders & Deliveries",
      description:
        "Dispatch operations, rider fleet telemetry, delivery disputes, and fulfillment SLAs.",
      href: "/super-admin/deliveries",
      category: "commerce",
      badge: "Logistics",
      accent: {
        iconWrap:
          "text-violet-600 dark:text-violet-400 bg-violet-50 dark:bg-violet-500/10 border-violet-200 dark:border-violet-500/20",
        hoverBorder: "hover:border-violet-500/40",
        glow: "violet",
      },
    },
    {
      id: "route-access",
      title: "Route & Feature Access",
      description:
        "Centralized URL/API access control, feature flags, tenant testing whitelists, and audit trail.",
      href: "/super-admin/system/route-access",
      category: "compliance",
      badge: "RBAC",
      accent: {
        iconWrap:
          "text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-500/10 border-amber-200 dark:border-amber-500/20",
        hoverBorder: "hover:border-amber-500/40",
        glow: "amber",
      },
    },
  ];

  return (
    <SuperAdminOverviewClient
      metrics={metrics}
      portals={portals}
      recentCompanies={recentCompanies}
      userRole={userRole}
    />
  );
}
