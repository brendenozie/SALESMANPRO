"use client";

import MainLayout from "@/components/MainLayout";
import Banner from "@/components/Banner";
import WhyChooseUs from "@/components/WhyChooseUs"; // Assuming this will be updated to a feature section
import PlayStoreBanner from "@/components/PlayStoreBanner"; // Assuming this will be updated to a CTA section
import PricingTable from "@/components/pricingTable";
import Testimonials from "@/components/Testimonials";
import Join from "@/components/Join";
import Pic from "@/components/Pic";
import AboutUs from "@/components/AboutUs";

const Home = () => {
  return (
    <MainLayout>
      <div className="flex flex-col overflow-x-hidden">
        {/*
          Hero Section: The main entry point to the site, designed to be visually
          stunning and immediately grab the user's attention.
        */}
        <Banner />      

        <AboutUs />
        
        <Pic />
        
        <WhyChooseUs />
        
        <Testimonials />
        
        <PricingTable />
        
        <Join />

        <PlayStoreBanner />
      </div>
    </MainLayout>
  );
};

export default Home;