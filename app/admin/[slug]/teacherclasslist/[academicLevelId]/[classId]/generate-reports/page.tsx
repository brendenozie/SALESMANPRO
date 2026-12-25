import { redirect } from "next/navigation";

/** The class's report page reads the real marks. */
export default async function Page({ params }: { params: Promise<{ slug: string; academicLevelId: string; classId: string }> }) {
  const { slug, academicLevelId, classId } = await params;
  redirect(`/admin/${slug}/teacherclasslist/${academicLevelId}/${classId}/class-reports`);
}
