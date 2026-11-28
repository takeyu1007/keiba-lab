import { RotateCcw } from 'lucide-react';
import type { AggregateStats } from '../types/keiba';
import { formatPercent } from '../lib/format';

interface SummaryBarProps {
  stats: AggregateStats;
  totalInDb: number;
  activeFilterCount: number;
  onResetFilters: () => void;
}

export function SummaryBar({
  stats,
  totalInDb,
  activeFilterCount,
  onResetFilters,
}: SummaryBarProps) {
  const roiColor =
    stats.total === 0
      ? 'text-slate-400'
      : stats.winRoi >= 100
        ? 'text-emerald-400'
        : stats.winRoi >= 80
          ? 'text-amber-300'
          : 'text-slate-100';

  return (
    <header className="sticky top-0 z-30 border-b border-slate-800/90 bg-slate-950/92 backdrop-blur-md safe-top">
      <div className="px-3 pt-2.5 pb-2">
        <div className="mb-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-emerald-500/15 text-xs font-black text-emerald-400 ring-1 ring-emerald-500/30">
              KL
            </span>
            <h1 className="truncate text-sm font-bold tracking-tight text-slate-100">
              Keiba Lab
            </h1>
            <span className="rounded-full bg-slate-800/90 px-2 py-0.5 text-[10px] font-medium text-slate-300">
              JC 10年
            </span>
          </div>

          {activeFilterCount > 0 ? (
            <button
              type="button"
              onClick={onResetFilters}
              className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-300 transition active:scale-95"
            >
              <RotateCcw className="h-3 w-3" />
              <span>条件クリア ({activeFilterCount})</span>
            </button>
          ) : (
            <span className="text-[11px] text-slate-400 tabular-nums">
              全{totalInDb}件対象
            </span>
          )}
        </div>

        {/* リアルタイム集計サマリーバー */}
        <div
          className="grid grid-cols-5 gap-1 rounded-xl border border-slate-800 bg-slate-900/90 p-1.5"
          aria-label="リアルタイム集計サマリー"
        >
          <MetricCell
            label="該当"
            value={`${stats.total}`}
            sub="件"
            valueClass="text-white"
          />
          <MetricCell
            label="勝率"
            value={formatPercent(stats.winRate)}
            sub={`${stats.wins}勝`}
            valueClass="text-amber-300"
          />
          <MetricCell
            label="連対率"
            value={formatPercent(stats.placeRate)}
            sub={`${stats.places2}回`}
            valueClass="text-sky-300"
          />
          <MetricCell
            label="複勝率"
            value={formatPercent(stats.showRate)}
            sub={`${stats.shows3}回`}
            valueClass="text-emerald-300"
          />
          <MetricCell
            label="単回収"
            value={formatPercent(stats.winRoi)}
            sub={stats.winRoi >= 100 ? '100%超' : '単勝'}
            valueClass={roiColor}
          />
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
    <div className="flex flex-col items-center justify-center rounded-lg bg-slate-950/60 px-1 py-1 text-center">
      <span className="text-[10px] font-medium leading-tight text-slate-400">
        {label}
      </span>
      <span
        className={`mt-0.5 text-[13px] font-bold leading-tight tabular-nums ${valueClass}`}
      >
        {value}
      </span>
      <span className="mt-0.5 text-[9px] leading-none text-slate-500 tabular-nums">
        {sub}
      </span>
    </div>
  );
}
