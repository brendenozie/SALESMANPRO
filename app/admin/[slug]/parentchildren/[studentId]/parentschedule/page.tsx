import { redirect } from "next/navigation";

/** An older address. The child's real schedule page is /parentchildren/[studentId]/schedule. */
export default async function Moved({ params }: { params: Promise<{ slug: string; studentId: string }> }) {
  const { slug, studentId } = await params;
  redirect(`/admin/${slug}/parentchildren/${studentId}/schedule`);
}
