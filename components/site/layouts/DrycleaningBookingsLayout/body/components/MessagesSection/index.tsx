"use client";

import React, { useState, useMemo, useEffect } from "react";
import Image from "next/image";
import { motion, AnimatePresence } from "framer-motion";
import { useRouter } from "next/navigation";
import { useStoreContext } from "@/contexts/StoreContext";
import { EditableElement } from "@/components/site/EditableElement";
import {
    XMarkIcon,
    MagnifyingGlassIcon,
    CalendarDaysIcon,
    ClockIcon,
    ArrowRightIcon,
    SparklesIcon,
    CheckBadgeIcon,
    InboxStackIcon,
    CheckCircleIcon,
} from "@heroicons/react/24/outline";

const FALLBACK_IMAGE =
    "https://images.unsplash.com/photo-1545173153-936277f9f80a?q=80&w=2070&auto=format&fit=crop";

const TIME_SLOTS = [
    { label: "Morning", range: "08:00 AM - 11:00 AM" },
    { label: "Midday", range: "11:00 AM - 02:00 PM" },
    { label: "Afternoon", range: "02:00 PM - 05:00 PM" },
    { label: "Evening", range: "05:00 PM - 08:00 PM" },
];

const defaultListings = [
    {
        id: "default-1",
        name: "Two-Piece Suit & Formal Wear",
        category: "Dry Cleaning",
        finalPrice: 24.0,
        duration: "24h Turnaround",
        description:
            "Precision eco-solvent cleaning, lapel roll restoration, and hand-steamed finishing on contoured hangers.",
        images: [
            "https://images.unsplash.com/photo-1594938298603-c8148c4dae35?q=80&w=1600&auto=format&fit=crop",
        ],
    },
    {
        id: "default-2",
        name: "Wash, Dry & Fold Bundle",
        category: "Everyday Laundry",
        finalPrice: 18.5,
        duration: "24h Turnaround",
        description:
            "Hypoallergenic botanical wash, gentle low-heat tumble, and crisp boutique folding sorted by garment type.",
        images: [
            "https://images.unsplash.com/photo-1582735689369-4fe89db7114c?q=80&w=1600&auto=format&fit=crop",
        ],
    },
    {
        id: "default-3",
        name: "Silk, Cashmere & Couture Care",
        category: "Delicates",
        finalPrice: 32.0,
        duration: "48h Artisanal",
        description:
            "Individual fiber testing, pH-neutral immersion bath, and zero-tension hand pressing for delicate heirlooms.",
        images: [
            "https://images.unsplash.com/photo-1545173168-9f1947eebb9f?q=80&w=1600&auto=format&fit=crop",
        ],
    },
];

interface BookingFormProps {
    service: any;
    primaryColor: string;
}

const BookingForm = ({ service, primaryColor }: BookingFormProps) => {
    const router = useRouter();

    const todayISO = useMemo(() => new Date().toISOString().split("T")[0], []);
    const tomorrowISO = useMemo(() => {
        const d = new Date();
        d.setDate(d.getDate() + 1);
        return d.toISOString().split("T")[0];
    }, []);

    const [date, setDate] = useState(todayISO);
    const [timeSlot, setTimeSlot] = useState(TIME_SLOTS[0].range);
    const [loading, setLoading] = useState(false);

    const displayPrice = Number(
        service.finalPrice ?? service.sellingPrice ?? 0
    ).toFixed(2);

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!date || !timeSlot) return;

        setLoading(true);
        const params = new URLSearchParams({
            listingId: String(service.id),
            name: service.name ?? "",
            price: String(service.finalPrice ?? service.sellingPrice ?? 0),
            date,
            timeSlot,
        });
        router.push(`/bookings/checkout?${params.toString()}`);
    };

    return (
        <form onSubmit={handleSubmit} className="space-y-5">
            {/* Pickup Date with Quick Pills */}
            <div>
                <div className="flex items-center justify-between mb-2">
                    <label
                        htmlFor="drawer-pickup-date"
                        className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300"
                    >
                        1. Pickup Date
                    </label>
                    <div className="flex items-center gap-1.5">
                        <button
                            type="button"
                            onClick={() => setDate(todayISO)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${date === todayISO
                                    ? "text-white shadow-xs"
                                    : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
                                }`}
                            style={
                                date === todayISO
                                    ? { backgroundColor: primaryColor }
                                    : undefined
                            }
                        >
                            Today
                        </button>
                        <button
                            type="button"
                            onClick={() => setDate(tomorrowISO)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${date === tomorrowISO
                                    ? "text-white shadow-xs"
                                    : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
                                }`}
                            style={
                                date === tomorrowISO
                                    ? { backgroundColor: primaryColor }
                                    : undefined
                            }
                        >
                            Tomorrow
                        </button>
                    </div>
                </div>

                <div className="relative">
                    <CalendarDaysIcon
                        className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 pointer-events-none"
                        style={{ color: primaryColor }}
                    />
                    <input
                        id="drawer-pickup-date"
                        type="date"
                        required
                        min={todayISO}
                        value={date}
                        onChange={(e) => setDate(e.target.value)}
                        className="w-full pl-11 pr-4 py-3.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 focus:border-slate-400 dark:focus:border-slate-600 rounded-xl transition-all outline-none text-sm font-medium text-slate-900 dark:text-white"
                    />
                </div>
            </div>

            {/* Arrival Window Pills */}
            <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-2">
                    2. Preferred Arrival Window
                </label>
                <div className="grid grid-cols-2 gap-2">
                    {TIME_SLOTS.map((slot) => {
                        const isSelected = timeSlot === slot.range;
                        return (
                            <button
                                key={slot.range}
                                type="button"
                                onClick={() => setTimeSlot(slot.range)}
                                className={`p-3 rounded-xl border text-left transition-all flex items-center justify-between gap-2 cursor-pointer ${isSelected
                                        ? "bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900 dark:border-white shadow-xs"
                                        : "bg-slate-50 dark:bg-slate-900/80 border-slate-200/80 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700"
                                    }`}
                            >
                                <div className="min-w-0">
                                    <span className="block text-[10px] font-bold uppercase tracking-wider opacity-75">
                                        {slot.label}
                                    </span>
                                    <span className="block text-xs font-semibold truncate mt-0.5">
                                        {slot.range.split(" - ")[0]} – {slot.range.split(" - ")[1]}
                                    </span>
                                </div>
                                {isSelected ? (
                                    <CheckCircleIcon
                                        className="h-4 w-4 shrink-0"
                                        style={{ color: primaryColor }}
                                    />
                                ) : (
                                    <ClockIcon className="h-4 w-4 shrink-0 text-slate-400" />
                                )}
                            </button>
                        );
                    })}
                </div>
            </div>

            {/* Submit CTA */}
            <button
                type="submit"
                disabled={loading}
                className="w-full py-4 px-6 rounded-2xl text-white font-bold uppercase tracking-wider text-xs sm:text-sm transition-all active:scale-[0.985] hover:brightness-110 shadow-lg flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-60"
                style={{
                    backgroundColor: primaryColor,
                    boxShadow: `0 12px 28px -8px ${primaryColor}66`,
                }}
            >
                {loading ? (
                    <div className="h-5 w-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                ) : (
                    <>
                        <span>Schedule Pickup • ${displayPrice}</span>
                        <ArrowRightIcon className="w-4 h-4 stroke-[2.5]" />
                    </>
                )}
            </button>
        </form>
    );
};

export default function ServicesSection({ marketplaceListings }: any) {
    const { storeFormData } = useStoreContext();
    const primaryColor = storeFormData?.themeSettings?.primaryColor || "#00A880";

    const [search, setSearch] = useState("");
    const [selectedCategory, setSelectedCategory] = useState("ALL");
    const [selected, setSelected] = useState<any | null>(null);

    const activeListings = useMemo(() => {
        return marketplaceListings && marketplaceListings.length > 0
            ? marketplaceListings
            : defaultListings;
    }, [marketplaceListings]);

    const categories = useMemo(() => {
        const unique = new Set<string>();
        activeListings.forEach((item: any) => {
            if (item.category) unique.add(String(item.category));
        });
        return ["ALL", ...Array.from(unique)];
    }, [activeListings]);

    const filteredListings = useMemo(() => {
        return activeListings.filter((item: any) => {
            const matchesSearch =
                !search.trim() ||
                item.name?.toLowerCase().includes(search.toLowerCase()) ||
                item.description?.toLowerCase().includes(search.toLowerCase());
            const matchesCategory =
                selectedCategory === "ALL" ||
                String(item.category) === selectedCategory;
            return matchesSearch && matchesCategory;
        });
    }, [activeListings, search, selectedCategory]);

    // Close drawer on Escape
    useEffect(() => {
        if (!selected) return;
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === "Escape") setSelected(null);
        };
        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
    }, [selected]);

    return (
        <section
            id="services"
            className="relative bg-slate-50/70 dark:bg-[#