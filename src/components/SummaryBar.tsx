import { ChevronDown, MessageSquarePlus, RotateCcw, X } from 'lucide-react';
import type { AggregateStats } from '../types/keiba';
import type { FeedbackCategory } from '../lib/feedback';
import type { HelpTopicId } from '../lib/helpGuide';
import { formatPercent } from '../lib/format';
import { HelpIconButton } from './HelpIconButton';

interface SummaryBarProps {
  stats: AggregateStats;
  totalInDb: number;
  scopeLabel: string;
  isRaceFiltered: boolean;
  activeFilterCount: number;
  onOpenRacePicker: () => void;
  onClearRaceFilter: () => void;
  onResetFilters: () => void;
  onOpenFeedback: (category?: FeedbackCategory) => void;
  onOpenHelp: (topic: HelpTopicId) => void;
}

export function SummaryBar({
  stats,
  totalInDb,
  scopeLabel,
  isRaceFiltered,
  activeFilterCount,
  onOpenRacePicker,
  onClearRaceFilter,
  onResetFilters,
  onOpenFeedback,
  onOpenHelp,
}: SummaryBarProps) {
  const roiColor =
    stats.total === 0
      ? 'text-slate-400 dark:text-slate-400'
      : stats.winRoi >= 100
        ? 'text-emerald-700 dark:text-emerald-400'
        : stats.winRoi >= 80
          ? 'text-amber-700 dark:text-amber-300'
          : 'text-slate-900 dark:text-slate-100';

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-md safe-top dark:border-slate-800/90 dark:bg-slate-950/92">
      <div className="px-3 pt-2.5 pb-2">
        <div className="mb-2 flex items-center justify-between gap-1.5">
          <div className="flex min-w-0 items-center gap-1.5">
            <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-emerald-50 text-xs font-black text-emerald-700 ring-1 ring-emerald-300 dark:bg-emerald-500/15 dark:text-emerald-400 dark:ring-emerald-500/30">
              KL
            </span>
            <h1 className="hidden shrink-0 text-sm font-bold tracking-tight text-slate-900 min-[360px]:block dark:text-slate-100">
              Keiba Lab
            </h1>

            {/* レース切替ピッカー起動ボタン */}
            <div className="flex min-w-0 items-center gap-0.5">
              <button
                type="button"
                onClick={onOpenRacePicker}
                aria-label={`対象レースを切り替え（現在: ${scopeLabel}）`}
                className={`inline-flex max-w-[175px] items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-bold transition active:scale-95 ${
                  isRaceFiltered
                    ? 'border-emerald-400 bg-emerald-50 text-emerald-800 dark:border-emerald-400/70 dark:bg-emerald-500/20 dark:text-emerald-200'
                    : 'border-slate-200 bg-slate-100 text-slate-700 hover:border-emerald-300 hover:bg-emerald-50/70 dark:border-slate-700 dark:bg-slate-800/90 dark:text-slate-200 dark:hover:border-emerald-500/50'
                }`}
              >
                <span className="truncate">{scopeLabel}</span>
                <ChevronDown className="h-3 w-3 shrink-0 opacity-75" />
              </button>

              {isRaceFiltered && (
                <button
                  type="button"
                  onClick={onClearRaceFilter}
                  aria-label="全レース横断に戻す"
                  title="全レース横断に戻す"
                  className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {activeFilterCount > 0 ? (
              <button
                type="button"
                onClick={onResetFilters}
                className="inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-700 transition active:scale-95 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-300"
              >
                <RotateCcw className="h-3 w-3" />
                <span>クリア ({activeFilterCount})</span>
              </button>
            ) : (
              <span className="text-[11px] font-medium text-slate-500 tabular-nums dark:text-slate-400">
                全{totalInDb}件
              </span>
            )}

            <HelpIconButton
              size="header"
              label="サイトマップ・使い方ガイドを開く"
              onClick={() => onOpenHelp('overview')}
            />

            <button
              type="button"
              onClick={() => onOpenFeedback('追加してほしいレース')}
              aria-label="ご意見・レース追加の要望を送る"
              title="ご意見・要望を送る"
              className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-slate-600 transition hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700 active:scale-95 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-emerald-500/40 dark:hover:bg-emerald-500/15 dark:hover:text-emerald-300"
            >
              <MessageSquarePlus className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* リアルタイム集計サマリーバー */}
        <div
          className="rounded-xl border border-slate-200 bg-slate-50 p-1.5 dark:border-slate-800 dark:bg-slate-900/90"
          aria-label="リアルタイム集計サマリー"
        >
          <div className="grid grid-cols-5 gap-1">
            <MetricCell
              label="該当"
              value={`${stats.total}`}
              sub="件"
              valueClass="text-slate-900 dark:text-white"
            />
            <MetricCell
              label="勝率"
              value={formatPercent(stats.winRate)}
              sub={`${stats.wins}勝`}
              valueClass="text-amber-700 dark:text-amber-300"
            />
            <MetricCell
              label="連対率"
              value={formatPercent(stats.placeRate)}
              sub={`${stats.places2}回`}
              valueClass="text-sky-700 dark:text-sky-300"
            />
            <MetricCell
              label="複勝率"
              value={formatPercent(stats.showRate)}
              sub={`${stats.shows3}回`}
              valueClass="text-emerald-700 dark:text-emerald-300"
            />
            <MetricCell
              label="単回収"
              value={formatPercent(stats.winRoi)}
              sub={stats.winRoi >= 100 ? '100%超' : '単勝'}
              valueClass={roiColor}
            />
          </div>

          {/* 競馬の着度数表記 {1着}-{2着}-{3着}-{4着以下} */}
          <div className="mt-1.5 flex items-center justify-between rounded-lg bg-white px-2.5 py-1 text-[11px] ring-1 ring-slate-200/80 dark:bg-slate-950/70 dark:ring-0">
            <span className="inline-flex items-center gap-1 font-medium text-slate-600 dark:text-slate-400">
              <span>着度数（1着-2着-3着-着外）</span>
              <HelpIconButton
                size="xs"
                label="集計サマリー・単回収率・着度数の見方"
                onClick={() => onOpenHelp('summary')}
              />
            </span>
            <span
              className="font-bold tracking-wide tabular-nums"
              aria-label={`着度数 ${stats.wins}勝 ${stats.seconds}回2着 ${stats.thirds}回3着 ${stats.others}回着外`}
            >
              <span className="text-amber-700 dark:text-amber-300">
                {stats.wins}
              </span>
              <span className="mx-1 text-slate-400 dark:text-slate-600">-</span>
              <span className="text-slate-800 dark:text-slate-200">
                {stats.seconds}
              </span>
              <span className="mx-1 text-slate-400 dark:text-slate-600">-</span>
              <span className="text-orange-600 dark:text-orange-400">
                {stats.thirds}
              </span>
              <span className="mx-1 text-slate-400 dark:text-slate-600">-</span>
              <span className="text-slate-500 dark:text-slate-400">
                {stats.others}
              </span>
            </span>
          </div>
        </div>
      </div>
    </header>
  );
}

interface MetricCellProps {
  label: string;
  value: string;
  sub: string;
  valueClass: string;
}

function MetricCell({ label, value, sub, valueClass }: MetricCellProps) {
  return (
    <div className="flex flex-col items-center justify-center rounded-lg bg-white px-1 py-1 text-center ring-1 ring-slate-200/70 dark:bg-slate-950/60 dark:ring-0">
      <span className="text-[10px] font-medium leading-tight text-slate-500 dark:text-slate-400">
        {label}
      </span>
      <span
        className={`mt-0.5 text-[13px] font-bold leading-tight tabular-nums ${valueClass}`}
      >
        {value}
      </span>
      <span className="mt-0.5 text-[9px] leading-none text-slate-400 tabular-nums dark:text-slate-500">
        {sub}
      </span>
    </div>
  );
}
