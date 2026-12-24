/**
 * lib/media/videoFile.ts
 *
 * Reads a video chosen in the browser: how long it is, and a frame to use as its picture.
 * Both are optional. A file the browser cannot open is still uploaded.
 */
export async function readVideoFile(file: File): Promise<{ duration?: number; poster?: File }> {
  const url = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.muted = true;
  video.preload = "auto";
  video.playsInline = true;
  const once = (event: string) =>
    new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("timeout")), 8000);
      video.addEventListener(event, () => (clearTimeout(timer), resolve()), { once: true });
      video.addEventListener("error", () => (clearTimeout(timer), reject(new Error("unreadable"))), { once: true });
    });
  let duration: number | undefined;
  try {
    const ready = once("loadeddata");
    video.src = url;
    await ready;
    if (Number.isFinite(video.duration) && video.duration > 0) duration = Math.round(video.duration);
    const seeked = once("seeked");
    video.currentTime = Math.min(2, (duration || 0) / 3);
    await seeked;
    const scale = Math.min(1, 1280 / (video.videoWidth || 1280));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    canvas.getContext("2d")!.drawImage(video, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
    const name = file.name.replace(/\.[^.]+$/, "") || "video";
    return { duration, poster: blob ? new File([blob], `${name}.jpg`, { type: "image/jpeg" }) : undefined };
  } catch {
    return { duration };
  } finally {
    video.removeAttribute("src");
    URL.revokeObjectURL(url);
  }
}
