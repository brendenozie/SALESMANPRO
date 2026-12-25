import prisma from "@/server/db/prismadb";
import { CONSUMER_CONTACT, flattenConsumer } from "./tenants";
import { withoutUnit } from "./tenancies";

const nobodyHoused = [{ hostelMember: { is: null } }, { hostelMember: { hostelAllocations: { none: { status: "ACTIVE" as const } } } }];

/** Who has no unit yet, and who lives where. Shared by the Room assignments page and its API so both show the same people. */
export async function roomAssignments(companyId: string) {
  const [consumers, students, educators, rooms] = await Promise.all([
    prisma.consumer.findMany({ where: await withoutUnit(companyId), ...CONSUMER_CONTACT, take: 100 }),
    prisma.student.findMany({ where: { companyId, OR: nobodyHoused }, select: { id: true, firstName: true, lastName: true, admissionNumber: true }, take: 200 }),
    prisma.educator.findMany({ where: { companyId, OR: nobodyHoused }, select: { id: true, loginCode: true, user: { select: { name: true } } }, take: 200 }),
    prisma.hostelRoom.findMany({
      where: { block: { companyId } },
      include: {
        block: { select: { name: true } },
        allocations: {
          where: { status: "ACTIVE" },
          include: {
            hostelMember: {
              include: { consumer: CONSUMER_CONTACT, student: { select: { firstName: true, lastName: true } }, educator: { select: { user: { select: { name: true } } } } },
            },
          },
        },
      },
      orderBy: { roomNumber: "asc" },
    }),
  ]);

  return {
    unassigned: [
      ...consumers.map((c) => flattenConsumer(c)!).map((c) => ({ id: c.id, name: c.name || c.email || "Tenant", idNumber: c.phone || c.email || "", type: "CONSUMER" as const })),
      ...students.map((s) => ({ id: s.id, name: `${s.firstName} ${s.lastName}`, idNumber: s.admissionNumber || "", type: "STUDENT" as const })),
      ...educators.map((e) => ({ id: e.id, name: e.user?.name || "Staff member", idNumber: e.loginCode || "", type: "STAFF" as const })),
    ],
    rooms: rooms.map((room) => ({
      id: room.id,
      roomNumber: room.roomNumber,
      capacity: room.capacity,
      floor: room.floor,
      wing: room.block.name,
      occupancy: room.allocations.length,
      residents: room.allocations.map(({ id, hostelMember: m }) => ({
        allocationId: id,
        name: m?.student ? `${m.student.firstName} ${m.student.lastName}` : m?.educator?.user?.name || m?.consumer?.user?.name || "Tenant",
      })),
    })),
  };
}
