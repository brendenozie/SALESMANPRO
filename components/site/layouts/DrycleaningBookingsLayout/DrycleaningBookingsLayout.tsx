import React, { ReactNode } from 'react';
import Header from './header/Header';
import Footer from './footer/Footer';

export default function DrycleaningBookingsHeaderLayout({ children }: { params: { storeFormData: any }; children: ReactNode }) {
  return (
    <>
      <Header />
      <section className="bg-slate-50 dark:bg-[#070a12]">{children}</section>
      <Footer />
    </>
  );
}
