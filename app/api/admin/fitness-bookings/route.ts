import { ownsRecords } from "@/lib/auth/tenantRecords";
import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { resolveCompany, bookClassWithCapacity } from "@/server/services/fitnessService";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
const formatDate = (date: Date | null) =>
  date ? new Date(date).toISOString().split("T")[0] : "N/A";
const formatTime = (date: Date | null) =>
  date
    ? new Date(date).toLocaleTimeString("en-US", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    })
    : "N/A";

// --- GET Handler (Fetch All Bookings for a Company) ---
    const getBookingsLogic = async (_req: Request, context: { companyId?: string }) => {
      const companyId = context.companyId;
      if (!companyId) {
        return formatResponse(false, null, "Authorized tenant companyId is required.", 403);
      }

      const cacheKey = buildTenantCacheKey(companyId, "fitness-bookings", {});
      try {
        const cached = await cacheGet(cacheKey);
        if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
      } catch (e) { }

      const bookings = await prisma.booking.findMany({
        take: 500,
        where: {
          companyId,
        },
        include: {
          client: {
            select: { user: { select: { name: true, email: true } } },
          },
          consumer: {
            select: { user: { select: { name: true, email: true } } },
          },
          educator: {
            select: { user: { select: { name: true } } },
          },
          location: {
            select: { name: true },
          },
        },
        orderBy: {
          startTime: "desc",
        },
      });

      const formattedBookings = bookings.map((booking) => ({
        id: booking.id,
        title: booking.title,
        description: booking.description || "",
        bookingType: booking.bookingType,
        startTime: booking.startTime?.toISOString(),
        endTime: booking.endTime?.toISOString(),
        date: formatDate(booking.startTime),
        time: `${formatTime(booking.startTime)} - ${formatTime(booking.endTime)}`,
        status: booking.status,
        clientName: booking.consumer?.user?.name || booking.client?.user?.name || "Unknown Client",
        clientId: booking.consumerId || booking.clientId,
        consumerId: booking.consumerId,
        educatorName: booking.educator?.user?.name || "N/A",
        educatorId: booking.educatorId || null,
        locationName: booking.location?.name || "N/A",
        locationId: booking.locationId || null,
        notes: booking.notes || "",
      }));

      try {
        await cacheSet(cacheKey, formattedBookings, 60);
      } catch (e) { }

      return formatResponse(true, formattedBookings, "Bookings retrieved successfully", 200);
    };

    export const GET = withApiHandler(getBookingsLogic, { requireAuth: true, requireTenant: true, requiredPermissions: ["services.view", "services.manage"] });

    // --- POST Handler (Create New Booking with Conflict Prevention) ---
      const postBookingLogic = async (req: Request, context: { companyId?: string }) => {
        const companyId = context.companyId;
        if (!companyId) {
          return formatResponse(false, null, "Authorized tenant companyId is required.", 403);
        }

        const parsed_body = await parseJsonBody(req, portalPayloadSchema);
        if (!parsed_body.success) return parsed_body.response;
        const body = parsed_body.data as any;
        const {
          title,
          description,
          bookingType,
          startTime,
          endTime,
          status,
          clientId,
          consumerId: rawConsumerId,
          educatorId,
          locationId,
          classScheduleId,
          notes,
        } = body;

          if (classScheduleId) {
            const memberIdForClass = rawConsumerId || clientId;
            if (!memberIdForClass) {
              return formatResponse(false, null, "consumerId is required for class schedule booking.", 400);
            }
            try {
              const res = await bookClassWithCapacity(companyId, {
                classScheduleId,
                consumerId: memberIdForClass,
                notes,
              });
              try {
                await cacheDel(`tenant:${companyId}:fitness-bookings:*`);
              } catch {}
              return formatResponse(
                true,
                res,
                res.waitlisted ? "Class is full; added to waitlist." : "Class spot reserved.",
                201
              );
            } catch (err: any) {
              return formatResponse(false, null, err?.message || "Failed to book class", 400);
            }
          }

          const memberIdInput = rawConsumerId || clientId;
          if (!title || !bookingType || !startTime || !endTime || !memberIdInput) {
            return formatResponse(
              false,
              null,
              "Title, booking type, start time, end time, and member/client are required.",
              400
            );
          }

          const start = new Date(startTime);
          const end = new Date(endTime);

          if (start >= end) {
            return formatResponse(false, null, "Start time must be before end time.", 400);
          }

          const activeStatus = status || "PENDING";

          // Verify educator & location belong to this tenant
          if (educatorId) {
            const validTrainer = await prisma.educator.findFirst({
              where: { id: educatorId, companyId },
              select: { id: true },
            });
            if (!validTrainer) {
              return formatResponse(false, null, "Trainer not found for this company.", 404);
            }
          }
          if (locationId) {
            const validLocation = await ownsRecords(companyId, "location", locationId);
            if (!validLocation) {
              return formatResponse(false, null, "Location not found for this company.", 404);
            }
          }

          // Prevent Trainer double-booking conflict
          if (educatorId && ["PENDING", "CONFIRMED"].includes(activeStatus)) {
            const trainerConflict = await prisma.booking.findFirst({
              where: {
                companyId,
                educatorId,
                status: { in: ["CONFIRMED", "PENDING"] },
                AND: [{ startTime: { lt: end } }, { endTime: { gt: start } }],
              },
            });

            if (trainerConflict) {
              return formatResponse(
                false,
                null,
                "Trainer already has an overlapping booking during this scheduled time slot.",
                409
              );
            }
          }

            // Resolve both Consumer and legacy Client IDs so Admin bookings appear in Member Portal
            let resolvedConsumerId: string | null = null;
            let resolvedClientId: string | null = null;

            const consumerMatch = await prisma.consumer.findFirst({
              where: { id: memberIdInput, companyId },
              select: { id: true, userId: true },
            });
            if (consumerMatch) {
              resolvedConsumerId = consumerMatch.id;
              const clientMatch = await prisma.client.findFirst({
                where: { userId: consumerMatch.userId, companyId },
                select: { id: true },
              });
              if (clientMatch) resolvedClientId = clientMatch.id;
            } else {
              const clientMatch = await prisma.client.findFirst({
                where: { id: memberIdInput, companyId },
                select: { id: true, userId: true },
              });
              if (clientMatch) {
                resolvedClientId = clientMatch.id;
                const cMatch = await prisma.consumer.findFirst({
                  where: { userId: clientMatch.userId, companyId },
                  select: { id: true },
                });
                if (cMatch) resolvedConsumerId = cMatch.id;
              }
            }

            if (!resolvedConsumerId && !resolvedClientId) {
              return formatResponse(false, null, "Member/client not found for this company.", 404);
            }

            // Prevent Member/Client double-booking conflict
            if (["PENDING", "CONFIRMED"].includes(activeStatus)) {
              const memberOrConditions: any[] = [];
              if (resolvedConsumerId) memberOrConditions.push({ consumerId: resolvedConsumerId });
              if (resolvedClientId) memberOrConditions.push({ clientId: resolvedClientId });

              const clientConflict = await prisma.booking.findFirst({
                where: {
                  companyId,
                  OR: memberOrConditions,
                  status: { in: ["CONFIRMED", "PENDING"] },
                  AND: [{ startTime: { lt: end } }, { endTime: { gt: start } }],
                },
              });

              if (clientConflict) {
                return formatResponse(
                  false,
                  null,
                  "Client already has an overlapping booking during this scheduled time slot.",
                  409
                );
              }
            }

            const newBooking = await prisma.booking.create({
              data: {
                title,
                description: description || null,
                bookingType,
                startTime: start,
                endTime: end,
                status: activeStatus,
                notes: notes || null,
                company: { connect: { id: companyId } },
                ...(resolvedClientId && { client: { connect: { id: resolvedClientId } } }),
                ...(resolvedConsumerId && { consumer: { connect: { id: resolvedConsumerId } } }),
                ...(educatorId && { educator: { connect: { id: educatorId } } }),
                ...(locationId && { location: { connect: { id: locationId } } }),
              },
              include: {
                client: {
                  select: { user: { select: { name: true, email: true } } },
                },
                consumer: {
                  select: { user: { select: { name: true, email: true } } },
                },
                educator: {
                  select: { user: { select: { name: true } } },
                },
                location: {
                  select: { name: true },
                },
              },
            });

            const formattedNewBooking = {
              id: newBooking.id,
              title: newBooking.title,
              description: newBooking.description || "",
              bookingType: newBooking.bookingType,
              startTime: newBooking.startTime?.toISOString(),
              endTime: newBooking.endTime?.toISOString(),
              date: formatDate(newBooking.startTime),
              time: `${formatTime(newBooking.startTime)} - ${formatTime(newBooking.endTime)}`,
              status: newBooking.status,
              clientName: newBooking.consumer?.user?.name || newBooking.client?.user?.name || "Unknown Client",
              clientId: newBooking.consumerId || newBooking.clientId,
              consumerId: newBooking.consumerId,
              educatorName: newBooking.educator?.user?.name || "N/A",
              educatorId: newBooking.educatorId || null,
              locationName: newBooking.location?.name || "N/A",
              locationId: newBooking.locationId || null,
              notes: newBooking.notes || "",
            };

            try {
              await cacheDel(`tenant:${companyId}:fitness-bookings:*`);
              await cacheDel(`admin:fitness-bookings:*`);
            } catch (e) { }

            return formatResponse(true, formattedNewBooking, "Booking created successfully", 201);
          };

          export const POST = withApiHandler(postBookingLogic, { requireAuth: true, requireTenant: true, requiredPermissions: ["services.manage"] });
