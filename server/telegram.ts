import type { StarsPackage, TelegramUserProfile } from "../src/types.ts";

export const SERVER_STARS_PACKAGES: Record<StarsPackage["id"], StarsPackage> = {
  pack_start: {
    id: "pack_start",
    title: "Пакет «Старт»",
    description: "500 000 токенов AI Core (~100 стандартных задач без подписки)",
    starsAmount: 50,
    creditsLabel: "+500K токенов",
    grantsPro: false,
  },
  pack_studio: {
    id: "pack_studio",
    title: "Пакет «Студия»",
    description: "2 000 000 токенов для Music Lab, Game Lab и команды агентов",
    starsAmount: 150,
    creditsLabel: "+2M токенов",
    grantsPro: false,
  },
  pack_pro_month: {
    id: "pack_pro_month",
    title: "Тариф «Pro 30 дней»",
    description: "Все адаптеры моделей, приоритетный маршрутизатор и глубокий аудит",
    starsAmount: 300,
    creditsLabel: "Pro на 30 дней",
    grantsPro: true,
  },
};

function bytesToHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function verifyTelegramInitData(
  initData: string,
  botToken: string
): Promise<TelegramUserProfile | null> {
  if (!initData || !botToken) return null;
  const params = new URLSearchParams(initData);
  const hash = params.get("hash");
  if (!hash) return null;

  params.delete("hash");
  const entries = Array.from(params.entries()).sort(([a], [b]) => a.localeCompare(b));
  const dataCheckString = entries.map(([k, v]) => `${k}=${v}`).join("\n");

  const encoder = new TextEncoder();
  const webAppKey = await crypto.subtle.importKey(
    "raw",
    encoder.encode("WebAppData"),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const secretKeyBytes = await crypto.subtle.sign("HMAC", webAppKey, encoder.encode(botToken));
  const secretKey = await crypto.subtle.importKey(
    "raw",
    secretKeyBytes,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signatureBytes = await crypto.subtle.sign("HMAC", secretKey, encoder.encode(dataCheckString));
  const computedHash = bytesToHex(signatureBytes);

  if (computedHash !== hash) return null;

  const authDateRaw = params.get("auth_date");
  if (authDateRaw) {
    const authTimestamp = Number(authDateRaw);
    const nowSec = Math.floor(Date.now() / 1000);
    if (!Number.isFinite(authTimestamp) || nowSec - authTimestamp > 7 * 24 * 60 * 60) {
      return null;
    }
  }

  const userJson = params.get("user");
  if (!userJson) return null;
  const parsed = JSON.parse(userJson) as {
    id: number;
    first_name?: string;
    username?: string;
  };

  return {
    id: parsed.id,
    firstName: parsed.first_name || "Telegram User",
    username: parsed.username,
    verified: true,
  };
}

export async function callTelegramBotApi<T = unknown>(
  botToken: string,
  method: string,
  payload: Record<string, unknown>
): Promise<{ ok: boolean; result?: T; description?: string }> {
  const resp = await fetch(`https://api.telegram.org/bot${botToken}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return (await resp.json()) as { ok: boolean; result?: T; description?: string };
}

export async function createStarsInvoiceLink(
  botToken: string,
  packageId: StarsPackage["id"],
  userId?: string | number
): Promise<string> {
  const pkg = SERVER_STARS_PACKAGES[packageId];
  if (!pkg) {
    throw new Error("Выбран неизвестный пакет Telegram Stars.");
  }

  const payload = JSON.stringify({
    pkg: pkg.id,
    uid: userId ? String(userId) : "guest",
    ts: Date.now(),
  });

  const result = await callTelegramBotApi<string>(botToken, "createInvoiceLink", {
    title: pkg.title,
    description: pkg.description,
    payload,
    provider_token: "",
    currency: "XTR",
    prices: [{ label: pkg.title, amount: pkg.starsAmount }],
  });

  if (!result.ok || !result.result) {
    throw new Error(result.description || "Не удалось создать счёт Telegram Stars.");
  }
  return result.result;
}

export interface TelegramWebhookUpdate {
  pre_checkout_query?: {
    id: string;
    from: { id: number; first_name?: string; username?: string };
    currency: string;
    total_amount: number;
    invoice_payload: string;
  };
  message?: {
    message_id: number;
    chat: { id: number };
    from?: { id: number; first_name?: string; username?: string };
    text?: string;
    successful_payment?: {
      currency: string;
      total_amount: number;
      invoice_payload: string;
      telegram_payment_charge_id: string;
    };
  };
  callback_query?: {
    id: string;
    from: { id: number; first_name?: string; username?: string };
    message?: { chat: { id: number } };
    data?: string;
  };
}

export async function handleTelegramWebhookUpdate(
  update: TelegramWebhookUpdate,
  opts: {
    botToken: string;
    webAppUrl?: string;
    generateQuickReply: (prompt: string) => Promise<{ text: string; modelLabel: string }>;
  }
): Promise<{ handled: boolean; paymentRecorded?: { userId: number; packageId: string; stars: number; chargeId: string } }> {
  const { botToken, webAppUrl, generateQuickReply } = opts;

  // 1. Pre-checkout validation for Telegram Stars (XTR)
  if (update.pre_checkout_query) {
    const query = update.pre_checkout_query;
    let isValid = false;
    try {
      const parsed = JSON.parse(query.invoice_payload) as { pkg?: StarsPackage["id"] };
      const pkg = parsed.pkg ? SERVER_STARS_PACKAGES[parsed.pkg] : undefined;
      isValid = Boolean(pkg && query.currency === "XTR" && query.total_amount === pkg.starsAmount);
    } catch {
      isValid = false;
    }

    await callTelegramBotApi(botToken, "answerPreCheckoutQuery", {
      pre_checkout_query_id: query.id,
      ok: isValid,
      ...(isValid ? {} : { error_message: "Пакет оплаты не найден или сумма изменилась." }),
    });
    return { handled: true };
  }

  // 2. Successful payment in Telegram Stars
  if (update.message?.successful_payment) {
    const payment = update.message.successful_payment;
    const chatId = update.message.chat.id;
    let packageId = "pack_start";
    let title = "Пакет iField ONE";
    try {
      const parsed = JSON.parse(payment.invoice_payload) as { pkg?: StarsPackage["id"] };
      if (parsed.pkg && SERVER_STARS_PACKAGES[parsed.pkg]) {
        packageId = parsed.pkg;
        title = SERVER_STARS_PACKAGES[parsed.pkg].title;
      }
    } catch {
      // keep fallback
    }

    await callTelegramBotApi(botToken, "sendMessage", {
      chat_id: chatId,
      text: `Оплата принята: ${title} (${payment.total_amount} ⭐).\nID транзакции: ${payment.telegram_payment_charge_id}\nБаланс обновлён — можете продолжать работу в iField ONE.`,
    });

    return {
      handled: true,
      paymentRecorded: {
        userId: update.message.from?.id ?? chatId,
        packageId,
        stars: payment.total_amount,
        chargeId: payment.telegram_payment_charge_id,
      },
    };
  }

  // 3. Inline callback to send Stars invoice directly in chat
  if (update.callback_query?.data?.startsWith("buy_stars:")) {
    const pkgId = update.callback_query.data.replace("buy_stars:", "") as StarsPackage["id"];
    const pkg = SERVER_STARS_PACKAGES[pkgId];
    const chatId = update.callback_query.message?.chat.id ?? update.callback_query.from.id;

    await callTelegramBotApi(botToken, "answerCallbackQuery", {
      callback_query_id: update.callback_query.id,
    });

    if (pkg) {
      await callTelegramBotApi(botToken, "sendInvoice", {
        chat_id: chatId,
        title: pkg.title,
        description: pkg.description,
        payload: JSON.stringify({ pkg: pkg.id, uid: String(chatId), ts: Date.now() }),
        provider_token: "",
        currency: "XTR",
        prices: [{ label: pkg.title, amount: pkg.starsAmount }],
      });
    }
    return { handled: true };
  }

  // 4. Bot commands & direct AI prompts
  const text = update.message?.text?.trim();
  const chatId = update.message?.chat.id;
  if (!text || !chatId) return { handled: false };

  if (text === "/start") {
    const keyboard: Array<Array<Record<string, unknown>>> = [];
    if (webAppUrl) {
      keyboard.push([{ text: "Открыть iField ONE", web_app: { url: webAppUrl } }]);
    }
    keyboard.push([
      { text: "Старт · 50 ⭐", callback_data: "buy_stars:pack_start" },
      { text: "Студия · 150 ⭐", callback_data: "buy_stars:pack_studio" },
    ]);
    keyboard.push([{ text: "Pro 30 дней · 300 ⭐", callback_data: "buy_stars:pack_pro_month" }]);

    await callTelegramBotApi(botToken, "sendMessage", {
      chat_id: chatId,
      text: "iField ONE — One interface. Many intelligences. One result.\n\nНапишите задачу прямо в чат или откройте мини-приложение для игр, музыки, графики и прозрачной маршрутизации.\n\nКоманда /stars — пополнение баланса звёздами Telegram.",
      reply_markup: { inline_keyboard: keyboard },
    });
    return { handled: true };
  }

  if (text === "/stars" || text === "/buy") {
    await callTelegramBotApi(botToken, "sendMessage", {
      chat_id: chatId,
      text: "Выберите пакет использования iField ONE для оплаты звёздами Telegram (XTR):",
      reply_markup: {
        inline_keyboard: [
          [{ text: "Пакет «Старт» (+500K токенов) — 50 ⭐", callback_data: "buy_stars:pack_start" }],
          [{ text: "Пакет «Студия» (+2M токенов) — 150 ⭐", callback_data: "buy_stars:pack_studio" }],
          [{ text: "Тариф «Pro 30 дней» — 300 ⭐", callback_data: "buy_stars:pack_pro_month" }],
        ],
      },
    });
    return { handled: true };
  }

  // Forward regular chat prompt to AI Core
  const reply = await generateQuickReply(text);
  await callTelegramBotApi(botToken, "sendMessage", {
    chat_id: chatId,
    text: `${reply.text}\n\n—\nМодель: ${reply.modelLabel}`,
  });
  return { handled: true };
}

export async function resolveWebhookSecret(botToken: string, explicitSecret?: string): Promise<string> {
  const trimmed = explicitSecret?.trim() || "";
  if (trimmed && /^[A-Za-z0-9_-]{1,256}$/.test(trimmed)) {
    return trimmed;
  }
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(botToken),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign(
    "HMAC",
    key,
    encoder.encode(trimmed ? `ifield-one-webhook-v1:${trimmed}` : "ifield-one-webhook-v1")
  );
  return Array.from(new Uint8Array(sig))
    .slice(0, 16)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function registerTelegramWebhook(opts: {
  botToken: string;
  webhookUrl: string;
  secretToken?: string;
}): Promise<{ ok: boolean; description?: string }> {
  return callTelegramBotApi(opts.botToken, "setWebhook", {
    url: opts.webhookUrl,
    ...(opts.secretToken ? { secret_token: opts.secretToken } : {}),
    allowed_updates: ["message", "callback_query", "pre_checkout_query"],
  });
}

export async function ensureTelegramWebhookAuto(opts: {
  botToken: string;
  originUrl: string;
  explicitSecret?: string;
}): Promise<boolean> {
  try {
    const cleanOrigin = opts.originUrl.replace(/\/$/, "");
    if (!cleanOrigin.startsWith("https://")) return false;
    const parsed = new URL(cleanOrigin);
    if (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1") return false;

    const webhookUrl = `${cleanOrigin}/api/telegram/webhook`;
    const secretToken = await resolveWebhookSecret(opts.botToken, opts.explicitSecret);
    const res = await registerTelegramWebhook({
      botToken: opts.botToken,
      webhookUrl,
      secretToken,
    });
    if (res.ok) return true;

    // Если Telegram вернул 429 (частый вызов setWebhook) — проверяем, что нужный webhook уже активен
    const diag = await getTelegramDiagnosticStatus(opts.botToken);
    return Boolean(diag.ok && diag.webhookUrl === webhookUrl);
  } catch {
    return false;
  }
}

export async function getTelegramDiagnosticStatus(botToken: string): Promise<{
  ok: boolean;
  webhookUrl?: string;
  pendingUpdateCount?: number;
  lastErrorMessage?: string;
  description?: string;
}> {
  try {
    const info = await callTelegramBotApi<{
      url?: string;
      pending_update_count?: number;
      last_error_message?: string;
    }>(botToken, "getWebhookInfo", {});
    if (!info.ok || !info.result) {
      return { ok: false, description: info.description || "Не удалось получить статус webhook." };
    }
    return {
      ok: true,
      webhookUrl: info.result.url || "",
      pendingUpdateCount: info.result.pending_update_count ?? 0,
      lastErrorMessage: info.result.last_error_message,
    };
  } catch (err) {
    return { ok: false, description: err instanceof Error ? err.message : String(err) };
  }
}
