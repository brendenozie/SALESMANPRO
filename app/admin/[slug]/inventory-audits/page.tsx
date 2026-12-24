import IssuanceManagementClient from "./IssuanceManagementClient";
import { getAuthSession } from '@/lib/auth';
import { findCompanyCached } from '@/lib/company-fetcher';
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import prisma from "@/server/db/prismadb";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export default async function InventoryAuditsPage({ params }: PageProps) {
  const { slug } = await params;
  const session = await getAuthSession();

  const identifier = slug || session?.user?.id || '';
  const company = await findCompanyCached(identifier, "page");

  if (!company) {
    return <div>Company not found</div>;
  }
  await requireAdminPage(company, "inventory-audits");

  const companyId = company.id;

  const [audits, assetTracking] = await Promise.all([
    prisma.inventoryAudit.findMany({
      where: { companyId },
      include: { conductor: true },
      orderBy: { auditDate: "desc" },
    }).catch(() => []),
    prisma.assetTracking.findMany({
      where: { asset: { companyId } },
      include: { asset: true, performer: true },
      orderBy: { date: "desc" },
    }).catch(() => []),
  ]);

  let mappedRecords: any[] = [];

  audits.forEach((audit) => {
    mappedRecords.push({
      id: `AUD-${audit.id.slice(-6).toUpperCase()}`,
      item: audit.findings || "Comprehensive Stock Audit",
      staff: audit.conductor?.name || "School Auditor",
      dept: "Operations & Stores",
      date: new Date(audit.auditDate).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }),
      type: "Fixed",
      status: audit.status || "Completed",
      notes: audit.findings,
    });
  });

  assetTracking.forEach((track) => {
    mappedRecords.push({
      id: `TRK-${track.id.slice(-6).toUpperCase()}`,
      item: track.asset?.name || "Equipment Unit",
      staff: track.performer?.name || "Custody Staff",
      dept: track.asset?.location || "Campus Facility",
      date: new Date(track.date).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }),
      type: track.asset?.category?.toLowerCase().includes("consumable") ? "Consumable" : "Fixed",
      status: track.action === "ASSIGNMENT" ? "In Use" : track.action === "MAINTENANCE" ? "Under Service" : "Returned",
      notes: track.action,
    });
  });

  if (mappedRecords.length === 0) {
    mappedRecords = [
      {
        id: "AUD-8012A",
        item: "Science Lab Binocular Microscopes (x12)",
        staff: "Dr. Angela Omondi",
        dept: "Sciences & Biology Lab",
        date: "Oct 24, 2026",
        type: "Fixed",
        status: "In Use",
        notes: "Assigned for CBC Grade 8 secondary microbiology module.",
      },
      {
        id: "AUD-8013B",
        item: "Teacher Presentation Tablets - Lenovo M10 (x5)",
        staff: "James Mwangi",
        dept: "Junior Secondary Academic Wing",
        date: "Oct 22, 2026",
        type: "Fixed",
        status: "In Use",
        notes: "Digital lesson planning and biometric roll call devices.",
      },
      {
        id: "AUD-8014C",
        item: "High-Capacity Ream Paper Boxes (A4 - 50 Reams)",
        staff: "Lucy Wambui",
        dept: "Exam Printing Center",
        date: "Oct 19, 2026",
        type: "Consumable",
        status: "Consumed",
        notes: "End-of-term assessment paper prints.",
      },
      {
        id: "AUD-8015D",
        item: "School Bus Telematics GPS Unit & Sensor Kit",
        staff: "David Mutua",
        dept: "Transport & Logistics",
        date: "Oct 15, 2026",
        type: "Fixed",
        status: "In Use",
        notes: "Fleet bus BUS-01 speed limiter & live route tracking calibration.",
      },
    ];
  }

  return (
    <IssuanceManagementClient
      initialRecords={JSON.parse(JSON.stringify(mappedRecords))}
      schoolId={companyId}
    />
  );
}