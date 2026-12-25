import { redirect } from "next/navigation";

/** Teachers and the office mark homework on one screen. */
export default async function Page({ params }: { params: Promise<{ slug: string; assignmentId: string }> }) {
  const { slug, assignmentId } = await params;
  redirect(`/admin/${slug}/assignments/${assignmentId}/submissions`);
}
