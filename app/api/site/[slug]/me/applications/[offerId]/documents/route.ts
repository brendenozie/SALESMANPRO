import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { z } from "zod";
import { authOptions } from "@/lib/auth";
import { cacheDel } from "@/lib/cache";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { findLeadCompany, notifyTeam } from "@/lib/properties/leads";
import { finishDocumentUpload, startDocumentUpload } from "@/lib/properties/applicationDocuments";
import { PropertyError } from "@/lib/properties/units";

const schema = z.union([
  z.object({ mediaId: z.string().max(60) }),
  z.object({ name: z.string().trim().min(1).max(160), type: z.string().max(100), size: z.number().int().positive() }),
]);
const refuse = (message: string, status = 400) => NextResponse.json({ success: false, message }, { status });

/** An applicant sends a file. First call: where to upload it. Second, with `mediaId`: it has arrived. */
export async function POST(req: Request, { params }: { params: Promise<{ slug: string; offerId: string }> }) {
  const ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) return refuse("Too many requests", 429);
  try {
    const session = await getServerSession(authOptions);
    const userId = (session?.user as any)?.id as string | undefined;
    if (!userId) return refuse("Sign in to send documents", 401);
    const { slug, offerId } = await params;
    const company = await findLeadCompany(slug);
    if (!company) return refuse("Business not found", 404);
    const parsed = schema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return refuse("Choose a file to send");
    const at = { companyId: company.id, offerId, userId };
    if (!("mediaId" in parsed.data)) return NextResponse.json({ success: true, data: await startDocumentUpload({ ...at, ...parsed.data }) });
    const { offer, document, repeated } = await finishDocumentUpload({ ...at, mediaId: parsed.data.mediaId });
    if (!repeated) {
      await cacheDel(`tenant:${company.id}:offers:*`).catch(() => {});
      notifyTeam({ company, model: "offerContract", id: offer.id, key: `document-${document.id}`, agentId: offer.agentId, title: `${offer.clientName} sent a document`, message: `${document.name}, for ${offer.propertyName}` });
    }
    return NextResponse.json({ success: true, data: document, message: "Document received" }, { status: 201 });
  } catch (error) {
    if (error instanceof PropertyError) return refuse(error.message, error.status);
    console.error("[APPLICATION_DOCUMENT]", error);
    return refuse("The file could not be sent. Please try again", 500);
  }
}
