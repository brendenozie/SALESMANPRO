import React from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import prisma from "@/server/db/prismadb";
import { findCompanyCached } from "@/lib/company-fetcher";

export default async function HealthcareDoctorsPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const company = await findCompanyCached(slug);
  if (!company) {
    notFound();
  }

  const doctors = await prisma.doctor.findMany({
    where: { companyId: company.id, status: "ACTIVE" },
    include: {
      User: { select: { name: true, profilePicture: true } },
    },
    orderBy: { createdAt: "asc" },
  });

  return (
    <div className="min-h-screen bg-gray-50 py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-10">
          <div>
            <h1 className="text-3xl font-extrabold text-gray-900">
              Our Doctors & Clinicians — {company.name}
            </h1>
            <p className="text-gray-600 mt-2">
              Meet our medical team and schedule your consultation.
            </p>
          </div>
          <Link
            href={`/site/${company.slug}/healthcare/booking`}
            className="px-5 py-2.5 bg-teal-600 hover:bg-teal-700 text-white font-semibold rounded-xl shadow transition"
          >
            Book Appointment
          </Link>
        </div>

        {doctors.length === 0 ? (
          <div className="bg-white rounded-2xl p-10 text-center text-gray-500 border border-gray-100">
            No doctors listed yet. Please contact the clinic directly.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {doctors.map((doc) => (
              <div
                key={doc.id}
                className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center gap-4 mb-4">
                    <img
                      src={
                        doc.User?.profilePicture ||
                        doc.profilePicture ||
                        `https://placehold.co/100x100/A7F3D0/0D9488?text=${
                          doc.User?.name?.charAt(0) || "D"
                        }`
                      }
                      alt={doc.User?.name || "Doctor"}
                      className="w-16 h-16 rounded-full object-cover border border-teal-100"
                    />
                    <div>
                      <h2 className="text-lg font-bold text-gray-900">
                        {doc.User?.name || "Clinician"}
                      </h2>
                      <p className="text-sm text-teal-600 font-semibold">
                        {doc.specialty || "General Practice"}
                      </p>
                    </div>
                  </div>
                  {doc.bio && <p className="text-sm text-gray-600">{doc.bio}</p>}
                </div>
                <div className="mt-6 pt-4 border-t border-gray-100">
                  <Link
                    href={`/site/${company.slug}/healthcare/booking?doctorId=${encodeURIComponent(
                      doc.id,
                    )}`}
                    className="inline-block w-full text-center py-2.5 bg-teal-50 hover:bg-teal-600 text-teal-700 hover:text-white font-semibold rounded-xl transition"
                  >
                    Book with {doc.User?.name?.split(" ")[0] || "Doctor"}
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
