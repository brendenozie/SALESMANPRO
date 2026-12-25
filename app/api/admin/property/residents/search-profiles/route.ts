import { cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";

  const searchProfilesLogic = async (request: Request, context: HandlerContext) => {
    const companyId = context.companyId;
    if (!companyId) return formatResponse(false, null, "Tenant context is required.", 403);

    const { searchParams } = new URL(request.url);
    const query = searchParams.get("q") || "";
    const type = searchParams.get("type");

    if (query.length < 2) return formatResponse(true, [], "Query too short", 200);

    let results: any[] = [];
    const cacheKey = `tenant:${companyId}:residents:search:${type || "ALL"}:${query}`;

    try {
      const cached = await cacheGet(cacheKey);
      if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
    } catch (e) { }

    if (type === "STUDENT") {
      const students = await prisma.student.findMany({
        where: {
          companyId,
          OR: [
            { firstName: { contains: query, mode: "insensitive" } },
            { lastName: { contains: query, mode: "insensitive" } },
            { admissionNumber: { contains: query, mode: "insensitive" } },
          ],
        },
        take: 10,
      });

        results = students.map((s) => ({
          id: s.id,
          name: `${s.firstName} ${s.lastName}`,
          identifier: s.admissionNumber,
          subtext: s.currentClass || "No Class Assigned",
      type: "STUDENT",
        }));
      } else if (type === "EDUCATOR") {
        const educators = await prisma.educator.findMany({
          where: {
            companyId,
            OR: [
              { user: { name: { contains: query, mode: "insensitive" } } },
              { loginCode: { contains: query, mode: "insensitive" } },
            ],
          },
          include: { user: { select: { name: true, email: true } } },
          take: 10,
        });

          results = educators.map((e) => ({
            id: e.id,
            name: e.user?.name || "Unknown Educator",
            identifier: e.loginCode,
            subtext: e.specialty || "Staff",
      type: "EDUCATOR",
          }));
        } else if (type === "CONSUMER") {
          const consumers = await prisma.consumer.findMany({
            where: {
              companyId,
              OR: [
                { user: { name: { contains: query, mode: "insensitive" } } },
                { user: { email: { contains: query, mode: "insensitive" } } },
                { user: { phone: { contains: query } } },
                { loginCode: { contains: query, mode: "insensitive" } },
              ],
            },
            include: { user: { select: { name: true, email: true, phone: true } } },
            take: 10,
          });

            results = consumers.map((c) => ({
              id: c.id,
      name: c.user?.name || "Unknown Tenant",
              identifier: c.loginCode || c.user?.email || c.user?.phone || "",
              type: "CONSUMER",
            }));
          }

  try {
          await cacheSet(cacheKey, results, 60);
        } catch (e) { }

        return formatResponse(true, results, "Profiles found", 200);
      };

      export const GET = withApiHandler(searchProfilesLogic, {
        requireAuth: true,
        requireTenant: true,
        requireRateLimit: true, requiredPermissions: ["property.view", "property.manage"],
      });
