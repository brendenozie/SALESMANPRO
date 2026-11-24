
import React, { ReactNode } from "react";
import Header from "./header/Header";
import Footer from "./footer/Footer";

interface RestaurantLayoutProps {
  params: { storeFormData: any };
  children: ReactNode;
}

export default function RestaurantHeaderLayout({ params, children }: RestaurantLayoutProps) {
  

  return (
    <div className="w-full max-w-full overflow-x-clip">
      <div id="section-header" data-editor-section="header" data-editor-component="Header">
        <Header/>
      </div>
      {/* Main Content Area */}
      <section className="w-full max-w-full overflow-x-clip">{children}</section>
      <div id="section-footer" data-editor-section="footer" data-editor-component="Footer">
        <Footer/>
      </div>
    </div>
  );
}