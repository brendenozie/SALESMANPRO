import { redirect } from "next/navigation";

/** Materials are added on the course's resources page. */
export default async function Page({ params }: { params: Promise<{ slug: string; courseId: string }> }) {
  const { slug, courseId } = await params;
  redirect(`/admin/${slug}/teachersubjectlist/${courseId}/course-resources`);
}
