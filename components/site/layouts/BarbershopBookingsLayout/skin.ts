import type { Skin } from '@/components/site/services/themeKit';
import { BARBER_COPY } from '@/lib/website-builder/registry/booking-copy';

/** Square, heavy and black: a shop sign and a price board. */
export const BARBER: Skin = {
  id: 'barbershop',
  copy: BARBER_COPY,
  wrap: 'mx-auto max-w-7xl px-4 sm:px-6 lg:px-8',
  plain: 'bg-white dark:bg-[#0a0a0a]',
  tint: 'bg-neutral-100 dark:bg-neutral-900',
  h2: 'text-balance text-4xl font-black uppercase leading-[0.95] tracking-tight text-neutral-950 dark:text-white sm:text-6xl',
  h3: 'text-xl font-black uppercase tracking-tight text-neutral-950 dark:text-white',
  text: 'text-neutral-700 dark:text-neutral-300',
  strong: 'text-neutral-950 dark:text-white',
  quiet: 'text-neutral-600 dark:text-neutral-400',
  card: 'border-2 border-neutral-900 bg-white dark:border-neutral-700 dark:bg-neutral-950',
  photo: '!rounded-none',
  button: 'px-7 py-4 text-center font-bold uppercase tracking-wide text-white',
  ghost: 'border-2 border-neutral-950 px-7 py-3.5 font-bold uppercase tracking-wide text-neutral-950 dark:border-white dark:text-white',
  line: 'border-neutral-900 dark:border-neutral-600',
  rows: true,
  quoteName: 'author',
  faqTarget: (i) => `barbershop.home.faqs.faq${i}`,
  aboutImageTarget: 'barbershop.home.benefits.bannerUrl',
  aboutButtonTarget: 'barbershop.home.benefits.cta',
  ctaButtonTarget: 'barbershop.home.cta.submitButton',
};
