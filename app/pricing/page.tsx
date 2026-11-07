"use client";

import React from "react";
import MainLayout from "@/components/MainLayout";
import PricingTable from "@/components/pricingTable";

export default function PricingPage() {
  return (
    <MainLayout>
      <div className="pt-20">
        <PricingTable />
      </div>
    </MainLayout>
  );
}

