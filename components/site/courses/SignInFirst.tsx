'use client';

import React from 'react';
import { useStoreContext } from '@/contexts/StoreContext';
import { goToSignIn } from './academy';

/** Learners sign in with their email. They come back to the page they were on. */
export default function SignInFirst({ message, children }: { message: string; children?: React.ReactNode }) {
  const { storeFormData } = (useStoreContext() || {}) as any;
  const primary = storeFormData?.themeSettings?.primaryColor || '#1e3a8a';
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-32 dark:bg-slate-950">
      <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <h1 className="font-serif text-3xl font-bold text-slate-900 dark:text-white">{storeFormData?.name || 'Your courses'}</h1>
        <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">{message}</p>
        <button type="button" onClick={() => goToSignIn('signin')} className="mt-8 w-full rounded-xl px-5 py-3 text-sm font-bold text-white" style={{ backgroundColor: primary }}>Sign in</button>
        <button type="button" onClick={() => goToSignIn('signup')} className="mt-3 w-full rounded-xl border border-slate-200 px-5 py-3 text-sm font-bold text-slate-900 dark:border-slate-700 dark:text-white">Create an account</button>
        {children}
      </div>
    </main>
  );
}
