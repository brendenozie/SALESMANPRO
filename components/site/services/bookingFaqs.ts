import type { BookingSiteInfo } from '@/lib/services/bookingSite';
import { changeTerms } from './useBookingSite';

/** Answers that follow from the business's saved booking rules, for when it has written none itself. */
export function bookingFaqs(info: BookingSiteInfo): { question: string; answer: string }[] {
  const t = info.terms;
  return [
    { question: 'How do I book?', answer: `Choose a service, pick a free time and leave your name and phone number. ${t.approvalNeeded ? 'We check each booking and let you know once it is accepted.' : 'Your booking is confirmed straight away.'}` },
    { question: 'Do I need an account?', answer: 'No. You get a booking reference and a link to view your booking. If you sign in, all your bookings are kept together.' },
    { question: 'How do I pay?', answer: t.allowPayOnSite ? 'Pay online when you book, or pay at your appointment.' : 'You pay online when you book.' },
    { question: 'Can I change or cancel?', answer: `${changeTerms(t)} Open your booking with the link we sent you, or with your reference and phone number.` },
  ];
}
