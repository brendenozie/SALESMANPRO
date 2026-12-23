import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";

/**
 * GET /api/admin/automotive/vin-decode?vin=<VIN_OR_PLATE>
 * Auto-populates Make, Model, Year, Fuel, Transmission, Drivetrain, Engine Size, and Body Type
 * from tenant history first, then falls back to the NHTSA vPIC API for 17-char VINs.
 */
export const GET = withApiHandler(
  async (req: NextRequest, context) => {
    const companyId = context.companyId!;
    const raw = (new URL(req.url).searchParams.get("vin") || "").trim().toUpperCase();
    if (!raw || raw.length < 4) {
      return NextResponse.json(
        { success: false, message: "Enter at least 4 characters for VIN or registration plate." },
        { status: 400 },
      );
    }

    // 1. Check tenant's existing vehicle listings / products first (supports local plates & repeat stock)
    const existingListing = await prisma.marketplaceListings
      .findFirst({
        where: {
          companyId,
          vin: { equals: raw, mode: "insensitive" },
        },
        select: {
          make: true,
          model: true,
          year: true,
          fuelType: true,
          transmission: true,
          drivetrain: true,
          engineSize: true,
          type: true,
          trim: true,
          vin: true,
        },
      })
      .catch(() => null);

    if (existingListing && (existingListing.make || existingListing.model)) {
      return NextResponse.json({
        success: true,
        data: {
          found: true,
          source: "TENANT_HISTORY",
          specs: {
            vin: existingListing.vin || raw,
            make: existingListing.make || "",
            model: existingListing.model || "",
            year: existingListing.year || undefined,
            fuelType: existingListing.fuelType || "",
            transmission: existingListing.transmission || "",
            drivetrain: existingListing.drivetrain || "",
            engineSize: existingListing.engineSize || undefined,
            type: existingListing.type || "",
            trim: existingListing.trim || "",
          },
        },
      });
    }

    // 2. For standard 17-character VINs, query official NHTSA vPIC decoder with 5s timeout
    if (/^[A-HJ-NPR-Z0-9]{17}$/.test(raw)) {
      try {
        const res = await fetch(
          `https://vpic.nhtsa.dot.gov/api/vehicles/decodevinvalues/${encodeURIComponent(raw)}?format=json`,
          { signal: AbortSignal.timeout(5000) },
        );
        if (res.ok) {
          const json = await res.json();
          const row = Array.isArray(json?.Results) ? json.Results[0] : null;
          if (row && (row.Make || row.Model)) {
            const parsedYear = parseInt(String(row.ModelYear || ""), 10);
            const parsedEngine = parseFloat(String(row.DisplacementL || ""));
            return NextResponse.json({
              success: true,
              data: {
                found: true,
                source: "NHTSA_VPIC",
                specs: {
                  vin: raw,
                  make: row.Make || "",
                  model: row.Model || "",
                  year: !isNaN(parsedYear) ? parsedYear : undefined,
                  fuelType: row.FuelTypePrimary || "",
                  transmission: row.TransmissionStyle || "",
                  drivetrain: row.DriveType || "",
                  engineSize: !isNaN(parsedEngine) ? Number(parsedEngine.toFixed(1)) : undefined,
                  type: row.BodyClass || "",
                  trim: row.Trim || "",
                },
              },
            });
          }
        }
      } catch {
        // Offline or timeout: fall through gracefully
      }
    }

    return NextResponse.json({
      success: true,
      data: {
        found: false,
        source: "NONE",
        specs: { vin: raw },
      },
    });
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["products.view", "inventory.view"] },
);
