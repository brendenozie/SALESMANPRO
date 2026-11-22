/**
 * lib/route-access/dependencies.ts
 *
 * Module & Feature Dependency Graph, Cycle Detection (DFS), and
 * Authoritative Capability Feature Flags decoupled from Route Management.
 */

import { FeatureFlagRecord } from "./types";

/**
 * Canonical platform module dependency definitions.
 * Key = dependent module/feature/route key; Value = required prerequisite keys.
 */
export const MODULE_DEPENDENCY_GRAPH: Record<string, string[]> = {
  "services.core": [],
  "services.bookings": ["services.core"],
  "services.job_cards": ["services.bookings", "services.core"],
  "services.pos": ["services.core", "pos.core"],

  "analytics.core": [],
  "analytics.advanced": ["analytics.core"],

  "ai.infrastructure": [],
  "ai.studio": ["ai.infrastructure"],
  "ai.video_generation": ["ai.studio", "ai.infrastructure"],
  "ai.mascot": ["ai.infrastructure"],
  "ai.mascot_tasks": ["ai.mascot", "ai.infrastructure"],
  "ai.workforce": ["ai.infrastructure"],
  "ai.whatsapp": ["ai.infrastructure", "whatsapp.core"],

  "whatsapp.core": [],
  "whatsapp.campaigns": ["whatsapp.core"],

  "pos.core": [],
  "pos.kds": ["pos.core"],
  "pos.cfd": ["pos.core"],
  "pos.restaurant": ["pos.core"],
  "pos.offline_sync": ["pos.core"],

  "education.core": [],
  "education.lms": ["education.core"],
  "education.parent_portal": ["education.core"],
  "education.student_portal": ["education.core"],
  "education.parent_ai": ["education.parent_portal", "ai.infrastructure"],
  "education.student_ai": ["education.student_portal", "ai.infrastructure"],

  "ghuba.core": [],
  "ghuba.rider": ["ghuba.core"],
  "ghuba.seller": ["ghuba.core"],

  "commerce.core": [],
  "commerce.custom_domains": ["commerce.core"],
  "commerce.website_builder": ["commerce.core"],

  "realestate.core": [],
  "property_management.core": ["realestate.core"],
  "fitness.core": [],
  "healthcare.core": [],
  "etims.compliance": [],
  "pdf_editor.core": [],
  "ads.network": [],
  "social.publishing": [],
};

export interface CycleCheckResult {
  hasCycle: boolean;
  cyclePath: string[];
}

/**
 * Performs 3-color Depth-First Search to detect circular dependencies in a
 * directed dependency graph before any route/feature dependency mutation is saved.
 */
export function detectDependencyCycles(
  graph: Record<string, string[]>
): CycleCheckResult {
  const WHITE = 0;
  const GRAY = 1;
  const BLACK = 2;

  const color = new Map<string, number>();
  const stack: string[] = [];

  function dfs(node: string): string[] | null {
    color.set(node, GRAY);
    stack.push(node);

    const neighbors = graph[node] || [];
    for (const dep of neighbors) {
      if (dep === node) {
        return [node, node];
      }
      const depColor = color.get(dep) ?? WHITE;
      if (depColor === GRAY) {
        const idx = stack.indexOf(dep);
        return idx >= 0 ? [...stack.slice(idx), dep] : [node, dep, node];
      }
      if (depColor === WHITE && Object.prototype.hasOwnProperty.call(graph, dep)) {
        const found = dfs(dep);
        if (found) return found;
      }
    }

    stack.pop();
    color.set(node, BLACK);
    return null;
  }

  for (const node of Object.keys(graph)) {
    if ((color.get(node) ?? WHITE) === WHITE) {
      const cycle = dfs(node);
      if (cycle) {
        return { hasCycle: true, cyclePath: cycle };
      }
    }
  }

  return { hasCycle: false, cyclePath: [] };
}

/**
 * Resolves all transitive dependencies for a given key safely without infinite loops.
 */
export function resolveTransitiveDependencies(
  key: string,
  extraGraph: Record<string, string[]> = {},
  visited = new Set<string>()
): string[] {
  const merged = { ...MODULE_DEPENDENCY_GRAPH, ...extraGraph };
  const direct = merged[key] || [];
  const result: string[] = [];

  for (const dep of direct) {
    if (dep === key || visited.has(dep)) continue;
    visited.add(dep);
    result.push(dep);
    for (const nested of resolveTransitiveDependencies(dep, extraGraph, visited)) {
      if (!result.includes(nested)) {
        result.push(nested);
      }
    }
  }

  return result;
}

/**
 * Infers default module dependencies for a route based on its module & path.
 */
export function inferDefaultDependenciesForRoute(
  moduleName: string,
  pathPattern: string
): string[] {
  const p = pathPattern.toLowerCase();
  const m = moduleName.toLowerCase();

  if (p.includes("job-cards") || p.includes("job_cards")) {
    return ["services.bookings", "services.core"];
  }
  if (p.includes("service-pos") || p.includes("servicepos")) {
    return ["services.core", "pos.core"];
  }
  if (p.includes("/bookings") || m === "services") {
    return ["services.core"];
  }
  if (p.includes("analytics") && (p.includes("advanced") || p.includes("observability"))) {
    return ["analytics.core"];
  }
  if (p.includes("/mascot/tasks") || p.includes("/mascot/documents")) {
    return ["ai.mascot", "ai.infrastructure"];
  }
  if (p.includes("ai-workforce") || p.includes("workforce")) {
    return ["ai.workforce", "ai.infrastructure"];
  }
  if (p.includes("ai-studio") || p.includes("/ai/generate") || p.includes("/ai/image") || p.includes("/ai/production")) {
    return ["ai.studio", "ai.infrastructure"];
  }
  if (m === "ai" || p.startsWith("/api/ai")) {
    return ["ai.infrastructure"];
  }
  if (p.includes("parent-ai")) {
    return ["education.parent_portal", "ai.infrastructure"];
  }
  if (p.includes("student-ai")) {
    return ["education.student_portal", "ai.infrastructure"];
  }
  if (p.includes("/pos/kds") || p.includes("/api/pos/kds")) {
    return ["pos.core"];
  }
  if (p.startsWith("/api/sync")) {
    return ["pos.core"];
  }
  if (p.includes("/whatsapp")) {
    return ["whatsapp.core"];
  }
  return [];
}

/**
 * Authoritative baseline capability-level Feature Flags.
 * Stored separately from Route Management so pages and capabilities remain decoupled.
 */
export const DEFAULT_FEATURE_FLAGS: FeatureFlagRecord[] = [
  {
    flagKey: "services.core",
    name: "Services & Appointments Core",
    description: "Foundational Services module required by Service Bookings, Job Cards, and Service POS.",
    module: "services",
    vertical: "services",
    status: "ACTIVE",
    accessScope: "AUTHENTICATED",
    allowedRoles: [],
    requiredPermissions: [],
    allowedEnvironments: ["development", "staging", "production"],
    dependencies: [],
    linkedRouteIds: [],
    testStatus: "PASSED",
    approvalStatus: "APPROVED",
    isProtectedCritical: false,
  },
  {
    flagKey: "services.bookings",
    name: "Service Bookings & Scheduling",
    description: "Appointment scheduling, technician assignment, and booking calendar.",
    module: "services",
    vertical: "services",
    status: "ACTIVE",
    accessScope: "AUTHENTICATED",
    allowedRoles: [],
    requiredPermissions: [],
    allowedEnvironments: ["development", "staging", "production"],
    dependencies: ["services.core"],
    linkedRouteIds: [],
    testStatus: "PASSED",
    approvalStatus: "APPROVED",
    isProtectedCritical: false,
  },
  {
    flagKey: "services.job_cards",
    name: "Service Job Cards & Workshop Diagnostics",
    description: "Workshop job cards, part tracking, and inspection checklists.",
    module: "services",
    vertical: "services",
    status: "ACTIVE",
    accessScope: "AUTHENTICATED",
    allowedRoles: ["ADMIN", "SUPER_ADMIN", "MANAGER", "SERVICE_AGENT", "STAFF"],
    requiredPermissions: [],
    allowedEnvironments: ["development", "staging", "production"],
    dependencies: ["services.bookings", "services.core"],
    linkedRouteIds: [],
    testStatus: "PASSED",
    approvalStatus: "APPROVED",
    isProtectedCritical: false,
  },
  {
    flagKey: "analytics.core",
    name: "Core Business Analytics",
    description: "Standard sales, inventory, and store performance analytics.",
    module: "analytics",
    vertical: "platform",
    status: "ACTIVE",
    accessScope: "AUTHENTICATED",
    allowedRoles: [],
    requiredPermissions: [],
    allowedEnvironments: ["development", "staging", "production"],
    dependencies: [],
    linkedRouteIds: [],
    testStatus: "PASSED",
    approvalStatus: "APPROVED",
    isProtectedCritical: false,
  },
  {
    flagKey: "analytics.advanced",
    name: "Advanced Predictive & Cohort Analytics",
    description: "Multi-branch attribution, forecasting, and cohort breakdowns.",
    module: "analytics",
    vertical: "platform",
    status: "ACTIVE",
    accessScope: "AUTHENTICATED",
    allowedRoles: ["ADMIN", "SUPER_ADMIN", "MANAGER", "ANALYST"],
    requiredPermissions: [],
    allowedEnvironments: ["development", "staging", "production"],
    dependencies: ["analytics.core"],
    linkedRouteIds: [],
    testStatus: "PASSED",
    approvalStatus: "APPROVED",
    isProtectedCritical: false,
  },
  {
    flagKey: "ai.infrastructure",
    name: "AI Infrastructure & Credit Ledger",
    description: "Core AI provider routing, credit reservation, and metering.",
    module: "ai",
    vertical: "ai",
    status: "ACTIVE",
    accessScope: "AUTHENTICATED",
    allowedRoles: [],
    requiredPermissions: [],
    allowedEnvironments: ["development", "staging", "production"],
    dependencies: [],
    linkedRouteIds: [],
    testStatus: "PASSED",
    approvalStatus: "APPROVED",
    isProtectedCritical: false,
  },
  {
    flagKey: "ai.studio",
    name: "AI Content Studio",
    description: "Product descriptions, imagery, and creative generation.",
    module: "ai",
    vertical: "ai",
    status: "ACTIVE",
    accessScope: "SELECTED_PLANS",
    allowedRoles: [],
    requiredPermissions: [],
    allowedEnvironments: ["development", "staging", "production"],
    requiredPlanTier: "Starter Store",
    requiredSubscriptionGate: "aiStudio",
    dependencies: ["ai.infrastructure"],
    linkedRouteIds: [],
    testStatus: "PASSED",
    approvalStatus: "APPROVED",
    isProtectedCritical: false,
  },
  {
    flagKey: "ai.video_generation",
    name: "AI Video & Reel Studio",
    description: "Automated promotional video reels and product animations.",
    module: "ai",
    vertical: "ai",
    status: "ACTIVE",
    accessScope: "SELECTED_PLANS",
    allowedRoles: [],
    requiredPermissions: [],
    allowedEnvironments: ["development", "staging", "production"],
    requiredPlanTier: "Business Pro",
    requiredSubscriptionGate: "videoGeneration",
    dependencies: ["ai.studio", "ai.infrastructure"],
    linkedRouteIds: [],
    testStatus: "PASSED",
    approvalStatus: "APPROVED",
    isProtectedCritical: false,
  },
  {
    flagKey: "ai.mascot",
    name: "SalesmanPro AI Mascot Assistant",
    description: "Interactive in-app conversational assistant.",
    module: "ai",
    vertical: "ai",
    status: "ACTIVE",
    accessScope: "AUTHENTICATED",
    allowedRoles: [],
    requiredPermissions: [],
    allowedEnvironments: ["development", "staging", "production"],
    dependencies: ["ai.infrastructure"],
    linkedRouteIds: [],
    testStatus: "PASSED",
    approvalStatus: "APPROVED",
    isProtectedCritical: false,
  },
  {
    flagKey: "ai.mascot_tasks",
    name: "Autonomous Mascot Background Tasks",
    description: "Long-running multi-step mascot agent workflows.",
    module: "ai",
    vertical: "ai",
    status: "ACTIVE",
    accessScope: "AUTHENTICATED",
    allowedRoles: ["ADMIN", "SUPER_ADMIN", "MANAGER"],
    requiredPermissions: [],
    allowedEnvironments: ["development", "staging", "production"],
    dependencies: ["ai.mascot", "ai.infrastructure"],
    linkedRouteIds: [],
    testStatus: "PASSED",
    approvalStatus: "APPROVED",
    isProtectedCritical: false,
  },
  {
    flagKey: "ai.workforce",
    name: "Autonomous AI Workforce",
    description: "Multi-agent autonomous workforce scheduling and execution.",
    module: "ai",
    vertical: "ai",
    status: "ACTIVE",
    accessScope: "AUTHENTICATED",
    allowedRoles: ["ADMIN", "SUPER_ADMIN"],
    requiredPermissions: [],
    allowedEnvironments: ["development", "staging", "production"],
    dependencies: ["ai.infrastructure"],
    linkedRouteIds: [],
    testStatus: "PASSED",
    approvalStatus: "APPROVED",
    isProtectedCritical: false,
  },
  {
    flagKey: "whatsapp.core",
    name: "WhatsApp Business Messaging Core",
    description: "WhatsApp Cloud API webhook, inbox, and template dispatch.",
    module: "whatsapp",
    vertical: "communication",
    status: "ACTIVE",
    accessScope: "AUTHENTICATED",
    allowedRoles: [],
    requiredPermissions: [],
    allowedEnvironments: ["development", "staging", "production"],
    dependencies: [],
    linkedRouteIds: [],
    testStatus: "PASSED",
    approvalStatus: "APPROVED",
    isProtectedCritical: false,
  },
  {
    flagKey: "ai.whatsapp",
    name: "Autonomous WhatsApp AI Sales Agent",
    description: "24/7 WhatsApp AI sales automation requiring Business Pro+.",
    module: "whatsapp",
    vertical: "communication",
    status: "ACTIVE",
    accessScope: "SELECTED_PLANS",
    allowedRoles: [],
    requiredPermissions: [],
    allowedEnvironments: ["development", "staging", "production"],
    requiredPlanTier: "Business Pro",
    requiredSubscriptionGate: "whatsAppAi",
    dependencies: ["ai.infrastructure", "whatsapp.core"],
    linkedRouteIds: [],
    testStatus: "PASSED",
    approvalStatus: "APPROVED",
    isProtectedCritical: false,
  },
  {
    flagKey: "pos.core",
    name: "Point of Sale Core",
    description: "Core POS shift sessions, checkout, and receipt printing.",
    module: "pos",
    vertical: "commerce",
    status: "ACTIVE",
    accessScope: "AUTHENTICATED",
    allowedRoles: [],
    requiredPermissions: [],
    allowedEnvironments: ["development", "staging", "production"],
    dependencies: [],
    linkedRouteIds: [],
    testStatus: "PASSED",
    approvalStatus: "APPROVED",
    isProtectedCritical: false,
  },
  {
    flagKey: "pos.kds",
    name: "Kitchen Display System (KDS)",
    description: "Live kitchen station ticket routing and order fulfillment.",
    module: "pos",
    vertical: "restaurant",
    status: "ACTIVE",
    accessScope: "AUTHENTICATED",
    allowedRoles: [],
    requiredPermissions: [],
    allowedEnvironments: ["development", "staging", "production"],
    dependencies: ["pos.core"],
    linkedRouteIds: [],
    testStatus: "PASSED",
    approvalStatus: "APPROVED",
    isProtectedCritical: false,
  },
  {
    flagKey: "pos.offline_sync",
    name: "Desktop & Mobile Offline Sync Engine",
    description: "Offline grant provisioning, pull/push delta sync, and conflict resolution.",
    module: "sync",
    vertical: "platform",
    status: "ACTIVE",
    accessScope: "AUTHENTICATED",
    allowedRoles: [],
    requiredPermissions: [],
    allowedEnvironments: ["development", "staging", "production"],
    dependencies: ["pos.core"],
    linkedRouteIds: [],
    testStatus: "PASSED",
    approvalStatus: "APPROVED",
    isProtectedCritical: false,
  },
  {
    flagKey: "education.core",
    name: "Education & School OS Core",
    description: "Academic terms, classrooms, students, and educators.",
    module: "education",
    vertical: "education",
    status: "ACTIVE",
    accessScope: "AUTHENTICATED",
    allowedRoles: [],
    requiredPermissions: [],
    allowedEnvironments: ["development", "staging", "production"],
    dependencies: [],
    linkedRouteIds: [],
    testStatus: "PASSED",
    approvalStatus: "APPROVED",
    isProtectedCritical: false,
  },
  {
    flagKey: "education.parent_portal",
    name: "School Parent Portal",
    description: "Parent fees, attendance, report cards, and messaging.",
    module: "education",
    vertical: "education",
    status: "ACTIVE",
    accessScope: "AUTHENTICATED",
    allowedRoles: [],
    requiredPermissions: [],
    allowedEnvironments: ["development", "staging", "production"],
    dependencies: ["education.core"],
    linkedRouteIds: [],
    testStatus: "PASSED",
    approvalStatus: "APPROVED",
    isProtectedCritical: false,
  },
  {
    flagKey: "education.student_portal",
    name: "School Student Portal",
    description: "Student dashboard, coursework, assignments, and exams.",
    module: "education",
    vertical: "education",
    status: "ACTIVE",
    accessScope: "AUTHENTICATED",
    allowedRoles: [],
    requiredPermissions: [],
    allowedEnvironments: ["development", "staging", "production"],
    dependencies: ["education.core"],
    linkedRouteIds: [],
    testStatus: "PASSED",
    approvalStatus: "APPROVED",
    isProtectedCritical: false,
  },
  {
    flagKey: "education.parent_ai",
    name: "Parent AI Companion",
    description: "AI learning progress insights for parents.",
    module: "education",
    vertical: "education",
    status: "ACTIVE",
    accessScope: "AUTHENTICATED",
    allowedRoles: ["PARENT", "ADMIN", "SUPER_ADMIN"],
    requiredPermissions: [],
    allowedEnvironments: ["development", "staging", "production"],
    dependencies: ["education.parent_portal", "ai.infrastructure"],
    linkedRouteIds: [],
    testStatus: "PASSED",
    approvalStatus: "APPROVED",
    isProtectedCritical: false,
  },
  {
    flagKey: "education.student_ai",
    name: "Socratic Student AI Tutor",
    description: "Guided AI tutoring inside student portals.",
    module: "education",
    vertical: "education",
    status: "ACTIVE",
    accessScope: "AUTHENTICATED",
    allowedRoles: ["STUDENT", "JUNIOR", "SENIOR", "SOPHOMORE", "FRESHMAN", "ADMIN", "SUPER_ADMIN"],
    requiredPermissions: [],
    allowedEnvironments: ["development", "staging", "production"],
    dependencies: ["education.student_portal", "ai.infrastructure"],
    linkedRouteIds: [],
    testStatus: "PASSED",
    approvalStatus: "APPROVED",
    isProtectedCritical: false,
  },
  {
    flagKey: "ghuba.core",
    name: "Ghuba Marketplace Core",
    description: "Marketplace catalog, storefront discovery, and multi-seller checkout.",
    module: "ghuba",
    vertical: "marketplace",
    status: "ACTIVE",
    accessScope: "PUBLIC",
    allowedRoles: [],
    requiredPermissions: [],
    allowedEnvironments: ["development", "staging", "production"],
    dependencies: [],
    linkedRouteIds: [],
    testStatus: "PASSED",
    approvalStatus: "APPROVED",
    isProtectedCritical: false,
  },
  {
    flagKey: "ghuba.rider",
    name: "Ghuba Rider Logistics Network",
    description: "Rider onboarding, live dispatch claims, and delivery tracking.",
    module: "ghuba",
    vertical: "logistics",
    status: "ACTIVE",
    accessScope: "AUTHENTICATED",
    allowedRoles: ["RIDER", "ADMIN", "SUPER_ADMIN", "GHUBA_ADMIN"],
    requiredPermissions: [],
    allowedEnvironments: ["development", "staging", "production"],
    dependencies: ["ghuba.core"],
    linkedRouteIds: [],
    testStatus: "PASSED",
    approvalStatus: "APPROVED",
    isProtectedCritical: false,
  },
  {
    flagKey: "commerce.website_builder",
    name: "Visual Storefront Website Builder",
    description: "Live theme editor, page overrides, and draft/publish pipeline.",
    module: "website-builder",
    vertical: "commerce",
    status: "ACTIVE",
    accessScope: "AUTHENTICATED",
    allowedRoles: ["ADMIN", "SUPER_ADMIN", "MANAGER"],
    requiredPermissions: [],
    allowedEnvironments: ["development", "staging", "production"],
    dependencies: ["commerce.core"],
    linkedRouteIds: [],
    testStatus: "PASSED",
    approvalStatus: "APPROVED",
    isProtectedCritical: false,
  },
  {
    flagKey: "commerce.core",
    name: "Commerce & Storefront Core",
    description: "Base tenant storefront, catalog, orders, and checkout.",
    module: "commerce",
    vertical: "commerce",
    status: "ACTIVE",
    accessScope: "PUBLIC",
    allowedRoles: [],
    requiredPermissions: [],
    allowedEnvironments: ["development", "staging", "production"],
    dependencies: [],
    linkedRouteIds: [],
    testStatus: "PASSED",
    approvalStatus: "APPROVED",
    isProtectedCritical: false,
  },
];
