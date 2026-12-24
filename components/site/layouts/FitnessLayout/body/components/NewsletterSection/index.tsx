'use client';

import React from 'react';
import { EditableElement } from '@/contexts/EditableContentContext';
import EnquiryForm from '@/components/site/fitness/EnquiryForm';
import { SectionHeading, SectionShell, type SectionProps } from '../../../shared';

/** A message to the gym. It arrives with the other enquiries. */
export default function NewsletterSection({ title, subtitle }: SectionProps) {
  return (
    <SectionShell id="contact" tinted>
      <div className="grid gap-10 lg:grid-cols-2">
        <SectionHeading id="newsletter" title={title} subtitle={subtitle} defaults={{ title: 'Come and see us', subtitle: 'Ask about a first visit, a class or a membership. We will get back to you.' }} />
        <EnquiryForm buttonLabel={<EditableElement targetId="fitness.home.newsletter.ctaText" label="Button text" defaultValue="Send message" inline>{(val) => <span>{val}</span>}</EditableElement>} />
      </div>
    </SectionShell>
  );
}
