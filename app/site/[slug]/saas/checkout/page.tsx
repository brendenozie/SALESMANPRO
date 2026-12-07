import prisma from "@/server/db/prismadb";
import { loadStore } from "@/lib/loadStore";
import { getEnabledPaymentMethods } from "@/utils/payment-utils";
import CheckoutClient from "@/app/site/[slug]/ecommerce/checkout/CheckoutClient";
import SaaSPlanCheckoutClient from "./SaaSPlanCheckoutClient";

interface PageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ plan?: string; retryPaymentId?: string }>;
}

export default async function CheckoutRoute({ params, searchParams }: PageProps) {
  const { slug } = await params;
  const { plan: planId, retryPaymentId } = await searchParams;
  const { raw } = await loadStore(slug);

  if (planId || retryPaymentId) {
    const dbPlan = planId
      ? await prisma.plan
          .findFirst({
            where: { id: planId, companyId: raw.id, status: "ACTIVE" },
            select: {
              id: true,
              name: true,
              description: true,
              priceMonthly: true,
              priceAnnually: true,
              currency: true,
              features: true,
            },
          })
          .catch(() => null)
      : null;

    const normalizedPlan = dbPlan
      ? {
          id: dbPlan.id,
          name: dbPlan.name,
          description: dbPlan.description,
          priceMonthly: dbPlan.priceMonthly ?? 0,
          priceAnnually: dbPlan.priceAnnually ?? (dbPlan.priceMonthly ?? 0) * 12,
          currency: dbPlan.currency || raw.currency || "KES",
          features: Array.isArray(dbPlan.features) ? (dbPlan.features as string[]) : [],
        }
      : null;

    return (
      <main className="bg-slate-50 dark:bg-slate-950 min-h-screen w-full">
        <SaaSPlanCheckoutClient
          slug={slug}
          storeName={raw.name || "SaaS Store"}
          plan={normalizedPlan}
          retryPaymentId={retryPaymentId}
        />
      </main>
    );
  }

  const enabledPaymentMethods = getEnabledPaymentMethods(raw.PaymentSettings);
  const shippingSettings = raw.ShippingSettings || {};

  return (
    <main className="bg-gray-50 dark:bg-gray-900 min-h-screen w-full">
      <CheckoutClient paymentMethods={enabledPaymentMethods} shippingSettings={shippingSettings} />
    </main>
  );
}
