import { redirect } from "next/navigation";

/** Accounts made here had no staff access. The Staff Directory invites people and gives them roles. */
export default async function MediaUsersRedirect({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  redirect(`/admin/${slug}/staff-members`);
}
