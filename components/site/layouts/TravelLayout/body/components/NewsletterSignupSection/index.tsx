'use client';

import React from 'react';
import { EditableElement } from '@/contexts/EditableContentContext';
import EnquiryForm from '@/components/site/travel/EnquiryForm';
import { travelText, type SectionProps } from '../../../shared';

/** Enquiries from the home page. The builder's older name for this section is kept, so saved sites still find it. */
export default function ContactSection({ title, subtitle }: SectionProps) {
  return (
    <section id="contact" className="scroll-mt-20 bg-gradient-to-br from-indigo-600 to-purple-700 px-4 py-20 dark:from-indigo-950 dark:to-purple-950">
      <div className="mx-auto max-w-3xl text-center">
        <EditableElement targetId="travel.home.newsletter.title" componentKey="NewsletterSignupSection" elementKey="title" label="Section Title" defaultValue={travelText(title, 'Plan your trip with us')}>
          {(val) => <h2 className="font-serif text-4xl font-bold leading-tight text-white md:text-5xl">{val}</h2>}
        </EditableElement>
        <EditableElement targetId="travel.home.newsletter.subtitle" componentKey="NewsletterSignupSection" elementKey="subtitle" label="Section Subtitle" defaultValue={travelText(subtitle, 'Tell us where you want to go, when, and with whom. We will help you put it together.')}>
          {(val) => <p className="mx-auto mb-10 mt-4 max-w-2xl text-lg leading-relaxed text-indigo-100">{val}</p>}
        </EditableElement>
        <div className="rounded-3xl bg-white p-6 text-left shadow-2xl dark:bg-slate-900 sm:p-10">
          <EnquiryForm
            buttonLabel={<EditableElement targetId="travel.home.newsletter.buttonText" label="Button Text" defaultValue="Send message" inline>{(val) => <>{val}</>}</EditableElement>}
          />
        </div>
      </div>
    </section>
  );
}
