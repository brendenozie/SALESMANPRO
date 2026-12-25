"use client";

import React from "react";
import ListingsHero from "../../realestate/listings/HeroSection";

export default function HeroSection(props: Omit<React.ComponentProps<typeof ListingsHero>, "basePath">) {
  return <ListingsHero {...props} basePath="propertymanagement" />;
}
