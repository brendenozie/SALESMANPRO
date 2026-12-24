/**
 * lib/auth/tenantRecords.ts
 *
 * Ownership checks for record ids that arrive in a request. `withApiHandler` authorizes the company;
 * it cannot know whether an id in the path or body belongs to that company. Check those here before
 * reading, changing or linking to the record.
 */
import { Prisma } from "@prisma/client";
import prisma from "@/server/db/prismadb";
import { isUnset } from "@/lib/isUnset";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { normalizeRole } from "@/lib/auth/authorization";

/** Models with no `companyId` of their own, and how each reaches its company. */
const COMPANY_PATH: Record<string, (companyId: string) => object> = {
  lesson: (companyId) => ({ module: { companyId } }),
  hostelRoom: (companyId) => ({ block: { companyId } }),
  hostelAllocation: (companyId) => ({ room: { block: { companyId } } }),
  hostelMaintenanceRequest: (companyId) => ({ room: { block: { companyId } } }),
  company: (companyId) => ({ id: companyId }),
  property: (companyId) => ({ location: { companyId } }),
  transportAssignment: (companyId) => ({ route: { companyId } }),
  eventTicketAttendee: (companyId) => ({ event: { companyId } }),
  eventTicket: (companyId) => ({ event: { companyId } }),
  eventTicketPurchase: (companyId) => ({ event: { companyId } }),
  eventRegistration: (companyId) => ({ event: { companyId } }),
  projectMember: (companyId) => ({ project: { companyId } }),
  leadTask: (companyId) => ({ lead: { companyId } }),
  // Same rule as clinicPatientWhere in lib/healthcare/patients.ts.
  patient: (companyId) => ({ OR: [{ user: { companyId } }, { appointments: { some: { companyId } } }] }),
  deliveryBid: (companyId) => ({ deliveryRequest: { companyId } }),
  user: (companyId) => ({
    OR: [{ companyId }, { staffProfile: { is: { companyId } } }, { salesAgentProfile: { some: { companyId } } },
      { consumerProfile: { some: { companyId } } }, { clientProfile: { some: { companyId } } },
      { Student: { some: { companyId } } }, { Parent: { some: { companyId } } },
    ],
  }),
  // The platform's own categories have no company and are open to all.
  productCategory: (companyId) => ({ OR: [{ companyId }, ...isUnset("companyId").OR] }),
  orderItem: (companyId) => ({ order: { companyId } }),
  courseAssignmentQuestion: (companyId) => ({ assignment: { companyId } }),
  examQuestion: (companyId) => ({ exam: { companyId } }),
  examSubmission: (companyId) => ({ exam: { companyId } }),
  studentFeeRecord: (companyId) => ({ student: { companyId } }),
  courseMaterial: (companyId) => ({ course: { companyId } }),
  // The store's own branches, those it is linked to, and shared places. A shared place belongs to nobody and
  // sits in the country and city tree. A branch saved without `companyId` has a link but no place in the tree.
  location: (companyId) => ({
    OR: [
      { companyId },
      { CompanyLocation: { some: { companyId } } },
      {
        AND: [
          isUnset("companyId"),
          { OR: [{ CompanyLocation: { none: {} } }, { children: { some: {} } }, { parentId: { not: null } }] },
        ],
      },
    ],
  }),
};

const modelMeta = (model: string) =>
  Prisma.dmmf.datamodel.models.find((m) => m.name.toLowerCase() === model.toLowerCase());

export function companyWhere(model: string, companyId: string): object {
  const path = COMPANY_PATH[model]?.(companyId);
  if (path) return path;
  // Without a path the check would mean nothing, so fail loudly.
  if (!modelMeta(model)?.fields.some((f) => f.name === "companyId")) throw new Error(`No company path for model ${model}`);
  return { companyId };
}

/** True when every id is a record of this company. Empty values are skipped, so optional links can be passed as they are. */
export async function ownsRecords(
  companyId: string | null | undefined,
  model: string,
  ids: unknown,
): Promise<boolean> {
  const list = Array.from(new Set((Array.isArray(ids) ? ids : [ids]).filter((id) => id !== undefined && id !== null && id !== "")));
  if (list.length === 0) return true;
  if (!companyId || !list.every((id) => typeof id === "string" && isValidObjectId(id))) return false;
  const count = await (prisma as any)[model].count({
    where: { AND: [{ id: { in: list } }, companyWhere(model, companyId)] },
  });
  return count === list.length;
}

/** The first model whose ids are not all this company's records, or null when every link is safe. */
export async function findForeignLink(
  companyId: string | null | undefined,
  links: Record<string, unknown>,
): Promise<string | null> {
  const names = Object.keys(links);
  const owned = await Promise.all(names.map((model) => ownsRecords(companyId, model, links[model])));
  const index = owned.indexOf(false);
  return index === -1 ? null : names[index];
}

/** Every value stored under `key` in a JSON body. `id` counts only at the top level, where it names the record. */
function valuesOf(key: string, value: unknown, depth = 0): unknown[] {
  if (!value || typeof value !== "object" || depth > 6) return [];
  if (Array.isArray(value)) return value.flatMap((item) => valuesOf(key, item, depth + 1));
  const record = value as Record<string, unknown>;
  const nested = key === "id" ? [] : Object.values(record).flatMap((item) => valuesOf(key, item, depth + 1));
  return [record[key], ...nested].flat();
}

/**
 * For `withApiHandler({ companyRecords })`: the first request field that names another company's record, or null.
 * Values that are not record ids ("all", "") are left for the handler to judge.
 */
export async function findForeignRequestId(
  companyId: string | null | undefined,
  records: Record<string, string | string[]>,
  sources: unknown[],
): Promise<string | null> {
  const checks = await Promise.all(
    Object.entries(records).map(async ([key, model]) => {
      const ids = Array.from(new Set(sources.flatMap((s) => valuesOf(key, s)))).filter(
        (id): id is string => typeof id === "string" && isValidObjectId(id),
      );
      const owned = await Promise.all(
        ids.map(async (id) => (await Promise.all([model].flat().map((m) => ownsRecords(companyId, m, id)))).some(Boolean)),
      );
      return owned.every(Boolean) ? null : key;
    }),
  );
  return checks.find(Boolean) ?? null;
}

const MANAGED_FIELDS = new Set(["id", "companyId", "createdAt", "updatedAt", "deletedAt"]);

/**
 * The plain columns of `model` present in a request body, for handlers that save the body as it comes.
 * Leaves out nested relation writes, record links and the company, any of which could reach another
 * account or company. Name a link in `links` to keep it, after checking it with `findForeignLink`.
 */
export function writableFields(model: string, body: unknown, links: string[] = []): Record<string, any> {
  const meta = modelMeta(model);
  const input = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  const fields = (meta?.fields || []).filter(
    (f) => f.kind !== "object" && !f.isId && !MANAGED_FIELDS.has(f.name) && (!/Ids?$/.test(f.name) || links.includes(f.name)),
  );
  return Object.fromEntries(fields.filter((f) => input[f.name] !== undefined).map((f) => [f.name, input[f.name]]));
}

const MEMBER_ROLES = new Set(["USER", "CONSUMER", "CLIENT", "STUDENT", "PARENT", "PATIENT"]); // whose login staff may manage

/**
 * Whether a customer, student or trainer form may change this account's sign-in email. Such a form must
 * not reach an owner's, admin's or another company's login, because the email controls password reset.
 */
export async function mayEditLogin(
  companyId: string | null | undefined,
  user: { id: string; role?: string | null; companyId?: string | null },
  extraRoles: string[] = [],
): Promise<boolean> {
  const role = normalizeRole(user.role);
  if (!companyId || (user.companyId && user.companyId !== companyId)) return false;
  if (!MEMBER_ROLES.has(role) && !extraRoles.includes(role)) return false;
  // A customer with no home company may also be a customer elsewhere.
  const elsewhere = { userId: user.id, companyId: { not: companyId } };
  const [owned, client, consumer] = await Promise.all([
    prisma.company.count({ where: { userId: user.id } }),
    prisma.client.count({ where: elsewhere }),
    prisma.consumer.count({ where: elsewhere }),
  ]);
  return owned + client + consumer === 0;
}
