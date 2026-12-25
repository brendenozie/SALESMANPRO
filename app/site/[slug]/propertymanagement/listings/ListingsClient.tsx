"use client";

import React from "react";
import PropertyCard from "@/components/site/layouts/PropertyManagementLayout/body/components/PropertyCard";
import Listings from "../../realestate/listings/ListingsClient";

export default function ListingsClient(props: Omit<React.ComponentProps<typeof Listings>, "basePath" | "Card">) {
  return <Listings {...props} basePath="propertymanagement" Card={PropertyCard} />;
}
