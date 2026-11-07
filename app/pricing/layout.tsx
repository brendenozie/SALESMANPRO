import { Metadata } from "next";
import { SEOService } from "@/lib/seo";

export const metadata: Metadata = SEOService.generate({
  siteType: "SALESMANPRO",
  pageType: "PRICING",
  currentPath: "/pricing",
}).metadata;

export default function PricingLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}

