import type { Skin } from '@/components/site/services/themeKit';
import { DRY_COPY } from '@/lib/website-builder/registry/booking-copy';

/** Clean and soft: white panels, round corners, plenty of light. */
export const DRY: Skin = {
  id: 'drycleaning',
  copy: DRY_COPY,
  wrap: 'mx-auto max-w-7xl px-4 sm:px-6 lg:px-8',
  plain: 'bg-white dark:bg-slate-950',
  tint: 'bg-slate-50 dark:bg-slate-900/60',
  h2: 'text-balance text-4xl font-extrabold leading-[1.08] tracking-tight text-slate-900 dark:text-white sm:text-5xl',
  h3: 'text-lg font-bold text-slate-900 dark:text-white',
  text: 'text-slate-700 dark:text-slate-300',
  strong: 'text-slate-900 dark:text-white',
  quiet: 'text-slate-600 dark:text-slate-400',
  card: 'rounded-3xl bg-white shadow-sm ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800',
  photo: 'rounded-3xl',
  button: 'rounded-2xl px-6 py-3.5 text-center font-bold text-white',
  ghost: 'rounded-2xl border border-slate-300 px-6 py-3 font-bold text-slate-900 dark:border-slate-600 dark:text-white',
  line: 'border-slate-300 dark:border-slate-700',
  rows: false,
  quoteName: 'authorName',
  faqTarget: (i) => `drycleaning.home.faqs.item${i}`,
  aboutImageTarget: 'drycleaning.home.benefits.image',
  aboutButtonTarget: 'drycleaning.home.benefits.cta',
  ctaButtonTarget: 'drycleaning.home.cta.button',
};
