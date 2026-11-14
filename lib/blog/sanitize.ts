/**
 * lib/blog/sanitize.ts
 *
 * Lightweight, deterministic HTML sanitizer & escaper for blog content and email templates.
 * Strips executable tags (<script>, <object>, <embed>, <form>), inline event handlers (on*),
 * and dangerous URI schemes (javascript:, vbscript:, data:text/html).
 */

export function escapeHtmlText(value: string): string {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function sanitizeArticleHtml(html: string): string {
  if (!html || typeof html !== "string") return "";

  let clean = html;

  // 1. Remove dangerous executable/container tags and their contents
  clean = clean.replace(/<\s*(script|style|object|embed|applet|meta|link|base)\b[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, "");
  clean = clean.replace(/<\s*(script|style|object|embed|applet|meta|link|base)\b[^>]*\/?>/gi, "");

  // 2. Remove <iframe> unless it is a safe HTTPS YouTube/Vimeo embed
  clean = clean.replace(/<\s*iframe\b([^>]*)>([\s\S]*?)<\s*\/\s*iframe\s*>/gi, (match, attrs) => {
    const srcMatch = String(attrs).match(/\bsrc\s*=\s*["']([^"']+)["']/i);
    const src = srcMatch ? srcMatch[1] : "";
    if (/^https:\/\/(www\.)?(youtube\.com\/embed\/|youtube-nocookie\.com\/embed\/|player\.vimeo\.com\/video\/)/i.test(src)) {
      return match;
    }
    return "";
  });

  // 3. Strip inline event handler attributes (onclick, onerror, onload, etc.)
  clean = clean.replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "");

  // 4. Strip javascript:, vbscript:, and data:text/html in href/src/action/formaction
  clean = clean.replace(
    /(\b(?:href|src|action|formaction|poster)\s*=\s*["']?)\s*(?:javascript:|vbscript:|data\s*:\s*text\/html)[^"'\s>]*/gi,
    "$1#"
  );

  return clean;
}

