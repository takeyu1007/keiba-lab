import { useEffect, useMemo, useState } from 'react';
import { Check, Layers, Search, Trophy, X } from 'lucide-react';
import type { RaceStatSummary } from '../types/keiba';

interface RacePickerModalProps {
  open: boolean;
  raceStats: RaceStatSummary[];
  totalRecords: number;
  totalEditions: number;
  selectedRaceNameId: number | null;
  onSelect: (raceNameId: number | null) => void;
  onClose: () => void;
}

interface SeasonGroup {
  id: string;
  label: string;
  sublabel: string;
  items: RaceStatSummary[];
}

function getSeasonKey(month: number): 'spring' | 'autumn' | 'winter' {
  if (month >= 1 && month <= 6) return 'spring';
  if (month >= 7 && month <= 11) return 'autumn';
  return 'winter';
}

export function RacePickerModal({
  open,
  raceStats,
  totalRecords,
  totalEditions,
  selectedRaceNameId,
  onSelect,
  onClose,
}: RacePickerModalProps) {
  const [search, setSearch] = useState('');

  useEffect(() => {
    if (!open) return;
    setSearch('');
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  // 同一 race_name_id が複数グレードにまたがる場合（将来のG2昇格等）も1エントリに集約
  const normalizedRaces = useMemo(() => {
    const byId = new Map<number, RaceStatSummary>();
    for (const r of raceStats) {
      const existing = byId.get(r.raceNameId);
      if (!existing) {
        byId.set(r.raceNameId, { ...r, places: [...r.places] });
      } else {
        existing.editionCount += r.editionCount;
        existing.recordCount += r.recordCount;
        existing.minYear = Math.min(existing.minYear, r.minYear);
        existing.maxYear = Math.max(existing.maxYear, r.maxYear);
        if (r.gradeCode < existing.gradeCode) {
          existing.gradeCode = r.gradeCode;
          existing.gradeLabel = r.gradeLabel;
        }
        for (const p of r.places) {
          if (!existing.places.includes(p)) existing.places.push(p);
        }
      }
    }
    return Array.from(byId.values()).sort((a, b) => {
      if (a.typicalMonth !== b.typicalMonth) {
        return a.typicalMonth - b.typicalMonth;
      }
      if (a.gradeCode !== b.gradeCode) return a.gradeCode - b.gradeCode;
      return a.raceName.localeCompare(b.raceName, 'ja');
    });
  }, [raceStats]);

  const filteredRaces = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return normalizedRaces;
    return normalizedRaces.filter(
      (r) =>
        r.raceName.toLowerCase().includes(q) ||
        r.gradeLabel.toLowerCase().includes(q) ||
        r.places.some((p) => p.toLowerCase().includes(q)),
    );
  }, [normalizedRaces, search]);

  const seasonGroups = useMemo<SeasonGroup[]>(() => {
    const buckets: Record<'spring' | 'autumn' | 'winter', RaceStatSummary[]> = {
      spring: [],
      autumn: [],
      winter: [],
    };
    for (const r of filteredRaces) {
      buckets[getSeasonKey(r.typicalMonth)].push(r);
    }
    const defs: SeasonGroup[] = [
      {
        id: 'spring',
        label: '冬・春シーズン（1〜6月）',
        sublabel: 'フェブラリーS〜宝塚記念',
        items: buckets.spring,
      },
      {
        id: 'autumn',
        label: '夏・秋シーズン（7〜11月）',
        sublabel: 'スプリンターズS〜ジャパンC',
        items: buckets.autumn,
      },
      {
        id: 'winter',
        label: '年末・2歳シーズン（12月）',
        sublabel: 'チャンピオンズC〜有馬記念・ホープフルS',
        items: buckets.winter,
      },
    ];
    return defs.filter((g) => g.items.length > 0);
  }, [filteredRaces]);

  if (!open) return null;

  const handleChoose = (raceNameId: number | null) => {
    onSelect(raceNameId);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/65 p-2 backdrop-blur-xs sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-label="レースを切り替え"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex h-[84dvh] max-h-[680px] w-full max-w-[440px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-950">
        {/* ヘッダー */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-400 dark:ring-emerald-500/30">
              <Trophy className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                レースを切り替え
              </h2>
              <p className="text-[10px] text-slate-500 dark:text-slate-400">
                収録 {normalizedRaces.length} レース（{totalEditions}開催 /{' '}
                {totalRecords.toLocaleString()}件）
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="閉じる"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-slate-600 transition hover:bg-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* 検索バー */}
        <div className="shrink-0 border-b border-slate-200 bg-slate-50/80 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-900/50">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="レース名・競馬場で検索（例: 有馬、東京）"
              aria-label="レース名・競馬場で検索"
              className="h-10 w-full rounded-xl border border-slate-300 bg-white pr-8 pl-8 text-base text-slate-900 placeholder:text-xs placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
            />
            {search.length > 0 && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="検索語をクリア"
                className="absolute top-1/2 right-1 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* レース一覧本体 */}
        <div className="min-h-0 flex-1 overflow-y-auto px-3.5 py-3 space-y-3.5">
          {/* 全レース横断ボタン */}
          {!search.trim() && (
            <button
              type="button"
              onClick={() => handleChoose(null)}
              className={`flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left transition active:scale-[0.99] ${
                selectedRaceNameId === null
                  ? 'border-emerald-500 bg-emerald-50/90 ring-1 ring-emerald-500/30 dark:border-emerald-400/70 dark:bg-emerald-500/15 dark:ring-emerald-400/20'
                  : 'border-slate-200 bg-slate-50 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900/70 dark:hover:border-slate-700'
              }`}
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-600/15 text-emerald-700 dark:bg-emerald-400/20 dark:text-emerald-300">
                  <Layers className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                    全レース横断（デフォルト）
                  </div>
                  <div className="mt-0.5 text-[10px] text-slate-500 tabular-nums dark:text-slate-400">
                    全{normalizedRaces.length}レース ・ {totalEditions}開催 ・{' '}
                    {totalRecords.toLocaleString()}件
                  </div>
                </div>
              </div>
              {selectedRaceNameId === null && (
                <Check className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
              )}
            </button>
          )}

          {/* 季節・開催時期別グループ */}
          {seasonGroups.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 py-10 text-center text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
              「{search}」に一致するレースが見つかりません
            </div>
          ) : (
            seasonGroups.map((group) => (
              <div key={group.id} className="space-y-1.5">
                <div className="flex items-baseline justify-between px-1">
                  <h3 className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                    {group.label}
                  </h3>
                  <span className="text-[10px] text-slate-400 dark:text-slate-500">
                    {group.items.length}レース
                  </span>
                </div>

                <div className="space-y-1">
                  {group.items.map((race) => {
                    const active = selectedRaceNameId === race.raceNameId;
                    return (
                      <button
                        key={race.raceNameId}
                        type="button"
                        onClick={() => handleChoose(race.raceNameId)}
                        className={`flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition active:scale-[0.99] ${
                          active
                            ? 'border-emerald-500 bg-emerald-50/90 ring-1 ring-emerald-500/30 dark:border-emerald-400/70 dark:bg-emerald-500/15 dark:ring-emerald-400/20'
                            : 'border-slate-200/90 bg-white hover:border-slate-300 hover:bg-slate-50 dark:border-slate-800/90 dark:bg-slate-900/60 dark:hover:border-slate-700 dark:hover:bg-slate-900'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`shrink-0 rounded px-1.5 py-0.5 text-[9px] font-bold ${
                                race.gradeCode === 1
                                  ? 'bg-sky-100 text-sky-800 dark:bg-sky-500/20 dark:text-sky-300'
                                  : race.gradeCode === 2
                                    ? 'bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-300'
                                    : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300'
                              }`}
                            >
                              {race.gradeLabel}
                            </span>
                            <span className="truncate text-xs font-bold text-slate-900 dark:text-slate-100">
                              {race.raceName}
                            </span>
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[10px] text-slate-500 tabular-nums dark:text-slate-400">
                            <span>
                              {race.typicalMonth > 0
                                ? `${race.typicalMonth}月`
                                : '-'}
                              {race.places.length > 0
                                ? `・${race.places.join('/')}`
                                : ''}
                            </span>
                            <span>
                              {race.editionCount}開催（{race.minYear}〜
                              {race.maxYear}）
                            </span>
                          </div>
                        </div>

                        {active && (
                          <Check className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
