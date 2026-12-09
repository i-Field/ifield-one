import React, { useRef, useState } from "react";
import { ChevronRight, History, Trash2 } from "lucide-react";
import type { TaskRunRecord } from "../types";

interface RecentHistoryListProps {
  history: TaskRunRecord[];
  onSelectTask: (id: string) => void;
  onDeleteTask: (id: string) => void;
  onClearHistory: () => void;
}

const DELETE_REVEAL_WIDTH = 92;

interface SwipeableHistoryRowProps {
  item: TaskRunRecord;
  isSwipedOpen: boolean;
  onSwipeOpen: (id: string | null) => void;
  onSelect: (id: string) => void;
  onDelete: (id: string) => void;
}

const SwipeableHistoryRow: React.FC<SwipeableHistoryRowProps> = ({
  item,
  isSwipedOpen,
  onSwipeOpen,
  onSelect,
  onDelete,
}) => {
  const [dragOffset, setDragOffset] = useState<number | null>(null);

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
    if (!g.active) return;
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

  return (
    <div className="relative overflow-hidden bg-[#0B121F]">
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

      <div
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchEnd}
        onClick={() => {
          if (isSwipedOpen) {
            onSwipeOpen(null);
          } else {
            onSelect(item.id);
          }
        }}
        style={{
          transform: `translate3d(${translateX}px, 0, 0)`,
          touchAction: "pan-y",
        }}
        className={`relative z-10 bg-[#0B121F] px-4 py-3.5 hover:bg-[#0E1727] cursor-pointer flex items-center justify-between gap-3 ${
          dragOffset === null ? "transition-transform duration-200 ease-out" : ""
        }`}
      >
        <div className="min-w-0 flex-1">
          <div className="text-sm font-medium text-white truncate">{item.prompt}</div>
          <div className="text-xs text-slate-400 mt-0.5 flex items-center gap-2">
            <span className="truncate">{item.plan.modelDisplayName}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums shrink-0">${item.totalCostUsd.toFixed(5)}</span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <span className="inline-flex items-center gap-1 text-xs text-emerald-400">
            <span>Открыть</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </span>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onDelete(item.id);
            }}
            className="hidden sm:flex p-2 min-h-[36px] min-w-[36px] rounded-lg border border-white/10 text-slate-400 hover:text-rose-400 hover:border-rose-400/30 transition-colors items-center justify-center"
            aria-label="Удалить из истории"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};

export const RecentHistoryList: React.FC<RecentHistoryListProps> = ({
  history,
  onSelectTask,
  onDeleteTask,
  onClearHistory,
}) => {
  const [openSwipeId, setOpenSwipeId] = useState<string | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);

  if (history.length === 0) return null;

  return (
    <div className="space-y-3 pt-2 border-t border-white/10">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs text-slate-400">
          <History className="w-3.5 h-3.5 text-emerald-400" />
          <span>
            Недавние результаты (<span className="font-mono tabular-nums">{history.length}</span>)
          </span>
        </div>

        <div className="flex items-center gap-2">
          {confirmClearAll ? (
            <>
              <button
                type="button"
                onClick={() => setConfirmClearAll(false)}
                className="text-xs text-slate-400 hover:text-white min-h-[34px] px-2.5 rounded-lg border border-white/10"
              >
                Отмена
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmClearAll(false);
                  setOpenSwipeId(null);
                  onClearHistory();
                }}
                className="text-xs text-white bg-rose-600 hover:bg-rose-500 min-h-[34px] px-3 rounded-lg font-medium"
              >
                Удалить все
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmClearAll(true)}
              className="text-xs text-rose-400 hover:text-rose-300 transition-colors min-h-[34px] px-2"
            >
              Очистить
            </button>
          )}
        </div>
      </div>

      <div className="rounded-2xl border border-white/10 bg-[#0B121F] overflow-hidden">
        <div className="sm:hidden px-4 py-2 border-b border-white/5 bg-[#080E18] text-[11px] text-slate-400">
          Сдвиньте строку влево, чтобы удалить задачу из истории
        </div>
        <div className="divide-y divide-white/10">
          {history.slice(0, 15).map((item) => (
            <SwipeableHistoryRow
              key={item.id}
              item={item}
              isSwipedOpen={openSwipeId === item.id}
              onSwipeOpen={setOpenSwipeId}
              onSelect={onSelectTask}
              onDelete={onDeleteTask}
            />
          ))}
        </div>
      </div>
    </div>
  );
};
