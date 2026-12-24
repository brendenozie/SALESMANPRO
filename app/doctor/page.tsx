import { redirect } from "next/navigation";
import { getAuthSession } from "@/lib/auth";
import prisma from "@/server/db/prismadb";

/** Sign-in sends doctors here; the workspace itself is addressed by their doctor profile. */
export default async function DoctorPortalIndex() {
  const session = await getAuthSession();
  const id = (session?.user as any)?.id;
  if (!id) redirect("/signin?callbackUrl=/doctor");
  const doctor = await prisma.doctor.findFirst({ where: { userId: id }, select: { id: true } });
  redirect(doctor ? `/doctor/${doctor.id}` : "/unauthorized?reason=no-doctor-profile");
}
