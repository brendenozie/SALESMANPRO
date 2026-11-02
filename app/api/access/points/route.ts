import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const companyId = searchParams.get("companyId");

    if (!companyId) {
      return NextResponse.json(
        { success: false, error: "companyId is required" },
        { status: 400 },
      );
    }

    const points = await prisma.accessPoint.findMany({
      where: { companyId },
      include: {
        devices: {
          include: { accessDevice: true },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({ success: true, data: points });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || "Failed to fetch access points" },
      { status: 500 },
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { companyId, name, code, pointType, locationName, antiPassback } = body;

    if (!companyId || !name || !code || !pointType) {
      return NextResponse.json(
        { success: false, error: "Missing required fields (companyId, name, code, pointType)" },
        { status: 400 },
      );
    }

    const point = await prisma.accessPoint.create({
      data: {
        companyId,
        name,
        code,
        pointType,
        locationName: locationName || null,
        antiPassback: Boolean(antiPassback),
      },
    });

    return NextResponse.json({ success: true, data: point });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || "Failed to create access point" },
      { status: 500 },
    );
  }
}

