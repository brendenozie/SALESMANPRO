import React from "react";
import { ConsumerMyBenefitsDashboard } from "@/components/benefits/ConsumerMyBenefitsDashboard";

export const metadata = {
  title: "My Benefits & Access | Ghuba",
  description: "Manage your approved grants, scholarships, coupons, and active course/product access.",
};

export default function MyBenefitsPage() {
  return <ConsumerMyBenefitsDashboard />;
}
