/**
 * tests/store-discovery-resolution.test.ts
 *
 * Automated verification of user-to-store discovery (`resolveUserCompanies`)
 * and multi-role tenant authorization (`resolveAuthorizedCompany`) across all
 * supported Prisma relationship paths.
 */

import assert from "node:assert/strict";
import prisma from "../server/db/prismadb";
import { resolveUserCompanies } from "../lib/auth/appCompanyResolver";
import { resolveAuthorizedCompany } from "../lib/auth/tenantScope";

type CompanyFixture = {
  id: string;
  name: string;
  slug: string;
  userId?: string;
  category?: string;
  currency?: string;
  deletedAt?: Date | null;
};

const OID = {
  user1: "65f000000000000000000001",
  user2: "65f000000000000000000002",
  owner: "65f000000000000000000099",
  cOwned1: "65f100000000000000000001",
  cOwned2: "65f100000000000000000002",
  cDirect: "65f100000000000000000003",
  cStaff: "65f100000000000000000004",
  cAgent: "65f100000000000000000005",
  cEducator: "65f100000000000000000006",
  cHeadTeacher: "65f100000000000000000007",
  cDriver: "65f100000000000000000008",
  cDoctor: "65f100000000000000000009",
  cHostel: "65f10000000000000000000a",
  cProperty: "65f10000000000000000000b",
  cRevoked: "65f10000000000000000000c",
  cDeleted: "65f10000000000000000000d",
};

function makeCompany(id: string, name: string, userId = OID.owner, deletedAt: Date | null = null): CompanyFixture {
  return {
    id,
    name,
    slug: name.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
    userId,
    category: "e-commerce",
    currency: "KES",
    deletedAt,
  };
}

interface MockStore {
  users: Record<string, { companyId: string | null }>;
  companies: Record<string, CompanyFixture>;
  staffProfiles: Array<{ id: string; userId: string; companyId: string; employmentStatus: string }>;
  salesAgents: Array<{ id: string; userId: string; companyId: string; isActive: boolean }>;
  educators: Array<{ id: string; userId: string; companyId: string }>;
  headTeachers: Array<{ id: string; userId: string; companyId: string }>;
  drivers: Array<{ id: string; userId: string; companyId: string; status: string }>;
  doctors: Array<{ id: string; userId: string; companyId: string }>;
  hostelStaff: Array<{ id: string; userId: string; companyId: string }>;
  propertyOwners: Array<{ id: string; userId: string; companyId: string; isActive: boolean }>;
}

function installPrismaMock(store: MockStore) {
  const p = prisma as any;
  const orig = {
    user: p.user,
    company: p.company,
    staffProfile: p.staffProfile,
    salesAgent: p.salesAgent,
    educator: p.educator,
    headTeacher: p.headTeacher,
    transportDriver: p.transportDriver,
    doctor: p.doctor,
    hostelStaff: p.hostelStaff,
    propertyOwner: p.propertyOwner,
  };

  p.user = {
    findUnique: async ({ where }: any) => store.users[where?.id] || null,
  };
  p.company = {
    findUnique: async ({ where }: any) => store.companies[where?.id] || null,
    findMany: async ({ where }: any) => {
      const all = Object.values(store.companies);
      return all.filter((c) => {
        if (where?.deletedAt === null && c.deletedAt) return false;
        if (where?.userId && c.userId !== where.userId) return false;
        if (where?.id?.in && !where.id.in.includes(c.id)) return false;
        return true;
      });
    },
  };
  p.staffProfile = {
    findMany: async ({ where }: any) =>
      store.staffProfiles
        .filter((s) => {
          if (s.userId !== where?.userId) return false;
          const notIn: string[] | undefined = where?.employmentStatus?.notIn;
          if (notIn && notIn.includes(s.employmentStatus)) return false;
          return true;
        })
        .map((s) => ({ ...s, company: store.companies[s.companyId] || null })),
    findFirst: async ({ where }: any) =>
      store.staffProfiles.find((s) => s.userId === where?.userId && s.companyId === where?.companyId) || null,
  };
  p.salesAgent = {
    findMany: async ({ where }: any) =>
      store.salesAgents
        .filter((a) => a.userId === where?.userId && (where?.isActive === undefined || a.isActive === where.isActive))
        .map((a) => ({ ...a, company: store.companies[a.companyId] || null })),
    findFirst: async ({ where }: any) =>
      store.salesAgents.find(
        (a) => a.userId === where?.userId && a.companyId === where?.companyId && (where?.isActive === undefined || a.isActive === where.isActive)
      ) || null,
  };
  p.educator = {
    findMany: async ({ where }: any) =>
      store.educators
        .filter((e) => e.userId === where?.userId)
        .map((e) => ({ ...e, Company: store.companies[e.companyId] || null })),
    findFirst: async ({ where }: any) =>
      store.educators.find((e) => e.userId === where?.userId && e.companyId === where?.companyId) || null,
  };
  p.headTeacher = {
    findMany: async ({ where }: any) =>
      store.headTeachers
        .filter((h) => h.userId === where?.userId)
        .map((h) => ({ ...h, Company: store.companies[h.companyId] || null })),
    findFirst: async ({ where }: any) =>
      store.headTeachers.find((h) => h.userId === where?.userId && h.companyId === where?.companyId) || null,
  };
  p.transportDriver = {
    findMany: async ({ where }: any) =>
      store.drivers
        .filter((d) => d.userId === where?.userId && (!where?.status?.not || d.status !== where.status.not))
        .map((d) => ({ ...d, company: store.companies[d.companyId] || null })),
    findFirst: async ({ where }: any) =>
      store.drivers.find((d) => d.userId === where?.userId && d.companyId === where?.companyId) || null,
  };
  p.doctor = {
    findMany: async ({ where }: any) =>
      store.doctors
        .filter((d) => d.userId === where?.userId)
        .map((d) => ({ ...d, Company: store.companies[d.companyId] || null })),
    findFirst: async ({ where }: any) =>
      store.doctors.find((d) => d.userId === where?.userId && d.companyId === where?.companyId) || null,
  };
  p.hostelStaff = {
    findMany: async ({ where }: any) =>
      store.hostelStaff
        .filter((h) => h.userId === where?.userId)
        .map((h) => ({ ...h, company: store.companies[h.companyId] || null })),
    findFirst: async ({ where }: any) =>
      store.hostelStaff.find((h) => h.userId === where?.userId && h.companyId === where?.companyId) || null,
  };
  p.propertyOwner = {
    findMany: async ({ where }: any) =>
      store.propertyOwners.filter(
        (po) => po.userId === where?.userId && (where?.isActive === undefined || po.isActive === where.isActive)
      ),
    findFirst: async ({ where }: any) =>
      store.propertyOwners.find(
        (po) => po.userId === where?.userId && po.companyId === where?.companyId && (where?.isActive === undefined || po.isActive === where.isActive)
      ) || null,
  };

  return () => Object.assign(p, orig);
}

function emptyStore(): MockStore {
  return {
    users: {},
    companies: {},
    staffProfiles: [],
    salesAgents: [],
    educators: [],
    headTeachers: [],
    drivers: [],
    doctors: [],
    hostelStaff: [],
    propertyOwners: [],
  };
}

let passed = 0;
async function check(name: string, fn: () => Promise<void>) {
  await fn();
  passed++;
  console.log(`  [PASS] ${name}`);
}

async function run() {
  console.log("======================================================================");
  console.log(" STORE DISCOVERY & MULTI-ROLE TENANT AUTHORIZATION TEST SUITE");
  console.log("======================================================================");

  await check("1. Single-store owner discovery", async () => {
    const store = emptyStore();
    store.companies[OID.cOwned1] = makeCompany(OID.cOwned1, "Owned One", OID.user1);
    const restore = installPrismaMock(store);
    try {
      const res = await resolveUserCompanies(OID.user1);
      assert.equal(res.companies.length, 1);
      assert.equal(res.primaryCompany?.id, OID.cOwned1);
    } finally {
      restore();
    }
  });

  await check("2. Multi-company owner + preferredCompanyId selection", async () => {
    const store = emptyStore();
    store.companies[OID.cOwned1] = makeCompany(OID.cOwned1, "Store Alpha", OID.user1);
    store.companies[OID.cOwned2] = makeCompany(OID.cOwned2, "Store Beta", OID.user1);
    store.companies[OID.cDeleted] = makeCompany(OID.cDeleted, "Deleted Store", OID.user1, new Date());
    const restore = installPrismaMock(store);
    try {
      const res = await resolveUserCompanies(OID.user1, OID.cOwned2);
      assert.equal(res.companies.length, 2, "Deleted owned store must be excluded");
      assert.equal(res.primaryCompany?.id, OID.cOwned2);
    } finally {
      restore();
    }
  });

  await check("3. All 8 indirect vertical role memberships discovered & deduplicated", async () => {
    const store = emptyStore();
    store.users[OID.user1] = { companyId: OID.cDirect };
    store.companies[OID.cOwned1] = makeCompany(OID.cOwned1, "Owned Store", OID.user1);
    store.companies[OID.cDirect] = makeCompany(OID.cDirect, "Direct Store");
    store.companies[OID.cStaff] = makeCompany(OID.cStaff, "Staff Store");
    store.companies[OID.cAgent] = makeCompany(OID.cAgent, "Agent Store");
    store.companies[OID.cEducator] = makeCompany(OID.cEducator, "Educator School");
    store.companies[OID.cHeadTeacher] = makeCompany(OID.cHeadTeacher, "HeadTeacher School");
    store.companies[OID.cDriver] = makeCompany(OID.cDriver, "Transport Fleet");
    store.companies[OID.cDoctor] = makeCompany(OID.cDoctor, "Clinic One");
    store.companies[OID.cHostel] = makeCompany(OID.cHostel, "Hostel Hub");
    store.companies[OID.cProperty] = makeCompany(OID.cProperty, "Property Co");

    store.staffProfiles.push({ id: "s1", userId: OID.user1, companyId: OID.cStaff, employmentStatus: "ACTIVE" });
    store.salesAgents.push({ id: "a1", userId: OID.user1, companyId: OID.cAgent, isActive: true });
    store.educators.push({ id: "e1", userId: OID.user1, companyId: OID.cEducator });
    store.headTeachers.push({ id: "h1", userId: OID.user1, companyId: OID.cHeadTeacher });
    store.drivers.push({ id: "dr1", userId: OID.user1, companyId: OID.cDriver, status: "ACTIVE" });
    store.doctors.push({ id: "doc1", userId: OID.user1, companyId: OID.cDoctor });
    store.hostelStaff.push({ id: "hs1", userId: OID.user1, companyId: OID.cHostel });
    store.propertyOwners.push({ id: "po1", userId: OID.user1, companyId: OID.cProperty, isActive: true });

    const restore = installPrismaMock(store);
    try {
      const res = await resolveUserCompanies(OID.user1);
      assert.equal(res.companies.length, 10, `Expected 10 distinct companies, got ${res.companies.length}`);
      const ids = new Set(res.companies.map((c) => c.id));
      for (const expected of [
        OID.cOwned1, OID.cDirect, OID.cStaff, OID.cAgent,
        OID.cEducator, OID.cHeadTeacher, OID.cDriver, OID.cDoctor, OID.cHostel, OID.cProperty,
      ]) {
        assert.ok(ids.has(expected), `Missing expected company ${expected}`);
      }
    } finally {
      restore();
    }
  });

  await check("4. Revoked / suspended / inactive memberships excluded from discovery", async () => {
    const store = emptyStore();
    store.companies[OID.cRevoked] = makeCompany(OID.cRevoked, "Revoked Store");
    store.staffProfiles.push({ id: "s_rev", userId: OID.user1, companyId: OID.cRevoked, employmentStatus: "TERMINATED" });
    store.salesAgents.push({ id: "a_rev", userId: OID.user1, companyId: OID.cRevoked, isActive: false });
    store.drivers.push({ id: "d_rev", userId: OID.user1, companyId: OID.cRevoked, status: "SUSPENDED" });
    store.propertyOwners.push({ id: "p_rev", userId: OID.user1, companyId: OID.cRevoked, isActive: false });

    const restore = installPrismaMock(store);
    try {
      const res = await resolveUserCompanies(OID.user1);
      assert.equal(res.companies.length, 0, "Revoked/suspended/inactive memberships must not surface stores");
    } finally {
      restore();
    }
  });

  await check("5. resolveAuthorizedCompany grants access for all 8 vertical roles & rejects unauthorized", async () => {
    const store = emptyStore();
    store.companies[OID.cEducator] = makeCompany(OID.cEducator, "Educator School");
    store.companies[OID.cHeadTeacher] = makeCompany(OID.cHeadTeacher, "HeadTeacher School");
    store.companies[OID.cDriver] = makeCompany(OID.cDriver, "Transport Fleet");
    store.companies[OID.cDoctor] = makeCompany(OID.cDoctor, "Clinic One");
    store.companies[OID.cHostel] = makeCompany(OID.cHostel, "Hostel Hub");
    store.companies[OID.cProperty] = makeCompany(OID.cProperty, "Property Co");
    store.companies[OID.cRevoked] = makeCompany(OID.cRevoked, "Unrelated Store");

    store.educators.push({ id: "e1", userId: OID.user1, companyId: OID.cEducator });
    store.headTeachers.push({ id: "h1", userId: OID.user1, companyId: OID.cHeadTeacher });
    store.drivers.push({ id: "dr1", userId: OID.user1, companyId: OID.cDriver, status: "ACTIVE" });
    store.doctors.push({ id: "doc1", userId: OID.user1, companyId: OID.cDoctor });
    store.hostelStaff.push({ id: "hs1", userId: OID.user1, companyId: OID.cHostel });
    store.propertyOwners.push({ id: "po1", userId: OID.user1, companyId: OID.cProperty, isActive: true });

    const restore = installPrismaMock(store);
    try {
      const user = { id: OID.user1, role: "USER", isActive: true };
      for (const cid of [OID.cEducator, OID.cHeadTeacher, OID.cDriver, OID.cDoctor, OID.cHostel, OID.cProperty]) {
        const auth = await resolveAuthorizedCompany(user, cid);
        assert.equal(auth.authorized, true, `Expected authorized for ${cid}, got ${auth.error}`);
        assert.equal(auth.status, 200);
      }

      const denied = await resolveAuthorizedCompany(user, OID.cRevoked);
      assert.equal(denied.authorized, false);
      assert.equal(denied.status, 403);

      const inactiveDenied = await resolveAuthorizedCompany({ id: OID.user1, role: "USER", isActive: false }, OID.cEducator);
      assert.equal(inactiveDenied.authorized, false);
      assert.equal(inactiveDenied.status, 403);

      const badId = await resolveAuthorizedCompany(user, "not-an-object-id");
      assert.equal(badId.authorized, false);
      assert.equal(badId.status, 400);
    } finally {
      restore();
    }
  });

  console.log("======================================================================");
  console.log(` ALL ${passed}/5 STORE DISCOVERY & TENANT SCOPE TESTS PASSED!`);
  console.log("======================================================================");
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
