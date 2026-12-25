import { redirect } from "next/navigation";

/** The course's report page reads the real marks and registers. */
export default async function Page({ params }: { params: Promise<{ slug: string; courseId: string }> }) {
  const { slug, courseId } = await params;
  redirect(`/admin/${slug}/teachersubjectlist/${courseId}/course-reports`);
}
