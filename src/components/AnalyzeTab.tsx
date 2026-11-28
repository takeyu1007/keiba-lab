import {
  ArrowUpDown,
  BarChart3,
  ChevronDown,
  ClipboardList,
  Clock,
  Link2,
  List,
  MessageSquarePlus,
  RotateCcw,
} from 'lucide-react';
import type {
  AggregateStats,
  EntityProfileTarget,
  FilterState,
  MacroTrendData,
  RaceResult,
  RaceTimelineEdition,
  SearchEntity,
  SortKey,
} from '../types/keiba';
import type { FeedbackCategory } from '../lib/feedback';
import type { GeminiConfig, MacroTrendAnalysisResult } from '../lib/gemini';
import type { HelpTopicId } from '../lib/helpGuide';
import { toHorseMemoKey, type HorseMemo } from '../lib/userStore';
import { PAGE_SIZE } from '../lib/db';
import { MAX_COMPARE_ITEMS } from '../lib/storage';
import { SummaryBar } from './SummaryBar';
import { FilterPanel } from './FilterPanel';
import { RaceResultCard } from './RaceResultCard';
import { MacroTrendPanel } from './MacroTrendPanel';

export type AnalyzeSubView = 'list' | 'trends';

interface AnalyzeTabProps {
  results: RaceResult[];
  stats: AggregateStats;
  totalInDb: number;
  scopeLabel: string;
  isRaceFiltered: boolean;
  availableYears: number[];
  availableGrades: number[];
  availablePlaces: number[];
  jockeyEntities: SearchEntity[];
  horseEntities: SearchEntity[];
  filters: FilterState;
  activeFilterCount: number;
  compareIds: number[];
  hasMore: boolean;
  subView: AnalyzeSubView;
  macroTrends: MacroTrendData;
  raceTimeline: RaceTimelineEdition[];
  conditionSummary: string;
  conditionSignature: string;
  geminiConfig: GeminiConfig;
  macroAnalyzing: boolean;
  macroResult: MacroTrendAnalysisResult | null;
  macroAnalyzedSig: string | null;
  macroError: string | null;
  horseMemos: Record<string, HorseMemo>;
  savedHistoryBadgeCount: number;
  onChangeSubView: (view: AnalyzeSubView) => void;
  onRunMacroAnalysis: () => void;
  onGoGeminiSettings: () => void;
  onLoadMore: () => void;
  onChangeFilters: (next: FilterState) => void;
  onResetFilters: () => void;
  onOpenRacePicker: () => void;
  onClearRaceFilter: () => void;
  onToggleCompare: (id: number) => void;
  onOpenProfile: (target: EntityProfileTarget) => void;
  onOpenHorseMemo: (horseName: string) => void;
  onOpenHistory: () => void;
  onOpenFeedback: (category?: FeedbackCategory) => void;
  onOpenHelp: (topic: HelpTopicId) => void;
  onOpenBatchMatch: () => void;
  onCopyShareUrl: () => void;
}

const SORT_OPTIONS: { value: SortKey; label: string }[] = [
  { value: 'year_finish', label: '開催年・着順' },
  { value: 'finish_asc', label: '着順順（1着→）' },
  { value: 'upset_top3', label: '馬券内の穴順（激走順）' },
  { value: 'time_asc', label: '走破タイム速い順' },
  { value: 'last3f_asc', label: '上がり3F速い順' },
  { value: 'popularity_asc', label: '人気順（1人気→）' },
  { value: 'odds_desc', label: '単勝オッズ高い順' },
  { value: 'frame_horse_asc', label: '枠番・馬番順（内→外）' },
];

export function AnalyzeTab({
  results,
  stats,
  totalInDb,
  scopeLabel,
  isRaceFiltered,
  availableYears,
  availableGrades,
  availablePlaces,
  jockeyEntities,
  horseEntities,
  filters,
  activeFilterCount,
  compareIds,
  hasMore,
  subView,
  macroTrends,
  raceTimeline,
  conditionSummary,
  conditionSignature,
  geminiConfig,
  macroAnalyzing,
  macroResult,
  macroAnalyzedSig,
  macroError,
  horseMemos,
  savedHistoryBadgeCount,
  onChangeSubView,
  onRunMacroAnalysis,
  onGoGeminiSettings,
  onLoadMore,
  onChangeFilters,
  onResetFilters,
  onOpenRacePicker,
  onClearRaceFilter,
  onToggleCompare,
  onOpenProfile,
  onOpenHorseMemo,
  onOpenHistory,
  onOpenFeedback,
  onOpenHelp,
  onOpenBatchMatch,
  onCopyShareUrl,
}: AnalyzeTabProps) {
  const compareSet = new Set(compareIds);
  const isTrayFull = compareIds.length >= MAX_COMPARE_ITEMS;
  const remaining = Math.max(0, stats.total - results.length);

  return (
    <div className="flex flex-col pb-24">
      <SummaryBar
        stats={stats}
        totalInDb={totalInDb}
        scopeLabel={scopeLabel}
        isRaceFiltered={isRaceFiltered}
        activeFilterCount={activeFilterCount}
        onOpenRacePicker={onOpenRacePicker}
        onClearRaceFilter={onClearRaceFilter}
        onResetFilters={onResetFilters}
        onOpenFeedback={onOpenFeedback}
        onOpenHelp={onOpenHelp}
      />

      {/* クイックツールバー（出馬表・予想ボード ＋ 履歴・保存条件 ＋ 条件URLコピー） */}
      <div className="grid grid-cols-[1.25fr_0.95fr_0.85fr] gap-1.5 border-b border-slate-200/80 bg-slate-50/90 px-3 py-1.5 dark:border-slate-800/80 dark:bg-slate-900/60">
        <button
          type="button"
          onClick={onOpenBatchMatch}
          className="flex h-9 items-center justify-center gap-1 rounded-xl border border-emerald-300/90 bg-white px-2 text-[11px] font-bold text-emerald-800 shadow-2xs transition hover:bg-emerald-50 active:scale-[0.98] dark:border-emerald-500/40 dark:bg-slate-900 dark:text-emerald-300 dark:hover:bg-emerald-500/15"
        >
          <ClipboardList className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">出馬表・ボード</span>
        </button>

        <button
          type="button"
          onClick={onOpenHistory}
          className="flex h-9 items-center justify-center gap-1 rounded-xl border border-slate-300 bg-white px-2 text-[11px] font-semibold text-slate-700 shadow-2xs transition hover:bg-slate-100 active:scale-[0.98] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <Clock className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
          <span className="truncate">履歴・保存</span>
          {savedHistoryBadgeCount > 0 && (
            <span className="rounded-full bg-slate-100 px-1 py-0.2 text-[9px] font-bold text-slate-600 tabular-nums dark:bg-slate-800 dark:text-slate-300">
              {savedHistoryBadgeCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={onCopyShareUrl}
          className="flex h-9 items-center justify-center gap-1 rounded-xl border border-slate-300 bg-white px-2 text-[11px] font-semibold text-slate-700 shadow-2xs transition hover:bg-slate-100 active:scale-[0.98] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <Link2 className="h-3.5 w-3.5 shrink-0 text-sky-600 dark:text-sky-400" />
          <span className="truncate">URL共有</span>
        </button>
      </div>

      <FilterPanel
        filters={filters}
        availableYears={availableYears}
        availableGrades={availableGrades}
        availablePlaces={availablePlaces}
        jockeyEntities={jockeyEntities}
        horseEntities={horseEntities}
        activeFilterCount={activeFilterCount}
        onChange={onChangeFilters}
        onReset={onResetFilters}
        onOpenHelp={onOpenHelp}
      />

      {/* 「馬一覧 / 傾向集計・AI」ビュー切替タブ */}
      <div className="px-3 pt-2.5 pb-1.5">
        <div
          role="tablist"
          aria-label="表示モード切替"
          className="grid grid-cols-2 gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-900"
        >
          <button
            type="button"
            role="tab"
            aria-selected={subView === 'list'}
            onClick={() => onChangeSubView('list')}
            className={`flex h-9 items-center justify-center gap-1.5 rounded-lg text-xs font-bold transition ${
              subView === 'list'
                ? 'bg-white text-emerald-700 shadow-2xs dark:bg-slate-800 dark:text-emerald-300'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            <List className="h-3.5 w-3.5" />
            <span>馬一覧</span>
            <span className="text-[10px] font-semibold opacity-80 tabular-nums">
              ({stats.total.toLocaleString()})
            </span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subView === 'trends'}
            onClick={() => onChangeSubView('trends')}
            className={`flex h-9 items-center justify-center gap-1.5 rounded-lg text-xs font-bold transition ${
              subView === 'trends'
                ? 'bg-white text-violet-700 shadow-2xs dark:bg-slate-800 dark:text-violet-300'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            <BarChart3 className="h-3.5 w-3.5" />
            <span>傾向集計・AI</span>
          </button>
        </div>
      </div>

      {subView === 'trends' ? (
        <div className="pt-1">
          <MacroTrendPanel
            trends={macroTrends}
            overallStats={stats}
            conditionSummary={conditionSummary}
            conditionSignature={conditionSignature}
            isRaceFiltered={isRaceFiltered}
            scopeLabel={scopeLabel}
            raceTimeline={raceTimeline}
            geminiConfig={geminiConfig}
            analyzing={macroAnalyzing}
            analysisResult={macroResult}
            analyzedSignature={macroAnalyzedSig}
            analysisError={macroError}
            onRunAnalysis={onRunMacroAnalysis}
            onGoGeminiSettings={onGoGeminiSettings}
            onOpenProfile={onOpenProfile}
            onOpenRacePicker={onOpenRacePicker}
            onOpenHelp={onOpenHelp}
          />
        </div>
      ) : (
        <>
          {/* 並び替え・件数ヘッダー */}
          <div className="flex items-center justify-between gap-2 px-3 py-1.5">
        <span className="text-xs font-medium text-slate-500 tabular-nums dark:text-slate-400">
          表示:{' '}
          <strong className="text-slate-900 dark:text-slate-100">
            {results.length}
          </strong>{' '}
          / {stats.total}件
        </span>

        <label className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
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
            className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-800 focus:border-emerald-500 focus:outline-none dark:border-slate-700/80 dark:bg-slate-900 dark:text-slate-200"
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
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-10 text-center dark:border-slate-800 dark:bg-slate-900/40">
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
              条件に一致する出走データがありません
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              検索キーワードやチップの条件を緩めて再確認してください。
            </p>
            <button
              type="button"
              onClick={onResetFilters}
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-emerald-50 px-4 py-2 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-300 transition active:scale-95 dark:bg-emerald-500/20 dark:text-emerald-300 dark:ring-emerald-500/40"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>すべての条件をリセット</span>
            </button>

            <div className="mt-4 border-t border-slate-200/80 pt-3 dark:border-slate-800">
              <button
                type="button"
                onClick={() => onOpenFeedback('追加してほしいレース')}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 underline decoration-slate-300 underline-offset-2 transition hover:text-emerald-700 dark:text-slate-400 dark:decoration-slate-700 dark:hover:text-emerald-300"
              >
                <MessageSquarePlus className="h-3.5 w-3.5" />
                <span>欲しいレースの追加やご要望はこちら →</span>
              </button>
            </div>
          </div>
        ) : (
          <>
            {results.map((item) => (
              <RaceResultCard
                key={item.id}
                result={item}
                isPinned={compareSet.has(item.id)}
                isTrayFull={isTrayFull}
                horseMemo={horseMemos[toHorseMemoKey(item.horse_name)]}
                onTogglePin={onToggleCompare}
                onOpenProfile={onOpenProfile}
                onOpenHorseMemo={onOpenHorseMemo}
              />
            ))}

            {hasMore ? (
              <button
                type="button"
                onClick={onLoadMore}
                className="flex h-12 w-full items-center justify-center gap-1.5 rounded-2xl border border-emerald-300 bg-emerald-50 text-xs font-bold text-emerald-800 transition hover:bg-emerald-100 active:scale-[0.99] tabular-nums dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-200 dark:hover:bg-emerald-500/20"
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
        </>
      )}
    </div>
  );
}
