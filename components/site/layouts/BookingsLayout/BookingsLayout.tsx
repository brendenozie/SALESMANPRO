import React, { ReactNode } from 'react';
import Header from './header/Header';
import Footer from './footer/Footer';

export default function BookingsHeaderLayout({ children }: { params: { storeFormData: any }; children: ReactNode }) {
  return (
    <>
      <Header />
      <section className="bg-neutral-50 dark:bg-neutral-950">{children}</section>
      <Footer />
    </>
  );
}
