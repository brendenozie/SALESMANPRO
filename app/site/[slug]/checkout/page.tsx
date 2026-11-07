import { Metadata } from "next";
import GhubaCheckoutClient from "@/components/ghuba/checkout/GhubaCheckoutClient";
import { findCompanyCached } from "@/lib/company-fetcher";
import { isGhubaMarketplace } from "@/lib/ghuba-helpers";

interface CheckoutPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: CheckoutPageProps): Promise<Metadata> {
  const { slug } = await params;
  const company = await findCompanyCached(slug, "lean");
  const isGhuba = isGhubaMarketplace(slug, company);
  const storeName = isGhuba ? "Ghuba" : (company?.name || "Store");

  return {
    title: `Secure Checkout | ${storeName}`,
    description: `Complete your order securely with flexible payment options at ${storeName}.`,
  };
}

export default function SiteSlugCheckoutPage() {
  return (
    <main className="min-h-screen bg-zinc-50 dark:bg-[#0a0a0a] text-zinc-900 dark:text-zinc-100 transition-colors duration-300">
      <GhubaCheckoutClient />
    </main>
  );
}
