import { redirect } from 'next/navigation';

export default async function RealEstateReturnsRedirect({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  redirect(`/site/${slug}/realestate/termsofservice`);
}
