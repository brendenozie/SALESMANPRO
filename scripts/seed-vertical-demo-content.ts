/**
 * scripts/seed-vertical-demo-content.ts
 *
 * Safe, idempotent staging demo content enrichment for empty non-Ghuba vertical stores:
 * - nonprofit-community (active Campaign records)
 * - salon-spa-demo (active Service records)
 * - automotive-2 (vehicle MarketplaceListings)
 * - saas-platform-demo (SaaS plan MarketplaceListings)
 *
 * STRICT SAFETY:
 * - Refuses to run in production without ALLOW_STAGING_SEED=true.
 * - Strictly excludes any Ghuba company.
 * - Only inserts when target store currently has 0 records of that model.
 */

import prisma from "@/server/db/prismadb";

async function main() {
  if (process.env.NODE_ENV === "production" && process.env.ALLOW_STAGING_SEED !== "true") {
    throw new Error("Refusing to seed demo content in production without ALLOW_STAGING_SEED=true");
  }

  // 1. nonprofit-community -> Campaigns
  const npCo = await prisma.company.findUnique({ where: { slug: "nonprofit-community" }, select: { id: true } });
  if (npCo) {
    const count = await prisma.campaign.count({ where: { companyId: npCo.id } });
    if (count === 0) {
      await prisma.campaign.createMany({
        data: [
          {
            companyId: npCo.id,
            name: "Clean Water Borehole Initiative 2026",
            description: "Funding solar-powered boreholes serving 3,500 rural households.",
            cause: "Clean Water",
            imageUrl: "https://images.unsplash.com/photo-1541544537156-7627a7a4aa1c?w=1200&q=80",
            goalAmount: 1500000,
            currentAmount: 640000,
            currency: "KES",
            isPublic: true,
            status: "ACTIVE",
          },
          {
            companyId: npCo.id,
            name: "Girls STEM Scholarship Fund",
            description: "Full secondary and university tuition grants for underserved STEM scholars.",
            cause: "Education",
            imageUrl: "https://images.unsplash.com/photo-1509062522246-3755977927d7?w=1200&q=80",
            goalAmount: 800000,
            currentAmount: 420000,
            currency: "KES",
            isPublic: true,
            status: "ACTIVE",
          },
        ],
      });
      console.log("[SEEDED] nonprofit-community: 2 active campaigns");
    } else {
      console.log(`[SKIP] nonprofit-community already has ${count} campaigns`);
    }
  }

  // 2. salon-spa-demo -> Services
  const salonCo = await prisma.company.findUnique({ where: { slug: "salon-spa-demo" }, select: { id: true } });
  if (salonCo) {
    const count = await prisma.service.count({ where: { companyId: salonCo.id } });
    if (count === 0) {
      await prisma.service.createMany({
        data: [
          {
            companyId: salonCo.id,
            name: "Signature Aromatherapy Full-Body Massage",
            description: "60-minute deep relaxation treatment with organic essential oils.",
            price: 6500,
            duration: "60 min",
            status: "ACTIVE",
          },
          {
            companyId: salonCo.id,
            name: "Silk Press & Botanical Hair Treatment",
            description: "Hydrating steam infusion, blowout, and silk press finish.",
            price: 4500,
            duration: "90 min",
            status: "ACTIVE",
          },
        ],
      });
      console.log("[SEEDED] salon-spa-demo: 2 active services");
    } else {
      console.log(`[SKIP] salon-spa-demo already has ${count} services`);
    }
  }

  // 3. automotive-2 -> Vehicle MarketplaceListings
  const auto2Co = await prisma.company.findUnique({ where: { slug: "automotive-2" }, select: { id: true, userId: true } });
  if (auto2Co) {
    const count = await prisma.marketplaceListings.count({ where: { companyId: auto2Co.id } });
    if (count === 0) {
      await prisma.marketplaceListings.create({
        data: {
          company: { connect: { id: auto2Co.id } },
          sellerId: auto2Co.userId,
          name: "2023 Mercedes-Benz GLE 450 4MATIC",
          description: "Low-mileage executive SUV with panoramic sunroof, AMG line, and full service history.",
          buyingPrice: 11200000,
          sellingPrice: 12800000,
          finalPrice: 12800000,
          quantity: 1,
          make: "Mercedes-Benz",
          model: "GLE 450",
          transmission: "Automatic",
          fuelType: "Petrol Hybrid",
          mileage: "18,500 km",
          images: ["https://images.unsplash.com/photo-1618843479313-40f8afb4b4d8?w=1200&q=80"],
          subCategory: { name: "SUV" },
        } as any,
      });
      await prisma.marketplaceListings.create({
        data: {
          company: { connect: { id: auto2Co.id } },
          sellerId: auto2Co.userId,
          name: "2022 Toyota Land Cruiser Prado TX-L",
          description: "2.8L Turbo Diesel 4WD, 7-seater leather interior, showroom condition.",
          buyingPrice: 7800000,
          sellingPrice: 8950000,
          finalPrice: 8950000,
          quantity: 1,
          make: "Toyota",
          model: "Land Cruiser Prado",
          transmission: "Automatic",
          fuelType: "Diesel",
          mileage: "32,000 km",
          images: ["https://images.unsplash.com/photo-1519641471654-76ce0107ad1b?w=1200&q=80"],
          subCategory: { name: "SUV" },
        } as any,
      });
      console.log("[SEEDED] automotive-2: 2 vehicles");
    } else {
      console.log(`[SKIP] automotive-2 already has ${count} listings`);
    }
  }

  // 4. saas-platform-demo -> SaaS Plan Listings
  const saasCo = await prisma.company.findUnique({ where: { slug: "saas-platform-demo" }, select: { id: true, userId: true } });
  if (saasCo) {
    const count = await prisma.marketplaceListings.count({ where: { companyId: saasCo.id } });
    if (count === 0) {
      await prisma.marketplaceListings.create({
        data: {
          company: { connect: { id: saasCo.id } },
          sellerId: saasCo.userId,
          name: "CloudPulse Growth Plan (Monthly)",
          description: "Up to 25 team seats, real-time analytics dashboards, API access, and priority support.",
          buyingPrice: 0,
          sellingPrice: 12000,
          finalPrice: 12000,
          quantity: 999,
          images: ["https://images.unsplash.com/photo-1551288049-bebda4e38f71?w=1200&q=80"],
          subCategory: { name: "SaaS Plans" },
        } as any,
      });
      await prisma.marketplaceListings.create({
        data: {
          company: { connect: { id: saasCo.id } },
          sellerId: saasCo.userId,
          name: "CloudPulse Enterprise Suite",
          description: "Unlimited workspaces, SSO/SAML, dedicated SLA, and custom data pipelines.",
          buyingPrice: 0,
          sellingPrice: 45000,
          finalPrice: 45000,
          quantity: 999,
          images: ["https://images.unsplash.com/photo-1460925895917-afdab827c52f?w=1200&q=80"],
          subCategory: { name: "SaaS Plans" },
        } as any,
      });
      console.log("[SEEDED] saas-platform-demo: 2 SaaS plans");
    } else {
      console.log(`[SKIP] saas-platform-demo already has ${count} listings`);
    }
  }

  await prisma.$disconnect();
}

main().catch(async (err) => {
  console.error(err);
  await prisma.$disconnect().catch(() => {});
  process.exit(1);
});
