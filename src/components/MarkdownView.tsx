import React, { useState } from "react";
import { Check, Copy } from "lucide-react";

interface MarkdownViewProps {
  content: string;
}

function renderInlineFormatting(text: string): React.ReactNode[] {
  const tokens = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return tokens.map((token, idx) => {
    if (token.startsWith("**") && token.endsWith("**") && token.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-slate-50">
          {token.slice(2, -2)}
        </strong>
      );
    }
    if (token.startsWith("`") && token.endsWith("`") && token.length > 2) {
      return (
        <code
          key={idx}
          className="px-1.5 py-0.5 rounded bg-slate-800/90 text-emerald-300 font-mono text-[0.86em]"
        >
          {token.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={idx}>{token}</React.Fragment>;
  });
}

function CodeBlock({ lang, code }: { lang: string; code: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard fallback ignored
    }
  };

  return (
    <div className="my-4 rounded-xl border border-white/10 bg-[#0A101B] overflow-hidden">
      <div className="flex items-center justify-between px-4 py-2 border-b border-white/10 text-xs text-slate-400">
        <span className="font-mono">{lang || "code"}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 text-slate-300 hover:text-white transition-colors min-h-[28px]"
        >
          {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
          <span>{copied ? "Скопировано" : "Копировать"}</span>
        </button>
      </div>
      <pre className="p-4 overflow-x-auto text-xs leading-relaxed font-mono text-slate-200">
        <code>{code}</code>
      </pre>
    </div>
  );
}

export const MarkdownView: React.FC<MarkdownViewProps> = ({ content }) => {
  if (!content) return null;

  // Split out fenced code blocks first
  const segments = content.split(/(```[\s\S]*?```)/g);

  return (
    <div className="space-y-3 text-[15px] leading-relaxed text-slate-200">
      {segments.map((segment, segIdx) => {
        if (segment.startsWith("```") && segment.endsWith("```")) {
          const lines = segment.slice(3, -3).split("\n");
          const lang = (lines[0] || "").trim();
          const code = lines.slice(1).join("\n");
          return <CodeBlock key={segIdx} lang={lang} code={code} />;
        }

        const blocks = segment.split(/\n{2,}/).filter((b) => b.trim().length > 0);
        return (
          <React.Fragment key={segIdx}>
            {blocks.map((block, bIdx) => {
              const trimmed = block.trim();
              if (trimmed.startsWith("### ")) {
                return (
                  <h4 key={bIdx} className="text-base font-semibold text-white pt-2">
                    {renderInlineFormatting(trimmed.slice(4))}
                  </h4>
                );
              }
              if (trimmed.startsWith("## ")) {
                return (
                  <h3 key={bIdx} className="text-lg font-semibold text-white pt-3">
                    {renderInlineFormatting(trimmed.slice(3))}
                  </h3>
                );
              }
              if (trimmed.startsWith("# ")) {
                return (
                  <h2 key={bIdx} className="text-xl font-semibold text-white pt-3">
                    {renderInlineFormatting(trimmed.slice(2))}
                  </h2>
                );
              }

              const lines = trimmed.split("\n");
              const isBulletList = lines.every((l) => /^\s*[-*•]\s+/.test(l));
              if (isBulletList) {
                return (
                  <ul key={bIdx} className="space-y-1.5 pl-4 list-disc marker:text-emerald-400/80">
                    {lines.map((l, li) => (
                      <li key={li}>{renderInlineFormatting(l.replace(/^\s*[-*•]\s+/, ""))}</li>
                    ))}
                  </ul>
                );
              }

              const isOrderedList = lines.every((l) => /^\s*\d+\.\s+/.test(l));
              if (isOrderedList) {
                return (
                  <ol key={bIdx} className="space-y-1.5 pl-5 list-decimal marker:text-emerald-400/80">
                    {lines.map((l, li) => (
                      <li key={li}>{renderInlineFormatting(l.replace(/^\s*\d+\.\s+/, ""))}</li>
                    ))}
                  </ol>
                );
              }

              return (
                <p key={bIdx} className="whitespace-pre-line">
                  {renderInlineFormatting(trimmed)}
                </p>
              );
            })}
          </React.Fragment>
        );
      })}
    </div>
  );
};
