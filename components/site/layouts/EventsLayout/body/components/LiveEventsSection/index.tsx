"use client";

import React from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import EventCard from "../EventCard";
import { EditableElement } from "@/components/website-builder/EditableElement";
import { useStoreContext } from "@/contexts/StoreContext";
import type { EventCardData } from "@/lib/events/eventCard";

/** Only the store's own events. An empty calendar says so instead of advertising events that do not exist. */
export default function LiveEventsSection({ events = [] }: { events?: EventCardData[] }) {
  const { storeFormData } = useStoreContext();
  const primaryColor = storeFormData?.themeSettings?.primaryColor || "#8B5CF6";

  return (
    <section id="events" className="relative bg-gray-950 py-24 sm:py-32 px-4 sm:px-10 overflow-hidden">
      <div className="absolute top-1/4 left-0 w-96 h-96 bg-purple-600/10 rounded-full blur-2xl opacity-40 pointer-events-none" />
      <div className="absolute bottom-0 right-0 w-96 h-96 bg-pink-600/10 rounded-full blur-2xl opacity-40 pointer-events-none" />

      <div className="max-w-7xl mx-auto relative z-10">
        <EditableElement
          targetId="events.home.liveevents.title"
          field="title"
          label="Live Events Title"
          type="text"
          defaultValue="Upcoming Events"
        >
          {(title: any) => (
            <motion.h2
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, ease: "easeOut" }}
              viewport={{ once: true, amount: 0.5 }}
              className="text-4xl sm:text-5xl font-black tracking-tighter text-center mb-4 text-white"
            >
              {title || "Upcoming Events"}
            </motion.h2>
          )}
        </EditableElement>
        <EditableElement
          targetId="events.home.liveevents.subtitle"
          field="subtitle"
          label="Live Events Subtitle"
          type="text"
          defaultValue="Choose an event and get your tickets in minutes."
        >
          {(subtitle: any) => <p className="text-center text-gray-300 mb-14">{subtitle}</p>}
        </EditableElement>

        {events.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-10">
            {events.slice(0, 6).map((event, index) => <EventCard key={event.id} event={event} index={index} />)}
          </div>
        ) : (
          <EditableElement
            targetId="events.home.liveevents.empty"
            field="empty"
            label="Message When There Are No Events"
            type="text"
            defaultValue="New events are on the way. Please check back soon."
          >
            {(empty: any) => <p className="text-center text-gray-400 border border-dashed border-gray-700 rounded-2xl py-16 px-6">{empty}</p>}
          </EditableElement>
        )}

        <div className="text-center mt-14">
          <Link
            href="/events/products"
            className="inline-block px-8 py-3 rounded-full font-bold text-white transition hover:brightness-110"
            style={{ backgroundColor: primaryColor }}
          >
            <EditableElement
              targetId="events.home.liveevents.buttonText"
              field="buttonText"
              label="All Events Button"
              type="text"
              defaultValue="See all events"
              inline
            >
              {(label: any) => <span>{label}</span>}
            </EditableElement>
          </Link>
        </div>
      </div>
    </section>
  );
}
