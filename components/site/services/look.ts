'use client';

import { useMemo } from 'react';
import { usePathname } from 'next/navigation';
import { useStoreContext } from '@/contexts/StoreContext';
import { serviceBaseForTemplate, type ServiceBase } from '@/lib/services/serviceBase';
import { inkOn } from './accent';

export interface ServiceLook {
  base: ServiceBase;
  primary: string;
  /** Black or white: whichever can be read on the colour. */
  ink: string;
  /** Page background and width padding for pages under the theme's header. */
  page: string;
  heading: string;
  card: string;
  button: string;
  field: string;
}

/**
 * The booking pages are one set of code. This is what makes them belong to the theme they are in:
 * its links, its colour, and its shapes and type.
 */
export function useServiceLook(): ServiceLook {
  const { storeFormData } = useStoreContext();
  const pathname = usePathname() || '';
  const store = (storeFormData || {}) as any;
  const templateId: string | undefined = store.templateId;
  const primary = store.themeSettings?.primaryColor;

  const look = useMemo(() => {
    const base = templateId ? serviceBaseForTemplate(templateId) : /\/bookings(\/|$)/.test(pathname) ? '/bookings' : '/service-provider';
    if (templateId === 'salon-bookings@v1') {
      return {
        base,
        primary: primary || '#0D9488',
        page: 'bg-stone-50 dark:bg-stone-950',
        heading: 'font-serif font-medium tracking-tight',
        card: 'rounded-3xl border border-stone-200 bg-white dark:border-stone-800 dark:bg-stone-900',
        button: 'rounded-full',
        field: 'rounded-full border border-stone-300 bg-white dark:border-stone-700 dark:bg-stone-900',
      };
    }
    if (templateId === 'bookings@v1') {
      return {
        base,
        primary: primary || '#00A880',
        page: 'bg-neutral-50 dark:bg-neutral-950',
        heading: 'font-extrabold tracking-tight',
        card: 'rounded-2xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-900',
        button: 'rounded-xl',
        field: 'rounded-xl border border-neutral-300 bg-white dark:border-neutral-700 dark:bg-neutral-900',
      };
    }
    if (templateId === 'barbershop@v1') {
      return {
        base,
        primary: primary || '#D4AF37',
        page: 'bg-white dark:bg-[#050505]',
        heading: 'font-black uppercase tracking-tighter',
        card: 'rounded-2xl border border-zinc-200 bg-white dark:border-white/10 dark:bg-[#0d0d0d]',
        button: 'uppercase tracking-widest font-black',
        field: 'border border-zinc-300 bg-white dark:border-white/20 dark:bg-[#0d0d0d]',
      };
    }
    if (templateId === 'drycleaning@v1') {
      return {
        base,
        primary: primary || '#00A880',
        page: 'bg-slate-50 dark:bg-slate-950',
        heading: 'font-extrabold tracking-tight',
        card: 'rounded-3xl bg-white shadow-sm ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800',
        button: 'rounded-2xl',
        field: 'rounded-2xl border border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-900',
      };
    }
    return {
      base,
      primary: primary || '#4F46E5',
      page: 'bg-gray-50 dark:bg-gray-950',
      heading: 'font-bold',
      card: 'rounded-2xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-900',
      button: 'rounded-xl',
      field: 'rounded-xl border border-gray-300 bg-white dark:border-gray-700 dark:bg-gray-900',
    };
  }, [templateId, pathname, primary]);
  return { ...look, ink: inkOn(look.primary) };
}
