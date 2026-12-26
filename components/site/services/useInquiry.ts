'use client';

import { useState } from 'react';
import { useBookingSite } from './useBookingSite';

/** The message form on a home page. It arrives in the business's own inbox. */
export function useInquiry() {
  const { store } = useBookingSite();
  const [form, setForm] = useState({ name: '', email: '', phone: '', message: '' });
  const [topic, setTopic] = useState('');
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent' | 'failed'>('idle');
  // No name attributes: if the form is sent before the page is ready, nothing personal ends up in the address.
  const field = (key: keyof typeof form) => ({
    id: `inquiry-${key}`,
    value: form[key],
    onChange: (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value })),
  });
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus('sending');
    try {
      const head = [`Website enquiry${topic ? `: ${topic}` : ''}`, `Name: ${form.name}`, `Email: ${form.email}`, ...(form.phone ? [`Phone: ${form.phone}`] : [])];
      const content = `${head.join('\n')}\n\n${form.message}`;
      const res = await fetch('/api/conversations/send-to-admin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ companyId: store.id, name: form.name, email: form.email, content }),
      });
      if (!res.ok) throw new Error('not sent');
      setForm({ name: '', email: '', phone: '', message: '' });
      setStatus('sent');
    } catch {
      setStatus('failed');
    }
  };
  return { form, field, topic, setTopic, status, reset: () => setStatus('idle'), submit };
}
