import { redirect } from "next/navigation";

/** Teachers and the office build exam questions on one screen. */
export default async function Page({ params }: { params: Promise<{ slug: string; examId: string }> }) {
  const { slug, examId } = await params;
  redirect(`/admin/${slug}/exams/${examId}/questions`);
}
