'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useStateContext } from '@/contexts/ContextProvider';
import GhubaCheckoutClient from '@/components/ghuba/checkout/GhubaCheckoutClient';

export default function RootCheckoutPage() {
  const router = useRouter();
  const { cart } = useStateContext();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    // Check if there is an active tenant store slug from localStorage
    try {
      const savedSlug = localStorage.getItem('last_store_slug') || localStorage.getItem('current_store_slug');
      if (savedSlug && savedSlug !== 'ghuba') {
        router.replace(`/site/${savedSlug}/ecommerce/checkout`);
      }
    } catch {
      // Ignore localStorage errors
    }
  }, [router]);

  if (!mounted) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-zinc-950">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-emerald-600" />
      </div>
    );
  }

  return (
    <main className="min-h-screen bg-zinc-50 dark:bg-[#0a0a0a] text-zinc-900 dark:text-zinc-100 transition-colors duration-300">
      <GhubaCheckoutClient />
    </main>
  );
}

