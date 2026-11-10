/**
 * app/api/super-admin/ai/packages/route.ts
 *
 * Super Admin CRUD endpoint for managing AI Credit Purchase Packages.
 * Configures platform-wide pricing tiers, credit quotas, currencies, and feature highlights.
 */

import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { requireSuperAdmin } from "@/lib/ai/authHelper";
import { creditLedger, DEFAULT_AI_PACKAGES } from "@/lib/ai/creditLedger";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    await requireSuperAdmin(req);

    let packages = await prisma.aIPackage.findMany({
      orderBy: { price: "asc" },
    });

    if (packages.length === 0) {
      await creditLedger.seedDefaultPackages();
      packages = await prisma.aIPackage.findMany({
        orderBy: { price: "asc" },
      });
    }

    return NextResponse.json({
      success: true,
      packages,
    });
  } catch (error: any) {
    const status = error.statusCode || (error.message?.includes("Super Admin") ? 403 : 500);
    return NextResponse.json({ success: false, error: error.message }, { status });
  }
}

export async function POST(req: NextRequest) {
  try {
    await requireSuperAdmin(req);
    const body = await req.json();

    const {
      name,
      credits,
      price,
      currency = "USD",
      description,
      badge,
      isPopular = false,
      isActive = true,
      features = [],
    } = body;

    if (!name || typeof credits !== "number" || typeof price !== "number") {
      return NextResponse.json(
        { success: false, error: "name, credits (number), and price (number) are required." },
        { status: 400 }
      );
    }

    const created = await prisma.aIPackage.create({
      data: {
        name: name.trim(),
        credits: Math.max(1, Math.round(credits)),
        price: Math.max(0, Number(price)),
        currency: currency.trim().toUpperCase(),
        description: description?.trim() || null,
        badge: badge?.trim() || null,
        isPopular: Boolean(isPopular),
        isActive: Boolean(isActive),
        features: Array.isArray(features) ? features.map((f: string) => f.trim()).filter(Boolean) : [],
      },
    });

    return NextResponse.json({ success: true, package: created }, { status: 201 });
  } catch (error: any) {
    const status = error.statusCode || 500;
    return NextResponse.json({ success: false, error: error.message }, { status });
  }
}

export async function PUT(req: NextRequest) {
  try {
    await requireSuperAdmin(req);
    const body = await req.json();
    const { id, name, credits, price, currency, description, badge, isPopular, isActive, features } = body;

    if (!id) {
      return NextResponse.json({ success: false, error: "Package ID is required." }, { status: 400 });
    }

    const existing = await prisma.aIPackage.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ success: false, error: "Package not found." }, { status: 404 });
    }

    const updated = await prisma.aIPackage.update({
      where: { id },
      data: {
        name: name !== undefined ? name.trim() : existing.name,
        credits: credits !== undefined ? Math.max(1, Math.round(credits)) : existing.credits,
        price: price !== undefined ? Math.max(0, Number(price)) : existing.price,
        currency: currency !== undefined ? currency.trim().toUpperCase() : existing.currency,
        description: description !== undefined ? description?.trim() || null : existing.description,
        badge: badge !== undefined ? badge?.trim() || null : existing.badge,
        isPopular: isPopular !== undefined ? Boolean(isPopular) : existing.isPopular,
        isActive: isActive !== undefined ? Boolean(isActive) : existing.isActive,
        features: Array.isArray(features)
          ? features.map((f: string) => f.trim()).filter(Boolean)
          : existing.features,
      },
    });

    return NextResponse.json({ success: true, package: updated });
  } catch (error: any) {
    const status = error.statusCode || 500;
    return NextResponse.json({ success: false, error: error.message }, { status });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    await requireSuperAdmin(req);
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");

    if (!id) {
      return NextResponse.json({ success: false, error: "id parameter is required." }, { status: 400 });
    }

    await prisma.aIPackage.delete({ where: { id } });
    return NextResponse.json({ success: true, message: "Package removed successfully." });
  } catch (error: any) {
    const status = error.statusCode || 500;
    return NextResponse.json({ success: false, error: error.message }, { status });
  }
}

