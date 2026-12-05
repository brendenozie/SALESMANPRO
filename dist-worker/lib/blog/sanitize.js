"use strict";
/**
 * lib/blog/sanitize.ts
 *
 * Strict allowlist-based HTML sanitizer & escaper for blog content and email templates.
 * Defends against stored XSS including slash-delimited attributes (<svg/onload=...>,
 * <img src=x/onerror=...>), HTML entity-encoded URI schemes (&#106;avascript:),
 * and executable/container tags (<script>, <svg>, <math>, <object>, <embed>, <form>).
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.escapeHtmlText = escapeHtmlText;
exports.sanitizeArticleHtml = sanitizeArticleHtml;
function escapeHtmlText(value) {
    return String(value || "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}
const ALLOWED_TAGS = new Set([
    "p", "br", "hr",
    "h1", "h2", "h3", "h4", "h5", "h6",
    "strong", "b", "em", "i", "u", "s", "strike", "del", "sub", "sup", "mark", "small",
    "blockquote", "pre", "code",
    "ul", "ol", "li",
    "a", "img", "figure", "figcaption",
    "div", "span",
    "table", "thead", "tbody", "tfoot", "tr", "th", "td",
    "iframe",
]);
const VOID_TAGS = new Set(["br", "hr", "img"]);
const STRIP_CONTENT_TAGS = new Set([
    "script", "style", "object", "embed", "applet", "svg", "math", "noscript", "template",
]);
const ALLOWED_ATTRS = {
    "*": new Set(["class", "id", "title", "dir"]),
    a: new Set(["href", "target", "rel", "class", "id", "title"]),
    img: new Set(["src", "alt", "title", "width", "height", "class", "loading"]),
    iframe: new Set(["src", "width", "height", "title", "allow", "allowfullscreen", "frameborder", "class"]),
    td: new Set(["colspan", "rowspan", "class"]),
    th: new Set(["colspan", "rowspan", "scope", "class"]),
};
const SAFE_IFRAME_SRC_RE = /^https:\/\/(www\.)?(youtube\.com\/embed\/|youtube-nocookie\.com\/embed\/|player\.vimeo\.com\/video\/)[a-zA-Z0-9_\-/?=&%.]+$/i;
function decodeEntitiesForSchemeCheck(value) {
    return value
        .replace(/&#x([0-9a-f]+);?/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
        .replace(/&#([0-9]+);?/g, (_, dec) => String.fromCharCode(parseInt(dec, 10)))
        .replace(/[\u0000-\u0020]+/g, "");
}
function isSafeUrl(url, allowRelative = true) {
    const trimmed = url.trim();
    if (!trimmed)
        return false;
    const normalized = decodeEntitiesForSchemeCheck(trimmed).toLowerCase();
    if (normalized.startsWith("javascript:") ||
        normalized.startsWith("vbscript:") ||
        normalized.startsWith("data:")) {
        return false;
    }
    if (/^https?:\/\//i.test(trimmed) || /^mailto:/i.test(trimmed))
        return true;
    if (allowRelative && (trimmed.startsWith("/") || trimmed.startsWith("#")))
        return true;
    return false;
}
function sanitizeAttributes(tag, rawAttrs) {
    const allowedForTag = ALLOWED_ATTRS[tag] || ALLOWED_ATTRS["*"];
    const attrs = [];
    let iframeAllowed = tag !== "iframe";
    let hasTargetBlank = false;
    let hasRel = false;
    // Match attributes separated by whitespace OR slashes (prevents <img src=x/onerror=1> bypasses)
    const attrRegex = /([a-zA-Z0-9_-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`/]+)))?/g;
    let match;
    while ((match = attrRegex.exec(rawAttrs)) !== null) {
        const attrName = match[1].toLowerCase();
        const attrVal = match[2] ?? match[3] ?? match[4] ?? "";
        // Explicitly reject any event handler attribute regardless of allowlist
        if (attrName.startsWith("on") || attrName === "style")
            continue;
        if (!allowedForTag.has(attrName))
            continue;
        if (attrName === "href") {
            if (!isSafeUrl(attrVal, true))
                continue;
        }
        else if (attrName === "src") {
            if (tag === "iframe") {
                if (!SAFE_IFRAME_SRC_RE.test(attrVal.trim())) {
                    iframeAllowed = false;
                    continue;
                }
                iframeAllowed = true;
            }
            else if (!isSafeUrl(attrVal, true)) {
                continue;
            }
        }
        else if (attrName === "class") {
            // Only permit safe class tokens (e.g., Quill ql-align-*, prose helpers)
            const safeClass = attrVal.replace(/[^a-zA-Z0-9_\-\s:]/g, "").trim();
            if (!safeClass)
                continue;
            attrs.push(`class="${escapeHtmlText(safeClass)}"`);
            continue;
        }
        else if (attrName === "target") {
            if (attrVal === "_blank")
                hasTargetBlank = true;
            else
                continue;
        }
        else if (attrName === "rel") {
            hasRel = true;
        }
        attrs.push(`${attrName}="${escapeHtmlText(attrVal)}"`);
    }
    if (tag === "a" && hasTargetBlank && !hasRel) {
        attrs.push(`rel="noopener noreferrer"`);
    }
    return {
        attrsStr: attrs.length > 0 ? " " + attrs.join(" ") : "",
        iframeAllowed,
    };
}
function sanitizeArticleHtml(html) {
    if (!html || typeof html !== "string")
        return "";
    // 1. Strip dangerous container elements along with their inner content
    let working = html;
    for (const tag of STRIP_CONTENT_TAGS) {
        const paired = new RegExp(`<\\s*${tag}\\b[^>]*>[\\s\\S]*?<\\s*\\/\\s*${tag}\\s*>`, "gi");
        const selfClosing = new RegExp(`<\\s*${tag}\\b[^>]*\\/?>`, "gi");
        working = working.replace(paired, "").replace(selfClosing, "");
    }
    // 2. Strip HTML comments
    working = working.replace(/<!--[\s\S]*?-->/g, "");
    // 3. Tokenize and rebuild only allowlisted tags and sanitized attributes
    let skipIframeClose = 0;
    const result = working.replace(/<(\/?)([a-zA-Z][a-zA-Z0-9-]*)([^>]*)>/g, (_full, slash, rawTag, rawAttrs) => {
        const tag = rawTag.toLowerCase();
        const isClosing = slash === "/";
        if (!ALLOWED_TAGS.has(tag)) {
            return "";
        }
        if (isClosing) {
            if (VOID_TAGS.has(tag))
                return "";
            if (tag === "iframe" && skipIframeClose > 0) {
                skipIframeClose--;
                return "";
            }
            return `</${tag}>`;
        }
        // Handle slash immediately after tag name (e.g. <img/onerror=...>) by normalizing leading slashes
        const cleanedRawAttrs = rawAttrs.replace(/\/+$/, "").replace(/^\/+/, " ");
        const { attrsStr, iframeAllowed } = sanitizeAttributes(tag, cleanedRawAttrs);
        if (tag === "iframe" && !iframeAllowed) {
            skipIframeClose++;
            return "";
        }
        if (VOID_TAGS.has(tag)) {
            return `<${tag}${attrsStr} />`;
        }
        return `<${tag}${attrsStr}>`;
    });
    return result;
}
