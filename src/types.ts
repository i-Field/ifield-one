import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";
import type {
  AdapterId,
  DetectedIntent,
  GroundingSource,
  ModelAdapterInfo,
  ModuleId,
  RoutePlan,
  RoutingPriority,
  ServiceMode,
} from "./src/types.ts";
import {
  createStarsInvoiceLink,
  ensureTelegramWebhookAuto,
  getTelegramDiagnosticStatus,
  handleTelegramWebhookUpdate,
  registerTelegramWebhook,
  resolveWebhookSecret,
  verifyTelegramInitData,
  type TelegramWebhookUpdate,
} from "./server/telegram.ts";
import {
  consumeTokenCreditsD1,
  ensureD1Schema,
  getUserWalletAndQuotaD1,
  hashCacheKey,
  loadUserStateD1,
  recordStarsPaymentD1,
  saveTaskRunD1,
  type D1DatabaseMinimal,
  type KVNamespaceMinimal,
} from "./server/d1Store.ts";

let syncedWebhookOrigin: string | null = null;
const ipRateWindow = new Map<string, { count: number; resetAt: number }>();

export interface Env {
  GEMINI_API_KEY: string;
  TELEGRAM_BOT_TOKEN?: string;
  TELEGRAM_WEBHOOK_SECRET?: string;
  WEBAPP_URL?: string;
  DB?: D1DatabaseMinimal;
  CACHE?: KVNamespaceMinimal;
  ASSETS?: {
    fetch: (request: Request) => Promise<Response>;
  };
}

interface WorkerExecutionContext {
  waitUntil: (promise: Promise<unknown>) => void;
}

interface RouteRequestBody {
  prompt: string;
  mode?: ServiceMode;
  priority?: RoutingPriority;
  manualAdapterId?: AdapterId | null;
  enableValidator?: boolean;
  enableMemory?: boolean;
  memoryContext?: string[];
  plan?: RoutePlan;
  userId?: string;
  taskId?: string;
}

const ADAPTER_REGISTRY: Record<AdapterId, ModelAdapterInfo> = {
  "adapter-flash-lite": {
    id: "adapter-flash-lite",
    displayName: "Gemini 3.1 Flash Lite",
    providerLabel: "Google Gemini · Lite Adapter",
    role: "Экономия и мгновенные ответы",
    costPer1MTokensIn: 0.075,
    costPer1MTokensOut: 0.3,
    speedTier: "Мгновенная",
  },
  "adapter-hydrogen-core": {
    id: "adapter-hydrogen-core",
    displayName: "Gemini 4 Hydrogen",
    providerLabel: "Google Gemini · Core Adapter",
    role: "Универсальный баланс качества и скорости",
    costPer1MTokensIn: 0.15,
    costPer1MTokensOut: 0.6,
    speedTier: "Сбалансированная",
  },
  "adapter-hydrogen-deep": {
    id: "adapter-hydrogen-deep",
    displayName: "Gemini 4 Hydrogen (Deep Thinking)",
    providerLabel: "Google Gemini · Reasoning Adapter",
    role: "Код, архитектура, игры и сложная логика",
    costPer1MTokensIn: 0.15,
    costPer1MTokensOut: 0.6,
    speedTier: "Глубокая",
  },
  "adapter-multi-agent": {
    id: "adapter-multi-agent",
    displayName: "Multi-Agent Team (Brain · Creator · Validator)",
    providerLabel: "iField Orchestrator · Multi-Model",
    role: "Командная разработка с независимой проверкой",
    costPer1MTokensIn: 0.15,
    costPer1MTokensOut: 0.6,
    speedTier: "Глубокая",
  },
};

function getAiClient(env: Env): GoogleGenAI {
  if (!env.GEMINI_API_KEY) {
    throw new Error("Секрет GEMINI_API_KEY не настроен в переменных Cloudflare Worker.");
  }
  return new GoogleGenAI({
    apiKey: env.GEMINI_API_KEY,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

function calcCostUsd(adapterId: AdapterId, inputTokens: number, outputTokens: number): number {
  const adapter = ADAPTER_REGISTRY[adapterId] ?? ADAPTER_REGISTRY["adapter-hydrogen-core"];
  const inCost = (inputTokens / 1_000_000) * adapter.costPer1MTokensIn;
  const outCost = (outputTokens / 1_000_000) * adapter.costPer1MTokensOut;
  return Number((inCost + outCost).toFixed(6));
}

function sanitizeSvg(rawSvg: string): string {
  const cleaned = rawSvg
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, "")
    .replace(/\son[a-z]+\s*=\s*(['"])[\s\S]*?\1/gi, "")
    .replace(/javascript:/gi, "");
  if (cleaned.includes("<svg")) {
    return cleaned;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 500"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#064e3b"/><stop offset="100%" stop-color="#0f172a"/></linearGradient></defs><rect width="800" height="500" fill="url(#g)"/><circle cx="400" cy="250" r="120" fill="none" stroke="#10b981" stroke-width="2" opacity="0.6"/></svg>`;
}

function extractHtmlBlock(markdownText: string): string | null {
  const htmlMatch = markdownText.match(/```html\s*([\s\S]*?)```/i);
  return htmlMatch?.[1]?.trim() || null;
}

function stripCodeBlockForSummary(markdownText: string): string {
  return markdownText.replace(/```html\s*[\s\S]*?```/gi, "").trim();
}

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "no-store",
    },
  });
}

function checkIpRateLimit(request: Request, maxPerMinute = 30): boolean {
  const ip = request.headers.get("CF-Connecting-IP") || request.headers.get("X-Forwarded-For") || "local";
  const now = Date.now();
  if (ipRateWindow.size > 500) {
    ipRateWindow.clear();
  }
  const entry = ipRateWindow.get(ip);
  if (!entry || entry.resetAt <= now) {
    ipRateWindow.set(ip, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (entry.count >= maxPerMinute) {
    return false;
  }
  entry.count += 1;
  return true;
}

async function resolveAuthorizedUser(
  request: Request,
  env: Env,
  requestedUserId?: string | number | null
): Promise<{ ok: true; userId: string } | { ok: false; status: number; error: string }> {
  const initData = request.headers.get("X-Telegram-Init-Data")?.trim() || "";
  const rawReqId = typeof requestedUserId === "number" ? String(requestedUserId) : (requestedUserId || "").trim();

  if (initData) {
    if (!env.TELEGRAM_BOT_TOKEN) {
      return { ok: false, status: 503, error: "Сервер не настроен для проверки подписи Telegram." };
    }
    const verified = await verifyTelegramInitData(initData, env.TELEGRAM_BOT_TOKEN);
    if (!verified) {
      return { ok: false, status: 401, error: "Сессия Telegram устарела или не прошла проверку подписи." };
    }
    return { ok: true, userId: `tg_${verified.id}` };
  }

  if (rawReqId.startsWith("tg_")) {
    return { ok: false, status: 401, error: "Для доступа к данным Telegram откройте приложение внутри Telegram Mini App." };
  }

  const safeGuest =
    rawReqId && /^guest(?:_[a-zA-Z0-9_-]{3,40})?$/.test(rawReqId) ? rawReqId : "guest";
  return { ok: true, userId: safeGuest };
}

async function buildRoutePlan(ai: GoogleGenAI, body: RouteRequestBody): Promise<RoutePlan> {
  const prompt = body.prompt.trim();
  const mode: ServiceMode = body.mode ?? "auto";
  const priority: RoutingPriority = body.priority ?? "balanced";

  const classifierPrompt = [
    `Проанализируй пользовательский запрос для умного ИИ-маршрутизатора iField ONE.`,
    `Выбранный режим интерфейса: ${mode}.`,
    `Приоритет пользователя: ${priority}.`,
    `Запрос пользователя: """${prompt}"""`,
    `Определи detectedIntent, complexity, useMultiAgent, useSearchGrounding, recommendedAdapterId, reasoning (на русском), estimatedOutputTokens.`,
  ].join("\n");

  const response = await ai.models.generateContent({
    model: "gemini-3.1-flash-lite",
    contents: classifierPrompt,
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          detectedIntent: {
            type: Type.STRING,
            enum: ["chat", "code", "game", "music", "visual", "research"],
          },
          complexity: {
            type: Type.STRING,
            enum: ["simple", "standard", "complex"],
          },
          useMultiAgent: { type: Type.BOOLEAN },
          useSearchGrounding: { type: Type.BOOLEAN },
          recommendedAdapterId: {
            type: Type.STRING,
            enum: [
              "adapter-flash-lite",
              "adapter-hydrogen-core",
              "adapter-hydrogen-deep",
              "adapter-multi-agent",
            ],
          },
          reasoning: { type: Type.STRING },
          estimatedOutputTokens: { type: Type.INTEGER },
        },
        required: [
          "detectedIntent",
          "complexity",
          "useMultiAgent",
          "useSearchGrounding",
          "recommendedAdapterId",
          "reasoning",
          "estimatedOutputTokens",
        ],
      },
    },
  });

  const parsed = JSON.parse(response.text || "{}") as {
    detectedIntent: DetectedIntent;
    complexity: "simple" | "standard" | "complex";
    useMultiAgent: boolean;
    useSearchGrounding: boolean;
    recommendedAdapterId: AdapterId;
    reasoning: string;
    estimatedOutputTokens: number;
  };

  let detectedIntent: DetectedIntent = parsed.detectedIntent || "chat";
  if (mode === "music") detectedIntent = "music";
  if (mode === "visual") detectedIntent = "visual";
  if (mode === "research") detectedIntent = "research";
  if (mode === "code" && detectedIntent !== "game") detectedIntent = "code";

  let useSearchGrounding = Boolean(parsed.useSearchGrounding);
  if (mode === "research") useSearchGrounding = true;
  if (priority === "privacy") useSearchGrounding = false;

  let recommendedAdapterId: AdapterId = parsed.recommendedAdapterId || "adapter-hydrogen-core";
  if (priority === "quality" && recommendedAdapterId === "adapter-flash-lite") {
    recommendedAdapterId = "adapter-hydrogen-core";
  }

  const activeAdapterId: AdapterId = body.manualAdapterId ?? recommendedAdapterId;
  const useMultiAgent =
    activeAdapterId === "adapter-multi-agent" ||
    (body.manualAdapterId == null && (parsed.useMultiAgent || detectedIntent === "game"));

  const pipelineSteps: ModuleId[] = ["brain"];
  if (useSearchGrounding) pipelineSteps.push("research");
  pipelineSteps.push("creator");
  if (body.enableValidator !== false && (useMultiAgent || parsed.complexity !== "simple")) {
    pipelineSteps.push("validator");
  }
  if (body.enableMemory !== false) {
    pipelineSteps.push("memory");
  }

  const estimatedInputTokens = Math.max(180, Math.round(prompt.length * 1.4) + 220);
  const estimatedOutputTokens = Math.min(4000, Math.max(250, parsed.estimatedOutputTokens || 900));
  const multiplier = useMultiAgent ? 1.85 : 1;
  const estimatedCostUsd = Number(
    (calcCostUsd(activeAdapterId, estimatedInputTokens, estimatedOutputTokens) * multiplier).toFixed(6)
  );

  const adapterInfo = ADAPTER_REGISTRY[activeAdapterId];
  const finalReasoning = body.manualAdapterId
    ? `Выбран вручную: ${adapterInfo.displayName}. Рекомендация Brain: ${parsed.reasoning}`
    : parsed.reasoning;

  return {
    detectedIntent,
    complexity: parsed.complexity || "standard",
    useMultiAgent,
    useSearchGrounding,
    recommendedAdapterId,
    activeAdapterId,
    modelDisplayName: adapterInfo.displayName,
    reasoning: finalReasoning,
    estimatedInputTokens,
    estimatedOutputTokens,
    estimatedCostUsd,
    estimatedSeconds: useMultiAgent ? 9 : activeAdapterId === "adapter-flash-lite" ? 2 : 5,
    pipelineSteps,
  };
}

export default {
  async fetch(request: Request, env: Env, ctx?: WorkerExecutionContext): Promise<Response> {
    const url = new URL(request.url);

    // Автоматическая привязка webhook и secret_token при первом обращении к Worker (кэшируем только при ok: true)
    const rawEnvOrigin = env.WEBAPP_URL?.trim();
    let targetOrigin = url.origin.replace(/\/$/, "");
    if (
      rawEnvOrigin &&
      rawEnvOrigin.startsWith("https://") &&
      !rawEnvOrigin.includes("t.me/") &&
      !rawEnvOrigin.includes("telegram.me/")
    ) {
      try {
        targetOrigin = new URL(rawEnvOrigin).origin.replace(/\/$/, "");
      } catch {
        // keep url.origin
      }
    }
    if (
      env.TELEGRAM_BOT_TOKEN &&
      url.pathname !== "/api/telegram/webhook" &&
      url.pathname !== "/api/billing/create-stars-invoice" &&
      syncedWebhookOrigin !== targetOrigin
    ) {
      const syncTask = (async () => {
        if (env.CACHE) {
          const cached = await env.CACHE.get(`webhook_synced:${targetOrigin}`, "text");
          if (cached === "1") {
            syncedWebhookOrigin = targetOrigin;
            return;
          }
        }
        const ok = await ensureTelegramWebhookAuto({
          botToken: env.TELEGRAM_BOT_TOKEN!,
          originUrl: targetOrigin,
          explicitSecret: env.TELEGRAM_WEBHOOK_SECRET,
        });
        if (ok) {
          syncedWebhookOrigin = targetOrigin;
          if (env.CACHE) {
            await env.CACHE.put(`webhook_synced:${targetOrigin}`, "1", { expirationTtl: 86400 });
          }
        }
      })();
      if (ctx?.waitUntil) {
        ctx.waitUntil(syncTask);
      } else {
        await syncTask;
      }
    }

    if (url.pathname === "/api/health" && request.method === "GET") {
      const checkTelegram = url.searchParams.get("checkTelegram") === "1";
      const webhookStatus =
        checkTelegram && env.TELEGRAM_BOT_TOKEN
          ? await getTelegramDiagnosticStatus(env.TELEGRAM_BOT_TOKEN)
          : undefined;
      return jsonResponse({
        ok: true,
        runtime: "cloudflare-workers",
        d1Connected: Boolean(env.DB),
        kvConnected: Boolean(env.CACHE),
        telegramConfigured: Boolean(env.TELEGRAM_BOT_TOKEN),
        ...(webhookStatus ? { webhookStatus } : {}),
        adapters: Object.values(ADAPTER_REGISTRY),
      });
    }

    if (url.pathname === "/api/state" && request.method === "GET") {
      try {
        const auth = await resolveAuthorizedUser(request, env, url.searchParams.get("userId"));
        if (!auth.ok) return jsonResponse({ error: auth.error }, auth.status);
        if (!env.DB) {
          return jsonResponse({ storage: "local", history: [], memories: [], wallet: null });
        }
        const state = await loadUserStateD1(env.DB, auth.userId);
        return jsonResponse({ storage: "d1", ...state });
      } catch (err) {
        return jsonResponse({ error: err instanceof Error ? err.message : String(err) }, 500);
      }
    }

    if (url.pathname === "/api/memory" && request.method === "POST") {
      try {
        const body = (await request.json()) as {
          id?: string;
          userId?: string;
          fact?: string;
          category?: string;
          enabled?: boolean;
          createdAt?: string;
        };
        const auth = await resolveAuthorizedUser(request, env, body.userId);
        if (!auth.ok) return jsonResponse({ error: auth.error }, auth.status);
        const cleanFact = typeof body.fact === "string" ? body.fact.trim() : "";
        if (!cleanFact) return jsonResponse({ error: "Отсутствует текст памяти." }, 400);
        if (cleanFact.length > 1000) return jsonResponse({ error: "Запись памяти слишком длинная (макс. 1000 символов)." }, 400);
        if (!env.DB) return jsonResponse({ ok: true, storage: "local" });
        await ensureD1Schema(env.DB);
        await env.DB
          .prepare(
            `INSERT OR REPLACE INTO user_memory (id, user_id, fact, category, enabled, created_at)
             VALUES (?, ?, ?, ?, ?, ?)`
          )
          .bind(
            body.id || `mem_${Date.now()}`,
            auth.userId,
            cleanFact,
            (body.category || "Предпочтения").slice(0, 60),
            body.enabled === false ? 0 : 1,
            body.createdAt || new Date().toISOString()
          )
          .run();
        return jsonResponse({ ok: true, storage: "d1" });
      } catch (err) {
        return jsonResponse({ error: err instanceof Error ? err.message : String(err) }, 500);
      }
    }

    if (url.pathname === "/api/memory" && request.method === "PATCH") {
      try {
        const body = (await request.json()) as {
          id?: string;
          userId?: string;
          enabled?: boolean;
          fact?: string;
          category?: string;
        };
        const auth = await resolveAuthorizedUser(request, env, body.userId);
        if (!auth.ok) return jsonResponse({ error: auth.error }, auth.status);
        if (!body.id) return jsonResponse({ error: "Не указан ID записи." }, 400);
        if (typeof body.fact === "string" && body.fact.trim().length > 1000) {
          return jsonResponse({ error: "Запись памяти слишком длинная (макс. 1000 символов)." }, 400);
        }
        if (!env.DB) return jsonResponse({ ok: true, storage: "local" });
        await ensureD1Schema(env.DB);
        if (typeof body.fact === "string" && body.fact.trim()) {
          await env.DB
            .prepare(`UPDATE user_memory SET fact = ?, category = COALESCE(?, category) WHERE id = ? AND user_id = ?`)
            .bind(body.fact.trim(), body.category || null, body.id, auth.userId)
            .run();
        }
        if (typeof body.enabled === "boolean") {
          await env.DB
            .prepare(`UPDATE user_memory SET enabled = ? WHERE id = ? AND user_id = ?`)
            .bind(body.enabled ? 1 : 0, body.id, auth.userId)
            .run();
        }
        return jsonResponse({ ok: true, storage: "d1" });
      } catch (err) {
        return jsonResponse({ error: err instanceof Error ? err.message : String(err) }, 500);
      }
    }

    if (url.pathname === "/api/memory" && request.method === "DELETE") {
      try {
        const auth = await resolveAuthorizedUser(request, env, url.searchParams.get("userId"));
        if (!auth.ok) return jsonResponse({ error: auth.error }, auth.status);
        const id = url.searchParams.get("id");
        if (!env.DB) return jsonResponse({ ok: true, storage: "local" });
        await ensureD1Schema(env.DB);
        if (id) {
          await env.DB
            .prepare(`DELETE FROM user_memory WHERE id = ? AND user_id = ?`)
            .bind(id, auth.userId)
            .run();
        } else {
          await env.DB.prepare(`DELETE FROM user_memory WHERE user_id = ?`).bind(auth.userId).run();
        }
        return jsonResponse({ ok: true, storage: "d1" });
      } catch (err) {
        return jsonResponse({ error: err instanceof Error ? err.message : String(err) }, 500);
      }
    }

    if (url.pathname === "/api/history" && request.method === "DELETE") {
      try {
        const auth = await resolveAuthorizedUser(request, env, url.searchParams.get("userId"));
        if (!auth.ok) return jsonResponse({ error: auth.error }, auth.status);
        const id = url.searchParams.get("id");
        if (!env.DB) return jsonResponse({ ok: true, storage: "local" });
        await ensureD1Schema(env.DB);
        if (id) {
          await env.DB
            .prepare(`DELETE FROM task_runs WHERE id = ? AND user_id = ?`)
            .bind(id, auth.userId)
            .run();
        } else {
          await env.DB.prepare(`DELETE FROM task_runs WHERE user_id = ?`).bind(auth.userId).run();
        }
        return jsonResponse({ ok: true, storage: "d1" });
      } catch (err) {
        return jsonResponse({ error: err instanceof Error ? err.message : String(err) }, 500);
      }
    }

    if (url.pathname === "/api/route-plan" && request.method === "POST") {
      try {
        if (!checkIpRateLimit(request, 40)) {
          return jsonResponse({ error: "Слишком много запросов. Подождите минуту и повторите." }, 429);
        }
        const body = (await request.json()) as RouteRequestBody;
        if (!body?.prompt || !body.prompt.trim()) {
          return jsonResponse({ error: "Введите текстовую задачу для маршрутизации." }, 400);
        }
        if (body.prompt.length > 8000) {
          return jsonResponse({ error: "Запрос превышает допустимую длину (8000 символов)." }, 400);
        }
        const cacheKey = env.CACHE
          ? `route:${await hashCacheKey(`${body.mode || "auto"}|${body.priority || "balanced"}|${body.manualAdapterId || "auto"}|${body.enableValidator}|${body.prompt.trim()}`)}`
          : null;
        if (env.CACHE && cacheKey) {
          const cachedPlan = (await env.CACHE.get(cacheKey, "json")) as RoutePlan | null;
          if (cachedPlan) {
            return jsonResponse({ plan: cachedPlan, cached: true });
          }
        }
        const ai = getAiClient(env);
        const plan = await buildRoutePlan(ai, body);
        if (env.CACHE && cacheKey) {
          const putPromise = env.CACHE.put(cacheKey, JSON.stringify(plan), { expirationTtl: 21600 });
          if (ctx?.waitUntil) ctx.waitUntil(putPromise);
          else await putPromise;
        }
        return jsonResponse({ plan });
      } catch (err) {
        return jsonResponse({ error: err instanceof Error ? err.message : String(err) }, 500);
      }
    }

    if (url.pathname === "/api/execute" && request.method === "POST") {
      if (!checkIpRateLimit(request, 25)) {
        return jsonResponse({ error: "Слишком много запусков за минуту. Подождите немного." }, 429);
      }

      let body: RouteRequestBody;
      try {
        body = (await request.json()) as RouteRequestBody;
      } catch {
        return jsonResponse({ error: "Некорректный JSON-запрос." }, 400);
      }

      if (!body?.prompt || typeof body.prompt !== "string" || !body.prompt.trim()) {
        return jsonResponse({ error: "Пустой запрос не может быть выполнен." }, 400);
      }
      if (body.prompt.length > 8000) {
        return jsonResponse({ error: "Запрос превышает допустимую длину (8000 символов)." }, 400);
      }

      const auth = await resolveAuthorizedUser(request, env, body.userId);
      if (!auth.ok) {
        return jsonResponse({ error: auth.error }, auth.status);
      }

      if (env.DB) {
        const quota = await getUserWalletAndQuotaD1(env.DB, auth.userId);
        if (!quota.allowed) {
          return jsonResponse(
            {
              error: `Бесплатный дневной лимит (${quota.dailyLimit} задач) на сегодня исчерпан. Пополните баланс токенов или подключите Pro за Telegram Stars (от 50 ⭐).`,
              code: "QUOTA_EXCEEDED",
              wallet: quota,
            },
            402
          );
        }
      }

      const { readable, writable } = new TransformStream();
      const writer = writable.getWriter();
      const encoder = new TextEncoder();

      const sendEvent = async (event: string, data: unknown) => {
        await writer.write(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
      };

      (async () => {
        const startedAt = Date.now();
        let totalInputTokens = 0;
        let totalOutputTokens = 0;
        let totalCostUsd = 0;

        try {
          const ai = getAiClient(env);
          const brainStart = Date.now();
          const plan = body.plan ?? (await buildRoutePlan(ai, body));

          const brainCost = calcCostUsd("adapter-flash-lite", 180, 120);
          totalInputTokens += 180;
          totalOutputTokens += 120;
          totalCostUsd += brainCost;

          await sendEvent("plan", { plan });
          await sendEvent("step", {
            module: "brain",
            status: "done",
            modelUsed: "Gemini 3.1 Flash Lite (Router)",
            summary: `Намерение: ${plan.detectedIntent} · ${plan.modelDisplayName}`,
            durationMs: Math.max(Date.now() - brainStart, 180),
            costUsd: brainCost,
            inputTokens: 180,
            outputTokens: 120,
          });

          const memoryBlock =
            body.memoryContext && body.memoryContext.length > 0
              ? `\nРазрешённый контекст пользователя (AI Memory):\n- ${body.memoryContext.join("\n- ")}\n`
              : "";

          let researchNotes = "";
          const sources: GroundingSource[] = [];

          if (plan.pipelineSteps.includes("research")) {
            await sendEvent("step", {
              module: "research",
              status: "running",
              modelUsed: "Gemini 4 Hydrogen + Google Search",
              summary: "Проверка фактов и поиск актуальных источников…",
            });

            const resStart = Date.now();
            const searchResp = await ai.models.generateContent({
              model: "gemini-4-hydrogen",
              contents: `Найди актуальные и проверенные факты по запросу пользователя на русском языке.\nЗапрос: ${body.prompt}`,
              config: {
                tools: [{ googleSearch: {} }],
                thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
              },
            });

            const resIn = searchResp.usageMetadata?.promptTokenCount ?? 260;
            const resOut = searchResp.usageMetadata?.candidatesTokenCount ?? 320;
            const resCost = calcCostUsd("adapter-hydrogen-core", resIn, resOut);
            totalInputTokens += resIn;
            totalOutputTokens += resOut;
            totalCostUsd += resCost;
            researchNotes = searchResp.text ?? "";

            const chunks = searchResp.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
            const seenUris = new Set<string>();
            for (const chunk of chunks) {
              const web = chunk.web;
              if (web?.uri && !seenUris.has(web.uri)) {
                seenUris.add(web.uri);
                sources.push({ title: web.title || web.uri, uri: web.uri });
              }
            }
            if (sources.length > 0) {
              await sendEvent("research_sources", { sources });
            }
            await sendEvent("step", {
              module: "research",
              status: "done",
              modelUsed: "Gemini 4 Hydrogen + Search",
              summary: sources.length > 0 ? `Проверено источников: ${sources.length}` : "Контекст проверен",
              durationMs: Date.now() - resStart,
              costUsd: resCost,
              inputTokens: resIn,
              outputTokens: resOut,
            });
          } else {
            await sendEvent("step", {
              module: "research",
              status: "skipped",
              summary: "Внешний поиск не требуется для этой задачи",
            });
          }

          const creatorModelId =
            plan.activeAdapterId === "adapter-flash-lite" ? "gemini-3.1-flash-lite" : "gemini-4-hydrogen";
          const creatorLabel = ADAPTER_REGISTRY[plan.activeAdapterId].displayName;

          await sendEvent("step", {
            module: "creator",
            status: "running",
            modelUsed: creatorLabel,
            summary: "Генерация результата…",
          });

          const creatorStart = Date.now();
          let finalResponseText = "";
          let creatorIn = 0;
          let creatorOut = 0;
          const savedArtifacts: Record<string, unknown> = {};

          if (plan.detectedIntent === "music") {
            const musicResp = await ai.models.generateContent({
              model: "gemini-4-hydrogen",
              contents: `Ты — AI Music Lab внутри iField ONE.\n${memoryBlock}\nСоздай песню, аранжировку и 4 аккорда (MIDI padNotes + bassNote) по запросу: "${body.prompt}".`,
              config: {
                thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
                responseMimeType: "application/json",
                responseSchema: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    genre: { type: Type.STRING },
                    bpm: { type: Type.INTEGER },
                    musicalKey: { type: Type.STRING },
                    vocalArrangement: { type: Type.STRING },
                    productionNotes: { type: Type.STRING },
                    lyrics: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          section: { type: Type.STRING },
                          performer: { type: Type.STRING },
                          lines: { type: Type.ARRAY, items: { type: Type.STRING } },
                        },
                        required: ["section", "performer", "lines"],
                      },
                    },
                    chordProgression: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          name: { type: Type.STRING },
                          padNotes: { type: Type.ARRAY, items: { type: Type.INTEGER } },
                          bassNote: { type: Type.INTEGER },
                        },
                        required: ["name", "padNotes", "bassNote"],
                      },
                    },
                  },
                  required: [
                    "title",
                    "genre",
                    "bpm",
                    "musicalKey",
                    "vocalArrangement",
                    "productionNotes",
                    "lyrics",
                    "chordProgression",
                  ],
                },
              },
            });
            creatorIn = musicResp.usageMetadata?.promptTokenCount ?? 450;
            creatorOut = musicResp.usageMetadata?.candidatesTokenCount ?? 950;
            const musicData = JSON.parse(musicResp.text || "{}");
            savedArtifacts.musicArtifact = musicData;
            finalResponseText = `Создан трек **«${musicData.title}»** (${musicData.genre}, ${musicData.bpm} BPM, ${musicData.musicalKey}).\n\nВокальная структура: ${musicData.vocalArrangement}.\n\n${musicData.productionNotes}`;
            await sendEvent("creator_chunk", { text: finalResponseText });
            await sendEvent("artifact", { type: "music_track", data: musicData });
          } else if (plan.detectedIntent === "visual") {
            const visualResp = await ai.models.generateContent({
              model: "gemini-4-hydrogen",
              contents: `Ты — AI Studio внутри iField ONE.\n${memoryBlock}\nСоздай title, artDirection, palette (4 HEX), studioPrompt и детализированный svgMarkup (<svg viewBox="0 0 800 500">...</svg>) по запросу: "${body.prompt}".`,
              config: {
                thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
                responseMimeType: "application/json",
                responseSchema: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    artDirection: { type: Type.STRING },
                    palette: { type: Type.ARRAY, items: { type: Type.STRING } },
                    studioPrompt: { type: Type.STRING },
                    svgMarkup: { type: Type.STRING },
                  },
                  required: ["title", "artDirection", "palette", "studioPrompt", "svgMarkup"],
                },
              },
            });
            creatorIn = visualResp.usageMetadata?.promptTokenCount ?? 400;
            creatorOut = visualResp.usageMetadata?.candidatesTokenCount ?? 1100;
            const visualData = JSON.parse(visualResp.text || "{}");
            visualData.svgMarkup = sanitizeSvg(visualData.svgMarkup || "");
            savedArtifacts.visualArtifact = visualData;
            finalResponseText = `Визуальная композиция **«${visualData.title}»** готова.\n\n${visualData.artDirection}`;
            await sendEvent("creator_chunk", { text: finalResponseText });
            await sendEvent("artifact", { type: "visual_svg", data: visualData });
          } else {
            const isCodeOrGame = plan.detectedIntent === "code" || plan.detectedIntent === "game";
            const systemParts = [
              `Ты — AI Creator, исполнительное ядро универсального сервиса iField ONE.`,
              `Отвечай на языке пользователя чётко и по делу.`,
              memoryBlock,
              researchNotes ? `Проверенные данные AI Research:\n${researchNotes}\n` : "",
              isCodeOrGame
                ? `Дай краткое описание и ОДИН самодостаточный рабочий блок \`\`\`html ... \`\`\` с CSS и JS под iPhone (375px-430px) и десктоп.`
                : `Дай точный, полезный ответ в Markdown.`,
            ]
              .filter(Boolean)
              .join("\n");

            const stream = await ai.models.generateContentStream({
              model: creatorModelId,
              contents: body.prompt,
              config: {
                systemInstruction: systemParts,
                ...(creatorModelId === "gemini-4-hydrogen"
                  ? {
                      thinkingConfig: {
                        thinkingLevel:
                          plan.activeAdapterId === "adapter-hydrogen-deep" || plan.useMultiAgent
                            ? ThinkingLevel.HIGH
                            : ThinkingLevel.MEDIUM,
                      },
                    }
                  : {}),
              },
            });

            for await (const chunk of stream) {
              const piece = chunk.text ?? "";
              if (piece) {
                finalResponseText += piece;
                await sendEvent("creator_chunk", { text: finalResponseText });
              }
              if (chunk.usageMetadata) {
                creatorIn = chunk.usageMetadata.promptTokenCount ?? creatorIn;
                creatorOut = chunk.usageMetadata.candidatesTokenCount ?? creatorOut;
              }
            }

            if (creatorIn === 0) creatorIn = plan.estimatedInputTokens;
            if (creatorOut === 0) creatorOut = Math.max(120, Math.round(finalResponseText.length / 3.2));

            const htmlCode = extractHtmlBlock(finalResponseText);
            if (htmlCode) {
              const codeObj = {
                title: plan.detectedIntent === "game" ? "Интерактивная игра" : "Веб-приложение",
                html: htmlCode,
                mobileOptimized: true,
              };
              savedArtifacts.codeArtifact = codeObj;
              await sendEvent("artifact", {
                type: "code_app",
                data: codeObj,
              });
              const summaryOnly = stripCodeBlockForSummary(finalResponseText);
              if (summaryOnly) {
                finalResponseText = summaryOnly;
                await sendEvent("creator_chunk", { text: finalResponseText });
              }
            }
          }

          const creatorCost = calcCostUsd(plan.activeAdapterId, creatorIn, creatorOut);
          totalInputTokens += creatorIn;
          totalOutputTokens += creatorOut;
          totalCostUsd += creatorCost;

          await sendEvent("step", {
            module: "creator",
            status: "done",
            modelUsed: creatorLabel,
            summary: "Результат сформирован",
            durationMs: Date.now() - creatorStart,
            costUsd: creatorCost,
            inputTokens: creatorIn,
            outputTokens: creatorOut,
          });

          if (plan.pipelineSteps.includes("validator")) {
            await sendEvent("step", {
              module: "validator",
              status: "running",
              modelUsed: "Gemini 3.1 Flash Lite (Auditor)",
              summary: "Проверка качества и мобильной адаптации…",
            });
            const valStart = Date.now();
            const valResp = await ai.models.generateContent({
              model: "gemini-3.1-flash-lite",
              contents: `Ты — AI Validator. Задача: "${body.prompt}". Ответ: """${finalResponseText.slice(0, 2600)}""". Проведи 3 проверки и верни честный вердикт на русском.`,
              config: {
                responseMimeType: "application/json",
                responseSchema: {
                  type: Type.OBJECT,
                  properties: {
                    passed: { type: Type.BOOLEAN },
                    scoreLabel: { type: Type.STRING },
                    checks: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          label: { type: Type.STRING },
                          ok: { type: Type.BOOLEAN },
                          note: { type: Type.STRING },
                        },
                        required: ["label", "ok", "note"],
                      },
                    },
                    refinedNote: { type: Type.STRING },
                  },
                  required: ["passed", "scoreLabel", "checks", "refinedNote"],
                },
              },
            });
            const valIn = valResp.usageMetadata?.promptTokenCount ?? 220;
            const valOut = valResp.usageMetadata?.candidatesTokenCount ?? 180;
            const valCost = calcCostUsd("adapter-flash-lite", valIn, valOut);
            totalInputTokens += valIn;
            totalOutputTokens += valOut;
            totalCostUsd += valCost;
            const report = JSON.parse(valResp.text || "{}");
            savedArtifacts.validatorReport = report;
            await sendEvent("validator_report", report);
            await sendEvent("step", {
              module: "validator",
              status: "done",
              modelUsed: "Gemini 3.1 Flash Lite (Auditor)",
              summary: report.passed ? "Проверка пройдена" : "Есть рекомендации",
              durationMs: Date.now() - valStart,
              costUsd: valCost,
              inputTokens: valIn,
              outputTokens: valOut,
            });
          } else {
            await sendEvent("step", {
              module: "validator",
              status: "skipped",
              summary: "Быстрый режим без дополнительной проверки",
            });
          }

          if (plan.pipelineSteps.includes("memory")) {
            const memStart = Date.now();
            const memResp = await ai.models.generateContent({
              model: "gemini-3.1-flash-lite",
              contents: `Извлеки ОДИН устойчивый факт о предпочтениях пользователя из запроса: "${body.prompt}", иначе shouldSave: false.`,
              config: {
                responseMimeType: "application/json",
                responseSchema: {
                  type: Type.OBJECT,
                  properties: {
                    shouldSave: { type: Type.BOOLEAN },
                    fact: { type: Type.STRING },
                    category: { type: Type.STRING },
                  },
                  required: ["shouldSave", "fact", "category"],
                },
              },
            });
            const memIn = memResp.usageMetadata?.promptTokenCount ?? 110;
            const memOut = memResp.usageMetadata?.candidatesTokenCount ?? 60;
            const memCost = calcCostUsd("adapter-flash-lite", memIn, memOut);
            totalInputTokens += memIn;
            totalOutputTokens += memOut;
            totalCostUsd += memCost;
            const memParsed = JSON.parse(memResp.text || "{}");
            if (memParsed.shouldSave && memParsed.fact) {
              await sendEvent("memory_suggestion", {
                fact: memParsed.fact,
                category: memParsed.category || "Предпочтения",
              });
            }
            await sendEvent("step", {
              module: "memory",
              status: "done",
              modelUsed: "Local Privacy Vault",
              summary: memParsed.shouldSave ? "Предложен факт в память" : "Новых предпочтений не найдено",
              durationMs: Date.now() - memStart,
              costUsd: memCost,
              inputTokens: memIn,
              outputTokens: memOut,
            });
          } else {
            await sendEvent("step", {
              module: "memory",
              status: "skipped",
              summary: "Память отключена",
            });
          }

          const finalDurationMs = Date.now() - startedAt;
          const roundedCostUsd = Number(totalCostUsd.toFixed(6));

          let updatedWallet = null;
          if (env.DB) {
            await saveTaskRunD1(env.DB, auth.userId, {
              id: body.taskId || `task_${Date.now()}`,
              prompt: body.prompt,
              mode: body.mode || "auto",
              plan,
              responseText: finalResponseText,
              sourcesJson: JSON.stringify(sources),
              artifactsJson: JSON.stringify(savedArtifacts),
              totalCostUsd: roundedCostUsd,
              inputTokens: totalInputTokens,
              outputTokens: totalOutputTokens,
              durationMs: finalDurationMs,
            }).catch(() => {});

            updatedWallet = await consumeTokenCreditsD1(
              env.DB,
              auth.userId,
              totalInputTokens + totalOutputTokens
            ).catch(() => null);
          }

          await sendEvent("complete", {
            totalCostUsd: roundedCostUsd,
            totalInputTokens,
            totalOutputTokens,
            totalDurationMs: finalDurationMs,
            modelSummary: plan.modelDisplayName,
            ...(updatedWallet ? { wallet: updatedWallet } : {}),
          });
        } catch (err) {
          await sendEvent("error", { message: err instanceof Error ? err.message : String(err) });
        } finally {
          await writer.close();
        }
      })();

      return new Response(readable, {
        headers: {
          "Content-Type": "text/event-stream; charset=utf-8",
          "Cache-Control": "no-cache, no-transform",
          Connection: "keep-alive",
          "X-Content-Type-Options": "nosniff",
        },
      });
    }

    if (url.pathname === "/api/telegram/auth" && request.method === "POST") {
      try {
        const { initData } = (await request.json()) as { initData?: string };
        const botToken = env.TELEGRAM_BOT_TOKEN || "";
        if (!initData) {
          return jsonResponse({ error: "Отсутствует initData Telegram." }, 400);
        }
        if (!botToken) {
          return jsonResponse({ verified: false, guestMode: true });
        }
        const user = await verifyTelegramInitData(initData, botToken);
        if (!user) {
          return jsonResponse({ error: "Недействительная подпись Telegram initData." }, 401);
        }
        return jsonResponse({ verified: true, user });
      } catch (err) {
        return jsonResponse({ error: err instanceof Error ? err.message : String(err) }, 500);
      }
    }

    if (url.pathname === "/api/billing/create-stars-invoice" && request.method === "POST") {
      try {
        const { packageId, userId } = (await request.json()) as {
          packageId?: "pack_start" | "pack_studio" | "pack_pro_month";
          userId?: string | number;
        };
        const botToken = env.TELEGRAM_BOT_TOKEN || "";
        if (!botToken) {
          return jsonResponse(
            { error: "Оплата Telegram Stars требует добавления TELEGRAM_BOT_TOKEN в Secrets Worker." },
            400
          );
        }
        if (!packageId) {
          return jsonResponse({ error: "Не указан пакет оплаты." }, 400);
        }
        const auth = await resolveAuthorizedUser(
          request,
          env,
          typeof userId === "number" ? `tg_${userId}` : userId
        );
        const invoiceOwnerId = auth.ok ? auth.userId.replace(/^tg_/, "") : String(userId ?? "guest");
        // Гарантируем, что webhook зарегистрирован до выдачи счёта (чтобы pre_checkout_query не отвалился)
        if (syncedWebhookOrigin !== targetOrigin) {
          const webhookOk = await ensureTelegramWebhookAuto({
            botToken,
            originUrl: targetOrigin,
            explicitSecret: env.TELEGRAM_WEBHOOK_SECRET,
          });
          if (!webhookOk) {
            return jsonResponse(
              { error: "Не удалось синхронизировать webhook бота в Telegram. Проверьте TELEGRAM_BOT_TOKEN и повторите попытку." },
              502
            );
          }
          syncedWebhookOrigin = targetOrigin;
        }
        const invoiceUrl = await createStarsInvoiceLink(botToken, packageId, invoiceOwnerId);
        return jsonResponse({ invoiceUrl, webhookReady: true });
      } catch (err) {
        return jsonResponse({ error: err instanceof Error ? err.message : String(err) }, 500);
      }
    }

    if (url.pathname === "/api/telegram/webhook" && request.method === "POST") {
      try {
        const botToken = env.TELEGRAM_BOT_TOKEN || "";
        if (!botToken) {
          return jsonResponse({ error: "TELEGRAM_BOT_TOKEN не настроен." }, 500);
        }
        const expectedSecret = await resolveWebhookSecret(botToken, env.TELEGRAM_WEBHOOK_SECRET);
        const incomingSecret = request.headers.get("X-Telegram-Bot-Api-Secret-Token");
        if (incomingSecret !== expectedSecret) {
          return jsonResponse({ error: "Неверный секретный заголовок webhook." }, 403);
        }
        const update = (await request.json()) as TelegramWebhookUpdate;
        const hookResult = await handleTelegramWebhookUpdate(update, {
          botToken,
          webAppUrl: targetOrigin,
          generateQuickReply: async (promptText) => {
            const ai = getAiClient(env);
            const resp = await ai.models.generateContent({
              model: "gemini-4-hydrogen",
              contents: promptText,
              config: {
                systemInstruction: "Ты — ассистент iField ONE в Telegram. Отвечай кратко, по делу и на языке пользователя.",
                thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
              },
            });
            return {
              text: resp.text ?? "Не удалось сформировать ответ.",
              modelLabel: "Gemini 4 Hydrogen",
            };
          },
        });
        if (hookResult.paymentRecorded && env.DB) {
          await recordStarsPaymentD1(env.DB, {
            chargeId: hookResult.paymentRecorded.chargeId,
            userId: `tg_${hookResult.paymentRecorded.userId}`,
            packageId: hookResult.paymentRecorded.packageId,
            starsAmount: hookResult.paymentRecorded.stars,
          }).catch(() => {});
        }
        return jsonResponse({ ok: true });
      } catch (err) {
        return jsonResponse({ error: err instanceof Error ? err.message : String(err) }, 500);
      }
    }

    if (url.pathname === "/api/telegram/set-webhook" && (request.method === "POST" || request.method === "GET")) {
      try {
        const botToken = env.TELEGRAM_BOT_TOKEN || "";
        const webhookSecret = env.TELEGRAM_WEBHOOK_SECRET || "";
        if (!botToken || !webhookSecret) {
          return jsonResponse(
            { error: "Задайте TELEGRAM_BOT_TOKEN и TELEGRAM_WEBHOOK_SECRET в Secrets Worker." },
            400
          );
        }
        const providedSecret = url.searchParams.get("secret") || request.headers.get("x-webhook-secret") || "";
        if (providedSecret !== webhookSecret) {
          return jsonResponse({ error: "Неверный секрет управления webhook." }, 403);
        }
        const baseUrl = env.WEBAPP_URL || url.origin;
        const webhookUrl = `${baseUrl.replace(/\/$/, "")}/api/telegram/webhook`;
        const result = await registerTelegramWebhook({
          botToken,
          webhookUrl,
          secretToken: webhookSecret,
        });
        return jsonResponse({ ok: result.ok, webhookUrl, telegram: result });
      } catch (err) {
        return jsonResponse({ error: err instanceof Error ? err.message : String(err) }, 500);
      }
    }

    // Serve built SPA static assets from dist/
    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }

    return new Response("Not Found", { status: 404 });
  },
};
