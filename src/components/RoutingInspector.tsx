import React from "react";
import {
  Brain,
  CheckCircle2,
  Cpu,
  Database,
  Globe,
  Loader2,
  ShieldCheck,
  Sparkles,
  AlertTriangle,
} from "lucide-react";
import { MODULE_METADATA } from "../constants";
import type { ModuleId, TaskRunRecord } from "../types";

interface RoutingInspectorProps {
  task: TaskRunRecord;
}

const MODULE_ORDER: ModuleId[] = ["brain", "research", "creator", "validator", "memory"];

function ModuleIcon({ id, className }: { id: ModuleId; className?: string }) {
  switch (id) {
    case "brain":
      return <Brain className={className} />;
    case "research":
      return <Globe className={className} />;
    case "creator":
      return <Sparkles className={className} />;
    case "validator":
      return <ShieldCheck className={className} />;
    case "memory":
      return <Database className={className} />;
  }
}

export const RoutingInspector: React.FC<RoutingInspectorProps> = ({ task }) => {
  const { plan, modules, validatorReport } = task;

  return (
    <aside className="rounded-2xl border border-white/10 bg-[#0B121F] divide-y divide-white/10">
      {/* Header: Model & Reasoning */}
      <div className="p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
          <span className="inline-flex items-center gap-1.5 font-medium text-emerald-300">
            <Cpu className="w-3.5 h-3.5" />
            <span>Выбор модели</span>
          </span>
          <span className="tabular-nums font-mono">
            {plan.useMultiAgent ? "Команда агентов" : "Одиночный адаптер"}
          </span>
        </div>

        <div>
          <h3 className="text-base font-semibold text-white">{plan.modelDisplayName}</h3>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-300">{plan.reasoning}</p>
        </div>

        {/* Cost & Token Telemetry (Real data from Brain estimate & execution) */}
        <div className="pt-2 grid grid-cols-3 gap-3 border-t border-white/10 text-xs">
          <div>
            <div className="text-slate-400">Стоимость</div>
            <div className="mt-0.5 font-mono font-semibold text-white tabular-nums">
              ${(task.isComplete ? task.totalCostUsd : plan.estimatedCostUsd).toFixed(5)}
            </div>
            <div className="text-[11px] text-slate-500">
              {task.isComplete ? "факт" : "оценка"}
            </div>
          </div>
          <div>
            <div className="text-slate-400">Токены</div>
            <div className="mt-0.5 font-mono font-semibold text-white tabular-nums">
              {task.isComplete
                ? (task.totalInputTokens + task.totalOutputTokens).toLocaleString("ru-RU")
                : (plan.estimatedInputTokens + plan.estimatedOutputTokens).toLocaleString("ru-RU")}
            </div>
            <div className="text-[11px] text-slate-500">вход + выход</div>
          </div>
          <div>
            <div className="text-slate-400">Время</div>
            <div className="mt-0.5 font-mono font-semibold text-white tabular-nums">
              {task.isComplete
                ? `${(task.totalDurationMs / 1000).toFixed(1)} c`
                : `~${plan.estimatedSeconds} c`}
            </div>
            <div className="text-[11px] text-slate-500">
              {task.isComplete ? "выполнено" : "прогноз"}
            </div>
          </div>
        </div>
      </div>

      {/* 5-Module Execution Trace */}
      <div className="p-4 sm:p-5 space-y-3">
        <div className="text-xs font-medium text-slate-400">Конвейер модулей Field Organic AI</div>
        <div className="space-y-3">
          {MODULE_ORDER.map((modId) => {
            const state = modules[modId];
            const meta = MODULE_METADATA[modId];
            const isRunning = state?.status === "running";
            const isDone = state?.status === "done";
            const isSkipped = state?.status === "skipped";

            return (
              <div
                key={modId}
                className={`flex items-start gap-3 ${isSkipped ? "opacity-45" : "opacity-100"}`}
              >
                <div
                  className={`mt-0.5 w-7 h-7 rounded-lg flex items-center justify-center shrink-0 border ${
                    isRunning
                      ? "bg-sky-500/15 border-sky-400/50 text-sky-300"
                      : isDone
                        ? "bg-emerald-500/15 border-emerald-400/40 text-emerald-300"
                        : "bg-slate-900 border-white/10 text-slate-400"
                  }`}
                >
                  {isRunning ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <ModuleIcon id={modId} className="w-3.5 h-3.5" />
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-100">{meta.title}</span>
                    {state?.costUsd !== undefined && state.costUsd > 0 && (
                      <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                        ${state.costUsd.toFixed(5)}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-400 leading-snug mt-0.5">
                    {state?.summary || meta.subtitle}
                  </p>
                  {state?.modelUsed && !isSkipped && (
                    <div className="text-[11px] text-slate-500 mt-0.5 font-mono truncate">
                      {state.modelUsed}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Validator Report */}
      {validatorReport && (
        <div className="p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-300 inline-flex items-center gap-1.5">
              {validatorReport.passed ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-amber-400" />
              )}
              <span>Отчёт AI Validator</span>
            </span>
            <span className="text-xs font-mono text-slate-400">{validatorReport.scoreLabel}</span>
          </div>

          <div className="space-y-2">
            {validatorReport.checks.map((chk, idx) => (
              <div key={idx} className="text-xs">
                <div className="flex items-center gap-1.5 font-medium text-slate-200">
                  <span className={chk.ok ? "text-emerald-400" : "text-amber-400"}>
                    {chk.ok ? "✓" : "!"}
                  </span>
                  <span>{chk.label}</span>
                </div>
                <p className="text-slate-400 pl-4 mt-0.5 leading-snug">{chk.note}</p>
              </div>
            ))}
          </div>

          {validatorReport.refinedNote && (
            <p className="text-xs text-slate-300 pt-2 border-t border-white/5 leading-relaxed">
              {validatorReport.refinedNote}
            </p>
          )}
        </div>
      )}
    </aside>
  );
};
