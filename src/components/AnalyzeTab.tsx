import { ArrowUpDown, ChevronDown, RotateCcw } from 'lucide-react';
import type {
  AggregateStats,
  FilterState,
  RaceResult,
  SortKey,
} from '../types/keiba';
import { PAGE_SIZE } from '../lib/db';
import { MAX_COMPARE_ITEMS } from '../lib/storage';
import { SummaryBar } from './SummaryBar';
import { FilterPanel } from './FilterPanel';
import { RaceResultCard } from './RaceResultCard';

interface AnalyzeTabProps {
  results: RaceResult[];
  stats: AggregateStats;
  totalInDb: number;
  availableYears: number[];
  filters: FilterState;
  activeFilterCount: number;
  compareIds: number[];
  hasMore: boolean;
  onLoadMore: () => void;
  onChangeFilters: (next: FilterState) => void;
  onResetFilters: () => void;
  onToggleCompare: (id: number) => void;
}

const SORT_OPTIONS: { value: SortKey; label: string }[] = [
  { value: 'year_finish', label: '開催年・着順' },
  { value: 'time_asc', label: '走破タイム速い順' },
  { value: 'last3f_asc', label: '上がり3F速い順' },
  { value: 'popularity_asc', label: '人気順' },
];

export function AnalyzeTab({
  results,
  stats,
  totalInDb,
  availableYears,
  filters,
  activeFilterCount,
  compareIds,
  hasMore,
  onLoadMore,
  onChangeFilters,
  onResetFilters,
  onToggleCompare,
}: AnalyzeTabProps) {
  const compareSet = new Set(compareIds);
  const isTrayFull = compareIds.length >= MAX_COMPARE_ITEMS;
  const remaining = Math.max(0, stats.total - results.length);

  return (
    <div className="flex flex-col pb-24">
      <SummaryBar
        stats={stats}
        totalInDb={totalInDb}
        activeFilterCount={activeFilterCount}
        onResetFilters={onResetFilters}
      />

      <FilterPanel
        filters={filters}
        availableYears={availableYears}
        activeFilterCount={activeFilterCount}
        onChange={onChangeFilters}
      />

      {/* 並び替え・件数ヘッダー */}
      <div className="flex items-center justify-between gap-2 px-3 py-2">
        <span className="text-xs font-medium text-slate-400 tabular-nums">
          表示:{' '}
          <strong className="text-slate-100">{results.length}</strong> /{' '}
          {stats.total}件
        </span>

        <label className="inline-flex items-center gap-1.5 text-xs text-slate-400">
          <ArrowUpDown className="h-3.5 w-3.5" />
          <select
            value={filters.sortBy}
            onChange={(e) =>
              onChangeFilters({
                ...filters,
                sortBy: e.target.value as SortKey,
              })
            }
            aria-label="並び替え"
            className="rounded-lg border border-slate-700/80 bg-slate-900 px-2 py-1 text-xs font-medium text-slate-200 focus:border-emerald-500/60 focus:outline-none"
          >
            {SORT_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {/* レース結果カードリスト（LIMIT 50 ページング描画） */}
      <div className="space-y-2.5 px-3">
        {results.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-900/40 px-4 py-10 text-center">
            <p className="text-sm font-semibold text-slate-200">
              条件に一致する出走データがありません
            </p>
            <p className="mt-1 text-xs text-slate-400">
              検索キーワードやチップの条件を緩めて再確認してください。
            </p>
            <button
              type="button"
              onClick={onResetFilters}
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-emerald-500/20 px-4 py-2 text-xs font-semibold text-emerald-300 ring-1 ring-emerald-500/40 transition active:scale-95"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>すべての条件をリセット</span>
            </button>
          </div>
        ) : (
          <>
            {results.map((item) => (
              <RaceResultCard
                key={item.id}
                result={item}
                isPinned={compareSet.has(item.id)}
                isTrayFull={isTrayFull}
                onTogglePin={onToggleCompare}
              />
            ))}

            {hasMore ? (
              <button
                type="button"
                onClick={onLoadMore}
                className="flex h-12 w-full items-center justify-center gap-1.5 rounded-2xl border border-emerald-500/40 bg-emerald-500/15 text-xs font-bold text-emerald-200 transition hover:bg-emerald-500/20 active:scale-[0.99] tabular-nums"
              >
                <ChevronDown className="h-4 w-4" />
                <span>
                  さらに読み込む（次の{Math.min(PAGE_SIZE, remaining)}件 / 残り
                  {remaining}件）
                </span>
              </button>
            ) : (
              <p className="py-2 text-center text-[11px] text-slate-500 tabular-nums">
                全 {stats.total} 件を表示しました
              </p>
            )}
          </>
        )}
      </div>
    </div>
  );
}
