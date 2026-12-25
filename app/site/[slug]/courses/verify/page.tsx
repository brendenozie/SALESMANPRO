import React from 'react';
import prisma from '@/server/db/prismadb';
import { notFound } from 'next/navigation';
import { findCompanyCached } from '@/lib/company-fetcher';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Check a certificate', robots: { index: false } };

/** Anyone with a certificate number can check it. It shows only what is printed on the certificate. */
export default async function VerifyCertificatePage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ number?: string }> }) {
  const [{ slug }, { number }] = await Promise.all([params, searchParams]);
  const company = await findCompanyCached(slug, 'lean');
  if (!company) notFound();
  const asked = String(number || '').trim().toUpperCase().slice(0, 60);
  const cert = asked ? await prisma.courseCertificate.findFirst({ where: { certificateNo: asked, companyId: company.id }, select: { certificateNo: true, recipientName: true, courseTitle: true, issuedAt: true, revokedAt: true } }) : null;
  return (
    <main className="min-h-screen bg-slate-50 px-4 pb-24 pt-32 text-slate-900 dark:bg-slate-950 dark:text-white">
      <div className="mx-auto max-w-xl">
        <h1 className="font-serif text-4xl font-bold">Check a certificate</h1>
        <form method="get" className="mt-8 flex gap-2">
          <input name="number" required defaultValue={asked} aria-label="Certificate number" placeholder="CERT-..." className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm dark:border-slate-700 dark:bg-slate-900" />
          <button type="submit" className="rounded-xl bg-slate-900 px-6 py-3 text-sm font-bold text-white dark:bg-white dark:text-slate-900">Check</button>
        </form>
        {asked && (
          <div role="status" className="mt-8 rounded-3xl border border-slate-200 bg-white p-8 dark:border-slate-800 dark:bg-slate-900">
            {cert && !cert.revokedAt ? (
              <>
                <p className="text-sm font-bold text-emerald-600 dark:text-emerald-400">This certificate is genuine.</p>
                <p className="mt-4 text-2xl font-bold">{cert.recipientName}</p>
                <p className="mt-1 text-slate-600 dark:text-slate-300">completed {cert.courseTitle}</p>
                <p className="mt-4 text-sm text-slate-500 dark:text-slate-400">Issued by {company.name} on {cert.issuedAt.toLocaleDateString('en-GB', { dateStyle: 'long' })}. Number {cert.certificateNo}.</p>
              </>
            ) : <p className="text-sm font-bold text-rose-600 dark:text-rose-400">{cert ? 'This certificate was withdrawn by the academy.' : `${company.name} has not issued a certificate with this number.`}</p>}
          </div>
        )}
      </div>
    </main>
  );
}
