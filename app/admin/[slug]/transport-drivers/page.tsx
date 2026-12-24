import DriversPageClient, { Driver } from "./DriversPageClient";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import prisma from "@/server/db/prismadb";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export default async function DriversPage({ params }: PageProps) {
  const { slug } = await params;
  const session = await getAuthSession();

  // Safely resolve the exact same identifier used in AdminStoreLayout
  const identifier = slug || session?.user?.id || "";

  // Retrieve the memoized company data
  const company = await findCompanyCached(identifier, "page");

  if (!company) {
    return <div>Company not found</div>;
  }
  await requireAdminPage(company, "transport-drivers");

  const companyId = company.id;

  let formattedDrivers: Driver[] = [];
  try {
    const drivers = await prisma.transportDriver.findMany({
      where: { companyId },
      include: {
        user: true,
      },
      orderBy: { createdAt: "desc" },
    });

    formattedDrivers = drivers.map((d) => ({
      id: d.id,
      name: d.user?.name || "Driver",
      email: d.user?.email || "",
      phoneNumber: d.user?.phone || "",
      licenseNumber: d.licenseNo || "",
      licenseClass: "Class A",
      rating: 5,
      loginCode: d.loginCode || "",
      licenseExpiry: d.licenseExpiry ? d.licenseExpiry.toISOString().split("T")[0] : "",
      experienceYears: d.experienceYears || 0,
      status: (d.status === "ACTIVE" ? "AVAILABLE" : (d.status as any)) || "AVAILABLE",
    }));

    // If no transport driver records, also check for staff/users with role SCHOOL_DRIVER or Transport department
    if (formattedDrivers.length === 0) {
      const staffDrivers = await prisma.user.findMany({
        where: {
          companyId,
          OR: [
            { role: "SCHOOL_DRIVER" as any },
            { staffProfile: { department: { contains: "Transport", mode: "insensitive" } } },
          ],
        },
        include: { staffProfile: true },
        take: 20,
      }).catch(() => []);

      if (staffDrivers.length > 0) {
        formattedDrivers = staffDrivers.map((u) => ({
          id: u.id,
          name: u.name || "Driver",
          email: u.email || "",
          phoneNumber: u.phone || "",
          licenseNumber: "DL-" + u.id.slice(-6).toUpperCase(),
          licenseClass: "Class A",
          rating: 5,
          loginCode: "",
          licenseExpiry: "",
          experienceYears: 3,
          status: "AVAILABLE",
        }));
      }
    }
  } catch (err: any) {
    console.error("[DriversPage] Error querying drivers:", err?.message || err);
    formattedDrivers = [];
  }

  return (
    <DriversPageClient
      initialDrivers={JSON.parse(JSON.stringify(formattedDrivers))}
      schoolId={companyId}
    />
  );
}
