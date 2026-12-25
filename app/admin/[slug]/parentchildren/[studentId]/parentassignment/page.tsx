import { redirect } from "next/navigation";

/** An older address. The child's real assignments page is /parentchildren/[studentId]/assignments. */
export default async function Moved({ params }: { params: Promise<{ slug: string; studentId: string }> }) {
  const { slug, studentId } = await params;
  redirect(`/admin/${slug}/parentchildren/${studentId}/assignments`);
}
