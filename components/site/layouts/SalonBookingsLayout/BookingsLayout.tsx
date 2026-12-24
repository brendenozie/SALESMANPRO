import React, { ReactNode } from 'react';
import Header from './header/Header';
import Footer from './footer/Footer';

export default function SalonBookingsHeaderLayout({ children }: { params: { storeFormData: any }; children: ReactNode }) {
  return (
    <>
      <Header />
      <section className="bg-stone-50 dark:bg-stone-950">{children}</section>
      <Footer />
    </>
  );
}
