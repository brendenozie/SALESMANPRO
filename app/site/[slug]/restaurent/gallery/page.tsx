"use client";

import RestaurantGallery from "@/components/site/layouts/RestaurantLayout/components/RestaurantGallery";

export default function RestaurantGalleryPage() {
  return (
    <main className="min-h-screen bg-white pt-24 dark:bg-gray-900">
      <RestaurantGallery showEmpty />
    </main>
  );
}
