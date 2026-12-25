import { redirect } from "next/navigation";

/** Marks are kept in the teacher's mark book. */
export default async function Page({ params }: { params: Promise<{ slug: string; academicLevelId: string; classId: string }> }) {
  const { slug } = await params;
  redirect(`/admin/${slug}/teachergrades`);
}
