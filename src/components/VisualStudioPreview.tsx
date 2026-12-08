import React, { useMemo, useState } from "react";
import { Check, Copy, Download, Palette } from "lucide-react";
import type { VisualSvgArtifact } from "../types";

interface VisualStudioPreviewProps {
  artifact: VisualSvgArtifact;
}

export const VisualStudioPreview: React.FC<VisualStudioPreviewProps> = ({ artifact }) => {
  const [copiedColor, setCopiedColor] = useState<string | null>(null);
  const [copiedPrompt, setCopiedPrompt] = useState(false);

  const svgDataUri = useMemo(() => {
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(artifact.svgMarkup)}`;
  }, [artifact.svgMarkup]);

  const handleDownloadSvg = () => {
    const blob = new Blob([artifact.svgMarkup], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "ifield-studio-art.svg";
    a.click();
    URL.revokeObjectURL(url);
  };

  const copyText = async (val: string, type: "color" | "prompt") => {
    try {
      await navigator.clipboard.writeText(val);
      if (type === "color") {
        setCopiedColor(val);
        setTimeout(() => setCopiedColor(null), 1400);
      } else {
        setCopiedPrompt(true);
        setTimeout(() => setCopiedPrompt(false), 1600);
      }
    } catch {
      // ignore
    }
  };

  return (
    <div className="mt-5 rounded-2xl border border-white/10 bg-[#0B121F] overflow-hidden">
      <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="text-xs text-slate-400">
            <span>AI Studio</span>
            <span className="mx-1.5" aria-hidden="true">·</span>
            <span>Векторная композиция SVG</span>
          </div>
          <h4 className="text-sm font-semibold text-white truncate">{artifact.title}</h4>
        </div>
        <button
          type="button"
          onClick={handleDownloadSvg}
          className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[36px] rounded-lg border border-white/10 text-xs font-medium text-slate-200 hover:bg-white/5 transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Скачать SVG</span>
        </button>
      </div>

      <div className="bg-[#070B12] p-3 sm:p-4">
        <div className="rounded-xl overflow-hidden border border-white/10 bg-slate-950 aspect-[16/10] flex items-center justify-center">
          <img
            src={svgDataUri}
            alt={artifact.title}
            referrerPolicy="no-referrer"
            className="w-full h-full object-contain"
          />
        </div>
      </div>

      <div className="p-4 space-y-4 border-t border-white/10">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs text-slate-400 mr-1">
            <Palette className="w-3.5 h-3.5 text-emerald-400" />
            Палитра:
          </span>
          {artifact.palette.map((hex) => (
            <button
              key={hex}
              type="button"
              onClick={() => copyText(hex, "color")}
              className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-[#070B12] border border-white/10 text-xs font-mono text-slate-200 hover:border-white/25 transition-colors"
            >
              <span className="w-3 h-3 rounded-sm border border-white/20" style={{ backgroundColor: hex }} />
              <span>{copiedColor === hex ? "Скопировано" : hex}</span>
            </button>
          ))}
        </div>

        <div className="rounded-xl bg-[#070B12] border border-white/10 p-3 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs text-slate-400 mb-1">Промпт для студийного рендера</div>
            <p className="text-xs font-mono text-slate-300 leading-relaxed">{artifact.studioPrompt}</p>
          </div>
          <button
            type="button"
            onClick={() => copyText(artifact.studioPrompt, "prompt")}
            className="p-2 rounded-lg border border-white/10 text-slate-300 hover:text-white shrink-0"
            aria-label="Копировать промпт"
          >
            {copiedPrompt ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
          </button>
        </div>
      </div>
    </div>
  );
};
