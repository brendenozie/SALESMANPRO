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

    const policies = await prisma.accessPolicy.findMany({
      where: { companyId },
      include: {
        grants: {
          include: {
            subject: { select: { id: true, displayName: true, subjectType: true } },
            accessPoint: { select: { id: true, name: true, pointType: true } },
          },
        },
      },
    });

    return NextResponse.json({ success: true, data: policies });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || "Failed to fetch access policies" },
      { status: 500 },
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { companyId, name, description, scheduleJson, allowHolidays } = body;

    if (!companyId || !name || !scheduleJson) {
      return NextResponse.json(
        { success: false, error: "Missing required fields (companyId, name, scheduleJson)" },
        { status: 400 },
      );
    }

    const policy = await prisma.accessPolicy.create({
      data: {
        companyId,
        name,
        description: description || null,
        scheduleJson,
        allowHolidays: Boolean(allowHolidays),
      },
    });

    return NextResponse.json({ success: true, data: policy });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || "Failed to create access policy" },
      { status: 500 },
    );
  }
}

