import React from "react";
import { ConsumerMyBenefitsDashboard } from "@/components/benefits/ConsumerMyBenefitsDashboard";

export const metadata = {
  title: "My Benefits & Access | Ghuba",
  description: "Track your approved grants, scholarships, coupons, and active access.",
};

export default function SiteGhubaMyBenefitsPage() {
  return <ConsumerMyBenefitsDashboard />;
}
