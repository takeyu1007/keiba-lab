import { useState } from 'react';
import {
  CalendarRange,
  ChevronDown,
  ChevronUp,
  RotateCcw,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import type {
  DistanceBand,
  FilterState,
  FrameBand,
  PopularityBand,
  RunningStyle,
  SurfaceFilter,
  TrackFilter,
} from '../types/keiba';
import { GRADE_LABELS, PLACE_LABELS } from '../lib/codes';

interface FilterPanelProps {
  filters: FilterState;
  availableYears: number[];
  availableGrades: number[];
  availablePlaces: number[];
  activeFilterCount: number;
  onChange: (next: FilterState) => void;
  onReset: () => void;
}

const SURFACE_OPTIONS: { value: SurfaceFilter; label: string }[] = [
  { value: 1, label: '芝' },
  { value: 2, label: 'ダート' },
];

const DISTANCE_OPTIONS: { value: DistanceBand; label: string }[] = [
  { value: 'sprint', label: '短距離 〜1400' },
  { value: 'mile', label: 'マイル 1401〜1800' },
  { value: 'middle', label: '中距離 1801〜2200' },
  { value: 'long', label: '長距離 2201〜' },
];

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
  availableGrades,
  availablePlaces,
  activeFilterCount,
  onChange,
  onReset,
}: FilterPanelProps) {
  const [expanded, setExpanded] = useState(true);
  const [yearDetailOpen, setYearDetailOpen] = useState(false);

  const selectedYears =
    filters.year.type === 'years' ? filters.year.years : [];
  const rangeFrom =
    filters.year.type === 'range' ? filters.year.from : null;
  const rangeTo =
    filters.year.type === 'range' ? filters.year.to : null;

  const isCustomYearActive =
    filters.year.type === 'range' || filters.year.type === 'years';

  const customYearSummary = (() => {
    if (filters.year.type === 'years' && filters.year.years.length > 0) {
      return `${filters.year.years.length}年`;
    }
    if (filters.year.type === 'range') {
      const f = filters.year.from;
      const t = filters.year.to;
      if (f !== null && t !== null) {
        return `${Math.min(f, t)}〜${Math.max(f, t)}`;
      }
      if (f !== null) return `${f}〜`;
      if (t !== null) return `〜${t}`;
    }
    return null;
  })();

  const togglePresetYear = (
    preset: 'all' | 'recent3' | 'recent5' | 'recent10',
  ) => {
    if (preset === 'all') {
      onChange({ ...filters, year: { type: 'all' } });
      return;
    }
    if (filters.year.type === preset) {
      onChange({ ...filters, year: { type: 'all' } });
    } else {
      onChange({ ...filters, year: { type: preset } });
    }
  };

  const handleRangeChange = (nextFrom: number | null, nextTo: number | null) => {
    if (nextFrom === null && nextTo === null) {
      onChange({ ...filters, year: { type: 'all' } });
    } else {
      onChange({ ...filters, year: { type: 'range', from: nextFrom, to: nextTo } });
    }
  };

  const toggleSingleYear = (yr: number) => {
    const current = filters.year.type === 'years' ? filters.year.years : [];
    const next = current.includes(yr)
      ? current.filter((y) => y !== yr)
      : [...current, yr].sort((a, b) => b - a);

    onChange({
      ...filters,
      year:
        next.length === 0 ? { type: 'all' } : { type: 'years', years: next },
    });
  };

  const hasAnyFilter = activeFilterCount > 0;

  return (
    <section className="border-b border-slate-200 bg-white px-3 py-2.5 dark:border-slate-800/80 dark:bg-slate-900/50">
      {/* 検索バー + リセット + 条件開閉 */}
      <div className="flex items-center gap-1.5">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={filters.query}
            onChange={(e) => onChange({ ...filters, query: e.target.value })}
            placeholder="馬名・騎手で検索"
            aria-label="馬名・騎手名で検索"
            className="h-11 w-full rounded-xl border border-slate-300 bg-slate-50 pr-8 pl-8 text-base text-slate-900 placeholder:text-sm placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-700/80 dark:bg-slate-950/90 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-slate-950"
          />
          {filters.query.length > 0 && (
            <button
              type="button"
              onClick={() => onChange({ ...filters, query: '' })}
              aria-label="検索語をクリア"
              className="absolute top-1/2 right-1 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* 検索テキスト・全フィルタ一括リセットボタン */}
        <button
          type="button"
          onClick={onReset}
          disabled={!hasAnyFilter}
          aria-label="検索と条件をすべてリセット"
          className={`flex h-11 shrink-0 items-center gap-1 rounded-xl border px-2 text-xs font-semibold transition ${
            hasAnyFilter
              ? 'border-rose-300 bg-rose-50 text-rose-700 active:scale-95 dark:border-rose-500/50 dark:bg-rose-500/15 dark:text-rose-200'
              : 'cursor-not-allowed border-slate-200 bg-slate-50 text-slate-400 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-600'
          }`}
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>リセット</span>
        </button>

        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          aria-expanded={expanded}
          className={`flex h-11 shrink-0 items-center gap-1 rounded-xl border px-2 text-xs font-semibold transition active:scale-95 ${
            hasAnyFilter
              ? 'border-emerald-400 bg-emerald-50 text-emerald-800 shadow-2xs dark:border-emerald-400/60 dark:bg-emerald-500/20 dark:text-emerald-200 dark:shadow-emerald-500/20'
              : 'border-slate-300 bg-slate-50 text-slate-700 dark:border-slate-700/80 dark:bg-slate-900 dark:text-slate-300'
          }`}
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          <span>条件</span>
          {hasAnyFilter && (
            <span className="rounded-full bg-emerald-600/15 px-1.5 py-0.5 text-[10px] font-bold leading-none text-emerald-800 tabular-nums dark:bg-emerald-400/25 dark:text-emerald-100">
              ({activeFilterCount})
            </span>
          )}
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
          {/* 開催年: 常時表示はクイックボタン1行 + 「年度を詳しく指定」トグル */}
          <div className="space-y-1.5">
            <div className="flex items-start gap-2">
              <span className="w-11 shrink-0 pt-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                開催年
              </span>
              <div className="flex flex-1 flex-wrap items-center gap-1">
                <FilterChip
                  compact
                  active={filters.year.type === 'all'}
                  onClick={() => togglePresetYear('all')}
                >
                  全期間
                </FilterChip>
                <FilterChip
                  compact
                  active={filters.year.type === 'recent3'}
                  onClick={() => togglePresetYear('recent3')}
                >
                  直近3年
                </FilterChip>
                <FilterChip
                  compact
                  active={filters.year.type === 'recent5'}
                  onClick={() => togglePresetYear('recent5')}
                >
                  直近5年
                </FilterChip>
                <FilterChip
                  compact
                  active={filters.year.type === 'recent10'}
                  onClick={() => togglePresetYear('recent10')}
                >
                  直近10年
                </FilterChip>
                <button
                  type="button"
                  onClick={() => setYearDetailOpen((prev) => !prev)}
                  aria-expanded={yearDetailOpen}
                  className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-1 text-[11px] font-semibold transition active:scale-95 ${
                    isCustomYearActive
                      ? 'border-emerald-500 bg-emerald-50 text-emerald-800 dark:border-emerald-400/70 dark:bg-emerald-500/20 dark:text-emerald-200'
                      : 'border-slate-300 bg-slate-50 text-slate-600 hover:border-slate-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                  }`}
                >
                  <CalendarRange className="h-3 w-3" />
                  <span>
                    {customYearSummary
                      ? `詳細: ${customYearSummary}`
                      : '年度を詳しく指定'}
                  </span>
                  {yearDetailOpen ? (
                    <ChevronUp className="h-3 w-3" />
                  ) : (
                    <ChevronDown className="h-3 w-3" />
                  )}
                </button>
              </div>
            </div>

            {/* 年度詳細ドロワー: 開始年〜終了年セレクト + 個別年チェックボックス一覧 */}
            {yearDetailOpen && (
              <div className="rounded-xl border border-slate-200 bg-slate-50/90 p-2.5 space-y-2.5 dark:border-slate-800 dark:bg-slate-950/70">
                {/* 範囲指定セレクトボックス */}
                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                      期間で絞り込み（開始年〜終了年）
                    </span>
                    {filters.year.type === 'range' && (
                      <button
                        type="button"
                        onClick={() =>
                          onChange({ ...filters, year: { type: 'all' } })
                        }
                        className="text-[10px] font-semibold text-rose-600 hover:underline dark:text-rose-400"
                      >
                        解除
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-1.5">
                    <select
                      aria-label="開始年"
                      value={rangeFrom ?? ''}
                      onChange={(e) => {
                        const val = e.target.value
                          ? Number(e.target.value)
                          : null;
                        handleRangeChange(val, rangeTo);
                      }}
                      className="h-9 rounded-lg border border-slate-300 bg-white px-2 text-xs font-medium text-slate-800 tabular-nums focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    >
                      <option value="">開始年（指定なし）</option>
                      {availableYears.map((yr) => (
                        <option key={yr} value={yr}>
                          {yr}年〜
                        </option>
                      ))}
                    </select>

                    <span className="text-xs font-bold text-slate-400">〜</span>

                    <select
                      aria-label="終了年"
                      value={rangeTo ?? ''}
                      onChange={(e) => {
                        const val = e.target.value
                          ? Number(e.target.value)
                          : null;
                        handleRangeChange(rangeFrom, val);
                      }}
                      className="h-9 rounded-lg border border-slate-300 bg-white px-2 text-xs font-medium text-slate-800 tabular-nums focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    >
                      <option value="">終了年（指定なし）</option>
                      {availableYears.map((yr) => (
                        <option key={yr} value={yr}>
                          〜{yr}年
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* 個別年の複数選択チェックボックス一覧 */}
                <div className="border-t border-slate-200 pt-2 dark:border-slate-800">
                  <div className="mb-1.5 flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                      個別年で選択（複数チェック可）
                    </span>
                    {selectedYears.length > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          onChange({ ...filters, year: { type: 'all' } })
                        }
                        className="text-[10px] font-semibold text-rose-600 hover:underline dark:text-rose-400"
                      >
                        選択解除 ({selectedYears.length})
                      </button>
                    )}
                  </div>
                  <div className="grid max-h-36 grid-cols-4 gap-1.5 overflow-y-auto pr-0.5">
                    {availableYears.map((yr) => {
                      const checked = selectedYears.includes(yr);
                      return (
                        <label
                          key={yr}
                          className={`flex cursor-pointer items-center justify-center gap-1 rounded-lg border px-1.5 py-1.5 text-[11px] font-semibold transition select-none tabular-nums ${
                            checked
                              ? 'border-emerald-500 bg-emerald-50 text-emerald-800 dark:border-emerald-400/70 dark:bg-emerald-500/20 dark:text-emerald-200'
                              : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleSingleYear(yr)}
                            className="h-3.5 w-3.5 rounded border-slate-400 accent-emerald-600 dark:border-slate-600 dark:accent-emerald-500"
                          />
                          <span>{yr}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* コース・グレード軸（グレード / 競馬場 / コース種別 / 距離帯） */}
          <div className="space-y-1.5 border-t border-slate-200/80 pt-2 dark:border-slate-800/80">
            {/* グレード（DB内存在値から動的表示・1種のみ時はグレーアウト配慮） */}
            {availableGrades.length > 0 && (
              <ChipRow label="ｸﾞﾚｰﾄﾞ">
                {availableGrades.length === 1 ? (
                  <span
                    aria-label={`現在は${GRADE_LABELS[availableGrades[0]] ?? availableGrades[0]}のみ収録`}
                    className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-100/80 px-2.5 py-0.5 text-[11px] font-medium text-slate-400 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-500"
                  >
                    <span>
                      {GRADE_LABELS[availableGrades[0]] ?? availableGrades[0]}
                      のみ収録（自動適用）
                    </span>
                  </span>
                ) : (
                  <>
                    <FilterChip
                      compact
                      active={filters.grade === null}
                      onClick={() => onChange({ ...filters, grade: null })}
                    >
                      すべて
                    </FilterChip>
                    {availableGrades.map((gradeCode) => (
                      <FilterChip
                        key={gradeCode}
                        compact
                        active={filters.grade === gradeCode}
                        onClick={() =>
                          onChange({
                            ...filters,
                            grade:
                              filters.grade === gradeCode ? null : gradeCode,
                          })
                        }
                      >
                        {GRADE_LABELS[gradeCode] ?? String(gradeCode)}
                      </FilterChip>
                    ))}
                  </>
                )}
              </ChipRow>
            )}

            {/* 競馬場（DB内存在値から動的生成） */}
            {availablePlaces.length > 0 && (
              <ChipRow label="競馬場">
                <FilterChip
                  compact
                  active={filters.place === null}
                  onClick={() => onChange({ ...filters, place: null })}
                >
                  すべて
                </FilterChip>
                {availablePlaces.map((placeCode) => (
                  <FilterChip
                    key={placeCode}
                    compact
                    active={filters.place === placeCode}
                    onClick={() =>
                      onChange({
                        ...filters,
                        place: filters.place === placeCode ? null : placeCode,
                      })
                    }
                  >
                    {PLACE_LABELS[placeCode] ?? String(placeCode)}
                  </FilterChip>
                ))}
              </ChipRow>
            )}

            {/* コース種別（芝 / ダート） */}
            <ChipRow label="コース">
              <FilterChip
                compact
                active={filters.surface === null}
                onClick={() => onChange({ ...filters, surface: null })}
              >
                すべて
              </FilterChip>
              {SURFACE_OPTIONS.map((opt) => (
                <FilterChip
                  key={opt.value}
                  compact
                  active={filters.surface === opt.value}
                  onClick={() =>
                    onChange({
                      ...filters,
                      surface:
                        filters.surface === opt.value ? null : opt.value,
                    })
                  }
                >
                  {opt.label}
                </FilterChip>
              ))}
            </ChipRow>

            {/* 距離帯 */}
            <ChipRow label="距離帯">
              <FilterChip
                compact
                active={filters.distanceBand === null}
                onClick={() => onChange({ ...filters, distanceBand: null })}
              >
                すべて
              </FilterChip>
              {DISTANCE_OPTIONS.map((opt) => (
                <FilterChip
                  key={opt.value}
                  compact
                  active={filters.distanceBand === opt.value}
                  onClick={() =>
                    onChange({
                      ...filters,
                      distanceBand:
                        filters.distanceBand === opt.value ? null : opt.value,
                    })
                  }
                >
                  {opt.label}
                </FilterChip>
              ))}
            </ChipRow>
          </div>

          {/* 枠順帯 */}
          <div className="space-y-2 border-t border-slate-200/80 pt-2 dark:border-slate-800/80">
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
      <span className="w-11 shrink-0 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
        {label}
      </span>
      <div className="flex flex-1 flex-wrap items-center gap-1.5">
        {children}
      </div>
    </div>
  );
}

function FilterChip({
  active,
  compact = false,
  onClick,
  children,
}: {
  active: boolean;
  compact?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`shrink-0 rounded-full border font-medium transition active:scale-95 tabular-nums ${
        compact ? 'px-2 py-1 text-[11px]' : 'px-2.5 py-1 text-xs'
      } ${
        active
          ? 'border-emerald-500 bg-emerald-50 text-emerald-800 shadow-2xs dark:border-emerald-400/70 dark:bg-emerald-500/20 dark:text-emerald-200 dark:shadow-emerald-500/20'
          : 'border-slate-300 bg-slate-50 text-slate-700 hover:border-slate-400 dark:border-slate-700/80 dark:bg-slate-900/90 dark:text-slate-300 dark:hover:border-slate-600'
      }`}
    >
      {children}
    </button>
  );
}
