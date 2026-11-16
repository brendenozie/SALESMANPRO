import { redirect } from "next/navigation";

export default async function LegacySchoolPlayRedirect({ params }: { params: Promise<{ slug: string }> | { slug: string } }) {
  const { slug } = await Promise.resolve(params);
  redirect(`/admin/${slug}/play`);
}
