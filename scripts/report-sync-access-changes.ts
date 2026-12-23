/**
 * scripts/report-sync-access-changes.ts  (read-only)
 *
 * Lists the platform admin accounts, and every change to accounts, roles, pay, payments or
 * settings that arrived through device sync before ADR-027 limited what may be uploaded.
 * It changes nothing: any write is refused by the guard below. The output holds names and
 * emails, so do not share it.
 *
 *   npm run report:sync-access
 */
import prisma from "../server/db/prismadb";
import { COLLECTION_RULES } from "../lib/sync/entityAccess";

const READS = /^(find|count|aggregate|groupBy)/;
(prisma as any).$use(async (params: any, next: any) => {
  if (!READS.test(params.action)) throw new Error(`This report only reads. Refused: ${params.model || ""} ${params.action}`);
  return next(params);
});

const PAGE = 1000;
/** Changes to a staff record that no device needs to make. */
const STAFF_ACCESS = /^(roleId|permissions|grantedPermissions|revokedPermissions|posRole|posPermissions|accessScope|assignedLocationIds|salary|bankAccount|bankCode|loginCode|codeHash|userId)$/;
const USER_ACCESS = /^(role|email|password|isActive|status|authVersion|companyId)$/;
const PLUMBING = new Set(["id", "companyId", "createdAt", "updatedAt"]);

const kindOf = (entityType: string) => entityType.replace(/^entity:/i, "").toLowerCase();
const date = (d?: Date | null) => (d ? d.toISOString().slice(0, 16).replace("T", " ") : "-");
const isAccount = (kind: string) => kind === "users" || kind === "user";
const isStaff = (kind: string) => kind === "staff" || kind === "staffprofile";

/** The part of an upload worth a look, or null for everyday records. */
function concern(kind: string, payload: any): string | null {
  const fields = Object.keys(payload && typeof payload === "object" ? payload : {}).filter((f) => !PLUMBING.has(f));
  if (isStaff(kind)) {
    const touched = fields.filter((f) => STAFF_ACCESS.test(f));
    return touched.length ? touched.join(", ") : null;
  }
  const rule = COLLECTION_RULES.get(kind);
  if (rule && rule.write !== "NEVER") return null;
  // Values are left out: they can hold passwords and keys. A role is the exception.
  const shown = fields.slice(0, 8).map((f) => (isAccount(kind) && f === "role" ? `role=${String(payload.role)}` : f));
  return shown.join(", ") || "(no fields)";
}

async function main() {
  const host = (process.env.DATABASE_URL || "").replace(/^[^@/]*\/\/([^@]*@)?/, "").split(/[/?]/)[0];
  console.log(`Reading from ${host || "the configured database"}. Nothing will be changed.\n`);

  if (!(await prisma.user.count({ where: { role: { in: ["SUPER_ADMIN", "GHUBA_ADMIN"] } } }))) {
    throw new Error("this database has no platform admin, so it is probably not the live one. Check DATABASE_URL.");
  }

  const flagged: any[] = [];
  let looked = 0;
  let first: Date | null = null;
  for (let after: string | undefined; ; ) {
    const page = await prisma.syncChangeLog.findMany({
      where: { entityType: { startsWith: "ENTITY:", mode: "insensitive" } },
      orderBy: { id: "asc" },
      take: PAGE,
      ...(after ? { cursor: { id: after }, skip: 1 } : {}),
    });
    for (const row of page) {
      const what = concern(kindOf(row.entityType), row.payload);
      if (what) flagged.push({ ...row, kind: kindOf(row.entityType), what });
    }
    looked += page.length;
    first ??= page[0]?.createdAt ?? null;
    if (page.length < PAGE) break;
    after = page[page.length - 1].id;
  }

  const touchedAccounts = new Set(flagged.filter((f) => isAccount(f.kind)).map((f) => f.entityId));
  const validIds = (ids: string[]) => [...new Set(ids)].filter((id) => /^[0-9a-f]{24}$/i.test(id));
  const staffRows = await prisma.staffProfile.findMany({
    where: { id: { in: validIds(flagged.filter((f) => isStaff(f.kind)).map((f) => f.entityId)) } },
    select: { id: true, userId: true },
  });
  const personOf = new Map<string, string | null>(staffRows.map((s) => [s.id, s.userId]));

  const admins = await prisma.user.findMany({
    where: { role: { in: ["SUPER_ADMIN", "GHUBA_ADMIN"] } },
    select: { id: true, name: true, email: true, role: true, isActive: true, createdAt: true, lastLogin: true, staffProfile: { select: { companyId: true, jobTitle: true } } },
    orderBy: { id: "asc" },
  });
  console.log(`=== Platform admins (${admins.length}). Do you know every one? ===`);
  if (admins.length) {
    console.table(
      admins.map((a) => ({
        name: a.name, email: a.email, role: a.role, active: a.isActive, created: date(a.createdAt), lastLogin: date(a.lastLogin),
        check: [touchedAccounts.has(a.id) && "CHANGED THROUGH SYNC", a.staffProfile && `also store staff (${a.staffProfile.jobTitle || "no title"})`].filter(Boolean).join("; ") || "-",
      })),
    );
  }

  console.log(`\n=== Sensitive changes sent through sync: ${flagged.length} of ${looked} uploads${first ? ` since ${date(first)}` : ""} ===`);
  if (flagged.length) {
    const people = await prisma.user.findMany({
      where: { id: { in: validIds(flagged.flatMap((f) => [f.actorId, isAccount(f.kind) ? f.entityId : personOf.get(f.entityId)]).filter(Boolean)) } },
      select: { id: true, email: true, role: true },
    });
    const stores = await prisma.company.findMany({ where: { id: { in: validIds(flagged.map((f) => f.companyId)) } }, select: { id: true, name: true } });
    const person = new Map(people.map((p) => [p.id, p]));
    const store = new Map(stores.map((s) => [s.id, s.name]));
    const serious = (f: any) => (isAccount(f.kind) && f.what.split(", ").some((x: string) => USER_ACCESS.test(x.split("=")[0]))) || isStaff(f.kind);
    const table = (rows: any[]) =>
      console.table(
        rows.map((f) => {
          const target = person.get(isAccount(f.kind) ? f.entityId : personOf.get(f.entityId) || "");
          return {
            when: date(f.createdAt), store: store.get(f.companyId) || f.companyId, record: f.kind, change: f.changeType, fields: f.what,
            account: target?.email || f.entityId, roleNow: target?.role || "-", sentAs: person.get(f.actorId)?.email || f.actorId || "-", device: f.sourceDeviceId || "-",
          };
        }),
      );
    const [first_, rest] = [flagged.filter(serious), flagged.filter((f) => !serious(f))];
    if (first_.length) {
      console.log("\nAccounts, access and pay. Ask about each one:");
      table(first_.slice(-200));
    }
    if (rest.length) {
      console.log("\nOther records that are now changed on the web only:");
      table(rest.slice(-200));
    }
    if (first_.length > 200 || rest.length > 200) console.log("Only the latest 200 of each are shown.");
    console.log(
      "\nReading this: an upload was logged even when nothing was saved, so compare it with the record as it is now." +
        "\n'sentAs' was supplied by the device and can be false. 'account' is the one that was targeted." +
        "\nThe desktop app may have sent some of these in normal use, for example an owner editing staff offline.",
    );
  } else {
    console.log("None found. Someone with super admin access could have removed entries, so still check the admins above.");
  }
}

main()
  .catch((err) => {
    console.error("Report failed:", err?.message || err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
    process.exit(); // Redis, opened by an import, would keep the process running.
  });
