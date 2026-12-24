export interface ContactFields {
  name: string;
  email: string;
  phone?: string;
  message: string;
  /** Hidden field that only bots fill in. */
  website?: string;
}

/** What the landing page contact form sends to POST /api/admin/inquiries. */
export const contactPayload = (store: { id?: string; slug?: string | null } | null | undefined, form: ContactFields) => ({
  companyId: store?.id || store?.slug,
  clientName: form.name.trim(),
  clientEmail: form.email.trim(),
  clientPhone: form.phone?.trim() || undefined,
  message: form.message.trim(),
  website: form.website || undefined,
});
