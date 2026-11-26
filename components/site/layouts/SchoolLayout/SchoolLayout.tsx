import React, { ReactNode } from "react";
import Header from "./header/Header";
import Footer from "./footer/Footer";

interface SchoolLayoutProps {
  params: { storeFormData: any };
  children: ReactNode;
}

export default function SchoolLayout({ children }: SchoolLayoutProps) {
  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 overflow-x-clip">
      <div id="section-header" data-editor-section="header" data-editor-component="Header">
        <Header />
      </div>
      <main className="flex-1 w-full">{children}</main>
      <div id="section-footer" data-editor-section="footer" data-editor-component="Footer">
        <Footer />
      </div>
    </div>
  );
}
