import React, { useState } from "react";
import { Database, Plus, Trash2, Lock } from "lucide-react";
import type { MemoryItem } from "../types";

interface MemoryVaultViewProps {
  memories: MemoryItem[];
  memoryEnabled: boolean;
  onToggleMemoryGlobal: (enabled: boolean) => void;
  onAddMemory: (fact: string, category: string) => void;
  onToggleMemoryItem: (id: string) => void;
  onDeleteMemoryItem: (id: string) => void;
  onClearAll: () => void;
}

export const MemoryVaultView: React.FC<MemoryVaultViewProps> = ({
  memories,
  memoryEnabled,
  onToggleMemoryGlobal,
  onAddMemory,
  onToggleMemoryItem,
  onDeleteMemoryItem,
  onClearAll,
}) => {
  const [newFact, setNewFact] = useState("");
  const [newCategory, setNewCategory] = useState("Предпочтения");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFact.trim()) return;
    onAddMemory(newFact.trim(), newCategory);
    setNewFact("");
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-xs text-emerald-400 font-medium">
            <Lock className="w-3.5 h-3.5" />
            <span>AI Memory · Локальный контроль данных</span>
          </div>
          <h2 className="text-2xl font-semibold text-white">Ваша персональная память</h2>
          <p className="text-sm text-slate-300 max-w-xl">
            iField ONE сохраняет только те факты и предпочтения, которые вы разрешили. Память
            хранится локально на вашем устройстве и передаётся только в активные запросы.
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
            className="flex-1 min-h-[44px] px-3.5 rounded-xl bg-[#070B12] border border-white/10 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-400/60"
          />
          <select
            value={newCategory}
            onChange={(e) => setNewCategory(e.target.value)}
            className="min-h-[44px] px-3 rounded-xl bg-[#070B12] border border-white/10 text-sm text-slate-200 focus:outline-none focus:border-emerald-400/60"
          >
            <option value="Предпочтения">Предпочтения</option>
            <option value="Стек и код">Стек и код</option>
            <option value="Стиль и язык">Стиль и язык</option>
            <option value="Проект">Проект</option>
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
        <div className="px-4 sm:px-5 py-3.5 border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs text-slate-300">
            <Database className="w-4 h-4 text-emerald-400" />
            <span>Сохранённых записей: <span className="font-mono tabular-nums">{memories.length}</span></span>
          </div>
          {memories.length > 0 && (
            <button
              type="button"
              onClick={onClearAll}
              className="text-xs text-rose-400 hover:text-rose-300 transition-colors min-h-[36px] px-2"
            >
              Очистить всё
            </button>
          )}
        </div>

        {memories.length === 0 ? (
          <div className="p-8 text-center space-y-2">
            <p className="text-sm text-slate-300">Хранилище AI Memory пока пусто</p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Добавьте правило выше или разрешите сохранение предложенных фактов после выполнения задач в AI Core.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-white/10">
            {memories.map((item) => (
              <div
                key={item.id}
                className="p-4 sm:px-5 flex items-center justify-between gap-4"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-2 text-xs text-slate-400">
                    <span className="text-emerald-300">{item.category}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {new Date(item.createdAt).toLocaleDateString("ru-RU")}
                    </span>
                  </div>
                  <p className={`text-sm ${item.enabled ? "text-slate-100" : "text-slate-500 line-through"}`}>
                    {item.fact}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onToggleMemoryItem(item.id)}
                    className={`px-3 py-1.5 min-h-[36px] rounded-lg border text-xs font-medium transition-colors ${
                      item.enabled
                        ? "border-emerald-400/40 bg-emerald-500/10 text-emerald-300"
                        : "border-white/10 text-slate-400 hover:text-white"
                    }`}
                  >
                    {item.enabled ? "Активна" : "Выкл"}
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteMemoryItem(item.id)}
                    className="p-2 min-h-[36px] min-w-[36px] rounded-lg border border-white/10 text-slate-400 hover:text-rose-400 hover:border-rose-400/30 transition-colors flex items-center justify-center"
                    aria-label="Удалить запись памяти"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
