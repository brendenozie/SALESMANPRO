import { mayEditLogin } from "@/lib/auth/tenantRecords";
import { NextRequest } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { cacheDel } from "@/lib/cache";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { Prisma } from "@prisma/client";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
/* ====================================================
   PUT /api/admin/consumers/[consumerId]
   Updates consumer data along with its nested user relation
====================================================== */
  export const PUT = withApiHandler(
    async (
      request: NextRequest,
      context,
      routeContext: { params: Promise<{ consumerId: string }> }
    ) => {
      const { consumerId } = await routeContext.params;
      if (!isValidObjectId(consumerId)) {
        return formatResponse(false, null, "Invalid consumer ID", 400);
      }
      const companyId = context.companyId!;
      const parsed_body = await parseJsonBody(request, portalPayloadSchema);
      if (!parsed_body.success) return parsed_body.response;
      const body = parsed_body.data as any;

      const {
        name,
        email,
        phone,
        bio,
        type,
        stage,
        source,
        interest,
        preferredTypes,
        budgetRange,
        tags,
        notes,
        status,
        membershipStatus,
        photoUrl,
        activityScore,
      } = body;

                try {
                  const existing = await prisma.consumer.findFirst({
                    where: { id: consumerId, companyId },
                    select: { id: true, user: true },
                  });
                  if(!existing) {
                    return formatResponse(false, null, "Consumer pipeline missing", 404);
                  }

      if (email && existing.user && email.toLowerCase().trim() !== existing.user.email && !(await mayEditLogin(companyId, existing.user))) {

        return formatResponse(false, null, "This person signs in with another account type. Their email is managed there.", 403);

      }

      const updated = await prisma.consumer.update({
                    where: { id: consumerId },
                    data: {
                      ...(bio !== undefined && { bio }),
                      ...(type && { type }),
                      ...(stage && { stage }),
                      ...(source && { source }),
                      ...(interest && { interest }),
                      ...(preferredTypes && { preferredTypes }),
                      ...(budgetRange !== undefined && { budgetRange }),
                      ...(tags && { tags }),
                      ...(notes && { notes }),
                      ...(status && { status }),
                      ...(membershipStatus && { membershipStatus }),
                      ...(photoUrl !== undefined && { photoUrl }),
                      ...(activityScore !== undefined && {
                        activityScore: Number(activityScore),
                      }),
                      user: {
                        update: {
                          ...(name && { name }),
                          ...(email && { email: email.toLowerCase().trim() }),
                          ...(phone !== undefined && { phone }),
                          ...(photoUrl !== undefined && { image: photoUrl }),
                        },
                      },
                    },
        include: {
          user: { select: { name: true, email: true, phone: true, image: true } },
        },
      });

  if (updated.companyId) {
    await cacheDel(`tenant:${updated.companyId}:consumers:*`);
    await cacheDel(`admin:consumers:*`);
  }

    return formatResponse(
      true,
      updated,
      "Portfolio ledger records synchronized",
      200
    );
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2025"
    ) {
      return formatResponse(false, null, "Consumer pipeline missing", 404);
    }
    return formatResponse(
      false,
      null,
      "Atomic updates execution drop error",
      500
    );
  }
  },
{ requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["customers.edit"], companyRecords: { consumerId: "consumer" } }
);

/* ====================================================
   DELETE /api/admin/consumers/[consumerId]
====================================================== */
  export const DELETE = withApiHandler(
    async (
      _req: NextRequest,
      context,
      routeContext: { params: Promise<{ consumerId: string }> }
    ) => {
      const { consumerId } = await routeContext.params;
      if (!isValidObjectId(consumerId)) {
        return formatResponse(false, null, "Invalid consumer ID", 400);
      }

      const consumer = await prisma.consumer.findFirst({
        where: { id: consumerId, companyId: context.companyId! },
        select: { userId: true, companyId: true, user: true },
      });

      if (!consumer) {
        return formatResponse(
          false,
          null,
          "Consumer footprint not discovered",
          404
        );
      }

      // Keep the login when it is also a staff, owner or other store's account.

      const removeLogin = Boolean(consumer.user) && (await mayEditLogin(consumer.companyId, consumer.user!));

      await prisma.$transaction([
        prisma.consumer.delete({ where: { id: consumerId } }),
        ...(removeLogin ? [prisma.user.delete({ where: { id: consumer.userId } })] : []),
      ]);

      if (consumer.companyId) {
        await cacheDel(`tenant:${consumer.companyId}:consumers:*`);
        await cacheDel(`admin:consumers:*`);
      }

  return formatResponse(
    true,
    { id: consumerId },
    "Consumer record database drop execution clean",
    200
  );
},
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["customers.delete"], companyRecords: { consumerId: "consumer" } }
);
