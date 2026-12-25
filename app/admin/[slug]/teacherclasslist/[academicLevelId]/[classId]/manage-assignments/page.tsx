import { redirect } from "next/navigation";

/** Homework is kept on the teacher's assignments page. */
export default async function Page({ params }: { params: Promise<{ slug: string; academicLevelId: string; classId: string }> }) {
  const { slug } = await params;
  redirect(`/admin/${slug}/teacherassignments`);
}
