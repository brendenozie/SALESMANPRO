import { redirect } from "next/navigation";

/** Materials belong to a subject and are kept on the teacher's materials page. */
export default async function Page({ params }: { params: Promise<{ slug: string; academicLevelId: string; classId: string }> }) {
  const { slug } = await params;
  redirect(`/admin/${slug}/teachermaterials`);
}
