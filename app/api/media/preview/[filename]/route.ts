import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

export async function GET(
  req: NextRequest,
  { params }: { params: { filename: string } }
) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  const filename = params.filename;
  if (!filename || filename.includes("..")) {
    return new NextResponse("Invalid file request", { status: 400 });
  }

  // Look in public/media/preview first, then fallback to docs/creative-studio/EXPORTS
  const previewPath = path.join(process.cwd(), "public", "media", "preview", filename);
  let resolvedPath = previewPath;

  if (!fs.existsSync(resolvedPath)) {
    const spPath = path.join(process.cwd(), "docs", "creative-studio", "EXPORTS", "salesmanpro", filename);
    const ghPath = path.join(process.cwd(), "docs", "creative-studio", "EXPORTS", "ghuba", filename);
    if (fs.existsSync(spPath)) {
      resolvedPath = spPath;
    } else if (fs.existsSync(ghPath)) {
      resolvedPath = ghPath;
    } else {
      return new NextResponse("Media file not found", { status: 404 });
    }
  }

  const stat = fs.statSync(resolvedPath);
  const fileSize = stat.size;
  const range = req.headers.get("range");

  if (range) {
    const parts = range.replace(/bytes=/, "").split("-");
    const start = parseInt(parts[0], 10);
    const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;
    const chunksize = end - start + 1;
    const fileStream = fs.createReadStream(resolvedPath, { start, end });

    return new NextResponse(fileStream as any, {
      status: 206,
      headers: {
        "Content-Range": `bytes ${start}-${end}/${fileSize}`,
        "Accept-Ranges": "bytes",
        "Content-Length": chunksize.toString(),
        "Content-Type": "video/mp4",
      },
    });
  } else {
    const fileStream = fs.createReadStream(resolvedPath);
    return new NextResponse(fileStream as any, {
      status: 200,
      headers: {
        "Content-Length": fileSize.toString(),
        "Content-Type": "video/mp4",
        "Accept-Ranges": "bytes",
      },
    });
  }
}

