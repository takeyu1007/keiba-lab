import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarRange,
  Check,
  ChevronDown,
  ChevronUp,
  HelpCircle,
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
  SearchChip,
  SearchEntity,
  SurfaceFilter,
} from '../types/keiba';
import { GRADE_LABELS, PLACE_LABELS } from '../lib/codes';
import type { HelpTopicId } from '../lib/helpGuide';
import {
  buildSearchIndex,
  normalizeForSearch,
  searchEntities,
  type IndexedSearchEntity,
} from '../lib/searchNormalize';

interface FilterPanelProps {
  filters: FilterState;
  availableYears: number[];
  availableGrades: number[];
  availablePlaces: number[];
  jockeyEntities: SearchEntity[];
  horseEntities: SearchEntity[];
  activeFilterCount: number;
  onChange: (next: FilterState) => void;
  onReset: () => void;
  onOpenHelp: (topic: HelpTopicId) => void;
}

const SURFACE_OPTIONS: { value: SurfaceFilter; label: string }[] = [
  { value: 1, label: '芝' },
  { value: 2, label: 'ダート' },
];
const ALL_SURFACE_VALUES: SurfaceFilter[] = SURFACE_OPTIONS.map((o) => o.value);

const DISTANCE_OPTIONS: { value: DistanceBand; label: string }[] = [
  { value: 'sprint', label: '短距離 〜1400' },
  { value: 'mile', label: 'マイル 1401〜1800' },
  { value: 'middle', label: '中距離 1801〜2200' },
  { value: 'long', label: '長距離 2201〜' },
];
const ALL_DISTANCE_VALUES: DistanceBand[] = DISTANCE_OPTIONS.map(
  (o) => o.value,
);

const FRAME_OPTIONS: { value: FrameBand; label: string }[] = [
  { value: 'inner', label: '内枠 1〜3' },
  { value: 'middle', label: '中枠 4〜6' },
  { value: 'outer', label: '外枠 7〜8' },
];
const ALL_FRAME_VALUES: FrameBand[] = FRAME_OPTIONS.map((o) => o.value);

const STYLE_OPTIONS: RunningStyle[] = ['逃げ', '先行', '差し', '追込'];

const TRACK_OPTIONS: { value: number; label: string }[] = [
  { value: 1, label: '良' },
  { value: 2, label: '稍重' },
  { value: 3, label: '重' },
  { value: 4, label: '不良' },
];
const ALL_TRACK_VALUES: number[] = TRACK_OPTIONS.map((o) => o.value);

const POP_OPTIONS: { value: PopularityBand; label: string }[] = [
  { value: 'fav', label: '1〜3人気' },
  { value: 'mid', label: '4〜9人気' },
  { value: 'long', label: '10人気〜' },
];
const ALL_POP_VALUES: PopularityBand[] = POP_OPTIONS.map((o) => o.value);

function toggleMultiOption<T>(
  current: T[],
  value: T,
  allValues: readonly T[],
): T[] {
  const next = current.includes(value)
    ? current.filter((v) => v !== value)
    : [...current, value];
  // 同じ行の全選択肢が選ばれたら「すべて（絞り込みなし）」へ正規化
  if (allValues.length > 0 && next.length >= allValues.length) {
    return [];
  }
  return next;
}

export function FilterPanel({
  filters,
  availableYears,
  availableGrades,
  availablePlaces,
  jockeyEntities,
  horseEntities,
  activeFilterCount,
  onChange,
  onReset,
  onOpenHelp,
}: FilterPanelProps) {
  const [expanded, setExpanded] = useState(true);
  const [yearDetailOpen, setYearDetailOpen] = useState(false);
  const [draftQuery, setDraftQuery] = useState('');
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const searchBoxRef = useRef<HTMLDivElement | null>(null);

  const searchIndex = useMemo(
    () => buildSearchIndex(jockeyEntities, horseEntities),
    [jockeyEntities, horseEntities],
  );

  const suggestions = useMemo(
    () =>
      draftQuery.trim().length > 0
        ? searchEntities(draftQuery, searchIndex, 10)
        : [],
    [draftQuery, searchIndex],
  );

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (
        searchBoxRef.current &&
        !searchBoxRef.current.contains(e.target as Node)
      ) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const isEntitySelected = (entity: IndexedSearchEntity) =>
    filters.searchChips.some(
      (c) =>
        (entity.type === 'jockey' && c.kind === 'jockey' && c.id === entity.id) ||
        (entity.type === 'horse' && c.kind === 'horse' && c.id === entity.id),
    );

  const handleToggleEntityChip = (entity: IndexedSearchEntity) => {
    const exists = isEntitySelected(entity);
    const nextChips: SearchChip[] = exists
      ? filters.searchChips.filter(
          (c) => !(c.kind === entity.type && c.id === entity.id),
        )
      : [
          ...filters.searchChips,
          entity.type === 'jockey'
            ? { kind: 'jockey', id: entity.id, label: entity.name }
            : { kind: 'horse', id: entity.id, label: entity.name },
        ];
    onChange({ ...filters, searchChips: nextChips });
    setDraftQuery('');
    setDropdownOpen(false);
  };

  const handleCommitSearch = () => {
    const trimmed = draftQuery.trim();
    if (!trimmed) return;

    // 入力文字列が既存マスタと完全一致するならエンティティチップとして確定
    const qNorm = normalizeForSearch(trimmed);
    const exactMatch = suggestions.find((s) => s.normalizedName === qNorm);
    if (exactMatch) {
      if (!isEntitySelected(exactMatch)) {
        handleToggleEntityChip(exactMatch);
      } else {
        setDraftQuery('');
        setDropdownOpen(false);
      }
      return;
    }

    // 複数候補にまたがる語（例: 「横山」「yoko」「武」）はキーワードチップとして追加
    const dupKeyword = filters.searchChips.some(
      (c) =>
        c.kind === 'keyword' &&
        normalizeForSearch(c.label) === qNorm,
    );
    if (!dupKeyword) {
      onChange({
        ...filters,
        searchChips: [
          ...filters.searchChips,
          { kind: 'keyword', label: trimmed },
        ],
      });
    }
    setDraftQuery('');
    setDropdownOpen(false);
  };

  const handleRemoveChip = (index: number) => {
    onChange({
      ...filters,
      searchChips: filters.searchChips.filter((_, idx) => idx !== index),
    });
  };

  const handleResetAll = () => {
    setDraftQuery('');
    setDropdownOpen(false);
    onReset();
  };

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
      {/* 検索バー（候補ドロップダウン付き） + 決定 + リセット + 条件開閉 */}
      <div className="flex items-center gap-1.5">
        <div ref={searchBoxRef} className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={draftQuery}
            onFocus={() => {
              if (draftQuery.trim().length > 0) setDropdownOpen(true);
            }}
            onChange={(e) => {
              setDraftQuery(e.target.value);
              setDropdownOpen(e.target.value.trim().length > 0);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleCommitSearch();
              } else if (e.key === 'Escape') {
                setDropdownOpen(false);
              }
            }}
            placeholder="馬・騎手（例: yoko, ルメール）"
            aria-label="馬名・騎手名で検索（漢字・かな・ローマ字対応）"
            autoComplete="off"
            className="h-11 w-full rounded-xl border border-slate-300 bg-slate-50 pr-8 pl-8 text-base text-slate-900 placeholder:text-xs placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-700/80 dark:bg-slate-950/90 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-slate-950"
          />
          {draftQuery.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setDraftQuery('');
                setDropdownOpen(false);
              }}
              aria-label="入力をクリア"
              className="absolute top-1/2 right-1 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            >
              <X className="h-4 w-4" />
            </button>
          )}

          {/* オートコンプリート候補ドロップダウン */}
          {dropdownOpen && draftQuery.trim().length > 0 && (
            <div
              role="listbox"
              aria-label="馬名・騎手名の検索候補"
              className="absolute top-full right-0 left-0 z-40 mt-1.5 max-h-64 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900"
            >
              {suggestions.length === 0 ? (
                <div className="px-3 py-3 text-xs text-slate-500 dark:text-slate-400">
                  該当候補なし（「決定」でキーワード検索を追加できます）
                </div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {suggestions.map((entity) => {
                    const selected = isEntitySelected(entity);
                    return (
                      <button
                        key={`${entity.type}-${entity.id}`}
                        type="button"
                        role="option"
                        aria-selected={selected}
                        onClick={() => handleToggleEntityChip(entity)}
                        className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left transition ${
                          selected
                            ? 'bg-emerald-50/80 dark:bg-emerald-500/15'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800/80'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <span
                            className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold ${
                              entity.type === 'jockey'
                                ? 'bg-sky-100 text-sky-800 dark:bg-sky-500/20 dark:text-sky-300'
                                : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300'
                            }`}
                          >
                            {entity.type === 'jockey' ? '騎手' : '馬'}
                          </span>
                          <div className="min-w-0">
                            <div className="truncate text-xs font-bold text-slate-900 dark:text-slate-100">
                              {entity.name}
                            </div>
                            {entity.reading &&
                              entity.reading !==
                                normalizeForSearch(entity.name) && (
                                <div className="truncate text-[10px] text-slate-400 dark:text-slate-500">
                                  {entity.reading}
                                </div>
                              )}
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-1.5">
                          <span className="text-[10px] text-slate-400 tabular-nums dark:text-slate-500">
                            {entity.count}件
                          </span>
                          {selected && (
                            <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* 決定ボタン（検索窓とリセットの間に配置） */}
        <button
          type="button"
          onClick={handleCommitSearch}
          disabled={draftQuery.trim().length === 0}
          className="flex h-11 shrink-0 items-center justify-center rounded-xl bg-emerald-600 px-2.5 text-xs font-bold text-white shadow-2xs transition hover:bg-emerald-700 active:scale-95 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400 dark:disabled:bg-slate-800 dark:disabled:text-slate-600"
        >
          決定
        </button>

        {/* 全フィルタ一括リセットボタン */}
        <button
          type="button"
          onClick={handleResetAll}
          disabled={!hasAnyFilter && draftQuery.length === 0}
          aria-label="検索と条件をすべてリセット"
          title="すべてリセット"
          className={`flex h-11 shrink-0 items-center gap-1 rounded-xl border px-2 text-xs font-semibold transition ${
            hasAnyFilter || draftQuery.length > 0
              ? 'border-rose-300 bg-rose-50 text-rose-700 active:scale-95 dark:border-rose-500/50 dark:bg-rose-500/15 dark:text-rose-200'
              : 'cursor-not-allowed border-slate-200 bg-slate-50 text-slate-400 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-600'
          }`}
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span className="hidden min-[400px]:inline">リセット</span>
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

      {/* 確定済み 複数選択チップ（検索窓の直下に表示） */}
      {filters.searchChips.length > 0 && (
        <div className="mt-2 space-y-1">
          <div className="flex flex-wrap items-center gap-1.5">
            {filters.searchChips.map((chip, idx) => {
              const chipStyle =
                chip.kind === 'jockey'
                  ? 'border-sky-300 bg-sky-50 text-sky-900 dark:border-sky-500/50 dark:bg-sky-500/15 dark:text-sky-200'
                  : chip.kind === 'horse'
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-500/50 dark:bg-emerald-500/15 dark:text-emerald-200'
                    : 'border-slate-300 bg-slate-100 text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200';
              const tagLabel =
                chip.kind === 'jockey'
                  ? '騎手'
                  : chip.kind === 'horse'
                    ? '馬'
                    : '検索';
              return (
                <span
                  key={`${chip.kind}-${'id' in chip ? chip.id : chip.label}-${idx}`}
                  className={`inline-flex items-center gap-1 rounded-full border py-0.5 pr-1.5 pl-2 text-xs font-semibold ${chipStyle}`}
                >
                  <span className="text-[10px] font-bold opacity-75">
                    {tagLabel}
                  </span>
                  <span>{chip.label}</span>
                  <button
                    type="button"
                    onClick={() => handleRemoveChip(idx)}
                    aria-label={`${chip.label}を検索条件から削除`}
                    className="ml-0.5 flex h-4 w-4 items-center justify-center rounded-full hover:bg-black/10 dark:hover:bg-white/15"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              );
            })}
          </div>
          {filters.searchChips.length >= 2 && (
            <p className="text-[10px] text-slate-400 dark:text-slate-500">
              ※ 騎手同士・馬同士はOR（いずれか）、騎手×馬はAND（組み合わせ）で絞り込み中
            </p>
          )}
        </div>
      )}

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
                      active={filters.grades.length === 0}
                      onClick={() => onChange({ ...filters, grades: [] })}
                    >
                      すべて
                    </FilterChip>
                    {availableGrades.map((gradeCode) => (
                      <FilterChip
                        key={gradeCode}
                        compact
                        active={filters.grades.includes(gradeCode)}
                        onClick={() =>
                          onChange({
                            ...filters,
                            grades: toggleMultiOption(
                              filters.grades,
                              gradeCode,
                              availableGrades,
                            ),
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

            {/* 競馬場（DB内存在値から動的生成・複数選択可） */}
            {availablePlaces.length > 0 && (
              <ChipRow label="競馬場">
                <FilterChip
                  compact
                  active={filters.places.length === 0}
                  onClick={() => onChange({ ...filters, places: [] })}
                >
                  すべて
                </FilterChip>
                {availablePlaces.map((placeCode) => (
                  <FilterChip
                    key={placeCode}
                    compact
                    active={filters.places.includes(placeCode)}
                    onClick={() =>
                      onChange({
                        ...filters,
                        places: toggleMultiOption(
                          filters.places,
                          placeCode,
                          availablePlaces,
                        ),
                      })
                    }
                  >
                    {PLACE_LABELS[placeCode] ?? String(placeCode)}
                  </FilterChip>
                ))}
              </ChipRow>
            )}

            {/* コース種別（芝 / ダート・複数選択時はすべてへ正規化） */}
            <ChipRow label="コース">
              <FilterChip
                compact
                active={filters.surfaces.length === 0}
                onClick={() => onChange({ ...filters, surfaces: [] })}
              >
                すべて
              </FilterChip>
              {SURFACE_OPTIONS.map((opt) => (
                <FilterChip
                  key={opt.value}
                  compact
                  active={filters.surfaces.includes(opt.value)}
                  onClick={() =>
                    onChange({
                      ...filters,
                      surfaces: toggleMultiOption(
                        filters.surfaces,
                        opt.value,
                        ALL_SURFACE_VALUES,
                      ),
                    })
                  }
                >
                  {opt.label}
                </FilterChip>
              ))}
            </ChipRow>

            {/* 距離帯（複数選択可） */}
            <ChipRow label="距離帯">
              <FilterChip
                compact
                active={filters.distanceBands.length === 0}
                onClick={() => onChange({ ...filters, distanceBands: [] })}
              >
                すべて
              </FilterChip>
              {DISTANCE_OPTIONS.map((opt) => (
                <FilterChip
                  key={opt.value}
                  compact
                  active={filters.distanceBands.includes(opt.value)}
                  onClick={() =>
                    onChange({
                      ...filters,
                      distanceBands: toggleMultiOption(
                        filters.distanceBands,
                        opt.value,
                        ALL_DISTANCE_VALUES,
                      ),
                    })
                  }
                >
                  {opt.label}
                </FilterChip>
              ))}
            </ChipRow>
          </div>

          {/* 枠順帯 / 脚質 / 馬場 / 人気帯（全行 すべて＋複数選択可） */}
          <div className="space-y-1.5 border-t border-slate-200/80 pt-2 dark:border-slate-800/80">
            {/* 枠順帯 */}
            <ChipRow label="枠順帯">
              <FilterChip
                compact
                active={filters.frameBands.length === 0}
                onClick={() => onChange({ ...filters, frameBands: [] })}
              >
                すべて
              </FilterChip>
              {FRAME_OPTIONS.map((opt) => (
                <FilterChip
                  key={opt.value}
                  compact
                  active={filters.frameBands.includes(opt.value)}
                  onClick={() =>
                    onChange({
                      ...filters,
                      frameBands: toggleMultiOption(
                        filters.frameBands,
                        opt.value,
                        ALL_FRAME_VALUES,
                      ),
                    })
                  }
                >
                  {opt.label}
                </FilterChip>
              ))}
            </ChipRow>

            {/* 脚質 */}
            <ChipRow label="脚質">
              <FilterChip
                compact
                active={filters.runningStyles.length === 0}
                onClick={() => onChange({ ...filters, runningStyles: [] })}
              >
                すべて
              </FilterChip>
              {STYLE_OPTIONS.map((style) => (
                <FilterChip
                  key={style}
                  compact
                  active={filters.runningStyles.includes(style)}
                  onClick={() =>
                    onChange({
                      ...filters,
                      runningStyles: toggleMultiOption(
                        filters.runningStyles,
                        style,
                        STYLE_OPTIONS,
                      ),
                    })
                  }
                >
                  {style}
                </FilterChip>
              ))}
            </ChipRow>

            {/* 馬場状態 */}
            <ChipRow label="馬場">
              <FilterChip
                compact
                active={filters.trackConditions.length === 0}
                onClick={() => onChange({ ...filters, trackConditions: [] })}
              >
                すべて
              </FilterChip>
              {TRACK_OPTIONS.map((opt) => (
                <FilterChip
                  key={opt.value}
                  compact
                  active={filters.trackConditions.includes(opt.value)}
                  onClick={() =>
                    onChange({
                      ...filters,
                      trackConditions: toggleMultiOption(
                        filters.trackConditions,
                        opt.value,
                        ALL_TRACK_VALUES,
                      ),
                    })
                  }
                >
                  {opt.label}
                </FilterChip>
              ))}
            </ChipRow>

            {/* 人気帯 */}
            <ChipRow label="人気帯">
              <FilterChip
                compact
                active={filters.popularityBands.length === 0}
                onClick={() => onChange({ ...filters, popularityBands: [] })}
              >
                すべて
              </FilterChip>
              {POP_OPTIONS.map((opt) => (
                <FilterChip
                  key={opt.value}
                  compact
                  active={filters.popularityBands.includes(opt.value)}
                  onClick={() =>
                    onChange({
                      ...filters,
                      popularityBands: toggleMultiOption(
                        filters.popularityBands,
                        opt.value,
                        ALL_POP_VALUES,
                      ),
                    })
                  }
                >
                  {opt.label}
                </FilterChip>
              ))}
            </ChipRow>

            <div className="flex items-center justify-between gap-2 pt-0.5">
              <p className="text-[10px] text-slate-400 dark:text-slate-500">
                ※ 各行は複数選択可（OR）・行間はAND
              </p>
              <button
                type="button"
                onClick={() => onOpenHelp('search_filter')}
                className="inline-flex shrink-0 items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 transition hover:bg-emerald-50 active:scale-95 dark:text-emerald-400 dark:hover:bg-emerald-500/15"
              >
                <HelpCircle className="h-3 w-3" />
                <span>検索・条件の見方</span>
              </button>
            </div>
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
