import React, { ReactNode } from "react";
import Header from "./header/Header";
import Footer from "./footer/Footer";
import { THEME_VARS } from "./shared";
import { StoreForm } from "@/types/typings";

interface Automotive2LayoutProps {
  params: { storeFormData: StoreForm };
  children: ReactNode;
}

const Automotive2Layout: React.FC<Automotive2LayoutProps> = ({ params, children }) => (
  <div className={THEME_VARS}>
    <div id="section-header" data-editor-section="header" data-editor-component="Header">
      <Header storeFormData={params.storeFormData} />
    </div>

    <section>{children}</section>

    <div id="section-footer" data-editor-section="footer" data-editor-component="Footer">
      <Footer storeFormData={params.storeFormData} />
    </div>
  </div>
);

export default Automotive2Layout;
