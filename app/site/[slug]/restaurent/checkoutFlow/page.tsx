import { redirect } from "next/navigation";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export default async function RestaurantCheckoutFlowRedirect({ params }: PageProps) {
  const { slug } = await params;
  redirect(`/site/${slug}/restaurent/checkout`);
}
