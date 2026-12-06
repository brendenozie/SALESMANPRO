import { redirect } from "next/navigation";

export type Route = {
  id: string;
  routeCode: string;
  origin: string;
  destination: string;
  status: "active" | "scheduled" | "delayed" | "completed";
  distance: number;
  progress: number;
  priority: "High" | "Standard" | "Critical";
  driverName: string;
  eta: string;
  cargoType: string;
};

interface PageProps {
  params: Promise<{ slug: string }>;
}

/**
 * Legacy duplicate route view — unified onto the canonical Store Transport Routes module.
 */
export default async function LogisticsRoutesRedirectPage({ params }: PageProps) {
  const { slug } = await params;
  redirect(`/admin/${slug}/store-transport-routes`);
}
