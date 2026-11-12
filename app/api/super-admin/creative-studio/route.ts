import { NextRequest, NextResponse } from "next/server";
import { getAuthSession } from "@/lib/auth";
import prisma from "@/server/db/prismadb";
import { evaluateGlobalStorageRole } from "@/lib/auth/cloudStorageAuth";
import fs from "fs";
import path from "path";

const dataFilePath = path.join(
  process.cwd(),
  "docs",
  "creative-studio",
  "data",
  "campaigns.json"
);

async function checkAdminAuth() {
  const session = await getAuthSession();
  if (!session?.user?.id) return false;

  const user = session.user as any;
  const role = (user.role || "").toUpperCase();
  if (role === "SUPER_ADMIN" || role === "GHUBA_ADMIN") return true;

  const dbUser = await prisma.user.findUnique({
    where: { id: user.id },
    select: { id: true, email: true, role: true, isActive: true },
  });
  if (dbUser) {
    const effectiveRole = await evaluateGlobalStorageRole(dbUser);
    if (effectiveRole === "SUPER_ADMIN" || effectiveRole === "GHUBA_ADMIN") {
      return true;
    }
  }
  return false;
}

export async function GET(req: NextRequest) {
  const isAuth = await checkAdminAuth();
  if (!isAuth) {
    return NextResponse.json({ error: "Unauthorized: Super Admin required" }, { status: 403 });
  }

  try {
    if (!fs.existsSync(dataFilePath)) {
      return NextResponse.json([]);
    }
    const content = fs.readFileSync(dataFilePath, "utf-8");
    const campaigns = JSON.parse(content);
    return NextResponse.json(campaigns);
  } catch (err: any) {
    return NextResponse.json({ error: "Failed to read campaigns", details: err.message }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  const isAuth = await checkAdminAuth();
  if (!isAuth) {
    return NextResponse.json({ error: "Unauthorized: Super Admin required" }, { status: 403 });
  }

  try {
    const body = await req.json();
    const { campaignId, creativeApprovalStatus, publishingStatus, revisionNote, author } = body;

    if (!campaignId) {
      return NextResponse.json({ error: "campaignId is required" }, { status: 400 });
    }

    if (!fs.existsSync(dataFilePath)) {
      return NextResponse.json({ error: "Campaigns database not found" }, { status: 404 });
    }

    const content = fs.readFileSync(dataFilePath, "utf-8");
    const campaigns = JSON.parse(content);

    const targetIdx = campaigns.findIndex((c: any) => c.id === campaignId);
    if (targetIdx === -1) {
      return NextResponse.json({ error: "Campaign not found" }, { status: 404 });
    }

    // Separate creative approval from publishing authorization
    if (creativeApprovalStatus !== undefined) {
      campaigns[targetIdx].creativeApprovalStatus = creativeApprovalStatus;
    }

    if (publishingStatus !== undefined) {
      // Rule: cannot authorize publishing unless creative is approved
      if (
        publishingStatus === "Authorized for Syndication" &&
        campaigns[targetIdx].creativeApprovalStatus !== "Approved by Creative Director"
      ) {
        return NextResponse.json(
          { error: "Cannot authorize publishing: Creative approval must be granted first." },
          { status: 400 }
        );
      }
      campaigns[targetIdx].publishingStatus = publishingStatus;
    }

    if (revisionNote) {
      if (!campaigns[targetIdx].revisionHistory) {
        campaigns[targetIdx].revisionHistory = [];
      }
      campaigns[targetIdx].revisionHistory.push({
        date: new Date().toISOString().split("T")[0],
        author: author || "Super Admin",
        note: revisionNote,
      });
    }

    fs.writeFileSync(dataFilePath, JSON.stringify(campaigns, null, 2), "utf-8");

    return NextResponse.json({
      success: true,
      campaign: campaigns[targetIdx],
    });
  } catch (err: any) {
    return NextResponse.json({ error: "Failed to update campaign", details: err.message }, { status: 500 });
  }
}

