// app/admin/[slug]/client-inventory/ClientInventoryClient.tsx

"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import ProductRequestModal from "@/components/ProductRequestModal";
import AddToProductMarketModal from "@/components/AddToProductMarketModal";
import { DirectPayLinkModal } from "@/components/dashboard/DirectPayLinkModal";
import { MarketListingForm, IStoreCategory } from "@/types/typings";




interface ClientProps {
  companyId: string;
  productsData: MarketListingForm[];  
  categoriesData: IStoreCategory[];
}

export default function ListingsClient({ companyId, categoriesData, productsData }: ClientProps) {
  const router = useRouter();
  // State for modal visibility + selected product
  const [showRemoveProductModal, setShowRemoveProductModal] = useState(false);
  const [showRequestModal, setShowRequestModal] = useState(false);
  const [showAddToMarketModal, setShowAddToMarketModal] = useState(false);
  const [showPayLinkModal, setShowPayLinkModal] = useState(false);
  const [payLinkProduct, setPayLinkProduct] = useState<any>(null);
  const [selectedProduct, setSelectedProduct] = useState<MarketListingForm | undefined | null>();

  return (    
        <div className="container mx-auto p-6 sm:p-10 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 min-h-screen transition-colors duration-300">
          <h1 className="text-3xl sm:text-4xl font-extrabold text-center text-slate-900 dark:text-white mb-10 tracking-tight">
            My Market Place
          </h1>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm p-6 sm:p-8">
            
            <div className="flex flex-wrap justify-between items-center mb-6 gap-4">
              <h2 className="text-xl font-bold text-slate-900 dark:text-white">Listings</h2>
              <div className="flex items-center space-x-3">
                <Link
                  href="pay-links"
                  className="bg-emerald-600 text-white py-2 px-4 rounded-lg hover:bg-emerald-700 font-semibold transition shadow-md flex items-center space-x-1.5"
                >
                  <span>⚡ Manage Pay Links</span>
                </Link>
                <button
                  onClick={() => setShowAddToMarketModal(true)}
                  className="bg-blue-600 text-white py-2 px-4 rounded-lg hover:bg-blue-700 font-semibold transition shadow-md"
                >
                  Add New Product To Market Place
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
              {productsData && productsData.map((product,index) => (
                <div
                  key={index}//{product._id}
                  className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl p-6 transition hover:shadow-md duration-200"
                >
                  <h3 className="text-xl font-bold text-slate-900 dark:text-white mb-2 hover:text-blue-600 dark:hover:text-blue-400 transition-colors">
                    {product.name}
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-300 mb-1">
                    Description: {product.description}
                  </p>
                  <p className="text-sm text-slate-600 dark:text-slate-300 mb-1">Quantity: {product.quantity}</p>
                  <p className="text-sm text-slate-600 dark:text-slate-300 mb-1">
                    Buying Price: {product.buyingPrice}
                  </p>
                  <p className="text-sm text-slate-600 dark:text-slate-300 mb-4 font-semibold">
                    Selling Price: {product.sellingPrice}
                  </p>

                  <div className="flex flex-wrap justify-end mt-2 gap-2">
                    <button
                      onClick={() => {
                        setPayLinkProduct(product);
                        setShowPayLinkModal(true);
                      }}
                      className="px-3 py-2 rounded-lg bg-emerald-600 text-white font-medium transition-all duration-300 ease-in-out hover:bg-emerald-700 shadow-md hover:shadow-lg flex items-center space-x-1"
                      title="Generate Direct Pay Link"
                    >
                      <span>⚡ Pay Link</span>
                    </button>

                    <button
                      onClick={() => {
                        setSelectedProduct(product);
                        setShowAddToMarketModal(true);
                      }}
                      className="px-3 py-2 rounded-lg bg-blue-500 text-white font-medium transition-all duration-300 ease-in-out hover:bg-blue-600 shadow-md hover:shadow-lg"
                    >
                      Edit Product
                    </button>

                    <button
                      onClick={() => {
                        setSelectedProduct(product);
                        setShowRemoveProductModal(true);
                      }}
                      className="px-3 py-2 rounded-lg bg-red-500 text-white font-medium transition-all duration-300 ease-in-out hover:bg-red-600 shadow-md hover:shadow-lg"
                    >
                      Remove Product
                    </button>
                  </div>
                </div>
              ))}

              {productsData && productsData.length === 0 && (
                <div className="col-span-full text-center py-10">
                  <p className="text-gray-500 text-xl">
                    No products available in the marketplace.
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* ========== Modals ========== */}
          {showPayLinkModal && payLinkProduct && (
            <DirectPayLinkModal
              isOpen={showPayLinkModal}
              onClose={() => {
                setShowPayLinkModal(false);
                setPayLinkProduct(null);
              }}
              product={payLinkProduct}
              companyId={companyId}
            />
          )}

          {showRemoveProductModal && selectedProduct && (
            <ProductRequestModal
              showRequestProductModal={showRemoveProductModal}
              setShowRequestProductModal={setShowRemoveProductModal}
              product={selectedProduct}
            />
          )}

          {showAddToMarketModal && (
            <AddToProductMarketModal
              showRequestProductModal={showAddToMarketModal}
              setShowRequestProductModal={setShowAddToMarketModal}
              product={null}   
              marketListItem={selectedProduct}
              categories={categoriesData}
              companyId={companyId}
              locations={[]}
              refreshInventory={() => router.refresh()}
            />
          )}

          {showRequestModal && selectedProduct && (
            <ProductRequestModal
              showRequestProductModal={showRequestModal}
              setShowRequestProductModal={setShowRequestModal}
              product={selectedProduct}
            />
          )}
        </div>
  );
}
