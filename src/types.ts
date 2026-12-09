export type ServiceMode = 'auto' | 'chat' | 'code' | 'visual' | 'music' | 'research';

export type RoutingPriority = 'balanced' | 'quality' | 'economy' | 'privacy';

export type SelectionPolicy = 'auto' | 'manual' | 'hybrid';

export type AccessModel = 'free_start' | 'freemium_pro' | 'pay_per_use';

export type BrandAlias = 'iField ONE' | 'iField AI' | 'Organic AI';

export type AdapterId =
  | 'adapter-flash-lite'
  | 'adapter-hydrogen-core'
  | 'adapter-hydrogen-deep'
  | 'adapter-multi-agent';

export type ModuleId = 'brain' | 'research' | 'creator' | 'validator' | 'memory';

export type DetectedIntent = 'chat' | 'code' | 'game' | 'music' | 'visual' | 'research';

export interface ModelAdapterInfo {
  id: AdapterId;
  displayName: string;
  providerLabel: string;
  role: string;
  costPer1MTokensIn: number;
  costPer1MTokensOut: number;
  speedTier: 'Мгновенная' | 'Сбалансированная' | 'Глубокая';
}

export interface RoutePlan {
  detectedIntent: DetectedIntent;
  complexity: 'simple' | 'standard' | 'complex';
  useMultiAgent: boolean;
  useSearchGrounding: boolean;
  recommendedAdapterId: AdapterId;
  activeAdapterId: AdapterId;
  modelDisplayName: string;
  reasoning: string;
  estimatedInputTokens: number;
  estimatedOutputTokens: number;
  estimatedCostUsd: number;
  estimatedSeconds: number;
  pipelineSteps: ModuleId[];
}

export interface ModuleExecutionState {
  module: ModuleId;
  status: 'pending' | 'running' | 'done' | 'skipped';
  modelUsed?: string;
  summary?: string;
  durationMs?: number;
  costUsd?: number;
  inputTokens?: number;
  outputTokens?: number;
}

export interface GroundingSource {
  title: string;
  uri: string;
}

export interface MusicTrackArtifact {
  title: string;
  genre: string;
  bpm: number;
  musicalKey: string;
  vocalArrangement: string;
  productionNotes: string;
  lyrics: Array<{
    section: string;
    performer: string;
    lines: string[];
  }>;
  chordProgression: Array<{
    name: string;
    padNotes: number[];
    bassNote: number;
  }>;
}

export interface VisualSvgArtifact {
  title: string;
  artDirection: string;
  palette: string[];
  studioPrompt: string;
  svgMarkup: string;
}

export interface CodeAppArtifact {
  title: string;
  html: string;
  mobileOptimized: boolean;
}

export interface ValidatorReport {
  passed: boolean;
  scoreLabel: string;
  checks: Array<{
    label: string;
    ok: boolean;
    note: string;
  }>;
  refinedNote: string;
}

export interface MemoryItem {
  id: string;
  fact: string;
  category: string;
  enabled: boolean;
  createdAt: string;
}

export interface TaskRunRecord {
  id: string;
  prompt: string;
  mode: ServiceMode;
  createdAt: string;
  plan: RoutePlan;
  modules: Record<ModuleId, ModuleExecutionState>;
  responseText: string;
  sources: GroundingSource[];
  codeArtifact?: CodeAppArtifact;
  musicArtifact?: MusicTrackArtifact;
  visualArtifact?: VisualSvgArtifact;
  validatorReport?: ValidatorReport;
  memorySuggestion?: { fact: string; category: string } | null;
  memorySaved?: boolean;
  totalCostUsd: number;
  totalInputTokens: number;
  totalOutputTokens: number;
  totalDurationMs: number;
  isComplete: boolean;
  error?: string;
}

export interface ServiceConfiguration {
  brandName: BrandAlias;
  accessModel: AccessModel;
  selectionPolicy: SelectionPolicy;
  priority: RoutingPriority;
  enableValidator: boolean;
  enableMemory: boolean;
  manualAdapterId: AdapterId;
  userPlanTier: 'free' | 'pro';
}

export interface TelegramUserProfile {
  id: number;
  firstName: string;
  username?: string;
  verified: boolean;
}

export interface StarsPackage {
  id: 'pack_start' | 'pack_studio' | 'pack_pro_month';
  title: string;
  description: string;
  starsAmount: number;
  creditsLabel: string;
  grantsPro: boolean;
}

export interface UserWallet {
  userId: string;
  tokenCredits: number;
  isPro: boolean;
  proExpiresAt: string | null;
  dailyUsed?: number;
  dailyLimit?: number;
}
