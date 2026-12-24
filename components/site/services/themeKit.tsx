'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { CheckIcon, ChevronDownIcon } from '@heroicons/react/24/outline';
import { EditableElement, useEditableContent } from '@/components/website-builder/EditableElement';
import { withoutOldSamples } from '@/lib/website-builder/registry/booking-copy';
import { bookingFaqs } from './bookingFaqs';
import { Dialog, mapsEmbed, mapsUrl, OpeningHours, placesOf, Stars, whatsAppUrl } from './siteParts';
import SlotPicker from './SlotPicker';
import StaffPhoto from './StaffPhoto';
import { changeTerms, sectionText, useBookingSite, type SiteService } from './useBookingSite';
import { formatDay, formatMoney, localDate, useStoreUrl } from './useServiceBooking';

/**
 * The plain sections of the Barbershop and Dry Cleaning themes. The facts and the edit targets are the
 * same; each theme brings its own shapes, type and layouts through its skin, and its own hero, service
 * menu and header.
 */
export interface Skin {
  /** First part of every edit target, e.g. `barbershop`. */
  id: string;
  copy: Record<string, any>;
  wrap: string;
  /** Section backgrounds: plain and tinted. */
  plain: string;
  tint: string;
  h2: string;
  h3: string;
  text: string;
  strong: string;
  quiet: string;
  card: string;
  photo: string;
  button: string;
  ghost: string;
  line: string;
  /** How lists of facts and quotes are laid out. */
  rows: boolean;
  /** The two themes named this edit target differently, and saved edits use it. */
  quoteName: 'author' | 'authorName';
  faqTarget: (i: number) => string;
  aboutImageTarget: string;
  aboutButtonTarget: string;
  ctaButtonTarget: string;
}

interface SectionProps { skin: Skin; sectionContent?: any }

/** Day and time for one service, live from the diary, then the shared checkout. */
export function QuickBook({ skin, service, allowStaff, staffId = '', buttonText = 'Book' }: { skin: Skin; service: SiteService; allowStaff: boolean; staffId?: string; buttonText?: string }) {
  const { store, look } = useBookingSite();
  const router = useRouter();
  const url = useStoreUrl();
  const [slot, setSlot] = useState({ date: localDate(), time: '', staffId });
  if (!service.open) return <p className={skin.text}>{service.name} is not taking bookings right now.</p>;
  const go = () => router.push(url('/bookings/checkout', { listingId: service.id, date: slot.date, timeSlot: slot.time, ...(slot.staffId ? { staffId: slot.staffId } : {}) }));
  return (
    <div>
      <SlotPicker companyId={store.id} serviceId={service.id} date={slot.date} time={slot.time} staffId={slot.staffId} allowStaff={allowStaff} primaryColor={look.primary} onChange={(next) => setSlot((s) => ({ ...s, ...next }))} />
      <button type="button" onClick={go} disabled={!slot.time} className={`mt-6 w-full disabled:cursor-not-allowed disabled:opacity-60 ${skin.button}`} style={{ backgroundColor: look.primary }}>
        {slot.time ? `${buttonText}: ${formatDay(slot.date)}, ${slot.time}` : 'Choose a time'}
      </button>
    </div>
  );
}

export function BookDialog({ skin, service, allowStaff, onClose }: { skin: Skin; service: SiteService; allowStaff: boolean; onClose: () => void }) {
  const { currency, page } = useBookingSite();
  return (
    <Dialog label={`Book ${service.name}`} onClose={onClose} className={`bg-white p-6 dark:bg-neutral-950 sm:max-w-xl sm:p-8 ${skin.rows ? '' : 'rounded-t-3xl sm:rounded-3xl'}`}>
      <h2 className={`pr-10 ${skin.h3}`}>{service.name}</h2>
      <p className={`mb-6 mt-1 ${skin.text}`}>{[formatMoney(service.price, currency), service.duration].filter(Boolean).join(', ')}. <Link href={page(`products/${service.id}`)} className="font-semibold underline">Details</Link></p>
      <QuickBook skin={skin} service={service} allowStaff={allowStaff} />
    </Dialog>
  );
}

export function Head({ skin, name, sectionContent: raw, second = 'description', targetName = name }: SectionProps & { name: string; second?: string; targetName?: string }) {
  const { isEditorMode, isPreviewMode } = useEditableContent();
  const sectionContent = withoutOldSamples(raw);
  const copy = skin.copy[name] || {};
  const at = `${skin.id}.home.${targetName}`;
  return (
    <div className="max-w-2xl">
      {/* Optional. Empty unless the owner writes one. */}
      <EditableElement targetId={`${at}.badge`} label="Small Heading" defaultValue={sectionContent?.badge || ''}>
        {(v) => (v || (isEditorMode && !isPreviewMode) ? <p className={`mb-3 ${skin.quiet}`}>{v || 'Small heading (optional)'}</p> : null)}
      </EditableElement>
      <EditableElement targetId={`${at}.title`} label="Section Title" defaultValue={sectionText(sectionContent, 'title', undefined, '', copy.title)}>
        {(v) => <h2 className={skin.h2}>{v}</h2>}
      </EditableElement>
      <EditableElement targetId={`${at}.${second}`} label="Section Text" type="textarea" defaultValue={sectionText(sectionContent, second, undefined, '', copy[second] || '')}>
        {(v) => (v ? <p className={`mt-4 text-lg leading-relaxed ${skin.text}`}>{v}</p> : null)}
      </EditableElement>
    </div>
  );
}

const Empty = ({ skin, children }: { skin: Skin; children: React.ReactNode }) => <p className={`mt-10 border border-dashed p-10 text-center ${skin.line} ${skin.text}`}>{children}</p>;

export function KitFeatures({ skin, CoreValues, sectionContent, steps }: SectionProps & { CoreValues?: any[] | null; steps: (info: ReturnType<typeof useBookingSite>['info']) => { title: string; description: string }[] }) {
  const { info } = useBookingSite();
  const items = CoreValues?.length ? CoreValues.slice(0, 6) : steps(info);
  return (
    <section id="features" className={`scroll-mt-24 py-20 lg:py-28 ${skin.tint}`}>
      <div className={`${skin.wrap} ${skin.rows ? 'grid gap-12 lg:grid-cols-2 lg:gap-20' : ''}`}>
        <Head skin={skin} name="features" sectionContent={sectionContent} />
        <ul className={skin.rows ? `border-t ${skin.line}` : 'mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4'}>
          {items.map((f: any, i: number) => (
            <li key={i} className={skin.rows ? `border-b py-6 ${skin.line}` : `p-6 ${skin.card}`}>
              {skin.rows && <EditableElement targetId={`${skin.id}.home.features.items.${i}.imageUrl`} label={`Point ${i + 1} Photo (optional)`} type="image" defaultValue="">{(v) => (v ? <img src={v} alt="" loading="lazy" className="mb-4 aspect-[16/7] w-full object-cover" /> : null)}</EditableElement>}
              {skin.rows && <EditableElement targetId={`${skin.id}.home.features.items.${i}.highlight`} label={`Point ${i + 1} Highlight (optional)`} defaultValue="">{(v) => (v ? <p className={skin.quiet}>{v}</p> : null)}</EditableElement>}
              <EditableElement targetId={`${skin.id}.home.features.items.${i}.title`} label={`Point ${i + 1} Title`} defaultValue={f.title}>{(v) => <h3 className={skin.h3}>{v}</h3>}</EditableElement>
              <EditableElement targetId={`${skin.id}.home.features.items.${i}.description`} label={`Point ${i + 1} Text`} type="textarea" defaultValue={f.description || ''}>{(v) => <p className={`mt-2 leading-relaxed ${skin.text}`}>{v}</p>}</EditableElement>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

export interface Pack { name: string; price: number; note: string; description: string; features: string[]; featured: boolean; href: string }

/** Packages, and figures counted from the business's own bookings. */
export function KitPackages({ skin, packs, stats, sectionContent }: SectionProps & { packs: Pack[]; stats?: any[] | null }) {
  const { look, info, currency, editing } = useBookingSite();
  const figures = stats?.length
    ? stats.slice(0, 4).map((s: any) => ({ value: `${s.value}${s.suffix || ''}`, label: s.label }))
    : [
        ...(info.stats.completed >= 10 ? [{ value: info.stats.completed.toLocaleString(), label: 'Bookings completed' }] : []),
        ...(info.stats.customers >= 10 ? [{ value: info.stats.customers.toLocaleString(), label: 'Customers served' }] : []),
        ...(info.reviews.average && info.reviews.count >= 3 ? [{ value: `${info.reviews.average}/5`, label: `From ${info.reviews.count} reviews` }] : []),
      ];
  const counted = figures.length >= 2;
  if (!packs.length && !counted && !editing) return null;
  return (
    <section id="pricing" className={`scroll-mt-24 py-20 lg:py-28 ${skin.plain}`}>
      <div className={skin.wrap}>
        {counted && (
          <dl className={`grid grid-cols-2 gap-8 lg:grid-cols-4 ${packs.length || editing ? 'mb-16' : ''}`}>
            {figures.map((f, i) => (
              <div key={i} className="flex flex-col-reverse">
                <EditableElement targetId={`${skin.id}.home.pricing.stat${i}.label`} label={`Figure ${i + 1} Label`} defaultValue={f.label}>{(v) => <dt className={`mt-1 ${skin.text}`}>{v}</dt>}</EditableElement>
                <EditableElement targetId={`${skin.id}.home.pricing.stat${i}.value`} label={`Figure ${i + 1}`} defaultValue={f.value}>{(v) => <dd className={skin.h2}>{v}</dd>}</EditableElement>
              </div>
            ))}
          </dl>
        )}
        {(packs.length > 0 || editing) && <Head skin={skin} name="pricing" second="subtitle" sectionContent={sectionContent} />}
        {!packs.length && editing && <Empty skin={skin}>Packages you publish appear here. Until then, visitors do not see this.</Empty>}
        <div className="mt-12 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {packs.map((p, i) => (
            <div key={i} className={`flex flex-col p-7 ${skin.card}`} style={p.featured ? { borderColor: look.primary, borderWidth: 2 } : undefined}>
              <EditableElement targetId={`${skin.id}.home.pricing.tier${i}.name`} label={`Package ${i + 1} Name`} defaultValue={p.name}>{(v) => <h3 className={skin.h3}>{v}</h3>}</EditableElement>
              <p className={`mt-3 text-3xl font-bold tabular-nums ${skin.strong}`}>{formatMoney(p.price, currency)}</p>
              {p.note && <p className={skin.quiet}>{p.note}</p>}
              {p.description && <p className={`mt-3 ${skin.text}`}>{p.description}</p>}
              <ul className={`mt-5 space-y-2 ${skin.text}`}>{p.features.map((f, n) => <li key={n} className="flex gap-2"><CheckIcon className="mt-0.5 h-5 w-5 shrink-0" style={{ color: look.primary }} aria-hidden /> {f}</li>)}</ul>
              <div className="mt-auto pt-7">
                <Link href={p.href} className={`inline-block ${skin.button}`} style={{ backgroundColor: look.primary }}>
                  <EditableElement targetId={`${skin.id}.home.pricing.tier${i}.cta`} label={`Package ${i + 1} Button`} inline defaultValue="View package">{(v) => <span>{v}</span>}</EditableElement>
                </Link>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export function KitTeam({ skin, sectionContent }: SectionProps) {
  const { look, info, page, services, editing } = useBookingSite();
  if (!info.team.length && !editing) return null;
  return (
    <section id="team" className={`scroll-mt-24 py-20 lg:py-28 ${skin.tint}`}>
      <div className={skin.wrap}>
        <Head skin={skin} name="team" sectionContent={sectionContent} />
        {!info.team.length && <Empty skin={skin}>Staff who take bookings appear here.</Empty>}
        <ul className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {info.team.map((p) => {
            const only = p.serviceIds.length === 1 ? services.find((s) => s.id === p.serviceIds[0] && s.open) : null;
            return (
              <li key={p.id} className={`flex items-start gap-5 p-6 ${skin.card}`}>
                <StaffPhoto name={p.name} image={p.image} color={look.primary} className={`h-20 w-20 text-xl ${skin.photo}`} />
                <div className="min-w-0">
                  <h3 className={skin.h3}>{p.name}</h3>
                  <p className={skin.quiet}>{p.jobTitle}</p>
                  {p.bio && <p className={`mt-2 leading-relaxed ${skin.text}`}>{p.bio}</p>}
                  <Link href={only ? page('checkout', { listingId: only.id, staffId: p.id }) : page('services')} className={`mt-3 inline-block font-semibold underline ${skin.text}`}>Book {p.name.split(' ')[0]}</Link>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}

/** Photos the business put in its Gallery, or of its services. Owners can also set each one in the builder. */
export function KitGallery({ skin, sectionContent, galleries }: SectionProps & { galleries?: any[] | null }) {
  const { store, services, editing } = useBookingSite();
  const { componentOverrides } = useEditableContent();
  const [open, setOpen] = useState<{ src: string; title: string } | null>(null);
  const own = ((galleries?.length ? galleries : store.galleries) || []).flatMap((g: any) => (g.items || []).map((it: any) => ({ src: it.imageUrl, title: it.caption || it.altText || '' })));
  const photos = (own.length ? own : services.filter((s) => s.image).map((s) => ({ src: s.image as string, title: s.name }))).filter((p: any) => p.src).slice(0, 9);
  const chosen = Object.keys(componentOverrides || {}).filter((k) => k.startsWith(`${skin.id}.home.gallery.image`) && k.endsWith('.src')).length;
  const slots = editing ? Math.max(6, photos.length) : Math.max(photos.length, chosen ? 6 : 0);
  if (!editing && photos.length + chosen < 2) return null;
  return (
    <section id="gallery" className={`scroll-mt-24 py-20 lg:py-28 ${skin.plain}`}>
      <div className={skin.wrap}>
        <Head skin={skin} name="gallery" sectionContent={sectionContent} />
        <div className={`mt-12 ${skin.rows ? `grid grid-cols-2 gap-1.5 ${slots > 2 ? 'lg:grid-cols-3' : ''}` : `columns-2 gap-4 ${slots > 2 ? 'lg:columns-3' : ''}`}`}>
          {Array.from({ length: slots }, (_, i) => {
            const p = photos[i] || { src: '', title: '' };
            return (
              <EditableElement key={i} targetId={`${skin.id}.home.gallery.image${i + 1}.src`} label={`Photo ${i + 1}`} type="image" defaultValue={p.src}>
                {(v) => {
                  const src = v || p.src;
                  if (!src) return editing ? <div className={`mb-4 flex aspect-square items-center justify-center border border-dashed text-sm ${skin.line} ${skin.text}`}>Add a photo</div> : null;
                  return (
                    <button type="button" onClick={() => !editing && setOpen({ src, title: p.title })} aria-label={p.title ? `View ${p.title}` : `View photo ${i + 1}`} className={`group block w-full overflow-hidden ${skin.rows ? 'aspect-square' : `mb-4 break-inside-avoid ${skin.photo}`}`}>
                      <img src={src} alt={p.title} loading="lazy" className={skin.rows ? 'h-full w-full object-cover grayscale transition duration-500 group-hover:grayscale-0 group-focus-visible:grayscale-0' : 'w-full object-cover'} />
                    </button>
                  );
                }}
              </EditableElement>
            );
          })}
        </div>
      </div>
      {open && (
        <Dialog label={open.title || 'Photo'} onClose={() => setOpen(null)} className="bg-black sm:max-w-3xl">
          <img src={open.src} alt={open.title} className="max-h-[80dvh] w-full object-contain" />
          {open.title && <p className="p-4 text-center text-white">{open.title}</p>}
        </Dialog>
      )}
    </section>
  );
}

export function KitAbout({ skin, promotions, sectionContent: raw }: SectionProps & { promotions?: any[] | null }) {
  const { store, page, services, editing } = useBookingSite();
  const sectionContent = withoutOldSamples(raw);
  const { name, bannerUrl } = store;
  const about = store.aboutUs || store.description || '';
  const perks = ((promotions?.[0]?.perks || []) as any[]).map((p) => ({ title: p.label || p.title, description: p.description || '' })).filter((p) => p.title).slice(0, 3);
  const image = services.map((s) => s.image).find((s) => s && s !== bannerUrl) || bannerUrl || '';
  const at = `${skin.id}.home.benefits`;
  if (!about && !perks.length && !editing) return null;
  return (
    <section id="about" className={`scroll-mt-24 py-20 lg:py-28 ${skin.plain}`}>
      <div className={`${skin.wrap} grid items-center gap-12 lg:gap-20 ${image || editing ? 'lg:grid-cols-2' : ''}`}>
        <div>
          <EditableElement targetId={`${at}.badge`} label="Small Heading" defaultValue={sectionContent?.badge || ''}>{(v) => (v ? <p className={`mb-3 ${skin.quiet}`}>{v}</p> : null)}</EditableElement>
          <EditableElement targetId={`${at}.title`} label="About Title" defaultValue={sectionText(sectionContent, 'title', skin.copy.benefits.title, name ? `About ${name}` : '', skin.copy.benefits.title)}>{(v) => <h2 className={skin.h2}>{v}</h2>}</EditableElement>
          <EditableElement targetId={`${at}.description`} label="About Text" type="textarea" defaultValue={sectionText(sectionContent, 'description', undefined, about, 'Tell visitors who you are and what you do best.')}>{(v) => <p className={`mt-5 max-w-[60ch] whitespace-pre-line text-lg leading-relaxed ${skin.text}`}>{v}</p>}</EditableElement>
          {perks.length > 0 && (
            <dl className="mt-8 space-y-5">
              {perks.map((p, i) => (
                <div key={i}>
                  <EditableElement targetId={`${at}.items.${i}.title`} label={`Perk ${i + 1} Title`} defaultValue={p.title}>{(v) => <dt className={skin.h3}>{v}</dt>}</EditableElement>
                  <EditableElement targetId={`${at}.items.${i}.description`} label={`Perk ${i + 1} Text`} type="textarea" defaultValue={p.description}>{(v) => (v ? <dd className={skin.text}>{v}</dd> : null)}</EditableElement>
                </div>
              ))}
            </dl>
          )}
          {skin.rows && (
            <>
              <EditableElement targetId={`${at}.commitmentTitle`} label="Promise Title (optional)" defaultValue="">{(v) => (v ? <h3 className={`mt-8 ${skin.h3}`}>{v}</h3> : null)}</EditableElement>
              <EditableElement targetId={`${at}.commitmentText`} label="Promise Text (optional)" type="textarea" defaultValue="">{(v) => (v ? <p className={`mt-2 ${skin.text}`}>{v}</p> : null)}</EditableElement>
            </>
          )}
          <Link href={page('about')} className={`mt-8 inline-block ${skin.ghost}`}><EditableElement targetId={skin.aboutButtonTarget} label="About Button" inline defaultValue={skin.copy.benefits.buttonText}>{(v) => <span>{v}</span>}</EditableElement></Link>
        </div>
        {(image || editing) && (
          <EditableElement targetId={skin.aboutImageTarget} label="About Photo" type="image" defaultValue={image}>
            {(v) => (v || image ? <img src={v || image} alt="" loading="lazy" className={`aspect-[4/3] w-full object-cover ${skin.photo}`} /> : <div className={`flex aspect-[4/3] items-center justify-center border border-dashed text-sm ${skin.line} ${skin.text}`}>Add a photo</div>)}
          </EditableElement>
        )}
      </div>
    </section>
  );
}

export interface Quote { id: string; quote: string; name: string; note: string; rating: number | null; image?: string; own?: number }

/** Reviews customers left after a completed booking, then quotes the business added itself. Never samples. */
export function quotesOf(reviews: any[], testimonials?: any[] | null): Quote[] {
  return [
    ...reviews.map((r) => ({ id: r.id, quote: r.comment, name: r.name, note: r.service ? `Booked ${r.service}` : 'Verified booking', rating: r.rating })),
    ...(testimonials || []).map((t: any, i: number) => ({ id: t.id || `t${i}`, own: i, quote: t.quote || t.content || '', name: t.authorName || t.author?.name || (typeof t.author === 'string' ? t.author : '') || 'Client', note: t.authorTitle || '', rating: t.rating ?? null, image: t.avatarUrl })),
  ].filter((q) => q.quote);
}

export function KitReviews({ skin, testimonials, sectionContent }: SectionProps & { testimonials?: any[] | null }) {
  const { info, store, editing } = useBookingSite();
  const quotes = quotesOf(info.reviews.latest, testimonials?.length ? testimonials : store.testimonials).slice(0, skin.rows ? 4 : 6);
  if (!quotes.length && !editing) return null;
  const quote = `mt-3 leading-relaxed ${skin.text} ${skin.rows ? 'text-2xl' : 'text-lg'}`;
  return (
    <section id="testimonials" className={`scroll-mt-24 py-20 lg:py-28 ${skin.tint}`}>
      <div className={skin.wrap}>
        <Head skin={skin} name="testimonials" sectionContent={sectionContent} />
        {info.reviews.average && <p className={`mt-5 flex items-center gap-2 font-semibold ${skin.text}`}><Stars value={info.reviews.average} className="h-5 w-5" /> {info.reviews.average} from {info.reviews.count} review{info.reviews.count === 1 ? '' : 's'}</p>}
        {!quotes.length && <Empty skin={skin}>Customer reviews appear here after completed bookings.</Empty>}
        <div className={`mt-10 ${skin.rows ? 'grid lg:grid-cols-2 lg:gap-x-16' : 'grid gap-5 md:grid-cols-2 lg:grid-cols-3'}`}>
          {quotes.map((q) => (
            <figure key={q.id} className={skin.rows ? `border-t py-8 ${skin.line}` : `p-7 ${skin.card}`}>
              {q.rating ? <Stars value={q.rating} /> : null}
              {/* The owner can edit quotes the business added. What a customer wrote stays as written. */}
              {q.own === undefined ? <blockquote className={quote}>{q.quote}</blockquote> : <EditableElement targetId={`home.testimonials.items.${q.own}.quote`} label={`Quote ${q.own + 1}`} type="textarea" defaultValue={q.quote}>{(v) => <blockquote className={quote}>{v}</blockquote>}</EditableElement>}
              <figcaption className="mt-4 flex items-center gap-3">
                {q.own !== undefined && <EditableElement targetId={`home.testimonials.items.${q.own}.avatar`} label={`Quote ${q.own + 1} Photo`} type="image" defaultValue={q.image || ''}>{(v) => (v ? <img src={v} alt="" loading="lazy" className={`h-11 w-11 object-cover ${skin.photo}`} /> : null)}</EditableElement>}
                <span className={skin.strong}>
                  {q.own === undefined ? <span className="font-bold">{q.name}</span> : <EditableElement targetId={`home.testimonials.items.${q.own}.${skin.quoteName}`} label={`Quote ${q.own + 1} Name`} inline defaultValue={q.name}>{(v) => <span className="font-bold">{v}</span>}</EditableElement>}
                  {q.own === undefined ? <span className={`block ${skin.quiet}`}>{q.note}</span> : <EditableElement targetId={`home.testimonials.items.${q.own}.role`} label={`Quote ${q.own + 1} Role`} defaultValue={q.note}>{(v) => (v ? <span className={`block ${skin.quiet}`}>{v}</span> : null)}</EditableElement>}
                </span>
              </figcaption>
            </figure>
          ))}
        </div>
      </div>
    </section>
  );
}

export function KitFaqs({ skin, faqs, sectionContent }: SectionProps & { faqs?: any[] | null }) {
  const { info, store, page } = useBookingSite();
  const own = (faqs?.length ? faqs : store.faqs) || [];
  const items = own.length ? own : info.hours.length ? bookingFaqs(info) : [];
  return (
    <section id="faq" className={`scroll-mt-24 py-20 lg:py-28 ${skin.plain}`}>
      <div className={`${skin.wrap} grid gap-12 lg:grid-cols-[2fr_3fr] lg:gap-20`}>
        <div><Head skin={skin} name="faqs" sectionContent={sectionContent} /><Link href={page('contact')} className={`mt-6 inline-block font-semibold underline ${skin.text}`}>Contact us</Link></div>
        <div className={skin.rows ? `border-t ${skin.line}` : 'space-y-3'}>
          {items.map((f: any, i: number) => (
            <details key={f.id || i} className={`group ${skin.rows ? `border-b ${skin.line}` : `px-6 ${skin.card}`}`}>
              <summary className={`flex cursor-pointer list-none items-center justify-between gap-4 py-5 [&::-webkit-details-marker]:hidden ${skin.h3}`}>
                <EditableElement targetId={`${skin.faqTarget(i)}.question`} label={`Question ${i + 1}`} defaultValue={f.question}>{(v) => <span>{v}</span>}</EditableElement>
                <ChevronDownIcon className="h-5 w-5 shrink-0 transition-transform group-open:rotate-180" aria-hidden />
              </summary>
              <EditableElement targetId={`${skin.faqTarget(i)}.answer`} label={`Answer ${i + 1}`} type="textarea" defaultValue={f.answer}>{(v) => <p className={`max-w-[65ch] whitespace-pre-line pb-6 leading-relaxed ${skin.text}`}>{v}</p>}</EditableElement>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

export function KitVisit({ skin, sectionContent }: SectionProps) {
  const { store, info, look, page } = useBookingSite();
  const places = placesOf(store);
  const mapped = places.find((p) => p.address);
  const chat = whatsAppUrl(store.contactPhone);
  const link = 'font-semibold underline';
  return (
    <section id="contact" className={`scroll-mt-24 py-20 lg:py-28 ${skin.tint}`}>
      <div className={`${skin.wrap} grid gap-12 lg:gap-16 ${mapped ? 'lg:grid-cols-2' : ''}`}>
        <div>
          <Head skin={skin} name="visit" sectionContent={sectionContent} />
          <div className={`mt-10 grid gap-10 sm:grid-cols-2 ${skin.text}`}>
            {info.hours.length > 0 && <div><h3 className={`mb-3 ${skin.h3}`}>{info.openNow ? 'Open now' : 'Opening hours'}</h3><OpeningHours info={info} />{info.closedDates.length > 0 && <p className="mt-3 text-sm">Also closed: {info.closedDates.map((d) => new Date(`${d}T00:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })).join(', ')}</p>}</div>}
            <div className="space-y-5">
              {places.map((p, i) => (
                <address key={i} className="space-y-1 not-italic">
                  <h3 className={skin.h3}>{p.label || (i === 0 ? 'Contact' : `Branch ${i + 1}`)}</h3>
                  {p.address && <p>{p.address} <a className={link} href={mapsUrl(p.address)} target="_blank" rel="noopener noreferrer">Directions</a></p>}
                  {p.phone && <p><a className={link} href={`tel:${p.phone}`}>{p.phone}</a></p>}
                  {p.email && <p><a className={`${link} break-all`} href={`mailto:${p.email}`}>{p.email}</a></p>}
                </address>
              ))}
              <p className="flex flex-wrap gap-3 pt-1">
                <Link href={page('contact')} className={skin.button} style={{ backgroundColor: look.primary }}>Send a message</Link>
                {chat && <a href={chat} target="_blank" rel="noopener noreferrer" className={skin.ghost}>WhatsApp</a>}
              </p>
            </div>
          </div>
        </div>
        {mapped && <iframe title={`Map to ${store.name || 'us'}`} src={mapsEmbed(mapped.address)} loading="lazy" referrerPolicy="no-referrer-when-downgrade" className={`h-80 w-full lg:h-full ${skin.photo} ${skin.rows ? 'grayscale' : ''}`} />}
      </div>
    </section>
  );
}

export function KitCta({ skin, sectionContent: raw }: SectionProps) {
  const sectionContent = withoutOldSamples(raw);
  const { look, page, info } = useBookingSite();
  const at = `${skin.id}.home.cta`;
  const copy = skin.copy.cta;
  return (
    <section id="cta" className="text-white" style={{ backgroundColor: skin.rows ? '#0a0a0a' : look.primary }}>
      <div className={skin.rows ? '' : 'bg-black/30'}>
        <div className={`${skin.wrap} flex flex-col gap-8 py-20 lg:flex-row lg:items-end lg:justify-between lg:py-24`}>
          <div>
            <EditableElement targetId={`${at}.badge`} label="Small Heading" defaultValue={sectionContent?.badge || ''}>{(v) => (v ? <p className="mb-3 text-white/85">{v}</p> : null)}</EditableElement>
            <EditableElement targetId={`${at}.title`} label="CTA Title" defaultValue={sectionText(sectionContent, 'title', undefined, '', copy.title)}>{(v) => <h2 className={`max-w-[18ch] !text-white ${skin.h2}`}>{v}</h2>}</EditableElement>
            <EditableElement targetId={`${at}.description`} label="CTA Text" type="textarea" defaultValue={sectionText(sectionContent, 'description', undefined, '', copy.description)}>{(v) => <p className="mt-4 text-lg text-white/85">{v}</p>}</EditableElement>
            {info.hours.length > 0 && <p className="mt-2 text-white/75">{changeTerms(info.terms)}</p>}
          </div>
          <Link href={page('services')} className={`shrink-0 self-start bg-white !text-black lg:self-auto ${skin.button}`}>
            <EditableElement targetId={skin.ctaButtonTarget} label="CTA Button" inline defaultValue={sectionText(sectionContent, 'buttonText', undefined, '', copy.buttonText)}>{(v) => <span>{v}</span>}</EditableElement>
          </Link>
        </div>
      </div>
    </section>
  );
}
