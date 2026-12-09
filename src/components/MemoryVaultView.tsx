import React, { useRef, useState } from "react";
import { ArrowLeft, Check, Database, Lock, Pencil, Plus, Trash2, X } from "lucide-react";
import type { MemoryItem } from "../types";

interface MemoryVaultViewProps {
  memories: MemoryItem[];
  memoryEnabled: boolean;
  onToggleMemoryGlobal: (enabled: boolean) => void;
  onAddMemory: (fact: string, category: string) => void;
  onEditMemoryItem: (id: string, fact: string, category: string) => void;
  onToggleMemoryItem: (id: string) => void;
  onDeleteMemoryItem: (id: string) => void;
  onClearAll: () => void;
  onBack?: () => void;
}

const CATEGORIES = ["Предпочтения", "Стек и код", "Стиль и язык", "Проект"];

interface SwipeableMemoryRowProps {
  item: MemoryItem;
  isSwipedOpen: boolean;
  onSwipeOpen: (id: string | null) => void;
  onToggle: (id: string) => void;
  onEdit: (id: string, fact: string, category: string) => void;
  onDelete: (id: string) => void;
}

const DELETE_REVEAL_WIDTH = 92;

const SwipeableMemoryRow: React.FC<SwipeableMemoryRowProps> = ({
  item,
  isSwipedOpen,
  onSwipeOpen,
  onToggle,
  onEdit,
  onDelete,
}) => {
  const [dragOffset, setDragOffset] = useState<number | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [draftFact, setDraftFact] = useState(item.fact);
  const [draftCategory, setDraftCategory] = useState(item.category);

  const gestureRef = useRef<{
    startX: number;
    startY: number;
    baseOffset: number;
    axis: "pending" | "horizontal" | "vertical";
    active: boolean;
  }>({
    startX: 0,
    startY: 0,
    baseOffset: 0,
    axis: "pending",
    active: false,
  });

  const translateX = dragOffset !== null ? dragOffset : isSwipedOpen ? -DELETE_REVEAL_WIDTH : 0;

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (isEditing) return;
    const touch = e.touches[0];
    gestureRef.current = {
      startX: touch.clientX,
      startY: touch.clientY,
      baseOffset: isSwipedOpen ? -DELETE_REVEAL_WIDTH : 0,
      axis: "pending",
      active: true,
    };
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    const g = gestureRef.current;
    if (!g.active || isEditing) return;
    const touch = e.touches[0];
    const dx = touch.clientX - g.startX;
    const dy = touch.clientY - g.startY;

    if (g.axis === "pending") {
      if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
      if (Math.abs(dy) > Math.abs(dx)) {
        g.axis = "vertical";
        g.active = false;
        return;
      }
      g.axis = "horizontal";
    }

    if (g.axis === "horizontal") {
      const next = Math.min(0, Math.max(-DELETE_REVEAL_WIDTH - 24, g.baseOffset + dx));
      setDragOffset(next);
    }
  };

  const handleTouchEnd = () => {
    const g = gestureRef.current;
    if (!g.active || g.axis !== "horizontal") {
      g.active = false;
      setDragOffset(null);
      return;
    }
    const current = dragOffset ?? (isSwipedOpen ? -DELETE_REVEAL_WIDTH : 0);
    g.active = false;
    setDragOffset(null);
    if (current < -(DELETE_REVEAL_WIDTH * 0.42)) {
      onSwipeOpen(item.id);
    } else {
      onSwipeOpen(null);
    }
  };

  const handleSaveEdit = () => {
    const clean = draftFact.trim();
    if (!clean) return;
    onEdit(item.id, clean, draftCategory);
    setIsEditing(false);
  };

  return (
    <div className="relative overflow-hidden bg-[#0B121F]">
      {/* Revealed Delete Action Behind Row */}
      <div
        className="absolute inset-y-0 right-0 flex items-stretch justify-end bg-rose-600"
        style={{ width: DELETE_REVEAL_WIDTH }}
        aria-hidden={!isSwipedOpen && dragOffset === null}
      >
        <button
          type="button"
          onClick={() => {
            onSwipeOpen(null);
            onDelete(item.id);
          }}
          className="w-full h-full flex flex-col items-center justify-center gap-1 text-white font-semibold text-xs active:bg-rose-700 transition-colors"
        >
          <Trash2 className="w-4 h-4" />
          <span>Удалить</span>
        </button>
      </div>

      {/* Foreground Swipeable Content */}
      <div
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchEnd}
        onClick={() => {
          if (isSwipedOpen) {
            onSwipeOpen(null);
          }
        }}
        style={{
          transform: `translate3d(${translateX}px, 0, 0)`,
          touchAction: "pan-y",
        }}
        className={`relative z-10 bg-[#0B121F] p-4 sm:px-5 ${
          dragOffset === null ? "transition-transform duration-200 ease-out" : ""
        }`}
      >
        {isEditing ? (
          <div className="space-y-3">
            <input
              type="text"
              value={draftFact}
              onChange={(e) => setDraftFact(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleSaveEdit();
                }
                if (e.key === "Escape") {
                  setDraftFact(item.fact);
                  setDraftCategory(item.category);
                  setIsEditing(false);
                }
              }}
              autoFocus
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#070B12] border border-emerald-400/50 text-base sm:text-sm text-white focus:outline-none"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <select
                value={draftCategory}
                onChange={(e) => setDraftCategory(e.target.value)}
                className="min-h-[40px] px-3 rounded-xl bg-[#070B12] border border-white/10 text-xs text-slate-200 focus:outline-none"
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setDraftFact(item.fact);
                    setDraftCategory(item.category);
                    setIsEditing(false);
                  }}
                  className="inline-flex items-center gap-1 px-3 py-2 min-h-[40px] rounded-xl border border-white/10 text-xs text-slate-300 hover:text-white"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Отмена</span>
                </button>
                <button
                  type="button"
                  onClick={handleSaveEdit}
                  className="inline-flex items-center gap-1 px-3.5 py-2 min-h-[40px] rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Сохранить</span>
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <span className="text-emerald-300">{item.category}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  {new Date(item.createdAt).toLocaleDateString("ru-RU")}
                </span>
              </div>
              <p
                className={`text-sm leading-relaxed break-words ${
                  item.enabled ? "text-slate-100" : "text-slate-500 line-through"
                }`}
              >
                {item.fact}
              </p>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onSwipeOpen(null);
                  setDraftFact(item.fact);
                  setDraftCategory(item.category);
                  setIsEditing(true);
                }}
                className="p-2 min-h-[40px] min-w-[40px] rounded-lg border border-white/10 text-slate-400 hover:text-white hover:border-white/25 transition-colors flex items-center justify-center"
                aria-label="Редактировать запись"
              >
                <Pencil className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onSwipeOpen(null);
                  onToggle(item.id);
                }}
                className={`px-3 py-1.5 min-h-[40px] rounded-lg border text-xs font-medium transition-colors ${
                  item.enabled
                    ? "border-emerald-400/40 bg-emerald-500/10 text-emerald-300"
                    : "border-white/10 text-slate-400 hover:text-white"
                }`}
              >
                {item.enabled ? "Активна" : "Выкл"}
              </button>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onDelete(item.id);
                }}
                className="hidden sm:flex p-2 min-h-[40px] min-w-[40px] rounded-lg border border-white/10 text-slate-400 hover:text-rose-400 hover:border-rose-400/30 transition-colors items-center justify-center"
                aria-label="Удалить запись памяти"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export const MemoryVaultView: React.FC<MemoryVaultViewProps> = ({
  memories,
  memoryEnabled,
  onToggleMemoryGlobal,
  onAddMemory,
  onEditMemoryItem,
  onToggleMemoryItem,
  onDeleteMemoryItem,
  onClearAll,
  onBack,
}) => {
  const [newFact, setNewFact] = useState("");
  const [newCategory, setNewCategory] = useState("Предпочтения");
  const [openSwipeId, setOpenSwipeId] = useState<string | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFact.trim()) return;
    onAddMemory(newFact.trim(), newCategory);
    setNewFact("");
    setOpenSwipeId(null);
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6 sm:space-y-8">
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
      <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-xs text-emerald-400 font-medium">
            <Lock className="w-3.5 h-3.5" />
            <span>AI Memory · Локальный контроль данных</span>
          </div>
          <h2 className="text-2xl font-semibold text-white">Ваша персональная память</h2>
          <p className="text-sm text-slate-300 max-w-xl">
            iField ONE сохраняет только те факты и предпочтения, которые вы разрешили. Память
            хранится на вашем устройстве и в Cloudflare D1 при подключённой базе.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onToggleMemoryGlobal(!memoryEnabled)}
          className={`px-4 py-2.5 min-h-[44px] rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 ${
            memoryEnabled
              ? "bg-emerald-500/15 border-emerald-400/50 text-emerald-300"
              : "bg-slate-900 border-white/15 text-slate-300"
          }`}
        >
          {memoryEnabled ? "Память включена" : "Память отключена"}
        </button>
      </section>

      {/* Add Fact Form */}
      <form
        onSubmit={handleSubmit}
        className="rounded-2xl border border-white/10 bg-[#0B121F] p-4 sm:p-5 space-y-3"
      >
        <div className="text-xs font-medium text-slate-300">Добавить правило или контекст вручную</div>
        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={newFact}
            onChange={(e) => setNewFact(e.target.value)}
            placeholder="Например: Отвечай кратко, мой основной стек — TypeScript и Cloudflare D1"
            className="flex-1 min-h-[44px] px-3.5 rounded-xl bg-[#070B12] border border-white/10 text-base sm:text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-400/60"
          />
          <select
            value={newCategory}
            onChange={(e) => setNewCategory(e.target.value)}
            className="min-h-[44px] px-3 rounded-xl bg-[#070B12] border border-white/10 text-base sm:text-sm text-slate-200 focus:outline-none focus:border-emerald-400/60"
          >
            {CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
          <button
            type="submit"
            disabled={!newFact.trim()}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[44px] rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 font-semibold text-sm transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Добавить</span>
          </button>
        </div>
      </form>

      {/* Saved Items */}
      <section className="rounded-2xl border border-white/10 bg-[#0B121F] overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-white/10 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs text-slate-300">
            <Database className="w-4 h-4 text-emerald-400" />
            <span>
              Сохранённых записей:{" "}
              <span className="font-mono tabular-nums">{memories.length}</span>
            </span>
          </div>
          {memories.length > 0 && (
            <div className="flex items-center gap-2">
              {confirmClearAll ? (
                <>
                  <button
                    type="button"
                    onClick={() => setConfirmClearAll(false)}
                    className="text-xs text-slate-400 hover:text-white min-h-[36px] px-2.5 rounded-lg border border-white/10"
                  >
                    Отмена
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmClearAll(false);
                      setOpenSwipeId(null);
                      onClearAll();
                    }}
                    className="text-xs text-white bg-rose-600 hover:bg-rose-500 min-h-[36px] px-3 rounded-lg font-medium"
                  >
                    Удалить все
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmClearAll(true)}
                  className="text-xs text-rose-400 hover:text-rose-300 transition-colors min-h-[36px] px-2"
                >
                  Очистить всё
                </button>
              )}
            </div>
          )}
        </div>

        {memories.length > 0 && (
          <div className="sm:hidden px-4 py-2 border-b border-white/5 bg-[#080E18] text-[11px] text-slate-400">
            Сдвиньте строку влево, чтобы открыть кнопку «Удалить»
          </div>
        )}

        {memories.length === 0 ? (
          <div className="p-8 text-center space-y-2">
            <p className="text-sm text-slate-300">Хранилище AI Memory пока пусто</p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Добавьте правило выше или разрешите сохранение предложенных фактов после выполнения
              задач в AI Core.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-white/10">
            {memories.map((item) => (
              <SwipeableMemoryRow
                key={item.id}
                item={item}
                isSwipedOpen={openSwipeId === item.id}
                onSwipeOpen={setOpenSwipeId}
                onToggle={onToggleMemoryItem}
                onEdit={onEditMemoryItem}
                onDelete={onDeleteMemoryItem}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
