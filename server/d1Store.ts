import type { MemoryItem, RoutePlan, TaskRunRecord, UserWallet } from "../src/types.ts";

export interface D1PreparedStatementMinimal {
  bind: (...values: unknown[]) => D1PreparedStatementMinimal;
  first: <T = Record<string, unknown>>(colName?: string) => Promise<T | null>;
  all: <T = Record<string, unknown>>() => Promise<{ results?: T[] }>;
  run: () => Promise<{ success: boolean }>;
}

export interface D1DatabaseMinimal {
  prepare: (query: string) => D1PreparedStatementMinimal;
  batch: (statements: D1PreparedStatementMinimal[]) => Promise<unknown[]>;
}

export interface KVNamespaceMinimal {
  get: (key: string, type?: "text" | "json") => Promise<unknown>;
  put: (key: string, value: string, options?: { expirationTtl?: number }) => Promise<void>;
}

let d1SchemaInitialized = false;

export async function ensureD1Schema(db: D1DatabaseMinimal): Promise<void> {
  if (d1SchemaInitialized) return;
  await db.batch([
    db.prepare(
      `CREATE TABLE IF NOT EXISTS task_runs (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL DEFAULT 'guest',
        prompt TEXT NOT NULL,
        mode TEXT NOT NULL,
        plan_json TEXT NOT NULL,
        response_text TEXT NOT NULL,
        sources_json TEXT NOT NULL DEFAULT '[]',
        artifacts_json TEXT NOT NULL DEFAULT '{}',
        total_cost_usd REAL NOT NULL DEFAULT 0,
        input_tokens INTEGER NOT NULL DEFAULT 0,
        output_tokens INTEGER NOT NULL DEFAULT 0,
        duration_ms INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      )`
    ),
    db.prepare(
      `CREATE TABLE IF NOT EXISTS user_memory (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL DEFAULT 'guest',
        fact TEXT NOT NULL,
        category TEXT NOT NULL,
        enabled INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL
      )`
    ),
    db.prepare(
      `CREATE TABLE IF NOT EXISTS star_payments (
        charge_id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        package_id TEXT NOT NULL,
        stars_amount INTEGER NOT NULL,
        credits_added INTEGER NOT NULL DEFAULT 0,
        grants_pro INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      )`
    ),
    db.prepare(
      `CREATE TABLE IF NOT EXISTS user_wallets (
        user_id TEXT PRIMARY KEY,
        token_credits INTEGER NOT NULL DEFAULT 0,
        is_pro INTEGER NOT NULL DEFAULT 0,
        pro_expires_at TEXT,
        updated_at TEXT NOT NULL
      )`
    ),
    db.prepare(
      `CREATE INDEX IF NOT EXISTS idx_task_runs_user ON task_runs(user_id, created_at DESC)`
    ),
    db.prepare(
      `CREATE INDEX IF NOT EXISTS idx_user_memory_user ON user_memory(user_id, created_at DESC)`
    ),
  ]);
  await db
    .prepare(`ALTER TABLE task_runs ADD COLUMN artifacts_json TEXT NOT NULL DEFAULT '{}'`)
    .run()
    .catch(() => {});
  d1SchemaInitialized = true;
}

export async function saveTaskRunD1(
  db: D1DatabaseMinimal,
  userId: string,
  task: {
    id: string;
    prompt: string;
    mode: string;
    plan: RoutePlan;
    responseText: string;
    sourcesJson: string;
    artifactsJson?: string;
    totalCostUsd: number;
    inputTokens: number;
    outputTokens: number;
    durationMs: number;
  }
): Promise<void> {
  await ensureD1Schema(db);
  await db
    .prepare(
      `INSERT OR REPLACE INTO task_runs
       (id, user_id, prompt, mode, plan_json, response_text, sources_json, artifacts_json, total_cost_usd, input_tokens, output_tokens, duration_ms, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      task.id,
      userId,
      task.prompt,
      task.mode,
      JSON.stringify(task.plan),
      task.responseText,
      task.sourcesJson,
      task.artifactsJson || "{}",
      task.totalCostUsd,
      task.inputTokens,
      task.outputTokens,
      task.durationMs,
      new Date().toISOString()
    )
    .run();
}

export const FREE_DAILY_TASK_LIMIT = 15;

export async function getUserWalletAndQuotaD1(
  db: D1DatabaseMinimal,
  userId: string
): Promise<UserWallet & { allowed: boolean }> {
  await ensureD1Schema(db);

  const walletRow = await db
    .prepare(`SELECT user_id, token_credits, is_pro, pro_expires_at FROM user_wallets WHERE user_id = ?`)
    .bind(userId)
    .first<{
      user_id: string;
      token_credits: number;
      is_pro: number;
      pro_expires_at: string | null;
    }>();

  const todayUtcPrefix = new Date().toISOString().slice(0, 10);
  const countRow = await db
    .prepare(`SELECT COUNT(*) AS cnt FROM task_runs WHERE user_id = ? AND created_at >= ?`)
    .bind(userId, `${todayUtcPrefix}T00:00:00.000Z`)
    .first<{ cnt: number }>();

  const dailyUsed = Number(countRow?.cnt ?? 0);
  const nowMs = Date.now();
  const proExpiresMs = walletRow?.pro_expires_at ? Date.parse(walletRow.pro_expires_at) : NaN;
  const isProActive = Boolean(
    walletRow &&
      walletRow.is_pro === 1 &&
      (!walletRow.pro_expires_at || (Number.isFinite(proExpiresMs) && proExpiresMs > nowMs))
  );
  const tokenCredits = Math.max(0, Number(walletRow?.token_credits ?? 0));
  const allowed = isProActive || tokenCredits > 0 || dailyUsed < FREE_DAILY_TASK_LIMIT;

  return {
    userId,
    tokenCredits,
    isPro: isProActive,
    proExpiresAt: walletRow?.pro_expires_at ?? null,
    dailyUsed,
    dailyLimit: FREE_DAILY_TASK_LIMIT,
    allowed,
  };
}

export async function consumeTokenCreditsD1(
  db: D1DatabaseMinimal,
  userId: string,
  spentTokens: number
): Promise<UserWallet> {
  await ensureD1Schema(db);
  const current = await getUserWalletAndQuotaD1(db, userId);

  if (!current.isPro && current.tokenCredits > 0 && spentTokens > 0) {
    const deduct = Math.max(1, Math.round(spentTokens));
    await db
      .prepare(
        `UPDATE user_wallets
         SET token_credits = MAX(0, token_credits - ?), updated_at = ?
         WHERE user_id = ?`
      )
      .bind(deduct, new Date().toISOString(), userId)
      .run();
  }

  const updated = await getUserWalletAndQuotaD1(db, userId);
  return {
    userId: updated.userId,
    tokenCredits: updated.tokenCredits,
    isPro: updated.isPro,
    proExpiresAt: updated.proExpiresAt,
    dailyUsed: updated.dailyUsed,
    dailyLimit: updated.dailyLimit,
  };
}

export async function loadUserStateD1(
  db: D1DatabaseMinimal,
  userId: string
): Promise<{ history: TaskRunRecord[]; memories: MemoryItem[]; wallet: UserWallet }> {
  await ensureD1Schema(db);

  const taskRows = await db
    .prepare(
      `SELECT id, prompt, mode, plan_json, response_text, sources_json, artifacts_json, total_cost_usd, input_tokens, output_tokens, duration_ms, created_at
       FROM task_runs WHERE user_id = ? ORDER BY created_at DESC LIMIT 15`
    )
    .bind(userId)
    .all<{
      id: string;
      prompt: string;
      mode: string;
      plan_json: string;
      response_text: string;
      sources_json: string;
      artifacts_json?: string;
      total_cost_usd: number;
      input_tokens: number;
      output_tokens: number;
      duration_ms: number;
      created_at: string;
    }>();

  const history: TaskRunRecord[] = (taskRows.results ?? []).map((r) => {
    const plan = JSON.parse(r.plan_json) as RoutePlan;
    let artifacts: {
      codeArtifact?: TaskRunRecord["codeArtifact"];
      musicArtifact?: TaskRunRecord["musicArtifact"];
      visualArtifact?: TaskRunRecord["visualArtifact"];
      validatorReport?: TaskRunRecord["validatorReport"];
    } = {};
    try {
      if (r.artifacts_json) {
        artifacts = JSON.parse(r.artifacts_json);
      }
    } catch {
      artifacts = {};
    }

    return {
      id: r.id,
      prompt: r.prompt,
      mode: r.mode as TaskRunRecord["mode"],
      createdAt: r.created_at,
      plan,
      modules: {
        brain: { module: "brain", status: "done", summary: plan.modelDisplayName },
        research: {
          module: "research",
          status: plan.pipelineSteps.includes("research") ? "done" : "skipped",
        },
        creator: { module: "creator", status: "done", summary: "Сохранено в D1" },
        validator: {
          module: "validator",
          status: plan.pipelineSteps.includes("validator") ? "done" : "skipped",
        },
        memory: {
          module: "memory",
          status: plan.pipelineSteps.includes("memory") ? "done" : "skipped",
        },
      },
      responseText: r.response_text,
      sources: JSON.parse(r.sources_json || "[]"),
      codeArtifact: artifacts.codeArtifact,
      musicArtifact: artifacts.musicArtifact,
      visualArtifact: artifacts.visualArtifact,
      validatorReport: artifacts.validatorReport,
      totalCostUsd: r.total_cost_usd,
      totalInputTokens: r.input_tokens,
      totalOutputTokens: r.output_tokens,
      totalDurationMs: r.duration_ms,
      isComplete: true,
    };
  });

  const memRows = await db
    .prepare(
      `SELECT id, fact, category, enabled, created_at FROM user_memory WHERE user_id = ? ORDER BY created_at DESC LIMIT 50`
    )
    .bind(userId)
    .all<{
      id: string;
      fact: string;
      category: string;
      enabled: number;
      created_at: string;
    }>();

  const memories: MemoryItem[] = (memRows.results ?? []).map((m) => ({
    id: m.id,
    fact: m.fact,
    category: m.category,
    enabled: m.enabled === 1,
    createdAt: m.created_at,
  }));

  const walletWithQuota = await getUserWalletAndQuotaD1(db, userId);
  const wallet: UserWallet = {
    userId: walletWithQuota.userId,
    tokenCredits: walletWithQuota.tokenCredits,
    isPro: walletWithQuota.isPro,
    proExpiresAt: walletWithQuota.proExpiresAt,
    dailyUsed: walletWithQuota.dailyUsed,
    dailyLimit: walletWithQuota.dailyLimit,
  };

  return { history, memories, wallet };
}

export async function recordStarsPaymentD1(
  db: D1DatabaseMinimal,
  payment: {
    chargeId: string;
    userId: string;
    packageId: string;
    starsAmount: number;
  }
): Promise<void> {
  await ensureD1Schema(db);
  const creditsAdded =
    payment.packageId === "pack_start"
      ? 500_000
      : payment.packageId === "pack_studio"
        ? 2_000_000
        : 0;
  const grantsPro = payment.packageId === "pack_pro_month" ? 1 : 0;
  const nowIso = new Date().toISOString();
  const proExpires =
    grantsPro === 1 ? new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString() : null;

  await db
    .prepare(
      `INSERT OR IGNORE INTO star_payments (charge_id, user_id, package_id, stars_amount, credits_added, grants_pro, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      payment.chargeId,
      payment.userId,
      payment.packageId,
      payment.starsAmount,
      creditsAdded,
      grantsPro,
      nowIso
    )
    .run();

  await db
    .prepare(
      `INSERT INTO user_wallets (user_id, token_credits, is_pro, pro_expires_at, updated_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET
         token_credits = token_credits + excluded.token_credits,
         is_pro = CASE WHEN excluded.is_pro = 1 THEN 1 ELSE is_pro END,
         pro_expires_at = COALESCE(excluded.pro_expires_at, pro_expires_at),
         updated_at = excluded.updated_at`
    )
    .bind(payment.userId, creditsAdded, grantsPro, proExpires, nowIso)
    .run();
}

export async function hashCacheKey(input: string): Promise<string> {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
  return Array.from(new Uint8Array(bytes))
    .slice(0, 12)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}
