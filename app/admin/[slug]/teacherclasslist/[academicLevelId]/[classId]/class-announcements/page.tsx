import { redirect } from "next/navigation";

/** Announcements are written on one screen, which can address a level, a subject or chosen people. */
export default async function Page({ params }: { params: Promise<{ slug: string; academicLevelId: string; classId: string }> }) {
  const { slug } = await params;
  redirect(`/admin/${slug}/schoolAnnouncements`);
}
