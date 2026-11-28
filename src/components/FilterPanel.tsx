import { useState } from 'react';
import { ChevronDown, ChevronUp, Search, SlidersHorizontal, X } from 'lucide-react';
import type {
  FilterState,
  FrameBand,
  PopularityBand,
  RunningStyle,
  TrackFilter,
  YearFilter,
} from '../types/keiba';

interface FilterPanelProps {
  filters: FilterState;
  availableYears: number[];
  activeFilterCount: number;
  onChange: (next: FilterState) => void;
}

const FRAME_OPTIONS: { value: FrameBand; label: string }[] = [
  { value: 'inner', label: '内枠 1〜3' },
  { value: 'middle', label: '中枠 4〜6' },
  { value: 'outer', label: '外枠 7〜8' },
];

const STYLE_OPTIONS: RunningStyle[] = ['逃げ', '先行', '差し', '追込'];

const TRACK_OPTIONS: { value: TrackFilter; label: string }[] = [
  { value: 'good', label: '良' },
  { value: 'soft', label: '稍重・重・不良' },
];

const POP_OPTIONS: { value: PopularityBand; label: string }[] = [
  { value: 'fav', label: '1〜3人気' },
  { value: 'mid', label: '4〜9人気' },
  { value: 'long', label: '10人気〜' },
];

export function FilterPanel({
  filters,
  availableYears,
  activeFilterCount,
  onChange,
}: FilterPanelProps) {
  const [expanded, setExpanded] = useState(true);

  const isYearSelected = (target: YearFilter): boolean => {
    if (filters.year.type !== target.type) return false;
    if (filters.year.type === 'year' && target.type === 'year') {
      return filters.year.year === target.year;
    }
    return true;
  };

  const toggleYear = (target: YearFilter) => {
    if (isYearSelected(target) && target.type !== 'all') {
      onChange({ ...filters, year: { type: 'all' } });
    } else {
      onChange({ ...filters, year: target });
    }
  };

  return (
    <section className="border-b border-slate-800/80 bg-slate-900/50 px-3 py-2.5">
      {/* インクリメンタルサーチ（16pxでiOS Safariズーム防止） */}
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={filters.query}
            onChange={(e) => onChange({ ...filters, query: e.target.value })}
            placeholder="馬名・騎手で検索（例: ルメール）"
            aria-label="馬名・騎手名で検索"
            className="h-11 w-full rounded-xl border border-slate-700/80 bg-slate-950/90 pr-9 pl-9 text-base text-slate-100 placeholder:text-sm placeholder:text-slate-500 focus:border-emerald-500/70 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
          />
          {filters.query.length > 0 && (
            <button
              type="button"
              onClick={() => onChange({ ...filters, query: '' })}
              aria-label="検索語をクリア"
              className="absolute top-1/2 right-1.5 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800 hover:text-slate-200"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          aria-expanded={expanded}
          className={`flex h-11 shrink-0 items-center gap-1 rounded-xl border px-3 text-xs font-semibold transition active:scale-95 ${
            activeFilterCount > 0
              ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
              : 'border-slate-700/80 bg-slate-900 text-slate-300'
          }`}
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          <span>条件</span>
          {expanded ? (
            <ChevronUp className="h-3.5 w-3.5" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5" />
          )}
        </button>
      </div>

      {/* クイックフィルタチップ群（AND条件） */}
      {expanded && (
        <div className="mt-2.5 space-y-2">
          {/* 開催年 */}
          <ChipRow label="開催年">
            <FilterChip
              active={isYearSelected({ type: 'all' })}
              onClick={() => toggleYear({ type: 'all' })}
            >
              全期間
            </FilterChip>
            <FilterChip
              active={isYearSelected({ type: 'recent3' })}
              onClick={() => toggleYear({ type: 'recent3' })}
            >
              直近3年
            </FilterChip>
            <FilterChip
              active={isYearSelected({ type: 'recent5' })}
              onClick={() => toggleYear({ type: 'recent5' })}
            >
              直近5年
            </FilterChip>
            {availableYears.map((yr) => (
              <FilterChip
                key={yr}
                active={isYearSelected({ type: 'year', year: yr })}
                onClick={() => toggleYear({ type: 'year', year: yr })}
              >
                {yr}
              </FilterChip>
            ))}
          </ChipRow>

          {/* 枠順帯 */}
          <ChipRow label="枠順帯">
            {FRAME_OPTIONS.map((opt) => (
              <FilterChip
                key={opt.value}
                active={filters.frameBand === opt.value}
                onClick={() =>
                  onChange({
                    ...filters,
                    frameBand:
                      filters.frameBand === opt.value ? null : opt.value,
                  })
                }
              >
                {opt.label}
              </FilterChip>
            ))}
          </ChipRow>

          {/* 脚質 */}
          <ChipRow label="脚質">
            {STYLE_OPTIONS.map((style) => (
              <FilterChip
                key={style}
                active={filters.runningStyle === style}
                onClick={() =>
                  onChange({
                    ...filters,
                    runningStyle:
                      filters.runningStyle === style ? null : style,
                  })
                }
              >
                {style}
              </FilterChip>
            ))}
          </ChipRow>

          {/* 馬場状態 */}
          <ChipRow label="馬場">
            {TRACK_OPTIONS.map((opt) => (
              <FilterChip
                key={opt.value}
                active={filters.track === opt.value}
                onClick={() =>
                  onChange({
                    ...filters,
                    track: filters.track === opt.value ? null : opt.value,
                  })
                }
              >
                {opt.label}
              </FilterChip>
            ))}
          </ChipRow>

          {/* 人気帯 */}
          <ChipRow label="人気帯">
            {POP_OPTIONS.map((opt) => (
              <FilterChip
                key={opt.value}
                active={filters.popularityBand === opt.value}
                onClick={() =>
                  onChange({
                    ...filters,
                    popularityBand:
                      filters.popularityBand === opt.value ? null : opt.value,
                  })
                }
              >
                {opt.label}
              </FilterChip>
            ))}
          </ChipRow>
        </div>
      )}
    </section>
  );
}

function ChipRow({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-center gap-2">
      <span className="w-11 shrink-0 text-[11px] font-semibold text-slate-400">
        {label}
      </span>
      <div className="no-scrollbar flex flex-1 items-center gap-1.5 overflow-x-auto py-0.5">
        {children}
      </div>
    </div>
  );
}

function FilterChip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`shrink-0 rounded-full border px-2.5 py-1 text-xs font-medium transition active:scale-95 tabular-nums ${
        active
          ? 'border-emerald-400/70 bg-emerald-500/20 text-emerald-200 shadow-xs shadow-emerald-500/20'
          : 'border-slate-700/80 bg-slate-900/90 text-slate-300 hover:border-slate-600'
      }`}
    >
      {children}
    </button>
  );
}
