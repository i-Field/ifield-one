import type { AdapterId, ModelAdapterInfo, ModuleId, ServiceConfiguration, ServiceMode, StarsPackage } from "./types";

export const SERVICE_MODES: Array<{ id: ServiceMode; label: string; shortLabel: string; hint: string }> = [
  { id: "auto", label: "Auto AI", shortLabel: "Auto AI", hint: "Система сама определит тип задачи и выберет модель" },
  { id: "chat", label: "Общение", shortLabel: "Общение", hint: "Быстрые ответы, идеи, анализ и диалог" },
  { id: "code", label: "Программирование", shortLabel: "Код", hint: "Приложения, игры, скрипты и мобильный предпросмотр" },
  { id: "visual", label: "Изображения", shortLabel: "Изображения", hint: "Арт-композиции, SVG-сцены и промпты" },
  { id: "music", label: "Музыка и видео", shortLabel: "Музыка", hint: "Песни, аранжировки, синтезатор и сценарии" },
  { id: "research", label: "Исследование", shortLabel: "Поиск", hint: "Актуальная проверка фактов через веб-поиск" },
];

export const STARTER_PROMPTS: Array<{ title: string; prompt: string; mode: ServiceMode }> = [
  {
    title: "Украинская песня Deep House",
    prompt: "Создай украинскую песню в стиле глубокого house с мужским и женским вокалом",
    mode: "music",
  },
  {
    title: "Мобильная мини-игра для iPhone",
    prompt: "Создай аркадную мини-игру для iPhone, где светлячок собирает энергию в ночном лесу, с подсчётом очков и сенсорным управлением",
    mode: "code",
  },
  {
    title: "Исследование локального ИИ",
    prompt: "Какие актуальные открытые модели сейчас лучше всего подходят для локального запуска на смартфонах и ноутбуках?",
    mode: "research",
  },
  {
    title: "Арт-сцена экогорода",
    prompt: "Нарисуй футуристический зелёный экогород под стеклянным куполом у водопада на закате",
    mode: "visual",
  },
];

export const ADAPTER_CATALOG: Record<AdapterId, ModelAdapterInfo> = {
  "adapter-flash-lite": {
    id: "adapter-flash-lite",
    displayName: "Gemini 3.1 Flash Lite",
    providerLabel: "Google Gemini · Lite Adapter",
    role: "Экономия и мгновенные задачи",
    costPer1MTokensIn: 0.075,
    costPer1MTokensOut: 0.3,
    speedTier: "Мгновенная",
  },
  "adapter-hydrogen-core": {
    id: "adapter-hydrogen-core",
    displayName: "Gemini 4 Hydrogen",
    providerLabel: "Google Gemini · Core Adapter",
    role: "Универсальный баланс для текста, музыки и медиа",
    costPer1MTokensIn: 0.15,
    costPer1MTokensOut: 0.6,
    speedTier: "Сбалансированная",
  },
  "adapter-hydrogen-deep": {
    id: "adapter-hydrogen-deep",
    displayName: "Gemini 4 Hydrogen (Deep Thinking)",
    providerLabel: "Google Gemini · Reasoning Adapter",
    role: "Глубокий анализ, сложный код и архитектура",
    costPer1MTokensIn: 0.15,
    costPer1MTokensOut: 0.6,
    speedTier: "Глубокая",
  },
  "adapter-multi-agent": {
    id: "adapter-multi-agent",
    displayName: "Multi-Agent Team",
    providerLabel: "iField Orchestrator · Brain + Creator + Validator",
    role: "Командная работа нескольких агентов над сложной задачей",
    costPer1MTokensIn: 0.15,
    costPer1MTokensOut: 0.6,
    speedTier: "Глубокая",
  },
};

export const EXTERNAL_PROVIDER_SLOTS = [
  { name: "Gemini", focus: "Медиа, быстрый поиск и универсальное ядро", status: "Активный адаптер" },
  { name: "GPT", focus: "Глубокий анализ и работа с документами", status: "Слот адаптера" },
  { name: "Claude", focus: "Сложное программирование и архитектура", status: "Слот адаптера" },
  { name: "Grok", focus: "Оперативное исследование и тренды", status: "Слот адаптера" },
  { name: "DeepSeek", focus: "Максимальная экономия на больших объёмах", status: "Слот адаптера" },
  { name: "Local AI", focus: "Приватные вычисления без облака", status: "Этап 5 · Edge" },
];

export const MODULE_METADATA: Record<
  ModuleId,
  { title: string; subtitle: string; description: string }
> = {
  brain: {
    title: "AI Brain",
    subtitle: "Понимание задачи и маршрутизация",
    description: "Определяет намерение, сложность, необходимость команды агентов и прогнозирует стоимость до запуска.",
  },
  research: {
    title: "AI Research",
    subtitle: "Проверка информации и источники",
    description: "Подключает живой веб-поиск для актуальных фактов, дат и технических данных с указанием ссылок.",
  },
  creator: {
    title: "AI Creator",
    subtitle: "Создание итогового результата",
    description: "Генерирует текст, рабочие мобильные веб-приложения и игры, векторные сцены и музыкальные треки.",
  },
  validator: {
    title: "AI Validator",
    subtitle: "Независимый контроль качества",
    description: "Проверяет полноту ответа, отсутствие логических ошибок и пригодность результата на iPhone и десктопе.",
  },
  memory: {
    title: "AI Memory",
    subtitle: "Управляемый пользователем контекст",
    description: "Хранит только явно разрешённые предпочтения локально в вашем браузере с полным правом удаления.",
  },
};

export const DEFAULT_CONFIG: ServiceConfiguration = {
  brandName: "iField ONE",
  accessModel: "freemium_pro",
  selectionPolicy: "hybrid",
  priority: "balanced",
  enableValidator: true,
  enableMemory: true,
  manualAdapterId: "adapter-hydrogen-core",
  userPlanTier: "free",
};

export const ARCHITECTURE_STACK = [
  { component: "Интерфейс", tech: "React / TypeScript / Tailwind CSS", note: "Адаптивный iPhone-first и десктопный интерфейс" },
  { component: "Сервер и маршрутизатор", tech: "Cloudflare Workers / Node Express", note: "Единое API-ядро с независимыми адаптерами моделей" },
  { component: "Структурированное хранилище", tech: "Cloudflare D1 (SQLite)", note: "История диалогов, пользователи, транзакции и лимиты" },
  { component: "Кэш маршрутов и сессий", tech: "Cloudflare KV", note: "Быстрый кэш маршрутизации (не основная БД истории)" },
  { component: "Файлы и медиа", tech: "Cloudflare R2", note: "Хранение аудио, изображений и экспортных сборок" },
  { component: "Авторизация", tech: "Telegram Mini App + Гостевой режим", note: "Мгновенный вход без сложных форм регистрации" },
];

export const PRICING_MATRIX = [
  { feature: "Общение и быстрые задачи", free: "Включено (Lite и Core)", pro: "Включено без ограничений скорости" },
  { feature: "Выбор моделей и маршрутизатор", free: "Auto AI + базовый выбор", pro: "Все адаптеры и ручные профили" },
  { feature: "Анализ файлов и документов", free: "До 5 файлов в день", pro: "Расширенный объём и мультимодальность" },
  { feature: "Создание игр, кода и музыки", free: "Дневной лимит генераций", pro: "Расширенный студийный лимит" },
  { feature: "Команда агентов (Multi-Agent)", free: "Простые сценарии (до 3 шагов)", pro: "Полные циклы с глубоким аудитом" },
  { feature: "Прозрачность стоимости", free: "Оценка до старта + чек токенов", pro: "Полная детализация и пакеты по факту" },
];

export const ROADMAP_STAGES = [
  { stage: "Этап 1", title: "Рабочее ядро", detail: "Мобильный интерфейс, подключение быстрых и основных моделей, автоматический выбор исполнителя и честная цена." },
  { stage: "Этап 2", title: "Универсальность", detail: "Текст, веб-поиск, генерация интерактивного кода, векторная графика и музыкальная студия." },
  { stage: "Этап 3", title: "Команда агентов", detail: "Разделение ролей: Brain, Research, Creator, независимый Validator и Memory." },
  { stage: "Этап 4", title: "Экономика без ловушек", detail: "Прозрачный баланс, пакеты использования, контроль бюджета до старта тяжелой задачи." },
  { stage: "Этап 5", title: "Публикация и Local AI", detail: "Telegram Mini App, интеграция с Cloudflare D1/R2 и опциональные локальные модели." },
];

export const STARS_PACKAGES: StarsPackage[] = [
  {
    id: "pack_start",
    title: "Пакет «Старт»",
    description: "500 000 токенов AI Core · ~100 стандартных задач без подписки",
    starsAmount: 50,
    creditsLabel: "+500K токенов",
    grantsPro: false,
  },
  {
    id: "pack_studio",
    title: "Пакет «Студия»",
    description: "2 000 000 токенов · Music Lab, Game Lab и команда агентов",
    starsAmount: 150,
    creditsLabel: "+2M токенов",
    grantsPro: false,
  },
  {
    id: "pack_pro_month",
    title: "Тариф «Pro 30 дней»",
    description: "Все адаптеры моделей, приоритетный маршрутизатор и глубокий аудит",
    starsAmount: 300,
    creditsLabel: "Pro на 30 дней",
    grantsPro: true,
  },
];
