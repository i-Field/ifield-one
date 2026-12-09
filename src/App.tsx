import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowUp,
  Calculator,
  Check,
  Database,
  ExternalLink,
  Layers,
  Loader2,
  Plus,
  Sliders,
  Sparkles,
  Sprout,
  Square,
  X,
} from "lucide-react";
import {
  ADAPTER_CATALOG,
  DEFAULT_CONFIG,
  SERVICE_MODES,
  STARTER_PROMPTS,
} from "./constants";
import type {
  AdapterId,
  CodeAppArtifact,
  GroundingSource,
  MemoryItem,
  ModuleExecutionState,
  ModuleId,
  MusicTrackArtifact,
  RoutePlan,
  ServiceConfiguration,
  ServiceMode,
  TaskRunRecord,
  TelegramUserProfile,
  UserWallet,
  ValidatorReport,
  VisualSvgArtifact,
} from "./types";
import { MarkdownView } from "./components/MarkdownView";
import { MusicLabPlayer } from "./components/MusicLabPlayer";
import { LiveAppPreview } from "./components/LiveAppPreview";
import { VisualStudioPreview } from "./components/VisualStudioPreview";
import { RoutingInspector } from "./components/RoutingInspector";
import { ModulesAndRouterView } from "./components/ModulesAndRouterView";
import { MemoryVaultView } from "./components/MemoryVaultView";
import { ConfigAndEconomyView } from "./components/ConfigAndEconomyView";
import { RecentHistoryList } from "./components/RecentHistoryList";

type AppTab = "core" | "modules" | "memory" | "system";

const STORAGE_MEMORY_KEY = "ifield_one_memory_v1";
const STORAGE_CONFIG_KEY = "ifield_one_config_v1";
const STORAGE_HISTORY_KEY = "ifield_one_history_v1";

function createInitialModulesState(plan: RoutePlan): Record<ModuleId, ModuleExecutionState> {
  const all: ModuleId[] = ["brain", "research", "creator", "validator", "memory"];
  const record = {} as Record<ModuleId, ModuleExecutionState>;
  for (const m of all) {
    record[m] = {
      module: m,
      status: plan.pipelineSteps.includes(m) ? "pending" : "skipped",
    };
  }
  record.brain = { module: "brain", status: "running", summary: "Анализ задачи…" };
  return record;
}

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>("core");
  const [prompt, setPrompt] = useState("");
  const [mode, setMode] = useState<ServiceMode>("auto");
  const [selectedAdapterOverride, setSelectedAdapterOverride] = useState<AdapterId | "auto">("auto");

  const [config, setConfig] = useState<ServiceConfiguration>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_CONFIG_KEY);
      if (saved) return { ...DEFAULT_CONFIG, ...JSON.parse(saved) };
    } catch {
      // ignore
    }
    return DEFAULT_CONFIG;
  });

  const [memories, setMemories] = useState<MemoryItem[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_MEMORY_KEY);
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore
    }
    return [];
  });

  const [history, setHistory] = useState<TaskRunRecord[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_HISTORY_KEY);
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore
    }
    return [];
  });

  const [activeTaskId, setActiveTaskId] = useState<string | null>(null);
  const [previewPlan, setPreviewPlan] = useState<RoutePlan | null>(null);
  const [isEstimating, setIsEstimating] = useState(false);
  const [isRunning, setIsRunning] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [quotaExceeded, setQuotaExceeded] = useState(false);
  const [telegramUser, setTelegramUser] = useState<TelegramUserProfile | null>(null);
  const [wallet, setWallet] = useState<UserWallet | null>(null);
  const [storageBackend, setStorageBackend] = useState<"d1" | "local">("local");

  const getTelegramInitData = (): string => {
    try {
      return (
        (window as unknown as { Telegram?: { WebApp?: { initData?: string } } }).Telegram?.WebApp?.initData || ""
      );
    } catch {
      return "";
    }
  };

  const getAuthHeaders = (extra: Record<string, string> = {}): Record<string, string> => {
    const initData = getTelegramInitData();
    return initData ? { ...extra, "X-Telegram-Init-Data": initData } : extra;
  };

  const guestId = useMemo(() => {
    try {
      const existing = localStorage.getItem("ifield_one_guest_id");
      if (existing) return existing;
      const generated = `guest_${Math.random().toString(36).slice(2, 10)}`;
      localStorage.setItem("ifield_one_guest_id", generated);
      return generated;
    } catch {
      return "guest";
    }
  }, []);

  const currentUserId = telegramUser?.verified ? `tg_${telegramUser.id}` : guestId;

  useEffect(() => {
    const tg = (
      window as unknown as {
        Telegram?: {
          WebApp?: {
            ready?: () => void;
            expand?: () => void;
            initData?: string;
            initDataUnsafe?: { user?: { id: number; first_name?: string; username?: string } };
          };
        };
      }
    ).Telegram?.WebApp;

    if (!tg) return;
    tg.ready?.();
    tg.expand?.();

    if (tg.initData) {
      fetch("/api/telegram/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ initData: tg.initData }),
      })
        .then((r) => r.json())
        .then((data) => {
          if (data?.verified && data?.user) {
            setTelegramUser(data.user as TelegramUserProfile);
          } else if (tg.initDataUnsafe?.user) {
            setTelegramUser({
              id: tg.initDataUnsafe.user.id,
              firstName: tg.initDataUnsafe.user.first_name || "Telegram User",
              username: tg.initDataUnsafe.user.username,
              verified: false,
            });
          }
        })
        .catch(() => {});
    }
  }, []);

  const refreshUserState = () => {
    fetch(`/api/state?userId=${encodeURIComponent(currentUserId)}`, {
      headers: getAuthHeaders(),
    })
      .then((r) => r.json())
      .then((data) => {
        if (data?.storage === "d1") {
          setStorageBackend("d1");
          if (Array.isArray(data.history)) {
            setHistory(data.history as TaskRunRecord[]);
          }
          if (Array.isArray(data.memories)) {
            setMemories(data.memories as MemoryItem[]);
          }
          if (data.wallet) {
            const w = data.wallet as UserWallet;
            setWallet(w);
            if (w.isPro) {
              setConfig((prev) => ({ ...prev, userPlanTier: "pro" }));
            }
          }
        }
      })
      .catch(() => {});
  };

  useEffect(() => {
    refreshUserState();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUserId]);

  const abortRef = useRef<AbortController | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_CONFIG_KEY, JSON.stringify(config));
    } catch {
      // ignore
    }
  }, [config]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_MEMORY_KEY, JSON.stringify(memories));
    } catch {
      // ignore
    }
  }, [memories]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_HISTORY_KEY, JSON.stringify(history.slice(0, 15)));
    } catch {
      // ignore
    }
  }, [history]);

  const activeTask = useMemo(
    () => history.find((t) => t.id === activeTaskId) ?? null,
    [history, activeTaskId]
  );

  const activeMemoryStrings = useMemo(
    () => (config.enableMemory ? memories.filter((m) => m.enabled).map((m) => m.fact) : []),
    [memories, config.enableMemory]
  );

  const totalSpentSessionUsd = useMemo(
    () => history.reduce((sum, t) => sum + (t.totalCostUsd || 0), 0),
    [history]
  );

  const resolveManualAdapter = (): AdapterId | null => {
    if (config.selectionPolicy === "auto") return null;
    if (selectedAdapterOverride !== "auto") return selectedAdapterOverride;
    if (config.selectionPolicy === "manual") return config.manualAdapterId;
    return null;
  };

  const handleUpdateConfig = (patch: Partial<ServiceConfiguration>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
  };

  const handleEstimateOnly = async () => {
    if (!prompt.trim() || isRunning || isEstimating) return;
    setErrorBanner(null);
    setIsEstimating(true);
    try {
      const resp = await fetch("/api/route-plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: prompt.trim(),
          mode,
          priority: config.priority,
          manualAdapterId: resolveManualAdapter(),
          enableValidator: config.enableValidator,
          enableMemory: config.enableMemory && config.priority !== "privacy",
          memoryContext: activeMemoryStrings,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || "Не удалось оценить маршрут.");
      }
      setPreviewPlan(data.plan);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : "Ошибка оценки маршрута.");
    } finally {
      setIsEstimating(false);
    }
  };

  const handleRunTask = async (overridePrompt?: string, overrideMode?: ServiceMode, existingPlan?: RoutePlan | null) => {
    const taskPrompt = (overridePrompt ?? prompt).trim();
    const taskMode = overrideMode ?? mode;
    if (!taskPrompt || isRunning) return;

    if (abortRef.current) {
      abortRef.current.abort();
    }
    const controller = new AbortController();
    abortRef.current = controller;

    setErrorBanner(null);
    setQuotaExceeded(false);
    setPreviewPlan(null);
    setIsRunning(true);
    setActiveTab("core");

    try {
      let planToUse = existingPlan ?? null;
      if (!planToUse) {
        const planResp = await fetch("/api/route-plan", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            prompt: taskPrompt,
            mode: taskMode,
            priority: config.priority,
            manualAdapterId: resolveManualAdapter(),
            enableValidator: config.enableValidator,
            enableMemory: config.enableMemory && config.priority !== "privacy",
            memoryContext: activeMemoryStrings,
          }),
          signal: controller.signal,
        });
        const planData = await planResp.json();
        if (!planResp.ok) {
          throw new Error(planData.error || "Ошибка маршрутизатора AI Brain.");
        }
        planToUse = planData.plan as RoutePlan;
      }

      const taskId = `task_${Date.now()}`;
      const initialRecord: TaskRunRecord = {
        id: taskId,
        prompt: taskPrompt,
        mode: taskMode,
        createdAt: new Date().toISOString(),
        plan: planToUse,
        modules: createInitialModulesState(planToUse),
        responseText: "",
        sources: [],
        memorySuggestion: null,
        memorySaved: false,
        totalCostUsd: 0,
        totalInputTokens: 0,
        totalOutputTokens: 0,
        totalDurationMs: 0,
        isComplete: false,
      };

      setHistory((prev) => [initialRecord, ...prev]);
      setActiveTaskId(taskId);
      setPrompt("");

      const execResp = await fetch("/api/execute", {
        method: "POST",
        headers: getAuthHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          prompt: taskPrompt,
          mode: taskMode,
          priority: config.priority,
          manualAdapterId: resolveManualAdapter(),
          enableValidator: config.enableValidator,
          enableMemory: config.enableMemory && config.priority !== "privacy",
          memoryContext: activeMemoryStrings,
          plan: planToUse,
          userId: currentUserId,
          taskId,
        }),
        signal: controller.signal,
      });

      if (!execResp.ok || !execResp.body) {
        const errJson = await execResp.json().catch(() => ({}));
        setHistory((prev) => prev.filter((item) => item.id !== taskId));
        setActiveTaskId(null);
        if (execResp.status === 402 || errJson.code === "QUOTA_EXCEEDED") {
          setQuotaExceeded(true);
          if (errJson.wallet) setWallet(errJson.wallet as UserWallet);
        }
        throw new Error(errJson.error || "Сервер не вернул поток выполнения.");
      }

      const reader = execResp.body.getReader();
      const decoder = new TextDecoder("utf-8");
      let buffer = "";

      const updateTask = (updater: (rec: TaskRunRecord) => TaskRunRecord) => {
        setHistory((prev) => prev.map((item) => (item.id === taskId ? updater(item) : item)));
      };

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const frames = buffer.split("\n\n");
        buffer = frames.pop() ?? "";

        for (const frame of frames) {
          const lines = frame.split("\n");
          let eventType = "message";
          let dataLine = "";
          for (const line of lines) {
            if (line.startsWith("event:")) {
              eventType = line.slice(6).trim();
            } else if (line.startsWith("data:")) {
              dataLine += line.slice(5).trim();
            }
          }
          if (!dataLine) continue;

          try {
            const payload = JSON.parse(dataLine);

            if (eventType === "plan" && payload.plan) {
              updateTask((rec) => ({ ...rec, plan: payload.plan as RoutePlan }));
            } else if (eventType === "step" && payload.module) {
              const modId = payload.module as ModuleId;
              updateTask((rec) => ({
                ...rec,
                modules: {
                  ...rec.modules,
                  [modId]: {
                    ...rec.modules[modId],
                    ...payload,
                  },
                },
              }));
            } else if (eventType === "research_sources") {
              updateTask((rec) => ({
                ...rec,
                sources: (payload.sources as GroundingSource[]) || [],
              }));
            } else if (eventType === "creator_chunk") {
              updateTask((rec) => ({
                ...rec,
                responseText: String(payload.text ?? ""),
              }));
            } else if (eventType === "artifact") {
              if (payload.type === "code_app") {
                updateTask((rec) => ({ ...rec, codeArtifact: payload.data as CodeAppArtifact }));
              } else if (payload.type === "music_track") {
                updateTask((rec) => ({ ...rec, musicArtifact: payload.data as MusicTrackArtifact }));
              } else if (payload.type === "visual_svg") {
                updateTask((rec) => ({ ...rec, visualArtifact: payload.data as VisualSvgArtifact }));
              }
            } else if (eventType === "validator_report") {
              updateTask((rec) => ({
                ...rec,
                validatorReport: payload as ValidatorReport,
              }));
            } else if (eventType === "memory_suggestion") {
              updateTask((rec) => ({
                ...rec,
                memorySuggestion: payload as { fact: string; category: string },
              }));
            } else if (eventType === "complete") {
              updateTask((rec) => ({
                ...rec,
                totalCostUsd: payload.totalCostUsd ?? rec.totalCostUsd,
                totalInputTokens: payload.totalInputTokens ?? rec.totalInputTokens,
                totalOutputTokens: payload.totalOutputTokens ?? rec.totalOutputTokens,
                totalDurationMs: payload.totalDurationMs ?? rec.totalDurationMs,
                isComplete: true,
              }));
              if (payload.wallet) {
                setWallet(payload.wallet as UserWallet);
              }
            } else if (eventType === "error") {
              updateTask((rec) => ({
                ...rec,
                error: payload.message || "Ошибка выполнения.",
                isComplete: true,
              }));
            }
          } catch {
            // ignore malformed JSON frame
          }
        }
      }
    } catch (err) {
      if ((err as Error).name !== "AbortError") {
        setErrorBanner(err instanceof Error ? err.message : "Не удалось выполнить запрос.");
      }
    } finally {
      setIsRunning(false);
    }
  };

  const handleSaveSuggestedMemory = (taskId: string, fact: string, category: string) => {
    const newItem: MemoryItem = {
      id: `mem_${Date.now()}`,
      fact,
      category,
      enabled: true,
      createdAt: new Date().toISOString(),
    };
    setMemories((prev) => [newItem, ...prev]);
    setHistory((prev) =>
      prev.map((t) => (t.id === taskId ? { ...t, memorySaved: true } : t))
    );
    void fetch("/api/memory", {
      method: "POST",
      headers: getAuthHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ ...newItem, userId: currentUserId }),
    }).catch(() => {});
  };

  const handleDismissSuggestedMemory = (taskId: string) => {
    setHistory((prev) =>
      prev.map((t) => (t.id === taskId ? { ...t, memorySuggestion: null } : t))
    );
  };

  const handleStopTask = () => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    setIsRunning(false);
    if (activeTaskId) {
      setHistory((prev) =>
        prev.map((t) => (t.id === activeTaskId && !t.isComplete ? { ...t, isComplete: true } : t))
      );
    }
  };

  const handleNewTask = () => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    setIsRunning(false);
    setActiveTab("core");
    setActiveTaskId(null);
    setPreviewPlan(null);
    setErrorBanner(null);
    setQuotaExceeded(false);
    setTimeout(() => textareaRef.current?.focus(), 50);
  };

  const handleBackNavigation = () => {
    if (activeTab !== "core") {
      setActiveTab("core");
      return;
    }
    if (activeTaskId) {
      if (abortRef.current) {
        abortRef.current.abort();
        abortRef.current = null;
      }
      setIsRunning(false);
      setActiveTaskId(null);
      setErrorBanner(null);
      setQuotaExceeded(false);
    }
  };

  const handleDeleteHistoryItem = (id: string) => {
    setHistory((prev) => prev.filter((item) => item.id !== id));
    if (activeTaskId === id) {
      setActiveTaskId(null);
    }
    void fetch(
      `/api/history?userId=${encodeURIComponent(currentUserId)}&id=${encodeURIComponent(id)}`,
      { method: "DELETE", headers: getAuthHeaders() }
    ).catch(() => {});
  };

  const handleClearHistory = () => {
    setHistory([]);
    setActiveTaskId(null);
    void fetch(`/api/history?userId=${encodeURIComponent(currentUserId)}`, {
      method: "DELETE",
      headers: getAuthHeaders(),
    }).catch(() => {});
  };

  useEffect(() => {
    const backBtn = (
      window as unknown as {
        Telegram?: {
          WebApp?: {
            BackButton?: {
              show?: () => void;
              hide?: () => void;
              onClick?: (cb: () => void) => void;
              offClick?: (cb: () => void) => void;
            };
          };
        };
      }
    ).Telegram?.WebApp?.BackButton;

    if (!backBtn) return;

    const shouldShowBack = activeTab !== "core" || activeTaskId !== null;
    if (shouldShowBack) {
      backBtn.show?.();
    } else {
      backBtn.hide?.();
    }

    const onBackClick = () => handleBackNavigation();
    backBtn.onClick?.(onBackClick);
    return () => {
      backBtn.offClick?.(onBackClick);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, activeTaskId]);

  const handlePromptKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleRunTask();
    }
  };

  const navItems: Array<{ id: AppTab; label: string; mobileLabel: string }> = [
    { id: "core", label: "AI Core", mobileLabel: "Ядро" },
    { id: "modules", label: "Модули и агенты", mobileLabel: "Модули" },
    { id: "memory", label: "Память", mobileLabel: "Память" },
    { id: "system", label: "Система и экономика", mobileLabel: "Система" },
  ];

  const intentLabelMap: Record<string, string> = {
    chat: "Общение и анализ",
    code: "Программирование",
    game: "Разработка игры",
    music: "Музыка и вокал",
    visual: "Визуальная студия",
    research: "Исследование фактов",
  };

  return (
    <div className="min-h-screen bg-[#070B12] text-slate-100 flex flex-col pb-20 md:pb-0">
      {/* Top Bar Contract: 3 clean zones on desktop, compact bar on mobile */}
      <header className="sticky top-0 z-30 h-14 md:h-16 bg-[#070B12]/90 backdrop-blur-md border-b border-white/10">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Wordmark */}
          <button
            type="button"
            onClick={handleNewTask}
            className="flex items-center gap-2 text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 rounded-md"
          >
            <Sprout className="w-5 h-5 text-emerald-400 shrink-0" />
            <span>{config.brandName}</span>
          </button>

          {/* Zone 2: 4 concise single-line nav links (Desktop) */}
          <nav className="hidden md:flex items-center gap-6">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                  activeTab === item.id
                    ? "text-white border-emerald-400"
                    : "text-slate-400 border-transparent hover:text-slate-200"
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={handleNewTask}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Новая задача</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Viewport */}
      <main className="flex-1">
        {activeTab === "core" && (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-10">
            {/* Hero Empty Workspace OR Compact Follow-up Composer */}
            {!activeTask ? (
              <div className="max-w-3xl mx-auto space-y-8 pt-2 sm:pt-8">
                {/* Focal Header */}
                <div className="text-center space-y-3">
                  <div className="text-xs text-slate-400">
                    <span>AI Core</span>
                    <span className="mx-2" aria-hidden="true">·</span>
                    <span>One interface. Many intelligences. One result.</span>
                  </div>
                  <h1 className="text-3xl sm:text-5xl font-semibold tracking-tight text-white text-balance">
                    Что создадим сегодня?
                  </h1>
                  <p className="text-sm sm:text-base text-slate-400 max-w-xl mx-auto">
                    Опишите задачу обычными словами — система сама подберёт модель, покажет стоимость
                    и проверит результат.
                  </p>
                </div>

                {/* Universal Prompt Box */}
                <div className="rounded-2xl border border-white/15 bg-[#0D1420] p-4 sm:p-5 space-y-4">
                  <textarea
                    ref={textareaRef}
                    rows={3}
                    value={prompt}
                    onChange={(e) => {
                      setPrompt(e.target.value);
                      if (previewPlan) setPreviewPlan(null);
                    }}
                    onKeyDown={handlePromptKeyDown}
                    placeholder="Напиши задачу обычными словами… Например: «Создай украинскую песню в стиле глубокого house с мужским и женским вокалом»"
                    className="w-full bg-transparent text-base text-white placeholder:text-slate-500 resize-none focus:outline-none leading-relaxed"
                  />

                  {/* Mode Selector Strip (Single-line buttons, mobile horizontal scroll) */}
                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
                    {SERVICE_MODES.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setMode(m.id)}
                        title={m.hint}
                        className={`px-3 py-2 min-h-[38px] rounded-xl text-xs font-medium transition-colors whitespace-nowrap shrink-0 border ${
                          mode === m.id
                            ? "bg-emerald-500/15 border-emerald-400/50 text-emerald-200"
                            : "bg-[#070B12] border-white/10 text-slate-400 hover:text-slate-200"
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>

                  {/* Action Footer Row */}
                  <div className="pt-3 border-t border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-2 flex-wrap text-xs text-slate-400">
                      {config.selectionPolicy !== "auto" && (
                        <select
                          aria-label="Выбор модели"
                          value={selectedAdapterOverride}
                          onChange={(e) =>
                            setSelectedAdapterOverride(e.target.value as AdapterId | "auto")
                          }
                          className="min-h-[38px] px-2.5 rounded-lg bg-[#070B12] border border-white/10 text-xs text-slate-200 focus:outline-none focus:border-emerald-400/60"
                        >
                          <option value="auto">Авто-выбор Brain</option>
                          {Object.values(ADAPTER_CATALOG).map((ad) => (
                            <option key={ad.id} value={ad.id}>
                              {ad.displayName}
                            </option>
                          ))}
                        </select>
                      )}
                      <span>
                        Приоритет:{" "}
                        <strong className="text-slate-200 font-medium">
                          {config.priority === "balanced"
                            ? "Баланс"
                            : config.priority === "quality"
                              ? "Качество"
                              : config.priority === "economy"
                                ? "Экономия"
                                : "Приватность"}
                        </strong>
                      </span>
                      {wallet && (
                        <>
                          <span aria-hidden="true" className="text-slate-600">·</span>
                          <button
                            type="button"
                            onClick={() => setActiveTab("system")}
                            className="text-emerald-300/90 hover:text-emerald-200 font-mono tabular-nums transition-colors"
                          >
                            {wallet.isPro
                              ? "Pro"
                              : wallet.tokenCredits > 0
                                ? `+${wallet.tokenCredits.toLocaleString("ru-RU")} ток.`
                                : typeof wallet.dailyLimit === "number"
                                  ? `${Math.max(0, wallet.dailyLimit - (wallet.dailyUsed ?? 0))}/${wallet.dailyLimit} сегодня`
                                  : ""}
                          </button>
                        </>
                      )}
                    </div>

                    <div className="flex items-center gap-2 justify-end">
                      <button
                        type="button"
                        onClick={handleEstimateOnly}
                        disabled={!prompt.trim() || isEstimating || isRunning}
                        className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 min-h-[44px] rounded-xl border border-white/15 text-xs font-medium text-slate-200 hover:bg-white/5 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
                      >
                        {isEstimating ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Calculator className="w-3.5 h-3.5 text-slate-400" />
                        )}
                        <span>Оценить цену</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleRunTask()}
                        disabled={!prompt.trim() || isRunning}
                        className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 font-semibold text-sm transition-colors whitespace-nowrap shrink-0"
                      >
                        {isRunning ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <ArrowUp className="w-4 h-4" />
                        )}
                        <span>Выполнить</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* Pre-execution Cost & Route Preview Card */}
                {previewPlan && (
                  <div className="rounded-2xl border border-emerald-500/30 bg-[#0B1622] p-4 sm:p-5 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <div className="text-xs text-emerald-300 font-medium">
                          Предварительный расчёт AI Brain
                        </div>
                        <h3 className="text-base font-semibold text-white mt-0.5">
                          {previewPlan.modelDisplayName}
                        </h3>
                      </div>
                      <div className="flex items-center gap-4 text-xs font-mono tabular-nums">
                        <div>
                          <span className="text-slate-400">Оценка: </span>
                          <span className="text-emerald-300 font-semibold">
                            ${previewPlan.estimatedCostUsd.toFixed(5)}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400">Время: </span>
                          <span className="text-white">~{previewPlan.estimatedSeconds} с</span>
                        </div>
                      </div>
                    </div>

                    <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                      {previewPlan.reasoning}
                    </p>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/10">
                      <div className="text-xs text-slate-400">
                        Модули:{" "}
                        <span className="text-slate-200">
                          {previewPlan.pipelineSteps.join(" → ")}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRunTask(prompt, mode, previewPlan)}
                        className="px-4 py-2 min-h-[40px] rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs transition-colors whitespace-nowrap"
                      >
                        Подтвердить и запустить
                      </button>
                    </div>
                  </div>
                )}

                {errorBanner && (
                  <div className="rounded-xl border border-rose-500/40 bg-rose-950/30 px-4 py-3 text-sm text-rose-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <span>{errorBanner}</span>
                    <div className="flex items-center gap-2 shrink-0">
                      {quotaExceeded && (
                        <button
                          type="button"
                          onClick={() => setActiveTab("system")}
                          className="px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-semibold text-xs transition-colors"
                        >
                          Пополнить Stars (от 50 ⭐)
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setErrorBanner(null);
                          setQuotaExceeded(false);
                        }}
                        className="text-rose-300 hover:text-white p-1"
                        aria-label="Закрыть ошибку"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                )}

                {/* Starter Scenarios */}
                <div className="space-y-3">
                  <div className="text-xs text-slate-400">Примеры задач для запуска в одно касание</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {STARTER_PROMPTS.map((item) => (
                      <button
                        key={item.title}
                        type="button"
                        onClick={() => {
                          setPrompt(item.prompt);
                          setMode(item.mode);
                          handleRunTask(item.prompt, item.mode);
                        }}
                        className="p-4 rounded-2xl border border-white/10 bg-[#0B121F] hover:border-emerald-400/40 hover:bg-[#0E1727] text-left transition-colors space-y-1.5"
                      >
                        <div className="text-sm font-semibold text-white">{item.title}</div>
                        <p className="text-xs text-slate-400 line-clamp-2 leading-relaxed">
                          {item.prompt}
                        </p>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Recent Tasks History */}
                <RecentHistoryList
                  history={history}
                  onSelectTask={(id) => setActiveTaskId(id)}
                  onDeleteTask={handleDeleteHistoryItem}
                  onClearHistory={handleClearHistory}
                />
              </div>
            ) : (
              /* Active Execution & Result Workspace */
              <div className="space-y-5">
                <div className="flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={handleBackNavigation}
                    className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl border border-white/10 bg-[#0B121F] hover:border-white/25 text-xs font-medium text-slate-300 hover:text-white transition-colors"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Назад к задачам и истории</span>
                  </button>
                </div>

                {/* Compact Composer Strip */}
                <div className="rounded-2xl border border-white/10 bg-[#0D1420] p-3 sm:p-4 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
                  <input
                    type="text"
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleRunTask();
                      }
                    }}
                    placeholder="Задайте новую задачу или уточнение…"
                    className="flex-1 min-h-[44px] px-3 rounded-xl bg-[#070B12] border border-white/10 text-base sm:text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-400/60"
                  />
                  <div className="flex items-center gap-2">
                    <select
                      value={mode}
                      onChange={(e) => setMode(e.target.value as ServiceMode)}
                      className="min-h-[44px] px-3 rounded-xl bg-[#070B12] border border-white/10 text-xs text-slate-200 focus:outline-none"
                    >
                      {SERVICE_MODES.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.label}
                        </option>
                      ))}
                    </select>
                    {isRunning ? (
                      <button
                        type="button"
                        onClick={handleStopTask}
                        className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[44px] rounded-xl bg-rose-500/20 border border-rose-400/40 hover:bg-rose-500/30 text-rose-200 font-semibold text-xs transition-colors whitespace-nowrap shrink-0"
                      >
                        <Square className="w-3.5 h-3.5 fill-current" />
                        <span>Стоп</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleRunTask()}
                        disabled={!prompt.trim()}
                        className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[44px] rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 font-semibold text-xs transition-colors whitespace-nowrap shrink-0"
                      >
                        <ArrowUp className="w-4 h-4" />
                        <span>Запуск</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* 2-Column Active Result + Transparent Routing Inspector */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                  <div className="lg:col-span-8 space-y-5">
                    {/* Task Prompt Header */}
                    <div className="rounded-2xl border border-white/10 bg-[#0B121F] p-5 sm:p-6 space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                        <div className="flex items-center gap-2">
                          <span className="text-emerald-300 font-medium">
                            {intentLabelMap[activeTask.plan.detectedIntent] ?? activeTask.plan.detectedIntent}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{activeTask.plan.modelDisplayName}</span>
                        </div>
                        <span className="font-mono tabular-nums">
                          {activeTask.isComplete ? "Готово" : "Выполняется…"}
                        </span>
                      </div>

                      <h2 className="text-lg sm:text-xl font-semibold text-white leading-snug">
                        {activeTask.prompt}
                      </h2>

                      {activeTask.error && (
                        <div className="rounded-xl border border-rose-500/40 bg-rose-950/30 p-3.5 text-sm text-rose-200">
                          {activeTask.error}
                        </div>
                      )}

                      {!activeTask.responseText && !activeTask.isComplete && (
                        <div className="py-6 flex items-center gap-3 text-sm text-slate-400">
                          <Loader2 className="w-4 h-4 animate-spin text-emerald-400 shrink-0" />
                          <span>Модули формируют ответ и проверяют результат…</span>
                        </div>
                      )}

                      {activeTask.responseText && (
                        <div className="pt-2 border-t border-white/10">
                          <MarkdownView content={activeTask.responseText} />
                        </div>
                      )}

                      {/* Research Grounding Sources */}
                      {activeTask.sources.length > 0 && (
                        <div className="pt-4 border-t border-white/10 space-y-2">
                          <div className="text-xs font-medium text-slate-400">
                            Проверенные источники (AI Research)
                          </div>
                          <div className="flex flex-wrap gap-2">
                            {activeTask.sources.map((src) => (
                              <a
                                key={src.uri}
                                href={src.uri}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#070B12] border border-white/10 hover:border-emerald-400/40 text-xs text-slate-200 transition-colors max-w-full"
                              >
                                <span className="truncate max-w-[240px]">{src.title}</span>
                                <ExternalLink className="w-3 h-3 text-slate-400 shrink-0" />
                              </a>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Interactive Artifacts */}
                    {activeTask.codeArtifact && (
                      <LiveAppPreview artifact={activeTask.codeArtifact} />
                    )}
                    {activeTask.musicArtifact && (
                      <MusicLabPlayer track={activeTask.musicArtifact} />
                    )}
                    {activeTask.visualArtifact && (
                      <VisualStudioPreview artifact={activeTask.visualArtifact} />
                    )}

                    {/* User-Approved Memory Prompt */}
                    {activeTask.memorySuggestion && !activeTask.memorySaved && (
                      <div className="rounded-2xl border border-white/10 bg-[#0B121F] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="space-y-0.5">
                          <div className="text-xs text-emerald-400 font-medium">
                            AI Memory · Предложение сохранить контекст
                          </div>
                          <p className="text-sm text-slate-200">
                            «{activeTask.memorySuggestion.fact}»
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleDismissSuggestedMemory(activeTask.id)}
                            className="px-3 py-2 min-h-[38px] rounded-xl border border-white/10 text-xs text-slate-400 hover:text-white transition-colors"
                          >
                            Пропустить
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handleSaveSuggestedMemory(
                                activeTask.id,
                                activeTask.memorySuggestion!.fact,
                                activeTask.memorySuggestion!.category
                              )
                            }
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs transition-colors"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Сохранить в память</span>
                          </button>
                        </div>
                      </div>
                    )}

                    {activeTask.memorySaved && (
                      <div className="text-xs text-emerald-400 flex items-center gap-1.5 px-1">
                        <Check className="w-3.5 h-3.5" />
                        <span>Факт добавлен в вашу локальную память AI Memory.</span>
                      </div>
                    )}
                  </div>

                  {/* Right Routing & Cost Column */}
                  <div className="lg:col-span-4 lg:sticky lg:top-20">
                    <RoutingInspector task={activeTask} />
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === "modules" && (
          <ModulesAndRouterView
            onBack={() => setActiveTab("core")}
            onTryPrompt={(sample) => {
              setPrompt(sample);
              setMode("code");
              handleRunTask(sample, "code");
            }}
          />
        )}

        {activeTab === "memory" && (
          <MemoryVaultView
            memories={memories}
            memoryEnabled={config.enableMemory}
            onBack={() => setActiveTab("core")}
            onToggleMemoryGlobal={(enabled) => handleUpdateConfig({ enableMemory: enabled })}
            onAddMemory={(fact, category) => {
              const newItem: MemoryItem = {
                id: `mem_${Date.now()}`,
                fact,
                category,
                enabled: true,
                createdAt: new Date().toISOString(),
              };
              setMemories((prev) => [newItem, ...prev]);
              void fetch("/api/memory", {
                method: "POST",
                headers: getAuthHeaders({ "Content-Type": "application/json" }),
                body: JSON.stringify({ ...newItem, userId: currentUserId }),
              }).catch(() => {});
            }}
            onEditMemoryItem={(id, fact, category) => {
              setMemories((prev) =>
                prev.map((m) => (m.id === id ? { ...m, fact, category } : m))
              );
              void fetch("/api/memory", {
                method: "PATCH",
                headers: getAuthHeaders({ "Content-Type": "application/json" }),
                body: JSON.stringify({ id, userId: currentUserId, fact, category }),
              }).catch(() => {});
            }}
            onToggleMemoryItem={(id) => {
              const current = memories.find((m) => m.id === id);
              const nextEnabled = current ? !current.enabled : true;
              setMemories((prev) =>
                prev.map((m) => (m.id === id ? { ...m, enabled: nextEnabled } : m))
              );
              void fetch("/api/memory", {
                method: "PATCH",
                headers: getAuthHeaders({ "Content-Type": "application/json" }),
                body: JSON.stringify({ id, userId: currentUserId, enabled: nextEnabled }),
              }).catch(() => {});
            }}
            onDeleteMemoryItem={(id) => {
              setMemories((prev) => prev.filter((m) => m.id !== id));
              void fetch(`/api/memory?userId=${encodeURIComponent(currentUserId)}&id=${encodeURIComponent(id)}`, {
                method: "DELETE",
                headers: getAuthHeaders(),
              }).catch(() => {});
            }}
            onClearAll={() => {
              setMemories([]);
              void fetch(`/api/memory?userId=${encodeURIComponent(currentUserId)}`, {
                method: "DELETE",
                headers: getAuthHeaders(),
              }).catch(() => {});
            }}
          />
        )}

        {activeTab === "system" && (
          <ConfigAndEconomyView
            config={config}
            onUpdateConfig={handleUpdateConfig}
            totalSpentSessionUsd={totalSpentSessionUsd}
            tasksCompletedCount={history.filter((t) => t.isComplete).length}
            telegramUser={telegramUser}
            wallet={wallet}
            storageBackend={storageBackend}
            onPaymentSuccess={refreshUserState}
            onBack={() => setActiveTab("core")}
          />
        )}
      </main>

      {/* Mobile Fixed Bottom Tab Bar (Thumb Zone, 4 destinations) */}
      <nav
        aria-label="Мобильная навигация"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#070B12]/95 backdrop-blur-md border-t border-white/10 pb-safe"
      >
        <div className="grid grid-cols-4 h-16">
          <button
            type="button"
            onClick={() => setActiveTab("core")}
            className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium ${
              activeTab === "core" ? "text-emerald-400" : "text-slate-400"
            }`}
          >
            <Sparkles className="w-5 h-5" />
            <span>Ядро</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("modules")}
            className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium ${
              activeTab === "modules" ? "text-emerald-400" : "text-slate-400"
            }`}
          >
            <Layers className="w-5 h-5" />
            <span>Модули</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("memory")}
            className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium ${
              activeTab === "memory" ? "text-emerald-400" : "text-slate-400"
            }`}
          >
            <Database className="w-5 h-5" />
            <span>Память</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("system")}
            className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium ${
              activeTab === "system" ? "text-emerald-400" : "text-slate-400"
            }`}
          >
            <Sliders className="w-5 h-5" />
            <span>Система</span>
          </button>
        </div>
      </nav>
    </div>
  );
}
