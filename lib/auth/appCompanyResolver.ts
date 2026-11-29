import prisma from "@/server/db/prismadb";

export const APP_COMPANY_SELECT = {
  id: true,
  name: true,
  slug: true,
  category: true,
  companyCategory: { select: { name: true } },
  currency: true,
  logoUrl: true,
  address: true,
  contactPhone: true,
  contactEmail: true,
  deletedAt: true,
  subscriptionCompanies: {
    orderBy: { createdAt: "desc" as const },
    take: 1,
    select: {
      status: true,
      renewalDate: true,
      trialEndsAt: true,
      billingCycle: true,
      plan: {
        select: {
          id: true,
          name: true,
          category: true,
        },
      },
    },
  },
} as const;

export interface SerializedAppCompany {
  id: string;
  name: string;
  slug: string;
  category: string;
  currency: string;
  logoUrl: string | null;
  address: string | null;
  contactPhone: string | null;
  contactEmail: string | null;
  status: string;
  subscription: {
    isActive: boolean;
    status: string;
    renewalDate: string | null;
    trialEndsAt: string | null;
    billingCycle: string | null;
    plan: {
      id: string;
      name: string;
      category?: string | null;
    } | null;
  };
}

export function serializeAppCompany(comp: any): SerializedAppCompany | null {
  if (!comp) return null;

  const latestSub = Array.isArray(comp.subscriptionCompanies)
    ? comp.subscriptionCompanies[0] || null
    : comp.subscription && typeof comp.subscription === "object"
      ? comp.subscription
      : null;

  const subStatus = String(latestSub?.status || "INACTIVE").toUpperCase();
  const renewalIso = latestSub?.renewalDate
    ? new Date(latestSub.renewalDate).toISOString()
    : null;
  const trialIso = latestSub?.trialEndsAt
    ? new Date(latestSub.trialEndsAt).toISOString()
    : null;

  const isActive =
    typeof latestSub?.isActive === "boolean"
      ? latestSub.isActive
      : subStatus === "ACTIVE" ||
        subStatus === "TRIALING" ||
        (!!renewalIso && new Date(renewalIso) > new Date()) ||
        (!!trialIso && new Date(trialIso) > new Date());

  return {
    id: comp.id,
    name: comp.name,
    slug: comp.slug,
    category: comp.category || comp.companyCategory?.name || "e-commerce",
    currency: comp.currency || "KES",
    logoUrl: comp.logoUrl || null,
    address: comp.address || null,
    contactPhone: comp.contactPhone || null,
    contactEmail: comp.contactEmail || null,
    status: comp.deletedAt ? "INACTIVE" : comp.status || "ACTIVE",
    subscription: latestSub
      ? {
          isActive,
          status: subStatus,
          renewalDate: renewalIso,
          trialEndsAt: trialIso,
          billingCycle: latestSub.billingCycle || null,
          plan: latestSub.plan
            ? {
                id: latestSub.plan.id,
                name: latestSub.plan.name,
                category: latestSub.plan.category || null,
              }
            : null,
        }
      : {
          isActive: false,
          status: "INACTIVE",
          renewalDate: null,
          trialEndsAt: null,
          billingCycle: null,
          plan: null,
        },
  };
}

export async function resolveUserCompanies(
  userId: string,
  preferredCompanyId?: string | null,
): Promise<{
  primaryCompany: SerializedAppCompany | null;
  companies: SerializedAppCompany[];
}> {
  const byId = new Map<string, SerializedAppCompany>();

  const addRaw = (raw: any) => {
    const serialized = serializeAppCompany(raw);
    if (serialized && !byId.has(serialized.id)) {
      byId.set(serialized.id, serialized);
    }
  };

  if (preferredCompanyId) {
    const preferred = await prisma.company
      .findUnique({
        where: { id: preferredCompanyId },
        select: APP_COMPANY_SELECT,
      })
      .catch(() => null);
    if (preferred) addRaw(preferred);
  }

  const [ownedCompanies, staffMemberships, agentMemberships] = await Promise.all([
    prisma.company
      .findMany({
        where: { userId, deletedAt: null },
        select: APP_COMPANY_SELECT,
        orderBy: { createdAt: "asc" },
        take: 50,
      })
      .catch(() => []),
    prisma.staffProfile
      .findMany({
        where: { userId, employmentStatus: "ACTIVE" },
        include: { company: { select: APP_COMPANY_SELECT } },
        take: 25,
      })
      .catch(() => []),
    prisma.salesAgent
      .findMany({
        where: { userId, isActive: true },
        include: { company: { select: APP_COMPANY_SELECT } },
        take: 25,
      })
      .catch(() => []),
  ]);

  for (const c of ownedCompanies) addRaw(c);
  for (const s of staffMemberships) addRaw((s as any)?.company);
  for (const a of agentMemberships) addRaw((a as any)?.company);

  const companies = Array.from(byId.values());
  const primaryCompany =
    (preferredCompanyId && byId.get(preferredCompanyId)) || companies[0] || null;

  return { primaryCompany, companies };
}
