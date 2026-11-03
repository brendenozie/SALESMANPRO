/**
 * Helper utilities for Song Lyrics and Karaoke Synchronisation
 */

export interface TimedLyric {
  time: number; // In seconds (e.g. 4.5)
  text: string;
}

/**
 * Format a time in seconds into mm:ss.d format
 * e.g. 64.2 => "01:04.2"
 */
export function formatTimeSec(seconds: number): string {
  if (isNaN(seconds) || seconds < 0) return "00:00.0";
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  const tenths = Math.floor((seconds % 1) * 10);
  return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}.${tenths}`;
}

/**
 * Format time in seconds to mm:ss format without decimal
 * e.g. 64.2 => "01:04"
 */
export function formatTimeShort(seconds: number): string {
  if (isNaN(seconds) || seconds < 0) return "00:00";
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
}

/**
 * Extract YouTube video ID and build a privacy-enhanced embed URL
 */
export function getYouTubeEmbedUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  const match = trimmed.match(
    /(?:youtu\.be\/|youtube\.com\/(?:embed\/|v\/|watch\?v=|watch\?.+&v=|shorts\/))([\w-]{11})/
  );
  if (match && match[1]) {
    return `https://www.youtube-nocookie.com/embed/${match[1]}?enablejsapi=1&rel=0&autoplay=0`;
  }
  return null;
}

/**
 * Check if a URL represents a video (YouTube, MP4, WebM, etc.)
 */
export function isVideoSource(url: string | null | undefined, explicitType?: string): boolean {
  if (explicitType === "video") return true;
  if (!url) return false;
  const trimmed = url.toLowerCase().trim();
  if (getYouTubeEmbedUrl(trimmed)) return true;
  if (trimmed.endsWith(".mp4") || trimmed.endsWith(".webm") || trimmed.endsWith(".mov") || trimmed.endsWith(".m4v")) {
    return true;
  }
  return false;
}

/**
 * Parse raw lyrics text that may contain standard lines, LRC [mm:ss] or [ss.s] tags
 */
export function parseLyricsInput(rawText: string): {
  lines: string[];
  timed: TimedLyric[];
} {
  if (!rawText || !rawText.trim()) {
    return { lines: [], timed: [] };
  }

  const rawLines = rawText.split("\n");
  const timed: TimedLyric[] = [];
  const lines: string[] = [];

  for (const rawLine of rawLines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;

    // Check for standard LRC format: [01:23.45] or [01:23]
    const lrcMatch = trimmed.match(/^\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]\s*(.*)$/);
    // Check for seconds tag: [12.5s] or [12.5]
    const secMatch = trimmed.match(/^\[(\d+(?:\.\d+)?)s?\]\s*(.*)$/);

    if (lrcMatch) {
      const mins = parseInt(lrcMatch[1], 10);
      const secs = parseInt(lrcMatch[2], 10);
      const ms = lrcMatch[3] ? parseFloat(`0.${lrcMatch[3]}`) : 0;
      const totalSec = mins * 60 + secs + ms;
      const text = lrcMatch[4].trim();
      if (text) {
        timed.push({ time: parseFloat(totalSec.toFixed(2)), text });
        lines.push(text);
      }
    } else if (secMatch) {
      const totalSec = parseFloat(secMatch[1]);
      const text = secMatch[2].trim();
      if (text) {
        timed.push({ time: parseFloat(totalSec.toFixed(2)), text });
        lines.push(text);
      }
    } else {
      lines.push(trimmed);
    }
  }

  return { lines, timed };
}

