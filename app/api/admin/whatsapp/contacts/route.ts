import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { normalizePhoneNumber } from "@/lib/whatsapp/normalizePhone";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody } from "@/lib/api/parseBody";

const createContactSchema = z.object({
  phoneNumber: z.string().trim().min(1, "Phone Number is required"),
  name: z.string().trim().optional(),
});

export const GET = withApiHandler(
  async (req, context) => {
    try {
      const companyId = context.companyId;
      if (!companyId) {
        return formatResponse(false, null, "Company ID is required", 400);
      }

      const { searchParams } = new URL(req.url);
      const query = searchParams.get("query") || "";
      const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10) || 1);
      const limit = Math.min(200, Math.max(1, parseInt(searchParams.get("limit") || "20", 10) || 20));
      const skip = (page - 1) * limit;

      const whereCondition = {
        companyId,
        ...(query
          ? {
              OR: [
                { name: { contains: query, mode: "insensitive" as const } },
                { phoneNumber: { contains: query } },
                { waId: { contains: query } },
              ],
            }
          : {}),
      };

      const [contacts, total] = await Promise.all([
        prisma.whatsAppContact.findMany({
          where: whereCondition,
          orderBy: { lastMessageAt: "desc" },
          skip,
          take: limit,
        }),
        prisma.whatsAppContact.count({ where: whereCondition }),
      ]);

      return formatResponse(
        true,
        {
          contacts,
          pagination: {
            total,
            page,
            limit,
            totalPages: Math.ceil(total / limit),
          },
        },
        "Contacts retrieved successfully",
        200
      );
    } catch (error) {
      console.error("[WHATSAPP_CONTACTS_GET_ERROR]", error);
      return formatResponse(false, null, "Failed to fetch contacts", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true }
);

export const POST = withApiHandler(
  async (req, context) => {
    try {
      const companyId = context.companyId;
      if (!companyId) {
        return formatResponse(false, null, "Company ID is required", 400);
      }

      const parsed = await parseJsonBody(req, createContactSchema);
      if ("error" in parsed) {
        return parsed.error;
      }

      const phoneNumber = normalizePhoneNumber(parsed.data.phoneNumber);
      const name = parsed.data.name;

      if (!phoneNumber) {
        return formatResponse(false, null, "Phone Number is required", 400);
      }

      const account = await prisma.whatsAppAccount.findFirst({
        where: { companyId, isActive: true },
      });

      const contact = await prisma.whatsAppContact.upsert({
        where: {
          companyId_waId: {
            companyId,
            waId: phoneNumber,
          },
        },
        update: {
          name: name || undefined,
          phoneNumber,
        },
        create: {
          companyId,
          accountId: account?.id,
          waId: phoneNumber,
          phoneNumber,
          name: name || "",
          optedIn: true,
        },
      });

      return formatResponse(true, contact, "Contact created or updated successfully", 201);
    } catch (error) {
      console.error("[WHATSAPP_CONTACTS_POST_ERROR]", error);
      return formatResponse(false, null, "Failed to save contact", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true }
);
