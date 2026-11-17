import React from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import prisma from "@/server/db/prismadb";
import { findCompanyCached } from "@/lib/company-fetcher";

export default async function HealthcareServicesPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const company = await findCompanyCached(slug);
  if (!company) {
    notFound();
  }

  const services = await prisma.service.findMany({
    where: { companyId: company.id, status: "ACTIVE" },
    orderBy: { name: "asc" },
    select: { id: true, name: true, description: true, price: true, duration: true },
  });

  return (
    <div className="min-h-screen bg-gray-50 py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-10">
          <div>
            <h1 className="text-3xl font-extrabold text-gray-900">
              Medical Services — {company.name}
            </h1>
            <p className="text-gray-600 mt-2">
              Explore our active clinical services and book an appointment online.
            </p>
          </div>
          <Link
            href={`/site/${company.slug}/healthcare/booking`}
            className="px-5 py-2.5 bg-teal-600 hover:bg-teal-700 text-white font-semibold rounded-xl shadow transition"
          >
            Book Appointment
          </Link>
        </div>

        {services.length === 0 ? (
          <div className="bg-white rounded-2xl p-10 text-center text-gray-500 border border-gray-100">
            No services published yet. Please contact the clinic directly.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {services.map((svc) => (
              <div
                key={svc.id}
                className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100 flex flex-col justify-between"
              >
                <div>
                  <h2 className="text-xl font-bold text-gray-900">{svc.name}</h2>
                  <p className="text-sm text-teal-600 font-semibold mt-1">
                    {svc.duration} • ${svc.price.toLocaleString()}
                  </p>
                  <p className="text-gray-600 text-sm mt-3">
                    {svc.description || "Professional clinical consultation and care."}
                  </p>
                </div>
                <div className="mt-6 pt-4 border-t border-gray-100">
                  <Link
                    href={`/site/${company.slug}/healthcare/booking?service=${encodeURIComponent(
                      svc.name,
                    )}`}
                    className="inline-block w-full text-center py-2.5 bg-teal-50 hover:bg-teal-600 text-teal-700 hover:text-white font-semibold rounded-xl transition"
                  >
                    Book This Service
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
