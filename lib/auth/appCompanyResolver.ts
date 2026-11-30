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

  const [
    userRecord,
    ownedCompanies,
    staffMemberships,
    agentMemberships,
    educatorMemberships,
    headTeacherMemberships,
    driverMemberships,
    doctorMemberships,
    hostelStaffMemberships,
    propertyOwnerMemberships,
  ] = await Promise.all([
    prisma.user
      .findUnique({
        where: { id: userId },
        select: { companyId: true },
      })
      .catch(() => null),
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
        where: { userId, employmentStatus: { notIn: ["TERMINATED", "SUSPENDED", "RESIGNED"] as any } },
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
    prisma.educator
      .findMany({
        where: { userId },
        include: { Company: { select: APP_COMPANY_SELECT } },
        take: 25,
      })
      .catch(() => []),
    prisma.headTeacher
      .findMany({
        where: { userId },
        include: { Company: { select: APP_COMPANY_SELECT } },
        take: 25,
      })
      .catch(() => []),
    prisma.transportDriver
      .findMany({
        where: { userId, status: { not: "SUSPENDED" } },
        include: { company: { select: APP_COMPANY_SELECT } },
        take: 25,
      })
      .catch(() => []),
    prisma.doctor
      .findMany({
        where: { userId },
        include: { Company: { select: APP_COMPANY_SELECT } },
        take: 25,
      })
      .catch(() => []),
    prisma.hostelStaff
      .findMany({
        where: { userId },
        include: { company: { select: APP_COMPANY_SELECT } },
        take: 25,
      })
      .catch(() => []),
    prisma.propertyOwner
      .findMany({
        where: { userId, isActive: true },
        select: { companyId: true },
        take: 25,
      })
      .catch(() => []),
  ]);

  if (userRecord?.companyId && !byId.has(userRecord.companyId)) {
    const directCompany = await prisma.company
      .findUnique({
        where: { id: userRecord.companyId },
        select: APP_COMPANY_SELECT,
      })
      .catch(() => null);
    if (directCompany) addRaw(directCompany);
  }

  for (const c of ownedCompanies) addRaw(c);
  for (const s of staffMemberships) addRaw((s as any)?.company);
  for (const a of agentMemberships) addRaw((a as any)?.company);
  for (const e of educatorMemberships) addRaw((e as any)?.Company);
  for (const h of headTeacherMemberships) addRaw((h as any)?.Company);
  for (const d of driverMemberships) addRaw((d as any)?.company);
  for (const doc of doctorMemberships) addRaw((doc as any)?.Company);
  for (const hs of hostelStaffMemberships) addRaw((hs as any)?.company);

  const missingOwnerCompanyIds = propertyOwnerMemberships
    .map((po) => po.companyId)
    .filter((cid) => cid && !byId.has(cid));
  if (missingOwnerCompanyIds.length > 0) {
    const ownerCompanies = await prisma.company
      .findMany({
        where: { id: { in: missingOwnerCompanyIds }, deletedAt: null },
        select: APP_COMPANY_SELECT,
      })
      .catch(() => []);
    for (const oc of ownerCompanies) addRaw(oc);
  }

  const companies = Array.from(byId.values());
  const primaryCompany =
    (preferredCompanyId && byId.get(preferredCompanyId)) || companies[0] || null;

  return { primaryCompany, companies };
}
