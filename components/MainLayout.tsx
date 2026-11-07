import React, { PropsWithChildren } from "react";
import Header from "./Header";
import Footer from "./Footer";
import { Toaster } from "react-hot-toast";
import Script from "next/script";

const MainLayout = (props: PropsWithChildren) => {
  return (
    <div className="bg-gray-50 dark:bg-slate-950 text-gray-900 dark:text-slate-100 flex flex-col min-h-screen transition-colors duration-200">
      {/* Header */}
      <Header />

      {/* Main Content */}
      <main className="flex-1">
        {props.children}
      </main>

      {/* Footer */}
      <Footer />
      
      {/* Toast Notifications */}
      <Toaster position="bottom-right" />
      {/* <!-- Google tag (gtag.js) --> */}
      {/* Google Analytics */}
        <Script
          src="https://www.googletagmanager.com/gtag/js?id=G-JQJSSHQD25"
          strategy="afterInteractive"
        />
        <Script id="google-analytics" strategy="afterInteractive">
          {`
            window.dataLayer = window.dataLayer || [];
            function gtag(){dataLayer.push(arguments);}
            gtag('js', new Date());
            gtag('config', 'G-JQJSSHQD25');
          `}
        </Script>
    </div>
  );
};

export default MainLayout;