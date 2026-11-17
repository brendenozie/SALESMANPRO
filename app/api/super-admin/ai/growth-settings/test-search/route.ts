import { NextResponse } from "next/server";
import { z } from "zod";
import { superAdminAIService } from "@/lib/ai/superAdminService";
import { AIPlatformError } from "@/lib/ai/types";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody } from "@/lib/api/parseBody";

export const dynamic = "force-dynamic";

    const testSearchSchema = z.object({
      provider: z.string().trim().optional(),
      category: z.string().trim().optional(),
      location: z.string().trim().optional(),
    });

    export const POST = withApiHandler(
      async (req) => {
        try {
          const parsed = await parseJsonBody(req, testSearchSchema);
          if ("error" in parsed) {
            return parsed.error;
          }

            const provider = parsed.data.provider || "SERPAPI";
            const category = parsed.data.category || "Hardware";
            const location = parsed.data.location || "Nairobi";

            const startTime = Date.now();

            if (provider === "SERPAPI") {
              let serpApiKey = await superAdminAIService.getDecryptedApiKey("SERPAPI");
              if (!serpApiKey) serpApiKey = process.env.SERPAPI_API_KEY || null;

                if (!serpApiKey) {
                  return NextResponse.json(
                    {
                      success: false,
                      error: "SerpApi key is not configured in database or environment.",
                    },
                    { status: 400 }
                  );
                }

                const serpUrl = `https://serpapi.com/search.json?engine=google_maps&q=${encodeURIComponent(
                  `${category} in ${location} Kenya`
                )}&api_key=${serpApiKey}`;
                const resp = await fetch(serpUrl, { signal: AbortSignal.timeout(10000) });
                const latencyMs = Date.now() - startTime;

                if (!resp.ok) {
                  return NextResponse.json(
                    {
                      success: false,
                      error: `SerpApi returned HTTP ${resp.status}: ${resp.statusText}`,
                      latencyMs,
                    },
                    { status: 400 }
                  );
                }

                const data = await resp.json();
                const results = (data.local_results || []).slice(0, 3).map((p: any) => ({
                  businessName: p.title || "Unknown",
                  address: p.address,
                  phone: p.phone,
                  rating: p.rating,
                }));

                return NextResponse.json({
                  success: true,
                  latencyMs,
              resultsCount: results.length,
                sampleResults: results,
        });
  } else if (provider === "GOOGLE_SEARCH") {
    const details = await superAdminAIService.getProviderDetails("GOOGLE_SEARCH");
    const googleApiKey = details.apiKey || process.env.GOOGLE_SEARCH_API_KEY;
    const engineId = details.metadata?.searchEngineId || process.env.GOOGLE_SEARCH_ENGINE_ID;

    if (!googleApiKey || !engineId) {
      return NextResponse.json(
        {
          success: false,
          error: "Google Search API Key or Search Engine ID is missing.",
        },
        { status: 400 }
      );
    }

    const searchUrl = `https://www.googleapis.com/customsearch/v1?key=${googleApiKey}&cx=${engineId}&q=${encodeURIComponent(
      `${category} ${location} Kenya business`
    )}&num=3`;
    const resp = await fetch(searchUrl, { signal: AbortSignal.timeout(10000) });
    const latencyMs = Date.now() - startTime;

    if (!resp.ok) {
      return NextResponse.json(
        {
          success: false,
          error: `Google Search returned HTTP ${resp.status}: ${resp.statusText}`,
          latencyMs,
        },
        { status: 400 }
      );
    }

    const data = await resp.json();
    const results = (data.items || []).slice(0, 3).map((p: any) => ({
      businessName: p.title,
      link: p.link,
      snippet: p.snippet,
    }));

      return NextResponse.json({
        success: true,
        latencyMs,
      resultsCount: results.length,
        sampleResults: results,
        });
  }

  return NextResponse.json({ success: false, error: "Unsupported provider" }, { status: 400 });
} catch (error: any) {
  const status = error instanceof AIPlatformError ? error.statusCode : 500;
  console.error("[GROWTH_TEST_SEARCH_ERROR]", error);
  return NextResponse.json(
    { success: false, error: status < 500 ? error.message : "Search test failed" },
    { status }
  );
}
  },
{ requireAuth: true, requireTenant: false, requireRateLimit: true, allowedRoles: ["SUPER_ADMIN"] }
);
