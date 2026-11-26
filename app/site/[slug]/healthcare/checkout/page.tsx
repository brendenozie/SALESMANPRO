import { loadStore } from '@/lib/loadStore';
import { getEnabledPaymentMethods } from '@/utils/payment-utils';
import CheckoutClient from '@/app/site/[slug]/ecommerce/checkout/CheckoutClient';

interface PageProps {
  params: Promise<{ slug: string }>;
}

export default async function CheckoutRoute({ params }: PageProps) {
  const { slug } = await params;
  const { raw } = await loadStore(slug);
  const enabledPaymentMethods = getEnabledPaymentMethods(raw.PaymentSettings);
  const shippingSettings = raw.ShippingSettings || {};

  return (
    <main className="bg-gray-50 dark:bg-gray-900 min-h-screen w-full">
      <CheckoutClient paymentMethods={enabledPaymentMethods} shippingSettings={shippingSettings} />
    </main>
  );
}
