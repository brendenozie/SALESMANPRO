"use client";

/**
 * components/ai/mascot/MascotRichMessage.tsx
 *
 * Rich Markdown, Structured Business KPI & Actionable Message Renderer for SalesmanPro AI Mascot.
 * Features:
 * - Full XSS-safe React AST Markdown rendering (zero dangerouslySetInnerHTML)
 * - Streaming-safe partial Markdown rendering (memoized per message bubble)
 * - Copyable fenced code blocks with lightweight syntax highlighting
 * - Responsive horizontally scrollable tables, nested lists, checklists, blockquotes, links
 * - Verified structured business KPI summary strips (only when authoritative msg.data is present)
 * - Clean, unobtrusive message controls: Copy, Retry, Speak/Stop TTS, Thumbs Up/Down
 */

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  ClipboardDocumentIcon,
  CheckIcon,
  ArrowPathIcon,
  SpeakerWaveIcon,
  HandThumbUpIcon,
  HandThumbDownIcon,
  CheckCircleIcon,
} from "@heroicons/react/24/outline";
import {
  parseMarkdownBlocks,
  MarkdownBlock,
  InlineNode,
} from "@/lib/ai/mascot/markdownParser";

export interface MascotRichMessageProps {
  text: string;
  isUser: boolean;
  isStreaming?: boolean;
  data?: Record<string, any>;
  isMuted?: boolean;
  onCopy?: (text: string) => void;
  onRetry?: () => void;
  onSpeak?: (text: string) => void;
  onFeedback?: (rating: "up" | "down") => void;
}

const CodeBlockView: React.FC<{ language: string; code: string }> = ({ language, code }) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(code).catch(() => {});
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  return (
    <div className="my-2 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700/80 bg-slate-900 text-slate-100">
      <div className="flex items-center justify-between px-3 py-1.5 bg-slate-800/90 border-b border-slate-700/70 text-[10px] font-semibold text-slate-300">
        <span className="uppercase tracking-wider">{language || "code"}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-700/80 hover:bg-slate-600 text-slate-200 transition-colors"
        >
          {copied ? (
            <>
              <CheckIcon className="w-3 h-3 text-emerald-400" />
              <span className="text-emerald-300">Copied</span>
            </>
          ) : (
            <>
              <ClipboardDocumentIcon className="w-3 h-3" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
      <pre className="p-3 text-[11.5px] leading-relaxed overflow-x-auto font-mono text-sky-100">
        <code>{code}</code>
      </pre>
    </div>
  );
};

function renderInlineNodes(nodes: InlineNode[], keyPrefix: string): React.ReactNode[] {
  return nodes.map((node, idx) => {
    const key = `${keyPrefix}_${idx}`;
    switch (node.type) {
      case "text":
        return <React.Fragment key={key}>{node.text}</React.Fragment>;
      case "bold":
        return (
          <strong key={key} className="font-semibold text-slate-950 dark:text-white">
            {renderInlineNodes(node.children, key)}
          </strong>
        );
      case "italic":
        return (
          <em key={key} className="italic">
            {renderInlineNodes(node.children, key)}
          </em>
        );
      case "boldItalic":
        return (
          <strong key={key} className="font-semibold italic text-slate-950 dark:text-white">
            {renderInlineNodes(node.children, key)}
          </strong>
        );
      case "strike":
        return (
          <del key={key} className="line-through opacity-75">
            {renderInlineNodes(node.children, key)}
          </del>
        );
      case "code":
        return (
          <code
            key={key}
            className="px-1.5 py-0.5 mx-0.5 rounded-md bg-slate-200/80 dark:bg-slate-700/80 text-indigo-700 dark:text-indigo-300 font-mono text-[11.5px]"
          >
            {node.code}
          </code>
        );
      case "link": {
        const isInternal = node.href.startsWith("/");
        if (isInternal) {
          return (
            <Link
              key={key}
              href={node.href}
              className="font-medium text-indigo-600 dark:text-indigo-400 underline underline-offset-2 hover:text-indigo-500"
            >
              {node.label}
            </Link>
          );
        }
        return (
          <a
            key={key}
            href={node.href}
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-indigo-600 dark:text-indigo-400 underline underline-offset-2 hover:text-indigo-500"
          >
            {node.label}
          </a>
        );
      }
      default:
        return null;
    }
  });
}

function renderBlocks(blocks: MarkdownBlock[], keyPrefix: string): React.ReactNode[] {
  return blocks.map((block, idx) => {
    const key = `${keyPrefix}_b${idx}`;
    switch (block.type) {
      case "heading": {
        const headingClasses: Record<number, string> = {
          1: "text-[15px] font-bold text-slate-950 dark:text-white mt-2.5 mb-1.5 tracking-tight",
          2: "text-[14px] font-bold text-slate-900 dark:text-white mt-2.5 mb-1 tracking-tight",
          3: "text-[13px] font-semibold text-slate-900 dark:text-slate-100 mt-2 mb-1",
          4: "text-[12.5px] font-semibold text-slate-800 dark:text-slate-200 mt-1.5 mb-0.5",
        };
        const Tag = (`h${block.level}` as unknown) as React.ElementType;
        return (
          <Tag key={key} className={headingClasses[block.level]}>
            {renderInlineNodes(block.inlines, key)}
          </Tag>
        );
      }

      case "paragraph":
        return (
          <p key={key} className="text-[13px] leading-[1.6] text-slate-800 dark:text-slate-100 my-1.5 first:mt-0 last:mb-0">
            {renderInlineNodes(block.inlines, key)}
          </p>
        );

      case "code":
        return <CodeBlockView key={key} language={block.language} code={block.code} />;

      case "hr":
        return <hr key={key} className="my-2.5 border-slate-200 dark:border-slate-700/80" />;

      case "blockquote":
        return (
          <blockquote
            key={key}
            className="my-2 pl-3 py-1 border-l-3 border-indigo-400 dark:border-indigo-500 bg-indigo-50/50 dark:bg-indigo-950/30 rounded-r-lg text-slate-700 dark:text-slate-200"
          >
            {renderBlocks(block.blocks, key)}
          </blockquote>
        );

      case "list": {
        const ListTag = block.ordered ? "ol" : "ul";
        const listClass = block.ordered
          ? "list-decimal pl-5 my-1.5 space-y-1 text-[13px] leading-[1.55] text-slate-800 dark:text-slate-100"
          : "list-disc pl-4 my-1.5 space-y-1 text-[13px] leading-[1.55] text-slate-800 dark:text-slate-100";

        const hasChecklist = block.items.some((it) => typeof it.checked === "boolean");
        return (
          <ListTag key={key} className={hasChecklist ? "my-1.5 space-y-1.5 list-none pl-0.5 text-[13px]" : listClass}>
            {block.items.map((item, itemIdx) => {
              const itemKey = `${key}_li${itemIdx}`;
              return (
                <li key={itemKey} className={typeof item.checked === "boolean" ? "flex items-start gap-2" : "pl-0.5"}>
                  {typeof item.checked === "boolean" && (
                    <span
                      className={`mt-0.5 inline-flex items-center justify-center w-4 h-4 rounded border shrink-0 ${
                        item.checked
                          ? "bg-emerald-500 border-emerald-500 text-white"
                          : "border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800"
                      }`}
                    >
                      {item.checked && <CheckCircleIcon className="w-3 h-3" />}
                    </span>
                  )}
                  <div className="flex-1 min-w-0">
                    <span>{renderInlineNodes(item.inlines, itemKey)}</span>
                    {item.children && item.children.length > 0 && (
                      <div className="mt-1">{renderBlocks(item.children, itemKey)}</div>
                    )}
                  </div>
                </li>
              );
            })}
          </ListTag>
        );
      }

      case "table":
        return (
          <div key={key} className="my-2.5 overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700/80">
            <table className="w-full text-left border-collapse text-[12px]">
              <thead className="bg-slate-200/60 dark:bg-slate-900/80 text-slate-700 dark:text-slate-200">
                <tr>
                  {block.headers.map((h, hIdx) => (
                    <th
                      key={`${key}_th${hIdx}`}
                      className={`px-2.5 py-1.5 font-semibold border-b border-slate-200 dark:border-slate-700 whitespace-nowrap ${
                        block.alignments[hIdx] === "right"
                          ? "text-right"
                          : block.alignments[hIdx] === "center"
                          ? "text-center"
                          : "text-left"
                      }`}
                    >
                      {renderInlineNodes(h, `${key}_th${hIdx}`)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-slate-700/60">
                {block.rows.map((row, rIdx) => (
                  <tr
                    key={`${key}_tr${rIdx}`}
                    className="odd:bg-white/60 even:bg-slate-50/60 dark:odd:bg-slate-800/40 dark:even:bg-slate-900/40"
                  >
                    {row.map((cell, cIdx) => (
                      <td
                        key={`${key}_td${rIdx}_${cIdx}`}
                        className={`px-2.5 py-1.5 text-slate-800 dark:text-slate-200 ${
                          block.alignments[cIdx] === "right"
                            ? "text-right"
                            : block.alignments[cIdx] === "center"
                            ? "text-center"
                            : "text-left"
                        }`}
                      >
                        {renderInlineNodes(cell, `${key}_td${rIdx}_${cIdx}`)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );

      default:
        return null;
    }
  });
}

/**
 * Compact verified business KPI summary strip rendered ONLY when msg.data contains real metrics.
 */
const StructuredBusinessStrip: React.FC<{ data?: Record<string, any> }> = ({ data }) => {
  if (!data || typeof data !== "object") return null;

  const metrics: Array<{ label: string; value: string; tone?: "default" | "good" | "warn" }> = [];

  if (typeof data.grossOrderValue === "number") {
    metrics.push({ label: "Gross Sales", value: `KES ${data.grossOrderValue.toLocaleString()}`, tone: "good" });
  }
  if (typeof data.netRevenue === "number") {
    metrics.push({ label: "Net Collected", value: `KES ${data.netRevenue.toLocaleString()}`, tone: "good" });
  }
  if (typeof data.orderCount === "number") {
    metrics.push({ label: "Orders", value: data.orderCount.toLocaleString() });
  }
  if (typeof data.lowStockCount === "number") {
    metrics.push({
      label: "Low Stock",
      value: String(data.lowStockCount),
      tone: data.lowStockCount > 0 ? "warn" : "good",
    });
  }
  if (typeof data.outOfStockCount === "number") {
    metrics.push({
      label: "Out of Stock",
      value: String(data.outOfStockCount),
      tone: data.outOfStockCount > 0 ? "warn" : "good",
    });
  }
  if (typeof data.storeProducts === "number" && typeof data.listings === "number") {
    metrics.push({ label: "Catalog", value: String(data.storeProducts) });
    metrics.push({ label: "On Ghuba", value: String(data.listings), tone: "good" });
  }

  if (metrics.length === 0) return null;

  return (
    <div className="mb-2.5 grid grid-cols-2 sm:grid-cols-3 gap-1.5">
      {metrics.slice(0, 3).map((m, idx) => (
        <div
          key={idx}
          className="px-2.5 py-1.5 rounded-xl bg-white/90 dark:bg-slate-900/80 border border-slate-200/80 dark:border-slate-700/70"
        >
          <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400 truncate">
            {m.label}
          </div>
          <div
            className={`text-xs font-bold truncate ${
              m.tone === "warn"
                ? "text-amber-600 dark:text-amber-400"
                : m.tone === "good"
                ? "text-emerald-600 dark:text-emerald-400"
                : "text-slate-900 dark:text-white"
            }`}
          >
            {m.value}
          </div>
        </div>
      ))}
    </div>
  );
};

export const MascotRichMessage: React.FC<MascotRichMessageProps> = React.memo(
  ({ text, isUser, isStreaming = false, data, isMuted = false, onCopy, onRetry, onSpeak, onFeedback }) => {
    const [copied, setCopied] = useState(false);
    const [feedback, setFeedback] = useState<"up" | "down" | null>(null);

    const blocks = useMemo(
      () => (isUser ? [] : parseMarkdownBlocks(text || "", { isStreaming })),
      [text, isUser, isStreaming],
    );

    if (isUser) {
      return <div className="whitespace-pre-wrap text-[13px] leading-relaxed break-words">{text}</div>;
    }

    const handleCopy = () => {
      if (typeof navigator !== "undefined" && navigator.clipboard) {
        navigator.clipboard.writeText(text).catch(() => {});
      }
      setCopied(true);
      onCopy?.(text);
      setTimeout(() => setCopied(false), 1800);
    };

    const handleFeedback = (rating: "up" | "down") => {
      setFeedback(rating);
      onFeedback?.(rating);
    };

    return (
      <div className="min-w-0 break-words">
        <StructuredBusinessStrip data={data} />

        <div className="mascot-rich-content space-y-1">
          {renderBlocks(blocks, "msg")}
          {isStreaming && (
            <span className="inline-block w-1.5 h-3.5 ml-0.5 align-middle bg-indigo-500 animate-pulse rounded-xs" />
          )}
        </div>

        {/* Clean, unobtrusive message controls */}
        {!isStreaming && text.trim().length > 0 && (
          <div className="mt-2 pt-1.5 border-t border-slate-200/50 dark:border-slate-700/50 flex items-center gap-1 text-slate-400">
            <button
              type="button"
              onClick={handleCopy}
              title="Copy response"
              className="p-1 rounded-md hover:bg-slate-200/70 dark:hover:bg-slate-700/70 hover:text-slate-700 dark:hover:text-slate-200 transition-colors"
            >
              {copied ? (
                <CheckIcon className="w-3.5 h-3.5 text-emerald-500" />
              ) : (
                <ClipboardDocumentIcon className="w-3.5 h-3.5" />
              )}
            </button>

            {onSpeak && (
              <button
                type="button"
                onClick={() => onSpeak(text)}
                disabled={isMuted}
                title={isMuted ? "Unmute voice to listen" : "Read response aloud"}
                className="p-1 rounded-md hover:bg-slate-200/70 dark:hover:bg-slate-700/70 hover:text-slate-700 dark:hover:text-slate-200 transition-colors disabled:opacity-35 disabled:cursor-not-allowed"
              >
                <SpeakerWaveIcon className="w-3.5 h-3.5" />
              </button>
            )}

            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                title="Retry response"
                className="p-1 rounded-md hover:bg-slate-200/70 dark:hover:bg-slate-700/70 hover:text-slate-700 dark:hover:text-slate-200 transition-colors"
              >
                <ArrowPathIcon className="w-3.5 h-3.5" />
              </button>
            )}

            <div className="ml-auto flex items-center gap-0.5">
              <button
                type="button"
                onClick={() => handleFeedback("up")}
                title="Helpful response"
                className={`p-1 rounded-md transition-colors ${
                  feedback === "up"
                    ? "text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50"
                    : "hover:bg-slate-200/70 dark:hover:bg-slate-700/70 hover:text-slate-700 dark:hover:text-slate-200"
                }`}
              >
                <HandThumbUpIcon className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => handleFeedback("down")}
                title="Needs improvement"
                className={`p-1 rounded-md transition-colors ${
                  feedback === "down"
                    ? "text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/50"
                    : "hover:bg-slate-200/70 dark:hover:bg-slate-700/70 hover:text-slate-700 dark:hover:text-slate-200"
                }`}
              >
                <HandThumbDownIcon className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
    );
  },
);

MascotRichMessage.displayName = "MascotRichMessage";

export default MascotRichMessage;
