import StorePolicy from "@/components/site/events/StorePolicy";

export default function Page({ params }: { params: Promise<{ slug: string }> }) {
  return StorePolicy({ params, types: ["RETURNS","CANCELLATION"], title: "Refunds and cancellation" });
}
