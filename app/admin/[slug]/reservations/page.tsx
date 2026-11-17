import React from "react";
import { findCompanyCached } from "@/lib/company-fetcher";
import ReservationsClient from "./ReservationsClient";

export const metadata = {
  title: "Table Reservations | Restaurant Operations",
};

export default async function ReservationsPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const company = await findCompanyCached(slug, "page");
  const companyId = company?.id || slug;

  return (
    <ReservationsClient
      companyId={companyId}
      companyName={company?.name || "Restaurant"}
      slug={slug}
    />
  );
}
