import { redirect } from "next/navigation";

export type Vehicle = {
  id: string;
  vin: string;
  plateNumber: string;
  model: string;
  type: "Heavy-Duty" | "Medium Truck" | "Delivery Van" | "Motorbike";
  status: "available" | "en-route" | "maintenance" | "out-of-service";
  fuelLevel: number;
  healthScore: number;
  assignedDriver?: string;
  lastService: string;
};

interface PageProps {
  params: Promise<{ slug: string }>;
}

/**
 * Legacy duplicate vehicle view — unified onto the canonical Store Transport Vehicles module.
 */
export default async function LogisticsVehiclesRedirectPage({ params }: PageProps) {
  const { slug } = await params;
  redirect(`/admin/${slug}/store-transport-vehicles`);
}
