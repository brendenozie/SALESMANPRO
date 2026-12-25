import { redirect } from "next/navigation";

/** A subject's curriculum is edited on one screen. */
export default async function Page({ params }: { params: Promise<{ slug: string; courseId: string }> }) {
  const { slug, courseId } = await params;
  redirect(`/admin/${slug}/courses/${courseId}/courseCurriculum`);
}
