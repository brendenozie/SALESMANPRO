import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/server/db/prismadb';
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const requestPayloadSchema = z.object({}).passthrough();
/**
 * Hardware Settings API for POS Peripherals:
 * - Weighing Scales (Web Serial COM parameters, protocol)
 * - Cash Drawer Kicking (auto-kick on cash, pulse ms)
 * - Customer Facing Display (CFD banners, greetings, timing)
 */
export async function GET(req: NextRequest) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const { searchParams } = new URL(req.url);
    const companyId = searchParams.get('companyId');
    const slug = searchParams.get('slug');

    let targetCompanyId = companyId;
    if (!targetCompanyId && slug) {
      const comp = await prisma.company.findUnique({
        where: { slug },
        select: { id: true },
      });
      if (comp) targetCompanyId = comp.id;
    }

    if (!targetCompanyId) {
      return NextResponse.json({ success: false, error: 'companyId or slug is required' }, { status: 400 });
    }

    // Retrieve company with settings
    const company = await prisma.company.findUnique({
      where: { id: targetCompanyId },
      select: {
        id: true,
        name: true,
        slug: true,
        themeSettings: true,
      },
    });

    if (!company) {
      return NextResponse.json({ success: false, error: 'Company not found' }, { status: 404 });
    }

    // Default configuration payload
    const defaultSettings = {
      scale: {
        enabled: true,
        protocol: 'NCI', // NCI, TOLEDO, CAS, AVERY
        baudRate: 9600,
        dataBits: 8,
        stopBits: 1,
        parity: 'none',
        unit: 'kg',
        autoTare: true,
      },
      cashDrawer: {
        enabled: true,
        autoKickOnCash: true,
        kickPulseDurationMs: 100,
        pinNumber: 0,
      },
      cfd: {
        enabled: true,
        welcomeTitle: `Welcome to ${company.name}`,
        welcomeSubtitle: 'Experience fast, friendly & contactless checkout.',
        promoIntervalSeconds: 7,
        promoSlides: [
          {
            title: `Welcome to ${company.name}!`,
            subtitle: 'Experience fast, friendly & contactless checkout.',
            badge: 'Welcome',
          },
          {
            title: 'Pay with M-Pesa or Card',
            subtitle: 'Instant STK push prompt directly to your phone.',
            badge: 'Payments',
          },
          {
            title: 'Ask About Special Member Offers',
            subtitle: 'Earn reward points on every purchase today.',
            badge: 'Store Perks',
          },
        ],
        mpesaDisplayPrompt: true,
      },
    };

    const savedHardwareSettings = (company.themeSettings as any)?.hardwareSettings;
    const effectiveSettings = savedHardwareSettings
      ? {
          scale: { ...defaultSettings.scale, ...(savedHardwareSettings.scale || {}) },
          cashDrawer: { ...defaultSettings.cashDrawer, ...(savedHardwareSettings.cashDrawer || {}) },
          cfd: { ...defaultSettings.cfd, ...(savedHardwareSettings.cfd || {}) },
        }
      : defaultSettings;

    return NextResponse.json({
      success: true,
      settings: effectiveSettings,
    });
  } catch (error: any) {
    console.error('[API hardware-settings GET] Error:', error);
    return NextResponse.json({ success: false, error: "Internal error" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const parsed_body = await parseJsonBody(req, requestPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;
    const { companyId, slug, settings } = body;

    let targetCompanyId = companyId;
    if (!targetCompanyId && slug) {
      const comp = await prisma.company.findUnique({
        where: { slug },
        select: { id: true },
      });
      if (comp) targetCompanyId = comp.id;
    }

    if (!targetCompanyId || !settings) {
      return NextResponse.json({ success: false, error: 'companyId (or slug) and settings are required' }, { status: 400 });
    }

    // Persist hardware settings into company configuration
    const currentComp = await prisma.company.findUnique({
      where: { id: targetCompanyId },
      select: { id: true, themeSettings: true },
    });

    if (!currentComp) {
      return NextResponse.json({ success: false, error: 'Company not found' }, { status: 404 });
    }

    const currentTheme = (currentComp.themeSettings as any) || {};
    const updatedTheme = {
      ...currentTheme,
      hardwareSettings: settings,
      hardwareSettingsUpdatedAt: new Date().toISOString(),
    };

    await prisma.company.update({
      where: { id: targetCompanyId },
      data: { themeSettings: updatedTheme },
    });

    return NextResponse.json({
      success: true,
      message: 'Hardware peripheral settings saved and persisted successfully.',
      settings,
    });
  } catch (error: any) {
    console.error('[API hardware-settings POST] Error:', error);
    return NextResponse.json({ success: false, error: "Internal error" }, { status: 500 });
  }
}
