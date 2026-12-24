import React, { ReactNode } from 'react';
import Header from './header/Header';
import Footer from './footer/Footer';

export default function BarbershopBookingsHeaderLayout({ children }: { params: { storeFormData: any }; children: ReactNode }) {
  return (
    <>
      <Header />
      <section className="bg-white dark:bg-[#0a0a0a]">{children}</section>
      <Footer />
    </>
  );
}
