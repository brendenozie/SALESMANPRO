/* eslint-disable @next/next/no-img-element */
"use client";

import React from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  BoltIcon,
  MapIcon,
  ShieldCheckIcon,
  WrenchScrewdriverIcon,
  CircleStackIcon,
  ArrowRightIcon,
  CalendarIcon,
} from "@heroicons/react/24/outline";
import { resolveProductMedia } from "@/lib/product-media-resolver";

export default function AutomotiveVehicleView({ vehicle, storeFormData }: any) {
  const media = resolveProductMedia(vehicle || {});
  const heroImage =
    media.cover ||
    (media.gallery && media.gallery[0]) ||
    "/assets/placeholder.png";
  const galleryImages = (media.gallery || []).slice(0, 4);
  const currency = storeFormData?.currency || vehicle?.currency || "KES";
  const price = Number(vehicle?.finalPrice ?? vehicle?.sellingPrice ?? vehicle?.price ?? 0);

  const specs = [
    {
      label: "Year",
      value: vehicle?.year ? String(vehicle.year) : "—",
      icon: <CalendarIcon className="w-5 h-5" />,
    },
    {
      label: "Power / Engine",
      value: vehicle?.horsepower
        ? `${vehicle.horsepower} HP`
        : vehicle?.engineSize
          ? `${vehicle.engineSize}L`
          : vehicle?.engineType || "—",
      icon: <CircleStackIcon className="w-5 h-5" />,
    },
    {
      label: "Drivetrain",
      value: vehicle?.drivetrain || vehicle?.transmission || "—",
      icon: <MapIcon className="w-5 h-5" />,
    },
    {
      label: "Fuel Type",
      value: vehicle?.fuelType || "—",
      icon: <BoltIcon className="w-5 h-5" />,
    },
  ];

  const isSold = vehicle?.status === "SOLD" || vehicle?.isAvailable === false;
  const isReserved = vehicle?.fulfillmentStatus === "RESERVED" || vehicle?.status === "RESERVED";

  return (
    <div className="min-h-screen bg-white dark:bg-[#050505] selection:bg-zinc-200">
      <section className="relative h-[65vh] lg:h-[80vh] w-full overflow-hidden bg-zinc-100 dark:bg-zinc-900">
          <motion.div
            initial={{ scale: 1.08, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 1.2, ease: [0.16, 1, 0.3, 1] }}
            className="absolute inset-0"
          >
            <img
              src={heroImage}
              alt={vehicle?.name || "Vehicle"}
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />
          </motion.div>

            <div className="absolute inset-0 flex flex-col justify-end px-6 lg:px-20 pb-16 max-w-7xl mx-auto">
              <motion.div
                initial={{ x: -30, opacity: 0 }}
                animate={{ x: 0, opacity: 1 }}
                transition={{ delay: 0.25 }}
              >
                  <div className="flex flex-wrap gap-2 mb-4">
                    {vehicle?.condition && (
                      <span className="px-3 py-1 rounded-full bg-white/15 backdrop-blur-md text-white text-xs font-bold uppercase tracking-wider">
                        {vehicle.condition}
                      </span>
                    )}
                    {isSold && (
                      <span className="px-3 py-1 rounded-full bg-red-600 text-white text-xs font-bold uppercase tracking-wider">
                        Sold
                      </span>
                    )}
                    {!isSold && isReserved && (
                      <span className="px-3 py-1 rounded-full bg-amber-500 text-white text-xs font-bold uppercase tracking-wider">
                        Reserved
                      </span>
                    )}
                  </div>

                  <h1 className="text-4xl lg:text-7xl font-black tracking-tight text-white mb-6 uppercase">
                    {vehicle?.name || `${vehicle?.make || ""} ${vehicle?.model || ""}`.trim() || "Vehicle"}
                  </h1>

                    <div className="flex flex-wrap items-center gap-6">
                      <div>
                        <p className="text-[10px] font-black uppercase tracking-[0.3em] text-zinc-300 mb-1">
                          Asking Price
                        </p>
                        <p className="text-3xl font-black text-white">
                          {currency} {price.toLocaleString()}
                        </p>
                      </div>

                      <div className="h-10 w-px bg-white/25 hidden sm:block" />

                      <div className="flex flex-wrap gap-3">
                        <Link
                          href={`/automotive/listings/${vehicle?.id}`}
                          className="inline-flex items-center gap-2 px-6 py-3.5 bg-white text-zinc-900 font-bold uppercase text-xs tracking-widest rounded-full shadow-xl hover:bg-zinc-100 transition"
                        >
                          <span>Full Specs & Test Drive</span>
                          <ArrowRightIcon className="w-4 h-4" />
                        </Link>
                        {!isSold && !isReserved && vehicle?.id && (
                          <Link
                            href={`/automotive/checkout?vehicleId=${vehicle.id}`}
                            className="inline-flex items-center gap-2 px-6 py-3.5 bg-rose-600 text-white font-bold uppercase text-xs tracking-widest rounded-full shadow-xl hover:bg-rose-700 transition"
                          >
                            <ShieldCheckIcon className="w-4 h-4" />
                            <span>Reserve Vehicle</span>
                          </Link>
                        )}
                      </div>
                    </div>
                  </motion.div>
                </div>
              </section>

              <section className="relative z-10 -mt-10 px-6 lg:px-20">
                  <div className="max-w-7xl mx-auto grid grid-cols-2 md:grid-cols-4 gap-1 p-1 bg-white dark:bg-zinc-900 rounded-3xl shadow-2xl border border-zinc-100 dark:border-zinc-800 overflow-hidden">
                    {specs.map((s, i) => (
                        <div
                          key={i}
                          className="flex flex-col items-center justify-center py-8 hover:bg-zinc-50 dark:hover:bg-zinc-800/50 transition-colors"
                        >
                          <div className="text-zinc-400 mb-2">{s.icon}</div>
                          <span className="text-xl font-black dark:text-white">{s.value}</span>
                          <span className="text-[10px] font-bold uppercase tracking-widest text-zinc-400">
                            {s.label}
                          </span>
                        </div>
          ))}
                      </div>
      </section>

                          <main className="max-w-7xl mx-auto px-6 lg:px-20 py-20 grid lg:grid-cols-12 gap-16">
                            <div className="lg:col-span-7 space-y-12">
                              <section>
                                <h2 className="text-xs font-black uppercase tracking-[0.35em] text-zinc-400 mb-4">
                                  Vehicle Overview
                                </h2>
                                <p className="text-lg text-zinc-600 dark:text-zinc-300 leading-relaxed">
                                  {vehicle?.longDescription ||
                                    vehicle?.description ||
                                    "Contact our dealership team for full inspection history, logbook verification, and financing options."}
                                </p>

                                      {galleryImages.length > 0 && (
                                        <div className="grid grid-cols-2 gap-4 mt-8">
                                          {galleryImages.map((imgUrl: string, idx: number) => (
                                            <div
                                              key={idx}
                                              className="aspect-[16/10] relative rounded-2xl overflow-hidden bg-zinc-100"
                                            >
                                              <img
                                                src={imgUrl}
                                                alt={`${vehicle?.name || "Vehicle"} view ${idx + 1}`}
                                                className="w-full h-full object-cover"
                                              />
                                            </div>
                                          ))}
              </div>
                                  )}
                              </section>
                            </div>

                                      <div className="lg:col-span-5">
                                        <div className="bg-zinc-50 dark:bg-zinc-900 rounded-3xl p-8 border border-zinc-200 dark:border-zinc-800">
                                          <h3 className="text-sm font-black uppercase tracking-widest mb-6 flex items-center gap-2 text-zinc-900 dark:text-white">
                                            <WrenchScrewdriverIcon className="w-5 h-5" /> Technical Specifications
                                          </h3>
                                          <dl className="divide-y divide-zinc-200 dark:divide-zinc-800 text-sm">
                                            {[
                                              ["Make", vehicle?.make],
                                              ["Model", vehicle?.model],
                                              ["Trim", vehicle?.trim],
                                              ["Body Type", vehicle?.type],
                                              ["Mileage", vehicle?.mileage ? `${vehicle.mileage} km` : null],
                                              ["Transmission", vehicle?.transmission],
                                              ["Fuel Type", vehicle?.fuelType],
                                              ["Drivetrain", vehicle?.drivetrain],
                                              ["Logbook Status", vehicle?.logbookStatus],
                                              ["Service History", vehicle?.serviceHistory],
                                              ["VIN", vehicle?.vin],
                                            ]
                                              .filter(([, val]) => val)
                                              .map(([label, val]) => (
                  <div key={String(label)} className="py-3 flex justify-between gap-4">
                    <dt className="text-zinc-500">{label}</dt>
                    <dd className="font-semibold text-zinc-900 dark:text-white text-right">
                      {String(val)}
                    </dd>
                  </div>
                ))}
                                    </dl>
                                  </div>
                              </div>
                          </main>
                        </div>
                        );
}
