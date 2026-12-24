import { redirect } from "next/navigation";
import { getAuthSession } from "@/lib/auth";

/** Sign-in sends patients here; the portal itself is addressed by their account. */
export default async function PatientPortalIndex() {
  const session = await getAuthSession();
  const id = (session?.user as any)?.id;
  redirect(id ? `/patient/${id}` : "/signin?callbackUrl=/patient");
}
