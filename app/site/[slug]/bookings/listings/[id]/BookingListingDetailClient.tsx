"use client";

import React, { useState } from "react";
import Image from "next/image";
import Section from "@/components/site/Section/Section";
import ProductGrid from "@/components/site/productGrid/ProductGrid";
import NewsletterSection from "@/components/site/NewsletterSection/NewsletterSection";
import { StarIcon, PlusIcon, MinusIcon } from "@heroicons/react/24/solid";
import { useStateContext } from "@/contexts/ContextProvider";
import WhatsAppInquiry from "@/components/site/layouts/EcommerceLayout/body/components/WhatsAppInquiry";

export default function BookingListingDetailClient({
  product,
  related,
}: {
  product: any;
  related: any[];
}) {
  const { addToCart, cart } = useStateContext();
  const [mainIndex, setMainIndex] = useState(0);
  const quantity = cart.find((c: any) => c.id === product.id)?.quantity || 0;
  const images = Array.isArray(product.images) ? product.images : [];
  const mainImg =
    typeof images[mainIndex] === "string"
      ? images[mainIndex]
      : images[mainIndex]?.url || "/placeholder.png";
  const price = Number(product.finalPrice ?? product.sellingPrice ?? product.price ?? 0);
  const title = product.title || product.name || "Listing";

  return (
    <div className="bg-gray-50 dark:bg-gray-900 text-gray-800 dark:text-gray-200">
      <div className="max-w-7xl mx-auto px-4 py-12 grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Image Gallery */}
        <div>
          <div className="relative w-full h-[400px] rounded-lg overflow-hidden shadow-md">
            <Image src={mainImg} alt={title} fill className="object-cover" />
          </div>
          {images.length > 1 && (
            <div className="flex mt-4 space-x-2">
              {images.map((img: any, idx: number) => {
                const src = typeof img === "string" ? img : img?.url || "/placeholder.png";
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setMainIndex(idx)}
                    className={idx === mainIndex ? "ring-2 ring-blue-500 rounded" : ""}
                  >
                    <div className="relative w-20 h-20 rounded overflow-hidden">
                      <Image src={src} alt={`${title}-${idx}`} fill className="object-cover" />
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Details */}
        <div className="space-y-6">
          <h1 className="text-3xl font-bold">{title}</h1>
          <div className="flex items-center">
            {Array.from({ length: 5 }).map((_, i) => (
              <StarIcon
                key={i}
                className={`h-5 w-5 ${(product.rating ?? 0) > i ? "text-yellow-400" : "text-gray-300"}`}
              />
            ))}
            <span className="ml-2 text-gray-600">({product.rating ?? 0})</span>
          </div>
          <p className="text-2xl font-semibold text-blue-600">KES {price.toLocaleString()}</p>
          <p className="leading-relaxed">{product.description}</p>

          {/* Quantity & Add to Cart */}
          <div className="flex items-center space-x-4">
            <button
              type="button"
              onClick={() => addToCart(product)}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded"
            >
              Add to Cart
            </button>
            {quantity > 0 && (
              <div className="flex items-center space-x-2">
                <button type="button" onClick={() => addToCart(product)}>
                  <PlusIcon className="h-5 w-5" />
                </button>
                <span>{quantity}</span>
                <button type="button" onClick={() => addToCart({ ...product, quantity: -1 })}>
                  <MinusIcon className="h-5 w-5" />
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Related Products */}
      {related.length > 0 && (
        <Section title="You might also like">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {related.map((r) => {
              const rImg =
                typeof r.images?.[0] === "string" ? r.images[0] : r.images?.[0]?.url || "/placeholder.png";
              return (
                <ProductGrid
                  key={r.id}
                  products={[
                    {
                      id: r.id,
                      name: r.title || r.name,
                      slug: r.slug,
                      price: r.finalPrice ?? r.sellingPrice ?? 0,
                      imageUrl: rImg,
                    },
                  ]}
                />
              );
            })}
          </div>
        </Section>
      )}

      <NewsletterSection />

      <WhatsAppInquiry
        productName={title}
        productPrice={price}
        productUrl={typeof window !== "undefined" ? window.location.href : ""}
        phoneNumber="254712345678"
      />
    </div>
  );
}
