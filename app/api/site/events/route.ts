import { NextResponse } from 'next/server';
import prisma from '@/server/db/prismadb';
import { unstable_cache } from 'next/cache';
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { toPublicEvent, upcomingEventWhere } from "@/lib/events/publicEvents";
import { getCorsHeaders } from "@/lib/cors";

// ---------------------------
// GLOBAL CORS HEADERS
// ---------------------------
const CORS_HEADERS = {
  ...getCorsHeaders(),
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, Authorization, cache-control, x-api-key, X-Requested-With",
};

function withCors(json: any, status = 200, extraHeaders: Record<string, string> = {}) {
  return new NextResponse(JSON.stringify(json), {
    status,
    headers: {
      "Content-Type": "application/json",
      ...CORS_HEADERS,
      ...extraHeaders,
    },
  });
}

// ---------------------------
// OPTIONS (PRE-FLIGHT)
// ---------------------------
export function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: CORS_HEADERS,
  });
}

const getCachedEvents = (companyId: string) =>
  unstable_cache(
    async () => {
      const events = await prisma.event.findMany({
        where: upcomingEventWhere(companyId),
        orderBy: { startDateTime: 'asc' },
        take: 20,
      });
      return events.map(toPublicEvent);
    },
    [`public-events-${companyId}`],
    {
      revalidate: 60,
      tags: [`events-${companyId}`, 'all-events'],
    }
  )();

export async function GET(req: Request) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  const { searchParams } = new URL(req.url);
  const id = searchParams.get('id');
  
  if (!id) {
    return withCors({ error: 'Missing id parameter' }, 400);
  }

  try {
    const events = await getCachedEvents(id);

    return withCors(
      { data: events },
      200,
      {
        "Cache-Control": "public, s-maxage=60, stale-while-revalidate=60",
      }
    );
  } catch (error) {
    console.error('Error fetching events:', error);
    return withCors({ error: 'Failed to fetch events' }, 500);
  }
}
