import React from "react";
import {
  ArrowLeft,
  Brain,
  Code2,
  Cpu,
  Database,
  Globe,
  Layers,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import { ADAPTER_CATALOG, EXTERNAL_PROVIDER_SLOTS, MODULE_METADATA } from "../constants";
import type { ModuleId } from "../types";

interface ModulesAndRouterViewProps {
  onTryPrompt: (prompt: string) => void;
  onBack?: () => void;
}

const MODULES_LIST: ModuleId[] = ["brain", "research", "creator", "validator", "memory"];

function getModuleIcon(id: ModuleId) {
  switch (id) {
    case "brain":
      return <Brain className="w-5 h-5 text-emerald-400" />;
    case "research":
      return <Globe className="w-5 h-5 text-sky-400" />;
    case "creator":
      return <Sparkles className="w-5 h-5 text-emerald-300" />;
    case "validator":
      return <ShieldCheck className="w-5 h-5 text-emerald-400" />;
    case "memory":
      return <Database className="w-5 h-5 text-sky-300" />;
  }
}

export const ModulesAndRouterView: React.FC<ModulesAndRouterViewProps> = ({ onTryPrompt, onBack }) => {
  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-8 sm:space-y-10">
      {onBack && (
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl border border-white/10 bg-[#0B121F] hover:border-white/25 text-xs font-medium text-slate-300 hover:text-white transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Назад в AI Core</span>
        </button>
      )}
      {/* Intro */}
      <section className="max-w-3xl space-y-3">
        <div className="text-xs text-emerald-400 font-medium">
          Field Organic AI · Архитектура из пяти модулей
        </div>
        <h2 className="text-2xl sm:text-3xl font-semibold text-white tracking-tight text-balance">
          Единое AI-ядро вместо десятков разрозненных окон
        </h2>
        <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
          Для простых вопросов iField ONE запускает одну быструю и дешёвую модель. Для создания
          приложения, игры или исследования система автоматически собирает команду агентов,
          проверяет источники и контролирует итоговое качество.
        </p>
      </section>

      {/* 5 Modules Grid */}
      <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {MODULES_LIST.map((modId, index) => {
          const meta = MODULE_METADATA[modId];
          return (
            <div
              key={modId}
              className="rounded-2xl border border-white/10 bg-[#0B121F] p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="w-10 h-10 rounded-xl bg-[#070B12] border border-white/10 flex items-center justify-center">
                    {getModuleIcon(modId)}
                  </div>
                  <span className="text-xs font-mono text-slate-500 tabular-nums">
                    0{index + 1}
                  </span>
                </div>
                <div>
                  <h3 className="text-base font-semibold text-white">{meta.title}</h3>
                  <div className="text-xs text-emerald-300/90 mt-0.5">{meta.subtitle}</div>
                </div>
                <p className="text-sm text-slate-300 leading-relaxed">{meta.description}</p>
              </div>
            </div>
          );
        })}

        {/* Multi-Agent Game Scenario Card */}
        <div className="rounded-2xl border border-emerald-500/25 bg-[#0C1722] p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-400/30 flex items-center justify-center">
                <Users className="w-5 h-5 text-emerald-300" />
              </div>
              <span className="text-xs text-emerald-300 font-medium">Пример команды</span>
            </div>
            <h3 className="text-base font-semibold text-white">Создание игры командой агентов</h3>
            <ol className="space-y-1.5 text-xs text-slate-300 list-decimal pl-4">
              <li>Brain проектирует механику и правила</li>
              <li>Creator пишет интерактивный код игры</li>
              <li>Validator проверяет ошибки и логику</li>
              <li>Мобильный тест адаптирует игру под iPhone</li>
            </ol>
          </div>
          <button
            type="button"
            onClick={() =>
              onTryPrompt(
                "Создай аркадную мини-игру для iPhone, где космический дрон уворачивается от астероидов и собирает кристаллы энергии"
              )
            }
            className="w-full py-2.5 px-4 min-h-[44px] rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs transition-colors"
          >
            Запустить команду агентов на примере
          </button>
        </div>
      </section>

      {/* Active Adapters & Extensible Slots */}
      <section className="rounded-2xl border border-white/10 bg-[#0B121F] overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <Layers className="w-4 h-4 text-emerald-400" />
              <span>Умный маршрутизатор iField</span>
              <span aria-hidden="true">·</span>
              <span>Независимость от одного провайдера</span>
            </div>
            <h3 className="text-lg font-semibold text-white mt-1">
              Адаптеры моделей: задача · качество · цена · скорость
            </h3>
          </div>
        </div>

        <div className="divide-y divide-white/10">
          {Object.values(ADAPTER_CATALOG).map((adapter) => (
            <div
              key={adapter.id}
              className="p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2 text-xs text-slate-400">
                  <Cpu className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span>{adapter.providerLabel}</span>
                  <span aria-hidden="true">·</span>
                  <span>{adapter.speedTier}</span>
                </div>
                <div className="text-sm font-semibold text-white">{adapter.displayName}</div>
                <div className="text-xs text-slate-400">{adapter.role}</div>
              </div>

              <div className="flex items-center gap-6 shrink-0 text-xs font-mono tabular-nums">
                <div>
                  <div className="text-slate-500">Вход / 1M</div>
                  <div className="text-slate-200">${adapter.costPer1MTokensIn.toFixed(3)}</div>
                </div>
                <div>
                  <div className="text-slate-500">Выход / 1M</div>
                  <div className="text-slate-200">${adapter.costPer1MTokensOut.toFixed(3)}</div>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Multi-provider Adapter Map */}
        <div className="p-5 sm:p-6 bg-[#080E18] border-t border-white/10">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-300 mb-4">
            <Code2 className="w-4 h-4 text-sky-400" />
            <span>Подключаемые внешние провайдеры через отдельные адаптеры</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {EXTERNAL_PROVIDER_SLOTS.map((slot) => (
              <div
                key={slot.name}
                className="p-3.5 rounded-xl border border-white/10 bg-[#0B121F] flex flex-col justify-between gap-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-white">{slot.name}</span>
                  <span
                    className={`text-[11px] font-medium ${
                      slot.status === "Активный адаптер" ? "text-emerald-400" : "text-slate-400"
                    }`}
                  >
                    {slot.status}
                  </span>
                </div>
                <p className="text-xs text-slate-400">{slot.focus}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
};
