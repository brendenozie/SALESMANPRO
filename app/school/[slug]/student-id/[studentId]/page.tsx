import { redirect } from "next/navigation";

export default async function LegacyStudentIdRedirect({
  params,
}: {
  params: Promise<{ slug: string; studentId: string }> | { slug: string; studentId: string };
}) {
  const { slug, studentId } = await Promise.resolve(params);
  redirect(`/admin/${slug}/student-id/${studentId}`);
}
