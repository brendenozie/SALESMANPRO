import { redirect } from "next/navigation";

/** A teacher writes to parents from the subject's roster. */
export default async function Page({ params }: { params: Promise<{ slug: string; courseId: string }> }) {
  const { slug, courseId } = await params;
  redirect(`/admin/${slug}/teachersubjectlist/${courseId}/student-course-roster`);
}
