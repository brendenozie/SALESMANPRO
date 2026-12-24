import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { S3Client, GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import prisma from "@/server/db/prismadb";
import { authOptions } from "@/lib/auth";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { checkMediaAccess } from "@/lib/media/access";
import { getMediaItem, toMediaKind, type MediaItem } from "@/lib/media/catalogue";
import { isEngagedKind, recordMediaView } from "@/lib/media/engagement";

const accessKeyId = process.env.AACCESS_KEY_ID || process.env.AWS_ACCESS_KEY_ID || "";
const secretAccessKey = process.env.ASECRET_ACCESS_KEY || process.env.AWS_SECRET_ACCESS_KEY || "";
const s3 = new S3Client({
  region: process.env.AREGION || process.env.AWS_REGION || "eu-north-1",
  credentials: { accessKeyId, secretAccessKey },
});
const bucket = process.env.AS3_BUCKET_NAME || process.env.S3_BUCKET_NAME || "tulivuappsbucket";

const LINK_SECONDS = 900;
const MAX_PREVIEW_BYTES = 6 * 1024 * 1024;

/** The key of a file in our own storage, or null for a file hosted elsewhere. */
function storageKey(mediaUrl: string): string | null {
  if (!/^https?:\/\//i.test(mediaUrl)) return mediaUrl.startsWith("/") ? null : mediaUrl;
  try {
    const url = new URL(mediaUrl);
    const cdn = process.env.NEXT_PUBLIC_CDN_URL?.replace(/^https?:\/\//, "").split("/")[0];
    const ours = url.hostname === `${bucket}.s3.amazonaws.com` || new RegExp(`^${bucket}\\.s3[.-][a-z0-9-]+\\.amazonaws\\.com$`).test(url.hostname);
    return ours || (cdn && url.hostname === cdn) ? decodeURIComponent(url.pathname.slice(1)) : null;
  } catch {
    return null;
  }
}

/** Files in our storage get a link that expires. A streaming playlist loads its parts by relative address, so it keeps its own. */
async function deliveryUrl(mediaUrl: string): Promise<string> {
  const key = storageKey(mediaUrl);
  if (!key || /\.m3u8$/i.test(key) || !accessKeyId || !secretAccessKey) return mediaUrl;
  try {
    return await getSignedUrl(s3, new GetObjectCommand({ Bucket: bucket, Key: key }), { expiresIn: LINK_SECONDS });
  } catch (err: any) {
    console.warn("[MediaStream] Could not sign the file link:", err?.message);
    return mediaUrl;
  }
}

/** The opening seconds of a paid episode. Only those bytes leave the server, so the full file is never exposed. */
async function previewResponse(item: MediaItem): Promise<Response> {
  const refuse = () => NextResponse.json({ error: "No preview is available for this episode." }, { status: 404 });
  if (item.kind !== "PODCAST" || !item.mediaUrl || !item.duration || !storageKey(item.mediaUrl)) return refuse();
  const episode = await prisma.podcast.findUnique({ where: { id: item.id }, select: { previewDuration: true } });
  const share = Math.min(1, Math.max(0, episode?.previewDuration || 0) / item.duration);
  if (share <= 0) return refuse();

  const url = await deliveryUrl(item.mediaUrl);
  const probe = await fetch(url, { headers: { Range: "bytes=0-0" }, signal: AbortSignal.timeout(10_000) }).catch(() => null);
  const size = Number(probe?.headers.get("content-range")?.split("/")[1]);
  await probe?.body?.cancel().catch(() => undefined);
  if (probe?.status !== 206 || !size) return refuse();
  const last = Math.min(size, MAX_PREVIEW_BYTES, Math.ceil(size * share)) - 1;
  const part = await fetch(url, { headers: { Range: `bytes=0-${last}` }, signal: AbortSignal.timeout(20_000) }).catch(() => null);
  if (part?.status !== 206) return refuse();
  return new Response(part.body, {
    headers: {
      "Content-Type": part.headers.get("content-type") || "audio/mpeg",
      "Content-Length": String(last + 1),
      "Cache-Control": "public, max-age=300",
    },
  });
}

/**
 * GET /api/content/stream?contentId=...&contentType=VIDEO|CONTENT|PODCAST|BLOG[&preview=1]
 * The only way a browser learns where a file is, after the access check.
 */
export async function GET(req: NextRequest) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const { searchParams } = new URL(req.url);
    const kind = toMediaKind(searchParams.get("contentType") || "VIDEO");
    const item = kind ? await getMediaItem(kind, searchParams.get("contentId")) : null;
    if (!item) return NextResponse.json({ error: "This item is not available." }, { status: 404 });

    if (searchParams.get("preview") === "1") {
      if (!item.isPublic) return NextResponse.json({ error: "This item is not available." }, { status: 404 });
      return previewResponse(item);
    }

    const session = await getServerSession(authOptions);
    const viewer = session?.user as any;
    const access = await checkMediaAccess(item, viewer);
    if (!access.allowed) {
      if (access.reason === "NOT_FOUND") return NextResponse.json({ error: "This item is not available." }, { status: 404 });
      if (access.reason === "RIGHTS") {
        return NextResponse.json({ error: item.rightsReason, rightsStatus: item.rightsStatus }, { status: 403 });
      }
      return NextResponse.json(
        { error: access.requiresLogin ? "Sign in to open this." : "Buy this item or a membership to open it.", isPremium: item.isPremium, requiresLogin: access.requiresLogin },
        { status: 403 },
      );
    }
    if (!item.mediaUrl) return NextResponse.json({ error: "There is nothing to play for this item yet." }, { status: 404 });

    if (isEngagedKind(item.kind) && access.via !== "STAFF") {
      recordMediaView(item, { userId: viewer?.id, ip: _ip }).catch((err) => console.warn("[MediaStream] View not counted:", err?.message));
    }
    return NextResponse.json({
      success: true,
      streamUrl: await deliveryUrl(item.mediaUrl),
      expiresIn: LINK_SECONDS,
      contentType: item.kind,
      contentId: item.id,
    });
  } catch (error: any) {
    console.error("[MediaStream] Error serving stream:", error);
    return NextResponse.json({ error: "Failed to serve media stream" }, { status: 500 });
  }
}
