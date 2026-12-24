import { redirect } from "next/navigation";
import { isValidObjectId } from "@/lib/auth/tenantScope";

/** A reservation is asked for on the vehicle's own page. Older links carry the vehicle here. */
export default async function CheckoutPage({ searchParams }: { searchParams: Promise<{ vehicleId?: string }> }) {
  const { vehicleId } = await searchParams;
  redirect(isValidObjectId(vehicleId as string) ? `/automotive/listings/${vehicleId}?form=reserve` : "/automotive/listings");
}
