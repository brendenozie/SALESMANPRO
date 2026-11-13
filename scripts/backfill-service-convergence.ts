/**
 * P2-3: Idempotent Service Convergence Backfill Script
 *
 * Dry-run by default. Pass `--apply` to persist writes:
 *   npx ts-node -r ./scripts/register-paths.js --project tsconfig.worker.json scripts/backfill-service-convergence.ts --apply
 */

import prisma from "@/server/db/prismadb";

const APPLY = process.argv.includes("--apply");

function mapLegacyStatus(status: string): any {
  const s = (status || "").toUpperCase();
  if (s === "CONFIRMED" || s === "SCHEDULED") return "CONFIRMED";
  if (s === "COMPLETED") return "COMPLETED";
  if (s === "CANCELLED") return "CANCELLED";
  if (s === "NO_SHOW") return "NO_SHOW";
  if (s === "IN_PROGRESS") return "IN_PROGRESS";
  return "PENDING";
}

function toHHMM(d: Date): string {
  return `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
}

async function backfillWhatsAppConsumers() {
  const unlinked = await (prisma.whatsAppConversation as any).findMany({
    where: { consumerId: null },
    select: { id: true, companyId: true, phoneNumber: true },
    take: 500,
  });

  let linkedCount = 0;
  for (const conv of unlinked) {
    const tail = String(conv.phoneNumber || "").replace(/\D/g, "").slice(-9);
    if (tail.length < 7) continue;

    const consumer = await prisma.consumer.findFirst({
      where: {
        companyId: conv.companyId,
        user: { phone: { contains: tail } },
      },
      select: { id: true },
    });
    if (!consumer) continue;

    linkedCount++;
    if (APPLY) {
      await prisma.whatsAppConversation.update({
        where: { id: conv.id },
        data: { consumerId: consumer.id } as any,
      });
    }
  }
  console.log(`[WhatsAppConversation] scanned=${unlinked.length}, matched=${linkedCount}, applied=${APPLY}`);
}

async function backfillLegacyAppointments() {
  const appointments = await prisma.appointment.findMany({
    include: {
      user: { select: { id: true, name: true, email: true, phone: true } },
    },
    take: 500,
  });

  let migrated = 0;
  for (const apt of appointments) {
    if (!apt.companyId) continue;
    const idempotencyKey = `legacy-apt-${apt.id}`;
    const exists = await prisma.serviceBooking.findFirst({
      where: { companyId: apt.companyId, idempotencyKey },
      select: { id: true },
    });
    if (exists) continue;

    migrated++;
    if (APPLY) {
      const start = new Date(apt.date);
      const end = new Date(start.getTime() + 30 * 60 * 1000);
      const staff = apt.doctorId
        ? await prisma.staffProfile.findFirst({
            where: { companyId: apt.companyId, OR: [{ id: apt.doctorId }, { userId: apt.doctorId }] },
            select: { id: true },
          })
        : null;
      const consumer = apt.userId
        ? await prisma.consumer.findFirst({ where: { userId: apt.userId }, select: { id: true } })
        : null;

      await prisma.serviceBooking.create({
        data: {
          companyId: apt.companyId,
          assignedStaffId: staff?.id ?? null,
          consumerId: consumer?.id ?? null,
          customerName: apt.user?.name || "Customer",
          customerPhone: apt.user?.phone || "0000000000",
          customerEmail: apt.user?.email ?? null,
          bookingDate: new Date(`${start.toISOString().split("T")[0]}T00:00:00.000Z`),
          startTime: toHHMM(start),
          endTime: toHHMM(end),
          durationMinutes: 30,
          status: mapLegacyStatus(apt.status),
          channel: "POS",
          notes: apt.service || "Migrated Appointment",
          idempotencyKey,
          bookingReference: `APT-${apt.id.slice(-6).toUpperCase()}`,
        } as any,
      });
    }
  }
  console.log(`[Appointment -> ServiceBooking] scanned=${appointments.length}, toMigrate=${migrated}, applied=${APPLY}`);
}

async function backfillLegacyBookings() {
  const bookings = await prisma.booking.findMany({
    include: {
      client: {
        include: {
          user: { select: { id: true, name: true, email: true, phone: true } },
        },
      },
    },
    take: 500,
  });

  let migrated = 0;
  for (const bkg of bookings) {
    if (!bkg.companyId) continue;
    const idempotencyKey = `legacy-bkg-${bkg.id}`;
    const exists = await prisma.serviceBooking.findFirst({
      where: { companyId: bkg.companyId, idempotencyKey },
      select: { id: true },
    });
    if (exists) continue;

    migrated++;
    if (APPLY) {
      const start = new Date(bkg.startTime);
      const end = bkg.endTime ? new Date(bkg.endTime) : new Date(start.getTime() + 60 * 60 * 1000);
      const durationMinutes = Math.max(15, Math.round((end.getTime() - start.getTime()) / 60000));
      const consumer = bkg.client?.userId
        ? await prisma.consumer.findFirst({ where: { userId: bkg.client.userId }, select: { id: true } })
        : null;

      await prisma.serviceBooking.create({
        data: {
          companyId: bkg.companyId,
          consumerId: consumer?.id ?? null,
          customerName: bkg.client?.user?.name || "Client",
          customerPhone: bkg.client?.user?.phone || "0000000000",
          customerEmail: bkg.client?.user?.email ?? null,
          bookingDate: new Date(`${start.toISOString().split("T")[0]}T00:00:00.000Z`),
          startTime: toHHMM(start),
          endTime: toHHMM(end),
          durationMinutes,
          status: mapLegacyStatus(bkg.status),
          channel: "WEBSITE",
          notes: bkg.title || "Migrated Booking",
          idempotencyKey,
          bookingReference: `BKG-${bkg.id.slice(-6).toUpperCase()}`,
        } as any,
      });
    }
  }
  console.log(`[Booking -> ServiceBooking] scanned=${bookings.length}, toMigrate=${migrated}, applied=${APPLY}`);
}

async function main() {
  console.log(`Running P2-3 convergence backfill (mode=${APPLY ? "APPLY" : "DRY_RUN"})`);
  await backfillWhatsAppConsumers();
  await backfillLegacyAppointments();
  await backfillLegacyBookings();
}

main()
  .catch((err) => {
    console.error("Backfill error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

