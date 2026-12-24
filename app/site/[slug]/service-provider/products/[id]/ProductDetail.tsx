'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { CheckIcon, ClockIcon, MapPinIcon, PhoneIcon, StarIcon as StarOutline } from '@heroicons/react/24/outline';
import { StarIcon } from '@heroicons/react/24/solid';
import { useStoreContext } from '@/contexts/StoreContext';
import { MarketListingForm } from '@/types/typings';
import type { ServiceReviews } from '@/lib/services/bookingReviews';
import WhatsAppInquiry from '@/components/site/layouts/EcommerceLayout/body/components/WhatsAppInquiry';
import StaffPhoto from '@/components/site/services/StaffPhoto';
import PackageCoverageBanner from '@/components/site/shared/PackageCoverageBanner';
import { useBookingSite } from '@/components/site/services/useBookingSite';
import ServiceCard from '@/components/site/services/ServiceCard';
import { formatMinutes, formatMoney, useServiceQuote, useStoreUrl } from '@/components/site/services/useServiceBooking';

interface Props {
  product: MarketListingForm;
  related: MarketListingForm[];
  companyId: string;
  reviews: ServiceReviews;
}

const Stars = ({ value }: { value: number }) => (
  <span className="inline-flex" role="img" aria-label={`${value} out of 5`}>
    {[1, 2, 3, 4, 5].map((n) =>
      n <= Math.round(value) ? <StarIcon key={n} className="h-4 w-4 text-amber-500" /> : <StarOutline key={n} className="h-4 w-4 text-gray-300 dark:text-gray-600" />
    )}
  </span>
);

export function ServiceDetail({ product, related, companyId, reviews }: Props) {
  const router = useRouter();
  const storeUrl = useStoreUrl();
  const { storeFormData } = useStoreContext();
  const listing = product as any;
  const { look, info } = useBookingSite();
  const primary = look.primary;
  const team = info.team.filter((p) => p.serviceIds.length === 0 || p.serviceIds.includes(String(product.id)));
  const [tierId, setTierId] = useState('');
  const [image, setImage] = useState(0);
  const { quote, error } = useServiceQuote({ companyId, serviceId: product.id, tierId });

  const images: string[] = (product.images || []).map((i: any) => (typeof i === 'string' ? i : i?.url)).filter(Boolean);
  const videos: string[] = (listing.videos || []).map((v: any) => (typeof v === 'string' ? v : v?.url)).filter(Boolean);
  const currency = quote?.currency || storeFormData?.currency || 'KES';
  const price = quote?.total ?? product.finalPrice ?? product.sellingPrice ?? 0;
  const bookable = listing.isAvailable !== false && !error;
  const phone = storeFormData?.contactPhone || '';
  const chosen = quote?.packages.find((p) => p.id === tierId);
  const faqs = (storeFormData?.faqs || []) as any[];

  const book = (staffId?: string) => router.push(storeUrl(`${look.base}/checkout`, { listingId: product.id, ...(tierId ? { tierId } : {}), ...(staffId ? { staffId } : {}) }));

  return (
    <div className="bg-white text-gray-900 dark:bg-gray-950 dark:text-gray-100">
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:py-12">
        <nav aria-label="Breadcrumb" className="mb-6 text-sm text-gray-600 dark:text-gray-400">
          <Link href={storeUrl('/')} className="hover:underline">Home</Link>
          {' / '}
          <Link href={storeUrl(`${look.base}/products`)} className="hover:underline">Services</Link>
        </nav>

        <div className="grid gap-8 lg:grid-cols-2 lg:gap-12">
          <div className="min-w-0">
            <div className={`overflow-hidden rounded-2xl bg-gray-100 dark:bg-gray-900 ${images.length ? "aspect-[4/3]" : "h-40"}`}>
              {images.length > 0 ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={images[image]} alt={product.name} className="h-full w-full object-cover" />
              ) : (
                <div className="flex h-full items-center justify-center px-6 text-center text-2xl font-bold text-gray-400">{product.name}</div>
              )}
            </div>
            {images.length > 1 && (
              <div className="mt-3 flex gap-2 overflow-x-auto">
                {images.map((src, i) => (
                  <button key={src + i} type="button" onClick={() => setImage(i)} aria-label={`Show photo ${i + 1}`} aria-pressed={i === image} className={`h-16 w-20 shrink-0 overflow-hidden rounded-lg border-2 ${i === image ? '' : 'border-transparent opacity-70'}`} style={i === image ? { borderColor: primary } : undefined}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={src} alt="" className="h-full w-full object-cover" />
                  </button>
                ))}
              </div>
            )}
            {videos[0] && <video src={videos[0]} controls preload="metadata" className="mt-4 w-full rounded-2xl" />}
          </div>

          <div>
            <PackageCoverageBanner slug={storeFormData?.slug || ''} listingId={product.id} productId={listing.productId} itemName={product.name} isService className="mb-5" />
            {product.category && <p className="text-sm font-medium" style={{ color: primary }}>{product.category}</p>}
            <h1 className={`mt-1 text-3xl sm:text-4xl ${look.heading}`}>{product.name}</h1>
            {reviews.count > 0 && (
              <a href="#reviews" className="mt-2 inline-flex items-center gap-2 text-sm">
                <Stars value={reviews.average!} /> {reviews.average} from {reviews.count} review{reviews.count === 1 ? '' : 's'}
              </a>
            )}
            <p className="mt-4 text-3xl font-bold">{formatMoney(price, currency)}</p>
            <ul className="mt-4 space-y-2 text-sm text-gray-700 dark:text-gray-300">
              {quote && (
                <li className="flex items-center gap-2">
                  <ClockIcon className="h-5 w-5 text-gray-400" aria-hidden />
                  {quote.turnaround ? `Ready in ${quote.turnaround}` : `Takes about ${formatMinutes(quote.durationMinutes)}`}
                </li>
              )}
              {(listing.deliveryMethod || listing.locationName || storeFormData?.address) && (
                <li className="flex items-center gap-2">
                  <MapPinIcon className="h-5 w-5 text-gray-400" aria-hidden />
                  {[listing.deliveryMethod, listing.locationName || storeFormData?.address].filter(Boolean).join(' - ')}
                </li>
              )}
            </ul>

            {quote && quote.packages.length > 0 && (
              <fieldset className="mt-6">
                <legend className="mb-2 font-semibold">Choose a package</legend>
                <div className="space-y-2">
                  {[{ id: '', name: 'Standard', price: quote.price, description: '', features: [] as string[] }, ...quote.packages].map((p) => (
                    <button key={p.id} type="button" aria-pressed={tierId === p.id} onClick={() => setTierId(p.id)} className={`w-full rounded-xl border p-4 text-left ${tierId === p.id ? 'border-2' : 'border-gray-200 dark:border-gray-800'}`} style={tierId === p.id ? { borderColor: primary } : undefined}>
                      <span className="flex justify-between gap-4 font-semibold">
                        <span>{p.name}</span>
                        <span>{formatMoney(p.price, currency)}</span>
                      </span>
                      {p.description && <span className="mt-1 block text-sm text-gray-600 dark:text-gray-400">{p.description}</span>}
                    </button>
                  ))}
                </div>
              </fieldset>
            )}
            {chosen && chosen.features.length > 0 && (
              <ul className="mt-3 space-y-1.5 text-sm">
                {chosen.features.map((f) => (
                  <li key={f} className="flex gap-2"><CheckIcon className="h-5 w-5 shrink-0" style={{ color: primary }} aria-hidden /> {f}</li>
                ))}
              </ul>
            )}

            <div className="mt-6 flex flex-wrap gap-3">
              <button type="button" onClick={() => book()} disabled={!bookable} className={`flex-1 px-6 py-3.5 font-semibold text-white disabled:opacity-50 ${look.button}`} style={{ backgroundColor: primary }}>
                {bookable ? 'Check times and book' : 'Not taking bookings right now'}
              </button>
              {phone && (
                <a href={`tel:${phone}`} className="inline-flex items-center gap-2 rounded-xl border border-gray-300 px-5 py-3.5 font-semibold dark:border-gray-700">
                  <PhoneIcon className="h-5 w-5" aria-hidden /> Call
                </a>
              )}
            </div>
            <p className="mt-3 text-sm text-gray-600 dark:text-gray-400">
              <Link href={storeUrl(`${look.base}/contact`)} className="underline">Ask a question</Link>
            </p>
          </div>
        </div>

        <div className="mt-12 grid gap-10 lg:grid-cols-[2fr_1fr]">
          <div className="space-y-10">
            {(product.description || listing.longDescription) && (
              <section>
                <h2 className="text-xl font-bold">About this service</h2>
                <p className="mt-3 max-w-prose whitespace-pre-line leading-relaxed text-gray-700 dark:text-gray-300">{listing.longDescription || product.description}</p>
              </section>
            )}
            {team.length > 0 && (
              <section>
                <h2 className="text-xl font-bold">Who you can book</h2>
                <ul className="mt-4 grid gap-3 sm:grid-cols-2">
                  {team.map((p) => (
                    <li key={p.id} className={`flex items-center gap-3 p-3 ${look.card}`}>
                      <StaffPhoto name={p.name} image={p.image} color={primary} className="h-12 w-12" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold">{p.name}</p>
                        <p className="truncate text-sm text-gray-600 dark:text-gray-400">{p.jobTitle}</p>
                      </div>
                      {bookable && <button type="button" onClick={() => book(p.id)} aria-label={`Book ${p.name}`} className="text-sm font-semibold underline">Book</button>}
                    </li>
                  ))}
                </ul>
              </section>
            )}
            <section id="reviews">
              <h2 className="text-xl font-bold">Reviews</h2>
              {reviews.count === 0 ? (
                <p className="mt-3 text-gray-600 dark:text-gray-400">No reviews yet. Customers can leave one after their visit.</p>
              ) : (
                <ul className="mt-4 space-y-5">
                  {reviews.latest.map((r) => (
                    <li key={r.id}>
                      <div className="flex flex-wrap items-center gap-2 text-sm">
                        <Stars value={r.rating} /> <span className="font-semibold">{r.name}</span>
                        {r.verified && <span className="text-gray-500 dark:text-gray-400">Verified booking</span>}
                      </div>
                      {r.comment && <p className="mt-1 text-gray-700 dark:text-gray-300">{r.comment}</p>}
                    </li>
                  ))}
                </ul>
              )}
            </section>
            {faqs.length > 0 && (
              <section>
                <h2 className="text-xl font-bold">Common questions</h2>
                <div className="mt-3 divide-y divide-gray-200 dark:divide-gray-800">
                  {faqs.slice(0, 8).map((f, i) => (
                    <details key={f.id || i} className="py-3">
                      <summary className="cursor-pointer font-medium">{f.question}</summary>
                      <p className="mt-2 text-gray-700 dark:text-gray-300">{f.answer}</p>
                    </details>
                  ))}
                </div>
              </section>
            )}
          </div>
          {quote && (
            <section className={`h-fit p-5 text-sm ${look.card}`}>
              <h2 className="text-base font-bold">Good to know</h2>
              <ul className="mt-3 space-y-2 text-gray-700 dark:text-gray-300">
                <li>Appointments run {quote.terms.openTime} to {quote.terms.closeTime}.</li>
                <li>{quote.terms.approvalNeeded ? 'The business approves each booking.' : 'Your booking is confirmed straight away.'}</li>
                <li>{quote.terms.allowPayOnSite ? 'You can pay online or at the appointment.' : 'Payment is taken when you book.'}</li>
                {(quote.terms.allowCustomerCancel || quote.terms.allowCustomerReschedule) && (
                  <li>Change or cancel online{quote.terms.changeCutoffHours ? ` up to ${quote.terms.changeCutoffHours} hours before` : ' any time before'} your appointment.</li>
                )}
                {quote.requiredClientInfo.length > 0 && <li>Have ready: {quote.requiredClientInfo.join(', ')}.</li>}
              </ul>
            </section>
          )}
        </div>

        {related.length > 0 && (
          <section className="mt-14">
            <h2 className="text-xl font-bold">Related services</h2>
            <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {related.slice(0, 4).map((r) => <ServiceCard key={r.id} service={r} currency={currency} primaryColor={primary} />)}
            </div>
          </section>
        )}
      </div>
      {phone && <WhatsAppInquiry productName={product.name} productPrice={price} phoneNumber={phone.replace(/\D/g, '').replace(/^0/, '254')} />}
    </div>
  );
}
