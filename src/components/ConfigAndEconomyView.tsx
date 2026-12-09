import React, { useState } from "react";
import { ArrowLeft, Check, ExternalLink, Layers, Loader2, Server, Sliders, Sprout, Star, UserCheck } from "lucide-react";
import {
  ADAPTER_CATALOG,
  ARCHITECTURE_STACK,
  PRICING_MATRIX,
  ROADMAP_STAGES,
  STARS_PACKAGES,
} from "../constants";
import type {
  AccessModel,
  AdapterId,
  BrandAlias,
  RoutingPriority,
  SelectionPolicy,
  ServiceConfiguration,
  StarsPackage,
  TelegramUserProfile,
  UserWallet,
} from "../types";

interface TelegramWebAppApi {
  initData?: string;
  openInvoice?: (url: string, callback?: (status: string) => void) => void;
}

interface ConfigAndEconomyViewProps {
  config: ServiceConfiguration;
  onUpdateConfig: (patch: Partial<ServiceConfiguration>) => void;
  totalSpentSessionUsd: number;
  tasksCompletedCount: number;
  telegramUser: TelegramUserProfile | null;
  wallet: UserWallet | null;
  storageBackend: "d1" | "local";
  onPaymentSuccess?: () => void;
  onBack?: () => void;
}

export const ConfigAndEconomyView: React.FC<ConfigAndEconomyViewProps> = ({
  config,
  onUpdateConfig,
  totalSpentSessionUsd,
  tasksCompletedCount,
  telegramUser,
  wallet,
  storageBackend,
  onPaymentSuccess,
  onBack,
}) => {
  const [buyingPkgId, setBuyingPkgId] = useState<StarsPackage["id"] | null>(null);
  const [artworkError, setArtworkError] = useState(false);
  const [starsFeedback, setStarsFeedback] = useState<{
    type: "ok" | "error" | "link";
    text: string;
    url?: string;
  } | null>(null);

  const handleBuyWithStars = async (pkg: StarsPackage) => {
    setBuyingPkgId(pkg.id);
    setStarsFeedback(null);
    try {
      const tgWebApp = (window as unknown as { Telegram?: { WebApp?: TelegramWebAppApi } }).Telegram?.WebApp;
      const resp = await fetch("/api/billing/create-stars-invoice", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(tgWebApp?.initData ? { "X-Telegram-Init-Data": tgWebApp.initData } : {}),
        },
        body: JSON.stringify({
          packageId: pkg.id,
          userId: telegramUser?.id ?? "guest",
        }),
      });
      const data = await resp.json();
      if (!resp.ok || !data.invoiceUrl) {
        throw new Error(data.error || "Не удалось создать счёт Telegram Stars.");
      }

      const isInsideTelegramMiniApp = Boolean(tgWebApp?.initData && tgWebApp?.openInvoice);

      if (isInsideTelegramMiniApp && tgWebApp?.openInvoice) {
        tgWebApp.openInvoice(data.invoiceUrl, (status) => {
          if (status === "paid") {
            if (pkg.grantsPro) {
              onUpdateConfig({ userPlanTier: "pro" });
            }
            onPaymentSuccess?.();
            setStarsFeedback({
              type: "ok",
              text: `Оплата принята: ${pkg.title} (${pkg.starsAmount} ⭐). Доступ обновлён.`,
            });
          } else if (status === "cancelled") {
            setStarsFeedback({
              type: "link",
              text: "Оплата отменена. Вы можете вернуться к счёту в любой момент:",
              url: data.invoiceUrl,
            });
          } else {
            setStarsFeedback({
              type: "error",
              text: `Не удалось завершить оплату в окне Mini App (${status}). Откройте счёт напрямую в чате Telegram:`,
              url: data.invoiceUrl,
            });
          }
        });
      } else {
        setStarsFeedback({
          type: "link",
          text: `Счёт на ${pkg.starsAmount} ⭐ готов. Нажмите, чтобы открыть оплату в Telegram:`,
          url: data.invoiceUrl,
        });
      }
    } catch (err) {
      setStarsFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Ошибка при создании счёта.",
      });
    } finally {
      setBuyingPkgId(null);
    }
  };
  const brandOptions: BrandAlias[] = ["iField ONE", "iField AI", "Organic AI"];
  const accessOptions: Array<{ id: AccessModel; label: string }> = [
    { id: "free_start", label: "Полностью бесплатный на старте" },
    { id: "freemium_pro", label: "Бесплатный старт + Pro" },
    { id: "pay_per_use", label: "Оплата только за использование" },
  ];
  const policyOptions: Array<{ id: SelectionPolicy; label: string }> = [
    { id: "auto", label: "Автоматически выбирает ИИ" },
    { id: "manual", label: "Пользователь выбирает сам" },
    { id: "hybrid", label: "Оба режима" },
  ];
  const priorityOptions: Array<{ id: RoutingPriority; label: string }> = [
    { id: "balanced", label: "Всё в одном сервисе" },
    { id: "quality", label: "Максимальное качество" },
    { id: "economy", label: "Минимальная стоимость" },
    { id: "privacy", label: "Приватность и независимость" },
  ];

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
      {/* Live Service Configurator + Vision Artwork */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 rounded-2xl border border-white/10 bg-[#0B121F] p-5 sm:p-6 space-y-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-xs text-emerald-400 font-medium">
                <Sliders className="w-3.5 h-3.5" />
                <span>Конфигурация первой версии</span>
              </div>
              <h2 className="text-xl sm:text-2xl font-semibold text-white mt-1">
                Управление поведением ядра
              </h2>
              <p className="text-xs sm:text-sm text-slate-400 mt-1">
                Эти настройки напрямую управляют маршрутизацией и приоритетами в AI Core.
              </p>
            </div>
            <div className="text-right shrink-0">
              <div className="text-xs text-slate-400">Расход за сессию</div>
              <div className="text-base font-mono font-semibold text-emerald-300 tabular-nums">
                ${totalSpentSessionUsd.toFixed(5)}
              </div>
              <div className="text-[11px] text-slate-500 tabular-nums">
                Задач: {tasksCompletedCount}
              </div>
            </div>
          </div>

          <div className="space-y-5">
            {/* Brand Alias */}
            <div className="space-y-2">
              <label className="text-xs font-medium text-slate-300">Название сервиса</label>
              <div className="grid grid-cols-3 gap-2">
                {brandOptions.map((name) => (
                  <button
                    key={name}
                    type="button"
                    onClick={() => onUpdateConfig({ brandName: name })}
                    className={`min-h-[42px] px-3 py-2 rounded-xl border text-xs font-medium transition-colors ${
                      config.brandName === name
                        ? "bg-emerald-500 text-slate-950 border-emerald-400 font-semibold"
                        : "bg-[#070B12] border-white/10 text-slate-300 hover:border-white/25"
                    }`}
                  >
                    {name}
                  </button>
                ))}
              </div>
            </div>

            {/* Access Model */}
            <div className="space-y-2">
              <label className="text-xs font-medium text-slate-300">Модель доступа</label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {accessOptions.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onUpdateConfig({ accessModel: opt.id })}
                    className={`min-h-[42px] px-3 py-2 rounded-xl border text-xs font-medium text-left transition-colors ${
                      config.accessModel === opt.id
                        ? "bg-emerald-500/15 border-emerald-400/60 text-emerald-200"
                        : "bg-[#070B12] border-white/10 text-slate-300 hover:border-white/25"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Selection Policy */}
            <div className="space-y-2">
              <label className="text-xs font-medium text-slate-300">Выбор нейросети</label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {policyOptions.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onUpdateConfig({ selectionPolicy: opt.id })}
                    className={`min-h-[42px] px-3 py-2 rounded-xl border text-xs font-medium text-left transition-colors ${
                      config.selectionPolicy === opt.id
                        ? "bg-emerald-500/15 border-emerald-400/60 text-emerald-200"
                        : "bg-[#070B12] border-white/10 text-slate-300 hover:border-white/25"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Manual Adapter Selector when manual or hybrid */}
            {config.selectionPolicy !== "auto" && (
              <div className="space-y-2">
                <label className="text-xs font-medium text-slate-300">
                  Предпочитаемый адаптер при ручном выборе
                </label>
                <select
                  value={config.manualAdapterId}
                  onChange={(e) => onUpdateConfig({ manualAdapterId: e.target.value as AdapterId })}
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#070B12] border border-white/10 text-sm text-white focus:outline-none focus:border-emerald-400/60"
                >
                  {Object.values(ADAPTER_CATALOG).map((ad) => (
                    <option key={ad.id} value={ad.id}>
                      {ad.displayName} — {ad.role}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Main Priority */}
            <div className="space-y-2">
              <label className="text-xs font-medium text-slate-300">Главный приоритет маршрутизации</label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {priorityOptions.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onUpdateConfig({ priority: opt.id })}
                    className={`min-h-[42px] px-3 py-2 rounded-xl border text-xs font-medium text-left flex items-center justify-between transition-colors ${
                      config.priority === opt.id
                        ? "bg-emerald-500/15 border-emerald-400/60 text-emerald-200"
                        : "bg-[#070B12] border-white/10 text-slate-300 hover:border-white/25"
                    }`}
                  >
                    <span>{opt.label}</span>
                    {config.priority === opt.id && <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
                  </button>
                ))}
              </div>
            </div>

            {/* Validator toggle */}
            <div className="pt-2 border-t border-white/10 flex items-center justify-between gap-4">
              <div>
                <div className="text-sm font-medium text-white">Независимый AI Validator</div>
                <div className="text-xs text-slate-400">
                  Дополнительная проверка качества для кода и сложных ответов
                </div>
              </div>
              <button
                type="button"
                onClick={() => onUpdateConfig({ enableValidator: !config.enableValidator })}
                className={`px-3.5 py-2 min-h-[40px] rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 ${
                  config.enableValidator
                    ? "bg-emerald-500/15 border-emerald-400/50 text-emerald-300"
                    : "bg-[#070B12] border-white/10 text-slate-400"
                }`}
              >
                {config.enableValidator ? "Включён" : "Выключен"}
              </button>
            </div>
          </div>
        </div>

        {/* Vision Artwork Card */}
        <div className="lg:col-span-5 rounded-2xl border border-white/10 bg-[#0B121F] overflow-hidden flex flex-col">
          <div className="relative flex-1 min-h-[260px] bg-[radial-gradient(circle_at_center,rgba(16,185,129,0.2),#070B12_72%)] flex items-center justify-center">
            {!artworkError ? (
              <img
                src="/assets/aistudio/527BD362-1991-4C04-A46C-6AE8CEC9738A_514a8ada.png"
                alt="Концепция экосистемы iField — AI Brain, Studio, Code, Game Lab, Music Lab и Private AI"
                referrerPolicy="no-referrer"
                onError={() => setArtworkError(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="p-8 text-center space-y-2">
                <Sprout className="w-10 h-10 text-emerald-400 mx-auto" />
                <div className="text-sm font-semibold text-white">iField ONE · AI Core</div>
              </div>
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-[#0B121F] via-transparent to-transparent pointer-events-none" />
          </div>
          <div className="p-5 space-y-2">
            <div className="flex items-center gap-2 text-xs text-emerald-400 font-medium">
              <Sprout className="w-4 h-4" />
              <span>Energy Through Attention</span>
            </div>
            <h3 className="text-base font-semibold text-white">
              Один вход — множество интеллектов
            </h3>
            <p className="text-xs text-slate-300 leading-relaxed">
              Пользователь формулирует задачу обычными словами и получает проверенный результат —
              от песни и мобильной игры до исследования и анализа данных.
            </p>
          </div>
        </div>
      </section>

      {/* Telegram Mini App & Telegram Stars (XTR) */}
      <section className="rounded-2xl border border-white/10 bg-[#0B121F] overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-xs text-amber-300 font-medium">
              <Star className="w-3.5 h-3.5" />
              <span>Telegram Mini App · Оплата звёздами (XTR)</span>
            </div>
            <h3 className="text-lg font-semibold text-white mt-1">
              Пакеты токенов и Pro за Telegram Stars
            </h3>
            <p className="text-xs sm:text-sm text-slate-400 mt-1">
              Оплата проходит через встроенный механизм Telegram Stars (XTR) в боте или Mini App.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0 self-start sm:self-auto">
            {wallet?.isPro ? (
              <div className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-500/15 border border-emerald-400/40 text-xs font-medium text-emerald-300">
                <span>Pro активен</span>
                {wallet.proExpiresAt && (
                  <span className="text-emerald-200/80 font-mono tabular-nums">
                    до {new Date(wallet.proExpiresAt).toLocaleDateString("ru-RU")}
                  </span>
                )}
              </div>
            ) : wallet && wallet.tokenCredits > 0 ? (
              <div className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-500/10 border border-emerald-400/30 text-xs font-mono text-emerald-300 tabular-nums">
                <span>+{wallet.tokenCredits.toLocaleString("ru-RU")} ток.</span>
              </div>
            ) : wallet && typeof wallet.dailyLimit === "number" ? (
              <div className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#070B12] border border-white/10 text-xs font-mono text-slate-300 tabular-nums">
                <span>
                  Лимит: {Math.max(0, wallet.dailyLimit - (wallet.dailyUsed ?? 0))}/{wallet.dailyLimit} сегодня
                </span>
              </div>
            ) : null}
            <div className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-[#070B12] border border-white/10 text-xs text-slate-300">
              <UserCheck className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>
                {telegramUser
                  ? `Telegram: ${telegramUser.firstName}${telegramUser.username ? ` (@${telegramUser.username})` : ""}`
                  : "Гостевой режим"}
              </span>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span className="text-slate-400">
                {storageBackend === "d1" ? "Cloudflare D1" : "Локально"}
              </span>
            </div>
          </div>
        </div>

        <div className="p-5 sm:p-6 grid grid-cols-1 md:grid-cols-3 gap-4">
          {STARS_PACKAGES.map((pkg) => (
            <div
              key={pkg.id}
              className="rounded-xl border border-white/10 bg-[#070B12] p-4 flex flex-col justify-between gap-4"
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-white">{pkg.title}</span>
                  <span className="text-xs font-mono text-amber-300 tabular-nums">
                    {pkg.starsAmount} ⭐
                  </span>
                </div>
                <div className="text-xs font-medium text-emerald-400">{pkg.creditsLabel}</div>
                <p className="text-xs text-slate-400 leading-relaxed">{pkg.description}</p>
              </div>

              <button
                type="button"
                onClick={() => handleBuyWithStars(pkg)}
                disabled={buyingPkgId !== null}
                className="w-full min-h-[42px] px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-slate-950 font-semibold text-xs inline-flex items-center justify-center gap-1.5 transition-colors"
              >
                {buyingPkgId === pkg.id ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Star className="w-3.5 h-3.5" />
                )}
                <span>Оплатить {pkg.starsAmount} ⭐</span>
              </button>
            </div>
          ))}
        </div>

        {starsFeedback && (
          <div
            className={`mx-5 mb-5 p-3.5 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-3 ${
              starsFeedback.type === "ok"
                ? "bg-emerald-950/30 border-emerald-500/40 text-emerald-200"
                : starsFeedback.type === "link"
                  ? "bg-sky-950/30 border-sky-500/40 text-sky-200"
                  : "bg-rose-950/30 border-rose-500/40 text-rose-200"
            }`}
          >
            <span>{starsFeedback.text}</span>
            {starsFeedback.url && (
              <a
                href={starsFeedback.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-500 text-slate-950 font-semibold hover:bg-sky-400 transition-colors"
              >
                <span>Открыть счёт в Telegram</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
          </div>
        )}

        <div className="px-5 sm:px-6 py-3.5 border-t border-white/10 bg-[#080E18] text-xs text-slate-400 flex flex-wrap items-center justify-between gap-2">
          <span>
            Webhook для бота: <code className="font-mono text-slate-200">/api/telegram/webhook</code>
          </span>
          <span>
            Команды бота: <code className="font-mono text-slate-200">/start</code> · <code className="font-mono text-slate-200">/stars</code>
          </span>
        </div>
      </section>

      {/* Free vs Pro Business Model */}
      <section className="rounded-2xl border border-white/10 bg-[#0B121F] overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-lg font-semibold text-white">Честная экономика без подписочной ловушки</h3>
            <p className="text-xs sm:text-sm text-slate-400 mt-1">
              Стоимость тяжелых и многоагентных задач рассчитывается и показывается до выполнения.
            </p>
          </div>
          <div className="flex items-center p-1 rounded-xl bg-[#070B12] border border-white/10 self-start sm:self-auto">
            <button
              type="button"
              onClick={() => onUpdateConfig({ userPlanTier: "free" })}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                config.userPlanTier === "free" ? "bg-emerald-500 text-slate-950 font-semibold" : "text-slate-300"
              }`}
            >
              Режим Бесплатно
            </button>
            <button
              type="button"
              onClick={() => onUpdateConfig({ userPlanTier: "pro" })}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                config.userPlanTier === "pro" ? "bg-emerald-500 text-slate-950 font-semibold" : "text-slate-300"
              }`}
            >
              Режим Pro
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-white/10 text-xs text-slate-400 bg-[#080E18]">
                <th className="py-3 px-5 font-medium">Возможности</th>
                <th className="py-3 px-5 font-medium">Бесплатно</th>
                <th className="py-3 px-5 font-medium text-emerald-300">Pro / Пакеты использования</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10 text-sm">
              {PRICING_MATRIX.map((row) => (
                <tr key={row.feature} className="hover:bg-white/[0.02]">
                  <td className="py-3.5 px-5 font-medium text-slate-100">{row.feature}</td>
                  <td className="py-3.5 px-5 text-slate-300 text-xs sm:text-sm">{row.free}</td>
                  <td className="py-3.5 px-5 text-emerald-200 text-xs sm:text-sm">{row.pro}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Cloudflare Architecture & Roadmap */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-2xl border border-white/10 bg-[#0B121F] overflow-hidden">
          <div className="p-5 border-b border-white/10 flex items-center gap-2">
            <Server className="w-4 h-4 text-sky-400" />
            <h3 className="text-base font-semibold text-white">Целевой стек инфраструктуры</h3>
          </div>
          <div className="divide-y divide-white/10">
            {ARCHITECTURE_STACK.map((item) => (
              <div key={item.component} className="p-4 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium text-white">{item.component}</span>
                  <span className="text-xs font-mono text-emerald-300">{item.tech}</span>
                </div>
                <p className="text-xs text-slate-400">{item.note}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-white/10 bg-[#0B121F] overflow-hidden">
          <div className="p-5 border-b border-white/10 flex items-center gap-2">
            <Layers className="w-4 h-4 text-emerald-400" />
            <h3 className="text-base font-semibold text-white">План развития iField ONE</h3>
          </div>
          <div className="divide-y divide-white/10">
            {ROADMAP_STAGES.map((item) => (
              <div key={item.stage} className="p-4 space-y-1">
                <div className="flex items-center gap-2 text-xs">
                  <span className="font-mono text-emerald-400 font-semibold">{item.stage}</span>
                  <span aria-hidden="true" className="text-slate-600">·</span>
                  <span className="text-sm font-medium text-white">{item.title}</span>
                </div>
                <p className="text-xs text-slate-400 leading-relaxed">{item.detail}</p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
