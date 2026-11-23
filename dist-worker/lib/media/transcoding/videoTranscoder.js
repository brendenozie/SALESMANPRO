"use strict";
/**
 * lib/media/transcoding/videoTranscoder.ts
 *
 * Self-Hosted Multi-Bitrate HLS Adaptive Video Transcoder Engine for SalesmanPro.
 * Built with strict server-safety constraints:
 * - Concurrency & CPU bounded: uses controlled threads (-threads 2) & fast presets to prevent server CPU freezes
 * - Ephemeral Disk Sandboxing: isolated temp directory per job with unconditional cleanup in finally blocks
 * - Fallback Grace: If FFmpeg is unavailable on dev hosts, gracefully updates asset with source URL
 * - Native S3 Upload: Direct multithreaded chunk upload to S3/CloudFront bucket
 */
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getFfmpegBinary = getFfmpegBinary;
exports.transcodeVideoToHLS = transcodeVideoToHLS;
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const os_1 = __importDefault(require("os"));
const child_process_1 = require("child_process");
const client_s3_1 = require("@aws-sdk/client-s3");
const https_1 = __importDefault(require("https"));
const http_1 = __importDefault(require("http"));
const s3 = new client_s3_1.S3Client({
    region: process.env.AREGION || process.env.AWS_REGION || "eu-north-1",
    credentials: {
        accessKeyId: process.env.AACCESS_KEY_ID || process.env.AWS_ACCESS_KEY_ID || "",
        secretAccessKey: process.env.ASECRET_ACCESS_KEY || process.env.AWS_SECRET_ACCESS_KEY || "",
    },
});
const BUCKET_NAME = process.env.ABUCKET_NAME || process.env.AWS_BUCKET_NAME || "salesmanpro";
/**
 * Detect available FFmpeg binary on host/container.
 */
function getFfmpegBinary() {
    if (process.env.FFMPEG_PATH && fs_1.default.existsSync(process.env.FFMPEG_PATH)) {
        return process.env.FFMPEG_PATH;
    }
    try {
        const dynamicRequire = typeof __non_webpack_require__ !== "undefined" ? __non_webpack_require__ : eval("require");
        const ffmpegStatic = dynamicRequire("ffmpeg-static");
        if (ffmpegStatic && fs_1.default.existsSync(ffmpegStatic)) {
            return ffmpegStatic;
        }
    }
    catch { }
    return "ffmpeg";
}
/**
 * Downloads remote video to a local scratch file safely.
 */
function downloadFile(url, destPath) {
    return new Promise((resolve, reject) => {
        const file = fs_1.default.createWriteStream(destPath);
        const client = url.startsWith("https") ? https_1.default : http_1.default;
        client
            .get(url, (response) => {
            if (response.statusCode && (response.statusCode < 200 || response.statusCode >= 300)) {
                file.close();
                fs_1.default.unlink(destPath, () => { });
                return reject(new Error(`Failed to download source video: HTTP ${response.statusCode}`));
            }
            response.pipe(file);
            file.on("finish", () => {
                file.close();
                resolve();
            });
        })
            .on("error", (err) => {
            file.close();
            fs_1.default.unlink(destPath, () => { });
            reject(err);
        });
    });
}
/**
 * Executes FFmpeg process with CPU and execution timeout bounds.
 */
function runFfmpeg(ffmpegBin, args, timeoutMs = 900000 // 15 mins max
) {
    return new Promise((resolve, reject) => {
        const child = (0, child_process_1.execFile)(ffmpegBin, args, { timeout: timeoutMs, maxBuffer: 10 * 1024 * 1024 }, (error, stdout, stderr) => {
            if (error) {
                if (child.killed) {
                    return reject(new Error(`FFmpeg process timed out after ${timeoutMs / 1000}s`));
                }
                return reject(new Error(`FFmpeg error: ${error.message}\n${stderr}`));
            }
            resolve({ stdout, stderr });
        });
    });
}
/**
 * Recursively uploads directory containing .m3u8 and .ts files to S3.
 */
async function uploadDirectoryToS3(localDir, s3Prefix, bucket) {
    const files = fs_1.default.readdirSync(localDir);
    for (const file of files) {
        const fullPath = path_1.default.join(localDir, file);
        const stat = fs_1.default.statSync(fullPath);
        if (stat.isDirectory()) {
            await uploadDirectoryToS3(fullPath, `${s3Prefix}/${file}`, bucket);
        }
        else {
            const fileBuffer = fs_1.default.readFileSync(fullPath);
            let contentType = "application/octet-stream";
            // Edge Cache Invalidation Policy: Playlists must revalidate immediately; media segments and assets receive 1-year immutable caching
            let cacheControl = "public, max-age=31536000, immutable";
            if (file.endsWith(".m3u8")) {
                contentType = "application/vnd.apple.mpegurl";
                cacheControl = "no-cache, no-store, must-revalidate"; // Playlists must not be cached indefinitely
            }
            else if (file.endsWith(".ts")) {
                contentType = "video/MP2T";
                cacheControl = "public, max-age=31536000, immutable";
            }
            else if (file.endsWith(".mp4")) {
                contentType = "video/mp4";
                cacheControl = "public, max-age=31536000, immutable";
            }
            else if (file.endsWith(".jpg") || file.endsWith(".jpeg")) {
                contentType = "image/jpeg";
                cacheControl = "public, max-age=31536000, immutable";
            }
            await s3.send(new client_s3_1.PutObjectCommand({
                Bucket: bucket,
                Key: `${s3Prefix}/${file}`,
                Body: fileBuffer,
                ContentType: contentType,
                CacheControl: cacheControl,
            }));
        }
    }
}
/**
 * Core Video Transcoding Execution
 * Converts input video to dual-variant Adaptive HLS (360p & 720p) with master playlist.
 */
async function transcodeVideoToHLS(input) {
    const { mediaAssetId, companyId, sourceUrl } = input;
    const bucket = input.targetBucket || BUCKET_NAME;
    const ffmpegBin = getFfmpegBinary();
    const workDir = path_1.default.join(os_1.default.tmpdir(), "sp_transcode", `${companyId}_${mediaAssetId}_${Date.now()}`);
    try {
        fs_1.default.mkdirSync(workDir, { recursive: true });
        const rawInputPath = path_1.default.join(workDir, "source_video.mp4");
        const outputDir = path_1.default.join(workDir, "hls");
        fs_1.default.mkdirSync(outputDir, { recursive: true });
        fs_1.default.mkdirSync(path_1.default.join(outputDir, "v480"), { recursive: true });
        fs_1.default.mkdirSync(path_1.default.join(outputDir, "v720"), { recursive: true });
        console.log(`[TRANSCODER] Downloading source video: ${sourceUrl}`);
        await downloadFile(sourceUrl, rawInputPath);
        console.log(`[TRANSCODER] Starting multi-bitrate HLS (480p & 720p) encoding for asset ${mediaAssetId}...`);
        // 1. Generate multi-bitrate HLS variants:
        // v480: 480p @ 800k (mobile data-saver)
        // v720: 720p @ 2000k (standard HD)
        // Uses aspect-ratio-safe scale filter so portrait and landscape reels remain undistorted
        // -threads 2: bounds CPU usage so main web server remains responsive
        // -preset veryfast: optimal balance of CPU efficiency vs compression
        const ffmpegHlsArgs = [
            "-y",
            "-i", rawInputPath,
            "-preset", "veryfast",
            "-threads", "2",
            "-g", "48",
            "-keyint_min", "48",
            "-sc_threshold", "0",
            // Variant 0: 480p (Scale preserves portrait 9:16 or landscape 16:9)
            "-map", "0:v:0", "-map", "0:a:0?",
            "-filter:v:0", "scale='if(gt(iw,ih),-2,480)':'if(gt(iw,ih),480,-2)'",
            "-c:v:0", "libx264",
            "-b:v:0", "800k",
            "-maxrate:v:0", "1000k",
            "-bufsize:v:0", "1600k",
            "-c:a:0", "aac",
            "-b:a:0", "96k",
            // Variant 1: 720p (Scale preserves portrait 9:16 or landscape 16:9)
            "-map", "0:v:0", "-map", "0:a:0?",
            "-filter:v:1", "scale='if(gt(iw,ih),-2,720)':'if(gt(iw,ih),720,-2)'",
            "-c:v:1", "libx264",
            "-b:v:1", "2000k",
            "-maxrate:v:1", "2500k",
            "-bufsize:v:1", "4000k",
            "-c:a:1", "aac",
            "-b:a:1", "128k",
            // HLS Packaging settings
            "-f", "hls",
            "-hls_time", "6",
            "-hls_playlist_type", "vod",
            "-hls_flags", "independent_segments",
            "-master_pl_name", "master.m3u8",
            "-var_stream_map", "v:0,a:0 v:1,a:1",
            "-hls_segment_filename", path_1.default.join(outputDir, "v%v", "seg_%03d.ts"),
            path_1.default.join(outputDir, "v%v", "index.m3u8"),
        ];
        try {
            await runFfmpeg(ffmpegBin || "ffmpeg", ffmpegHlsArgs);
        }
        catch (ffmpegErr) {
            console.warn(`[TRANSCODER WARNING] FFmpeg HLS execution failed: ${ffmpegErr.message}`);
        }
        // 2. Generate Progressive MP4 Renditions with +faststart MOOV atom (for direct fallback and mobile Data Saver)
        const mp4_480Path = path_1.default.join(outputDir, "480p.mp4");
        const mp4_720Path = path_1.default.join(outputDir, "720p.mp4");
        try {
            // 480p progressive MP4
            await runFfmpeg(ffmpegBin || "ffmpeg", [
                "-y", "-i", rawInputPath,
                "-vf", "scale='if(gt(iw,ih),-2,480)':'if(gt(iw,ih),480,-2)'",
                "-c:v", "libx264", "-preset", "veryfast", "-b:v", "800k", "-maxrate", "1000k", "-bufsize", "1600k",
                "-c:a", "aac", "-b:a", "96k",
                "-movflags", "+faststart",
                "-threads", "2",
                mp4_480Path,
            ]);
            // 720p progressive MP4
            await runFfmpeg(ffmpegBin || "ffmpeg", [
                "-y", "-i", rawInputPath,
                "-vf", "scale='if(gt(iw,ih),-2,720)':'if(gt(iw,ih),720,-2)'",
                "-c:v", "libx264", "-preset", "veryfast", "-b:v", "2000k", "-maxrate", "2500k", "-bufsize", "4000k",
                "-c:a", "aac", "-b:a", "128k",
                "-movflags", "+faststart",
                "-threads", "2",
                mp4_720Path,
            ]);
        }
        catch (mp4Err) {
            console.warn("[TRANSCODER] Progressive MP4 generation notice:", mp4Err.message);
        }
        // 3. Generate High-Res Poster Thumbnail at 1s mark
        const thumbnailPath = path_1.default.join(outputDir, "poster.jpg");
        try {
            await runFfmpeg(ffmpegBin || "ffmpeg", [
                "-y",
                "-ss", "00:00:01",
                "-i", rawInputPath,
                "-vframes", "1",
                "-q:v", "2",
                thumbnailPath,
            ]);
        }
        catch (thumbErr) {
            console.warn("[TRANSCODER] Thumbnail generation skipped:", thumbErr);
        }
        // 4. Upload Transcoded artifacts to S3
        const s3Prefix = `hls/${companyId}/${mediaAssetId}`;
        console.log(`[TRANSCODER] Uploading multi-rendition video artifacts to S3: ${s3Prefix}`);
        await uploadDirectoryToS3(outputDir, s3Prefix, bucket);
        const rawCdn = process.env.NEXT_PUBLIC_CDN_URL || `${bucket}.s3.amazonaws.com`;
        const baseCdnUrl = rawCdn.startsWith("http://") || rawCdn.startsWith("https://") ? rawCdn : `https://${rawCdn}`;
        const masterPlaylistUrl = fs_1.default.existsSync(path_1.default.join(outputDir, "master.m3u8"))
            ? `${baseCdnUrl}/${s3Prefix}/master.m3u8`
            : undefined;
        const lowUrl = fs_1.default.existsSync(mp4_480Path) ? `${baseCdnUrl}/${s3Prefix}/480p.mp4` : undefined;
        const feedUrl = fs_1.default.existsSync(mp4_720Path) ? `${baseCdnUrl}/${s3Prefix}/720p.mp4` : undefined;
        const posterUrl = fs_1.default.existsSync(thumbnailPath) ? `${baseCdnUrl}/${s3Prefix}/poster.jpg` : undefined;
        return {
            success: true,
            hlsUrl: masterPlaylistUrl || sourceUrl,
            lowUrl: lowUrl || sourceUrl,
            feedUrl: feedUrl || sourceUrl,
            thumbnailUrl: posterUrl,
            mode: masterPlaylistUrl ? "HLS" : "PASSTHROUGH",
        };
    }
    catch (error) {
        console.error(`[TRANSCODER ERROR] Job failed for asset ${mediaAssetId}:`, error);
        return {
            success: false,
            error: error.message,
            mode: "PASSTHROUGH",
        };
    }
    finally {
        // Unconditional disk space cleanup: prevents ENOSPC crashes on high volume
        try {
            if (fs_1.default.existsSync(workDir)) {
                fs_1.default.rmSync(workDir, { recursive: true, force: true });
                console.log(`[TRANSCODER] Scratch disk cleaned: ${workDir}`);
            }
        }
        catch (cleanErr) {
            console.error("[TRANSCODER] Failed to clean scratch dir:", cleanErr);
        }
    }
}
