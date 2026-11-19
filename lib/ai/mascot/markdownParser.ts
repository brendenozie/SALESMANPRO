/**
 * lib/ai/mascot/markdownParser.ts
 *
 * Zero-dependency, XSS-safe, streaming-aware Markdown AST parser for SalesmanPro AI Mascot.
 * Parses headings, paragraphs, bold, italic, bold-italic, strikethrough, inline code,
 * fenced code blocks, unordered/ordered/nested lists, task checklists, GFM tables,
 * blockquotes, horizontal rules, and safe links without ever using raw HTML injection.
 */

export type InlineNode =
  | { type: "text"; text: string }
  | { type: "bold"; children: InlineNode[] }
  | { type: "italic"; children: InlineNode[] }
  | { type: "boldItalic"; children: InlineNode[] }
  | { type: "strike"; children: InlineNode[] }
  | { type: "code"; code: string }
  | { type: "link"; label: string; href: string };

export interface ListItemNode {
  inlines: InlineNode[];
  checked?: boolean;
  children?: MarkdownBlock[];
}

export type MarkdownBlock =
  | { type: "heading"; level: 1 | 2 | 3 | 4; inlines: InlineNode[] }
  | { type: "paragraph"; inlines: InlineNode[] }
  | { type: "code"; language: string; code: string }
  | { type: "blockquote"; blocks: MarkdownBlock[] }
  | { type: "list"; ordered: boolean; items: ListItemNode[] }
  | { type: "table"; headers: InlineNode[][]; alignments: Array<"left" | "center" | "right">; rows: InlineNode[][][] }
  | { type: "hr" };

const SAFE_PROTOCOLS = /^(https?:\/\/|\/|#|mailto:)/i;

/**
 * Strictly validates link hrefs to prevent javascript:, data:, or vbscript: XSS.
 */
export function isSafeUrl(rawUrl: string): boolean {
  const trimmed = (rawUrl || "").trim();
  if (!trimmed) return false;
  if (/^(javascript|data|vbscript):/i.test(trimmed)) return false;
  return SAFE_PROTOCOLS.test(trimmed);
}

/**
 * Auto-balances incomplete Markdown tokens during live SSE streaming so
 * partial bold markers, inline code, or fenced code blocks never flash raw syntax.
 */
export function balanceStreamingMarkdown(input: string, isStreaming = false): string {
  if (!input || !isStreaming) return input;
  let text = input;

  // 1. Balance unclosed fenced code block
  const fenceMatches = text.match(/```/g);
  if (fenceMatches && fenceMatches.length % 2 === 1) {
    text += "\n```";
    return text; // Don't alter inline tokens inside an open code block
  }

  // 2. Balance unclosed inline backtick on the last line
  const lines = text.split("\n");
  let lastLine = lines[lines.length - 1] || "";
  const backticks = (lastLine.match(/`/g) || []).length;
  if (backticks % 2 === 1) {
    lastLine += "`";
  } else {
    // 3. Balance unclosed ** bold marker on the last line
    const boldMarkers = (lastLine.match(/\*\*/g) || []).length;
    if (boldMarkers % 2 === 1) {
      lastLine += "**";
    }
  }
  lines[lines.length - 1] = lastLine;
  return lines.join("\n");
}

/**
 * Parses inline Markdown syntax into a typed InlineNode tree.
 */
export function parseInlineNodes(input: string): InlineNode[] {
  if (!input) return [];
  const nodes: InlineNode[] = [];
  // Combined tokenizer ordered by specificity: inline code, links, ***boldItalic***, **bold**, __bold__, ~~strike~~, *italic*, _italic_
  const tokenRegex =
    /(`[^`\n]+`)|(\[([^\]]+)\]\(([^)\s]+)\))|(\*\*\*([^*\n]+)\*\*\*)|(\*\*([^*\n]+)\*\*)|(__([^_\n]+)__)|(~~([^~\n]+)~~)|(\*([^*\n]+)\*)|(\b_([^_\n]+)_\b)/g;

  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = tokenRegex.exec(input)) !== null) {
    if (match.index > lastIndex) {
      nodes.push({ type: "text", text: input.slice(lastIndex, match.index) });
    }

    if (match[1]) {
      // Inline code
      nodes.push({ type: "code", code: match[1].slice(1, -1) });
    } else if (match[2]) {
      // Link [label](href)
      const label = match[3];
      const href = match[4];
      if (isSafeUrl(href)) {
        nodes.push({ type: "link", label, href });
      } else {
        nodes.push({ type: "text", text: label });
      }
    } else if (match[5]) {
      nodes.push({ type: "boldItalic", children: parseInlineNodes(match[6]) });
    } else if (match[7]) {
      nodes.push({ type: "bold", children: parseInlineNodes(match[8]) });
    } else if (match[9]) {
      nodes.push({ type: "bold", children: parseInlineNodes(match[10]) });
    } else if (match[11]) {
      nodes.push({ type: "strike", children: parseInlineNodes(match[12]) });
    } else if (match[13]) {
      nodes.push({ type: "italic", children: parseInlineNodes(match[14]) });
    } else if (match[15]) {
      nodes.push({ type: "italic", children: parseInlineNodes(match[16]) });
    }

    lastIndex = tokenRegex.lastIndex;
  }

  if (lastIndex < input.length) {
    nodes.push({ type: "text", text: input.slice(lastIndex) });
  }

  return nodes;
}

function splitTableRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  return trimmed.split("|").map((c) => c.trim());
}

function isTableSeparator(line: string): boolean {
  return /^\s*\|?(\s*:?-{3,}:?\s*\|)+\s*:?-{3,}:?\s*\|?\s*$/.test(line);
}

function parseTableAlignments(sepLine: string): Array<"left" | "center" | "right"> {
  return splitTableRow(sepLine).map((cell) => {
    const left = cell.startsWith(":");
    const right = cell.endsWith(":");
    if (left && right) return "center";
    if (right) return "right";
    return "left";
  });
}

function isListLine(line: string): { indent: number; ordered: boolean; content: string; checked?: boolean } | null {
  const unordered = line.match(/^(\s*)[-*•]\s+(.*)$/);
  if (unordered) {
    const indent = unordered[1].length;
    const rawContent = unordered[2];
    const checkMatch = rawContent.match(/^\[([ xX])\]\s+(.*)$/);
    if (checkMatch) {
      return {
        indent,
        ordered: false,
        checked: checkMatch[1].toLowerCase() === "x",
        content: checkMatch[2],
      };
    }
    return { indent, ordered: false, content: rawContent };
  }
  const ordered = line.match(/^(\s*)\d+[.)]\s+(.*)$/);
  if (ordered) {
    return { indent: ordered[1].length, ordered: true, content: ordered[2] };
  }
  return null;
}

/**
 * Parses a full Markdown document into structured MarkdownBlock nodes.
 */
export function parseMarkdownBlocks(
  rawMarkdown: string,
  options?: { isStreaming?: boolean },
): MarkdownBlock[] {
  if (!rawMarkdown) return [];
  const normalized = balanceStreamingMarkdown(
    rawMarkdown.replace(/\r\n/g, "\n"),
    Boolean(options?.isStreaming),
  );
  const lines = normalized.split("\n");
  const blocks: MarkdownBlock[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // 1. Fenced code block ```lang
    const fenceMatch = trimmed.match(/^```([a-zA-Z0-9_+-]*)\s*$/);
    if (fenceMatch) {
      const language = fenceMatch[1] || "text";
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith("```")) {
        codeLines.push(lines[i]);
        i++;
      }
      if (i < lines.length && lines[i].trim().startsWith("```")) {
        i++;
      }
      blocks.push({ type: "code", language, code: codeLines.join("\n") });
      continue;
    }

    // 2. Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      blocks.push({ type: "hr" });
      i++;
      continue;
    }

    // 3. Heading (# .. ####)
    const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      const level = Math.min(4, headingMatch[1].length) as 1 | 2 | 3 | 4;
      blocks.push({
        type: "heading",
        level,
        inlines: parseInlineNodes(headingMatch[2].replace(/\s+#+$/, "")),
      });
      i++;
      continue;
    }

    // 4. Blockquote (> ...)
    if (trimmed.startsWith(">")) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith(">")) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ""));
        i++;
      }
      blocks.push({
        type: "blockquote",
        blocks: parseMarkdownBlocks(quoteLines.join("\n")),
      });
      continue;
    }

    // 5. GFM Table
    if (line.includes("|") && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
      const headers = splitTableRow(line).map((cell) => parseInlineNodes(cell));
      const alignments = parseTableAlignments(lines[i + 1]);
      const rows: InlineNode[][][] = [];
      i += 2;
      while (i < lines.length && lines[i].trim() && lines[i].includes("|")) {
        rows.push(splitTableRow(lines[i]).map((cell) => parseInlineNodes(cell)));
        i++;
      }
      blocks.push({ type: "table", headers, alignments, rows });
      continue;
    }

    // 6. Ordered / Unordered / Nested Lists & Checklists
    const firstList = isListLine(line);
    if (firstList) {
      const baseIndent = firstList.indent;
      const ordered = firstList.ordered;
      const items: ListItemNode[] = [];

      while (i < lines.length) {
        const parsed = isListLine(lines[i]);
        if (!parsed) break;
        if (parsed.indent < baseIndent) break;

        if (parsed.indent > baseIndent && items.length > 0) {
          // Collect nested child list lines
          const nestedLines: string[] = [];
          const nestedBase = parsed.indent;
          while (i < lines.length) {
            const sub = isListLine(lines[i]);
            if (!sub || sub.indent < nestedBase) break;
            nestedLines.push(lines[i].slice(nestedBase));
            i++;
          }
          const parentItem = items[items.length - 1];
          parentItem.children = [
            ...(parentItem.children || []),
            ...parseMarkdownBlocks(nestedLines.join("\n")),
          ];
          continue;
        }

        if (parsed.ordered !== ordered) break;
        items.push({
          inlines: parseInlineNodes(parsed.content),
          checked: parsed.checked,
        });
        i++;
      }

      blocks.push({ type: "list", ordered, items });
      continue;
    }

    // 7. Paragraph (consume contiguous plain text lines until next block)
    const paraLines: string[] = [];
    while (i < lines.length) {
      const cur = lines[i];
      const curTrim = cur.trim();
      if (
        !curTrim ||
        curTrim.startsWith("```") ||
        curTrim.startsWith(">") ||
        /^(#{1,4})\s+/.test(curTrim) ||
        /^(-{3,}|\*{3,}|_{3,})$/.test(curTrim) ||
        isListLine(cur) ||
        (cur.includes("|") && i + 1 < lines.length && isTableSeparator(lines[i + 1]))
      ) {
        break;
      }
      paraLines.push(curTrim);
      i++;
    }
    if (paraLines.length > 0) {
      blocks.push({
        type: "paragraph",
        inlines: parseInlineNodes(paraLines.join(" ")),
      });
    } else {
      // Safety advance if an unexpected line didn't match any rule
      i++;
    }
  }

  return blocks;
}
