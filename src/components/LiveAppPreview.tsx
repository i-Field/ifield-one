import React, { useState } from "react";
import { Code2, Download, Monitor, Smartphone, Copy, Check } from "lucide-react";
import type { CodeAppArtifact } from "../types";

interface LiveAppPreviewProps {
  artifact: CodeAppArtifact;
}

export const LiveAppPreview: React.FC<LiveAppPreviewProps> = ({ artifact }) => {
  const [viewMode, setViewMode] = useState<"mobile" | "desktop" | "code">("mobile");
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(artifact.html);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleDownload = () => {
    const blob = new Blob([artifact.html], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "ifield-one-app.html";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="mt-5 rounded-2xl border border-white/10 bg-[#0B121F] overflow-hidden">
      <div className="px-4 py-3 border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-xs text-slate-400">
            <span>Code &amp; Game Lab</span>
            <span className="mx-1.5" aria-hidden="true">·</span>
            <span>Интерактивная песочница</span>
          </div>
          <h4 className="text-sm font-semibold text-white">{artifact.title}</h4>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center p-1 rounded-lg bg-[#070B12] border border-white/10">
            <button
              type="button"
              onClick={() => setViewMode("mobile")}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                viewMode === "mobile" ? "bg-emerald-500 text-slate-950" : "text-slate-300 hover:text-white"
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span>iPhone</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode("desktop")}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                viewMode === "desktop" ? "bg-emerald-500 text-slate-950" : "text-slate-300 hover:text-white"
              }`}
            >
              <Monitor className="w-3.5 h-3.5" />
              <span>Десктоп</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode("code")}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                viewMode === "code" ? "bg-emerald-500 text-slate-950" : "text-slate-300 hover:text-white"
              }`}
            >
              <Code2 className="w-3.5 h-3.5" />
              <span>Код</span>
            </button>
          </div>

          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[36px] rounded-lg border border-white/10 text-xs font-medium text-slate-200 hover:bg-white/5 transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>HTML</span>
          </button>
        </div>
      </div>

      {viewMode === "code" ? (
        <div className="relative bg-[#070B12]">
          <div className="flex justify-end px-4 pt-3">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/10 text-xs text-slate-300 hover:text-white"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? "Скопировано" : "Копировать код"}</span>
            </button>
          </div>
          <pre className="p-4 max-h-[520px] overflow-auto text-xs leading-relaxed font-mono text-slate-200">
            <code>{artifact.html}</code>
          </pre>
        </div>
      ) : (
        <div className="p-4 bg-[#070B12] flex justify-center">
          <div
            className={`transition-all rounded-2xl border border-white/15 overflow-hidden bg-black ${
              viewMode === "mobile" ? "w-full max-w-[390px] h-[640px]" : "w-full h-[560px]"
            }`}
          >
            <iframe
              title={artifact.title}
              srcDoc={artifact.html}
              sandbox="allow-scripts"
              className="w-full h-full border-0"
            />
          </div>
        </div>
      )}
    </div>
  );
};
