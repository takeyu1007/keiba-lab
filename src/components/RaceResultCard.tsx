import {
  Check,
  ExternalLink,
  Plus,
  StickyNote,
  UserRound,
} from 'lucide-react';
import type { EntityProfileTarget, RaceResult } from '../types/keiba';
import type { HorseMemo } from '../lib/userStore';
import {
  buildNetkeibaHorseSearchUrl,
  formatWeightDiff,
  getFinishBadgeStyle,
  getFrameColorStyle,
  getTrackConditionClass,
  getWeightDiffClass,
} from '../lib/format';

interface RaceResultCardProps {
  result: RaceResult;
  isPinned: boolean;
  isTrayFull: boolean;
  horseMemo?: HorseMemo;
  onTogglePin: (id: number) => void;
  onOpenProfile: (target: EntityProfileTarget) => void;
  onOpenHorseMemo: (horseName: string) => void;
}

export function RaceResultCard({
  result,
  isPinned,
  isTrayFull,
  horseMemo,
  onTogglePin,
  onOpenProfile,
  onOpenHorseMemo,
}: RaceResultCardProps) {
  const frameStyle = getFrameColorStyle(result.frame_no);
  const isScratched = result.finish_order >= 99 && result.popularity === null;
  const finishBadge = getFinishBadgeStyle(result.finish_order, isScratched);
  const trackClass = getTrackConditionClass(result.track_condition);
  const weightDiffClass = getWeightDiffClass(result.weight_diff);

  const isTop3F = result.last_3f_rank !== null && result.last_3f_rank <= 3;
  const last3fBadgeClass =
    result.last_3f_rank === 1
      ? 'bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-500/20 dark:text-emerald-300 dark:border-emerald-400/50'
      : result.last_3f_rank === 2
        ? 'bg-sky-50 text-sky-700 border-sky-300 dark:bg-sky-500/20 dark:text-sky-300 dark:border-sky-400/50'
        : 'bg-amber-50 text-amber-800 border-amber-300 dark:bg-amber-500/20 dark:text-amber-300 dark:border-amber-400/50';

  return (
    <article
      className={`rounded-2xl border p-3 transition ${
        isPinned
          ? 'border-emerald-500 bg-white shadow-sm shadow-emerald-500/15 dark:border-emerald-500/60 dark:bg-slate-900/95 dark:shadow-md dark:shadow-emerald-950/40'
          : 'border-slate-200 bg-white shadow-2xs dark:border-slate-800/90 dark:bg-slate-900/75 dark:shadow-none'
      }`}
    >
      {/* 1段目: 着順・枠/馬番・馬名（タップで即検索）・年/馬場/レース名 */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span
            className={`inline-flex h-7 min-w-[36px] shrink-0 items-center justify-center rounded-lg px-1.5 text-xs tabular-nums ${finishBadge.className}`}
          >
            {finishBadge.label}
          </span>

          {/* JRA枠色バッジ + 馬番 */}
          <div className="flex shrink-0 items-center gap-1">
            <span
              title={`${result.frame_no}枠`}
              className={`inline-flex h-6 w-5 items-center justify-center rounded border text-[11px] font-bold shadow-2xs tabular-nums ${frameStyle.bg} ${frameStyle.text} ${frameStyle.border}`}
            >
              {result.frame_no}
            </span>
            <span className="inline-flex h-6 min-w-[22px] items-center justify-center rounded bg-slate-100 px-1 text-xs font-bold text-slate-800 ring-1 ring-slate-200 tabular-nums dark:bg-slate-800 dark:text-slate-200 dark:ring-0">
              {result.horse_no}
            </span>
          </div>

          <button
            type="button"
            onClick={() =>
              onOpenProfile({ type: 'horse', name: result.horse_name })
            }
            title={`${result.horse_name}のプロフィール・全G1成績を見る`}
            className="group inline-flex min-w-0 items-center gap-1 text-left transition active:scale-[0.98]"
          >
            <span className="truncate text-[15px] font-bold leading-snug text-slate-900 underline decoration-slate-300 decoration-dotted underline-offset-3 group-hover:text-emerald-700 group-hover:decoration-emerald-500 group-active:text-emerald-700 dark:text-white dark:decoration-slate-600/90 dark:group-hover:text-emerald-300 dark:group-hover:decoration-emerald-400 dark:group-active:text-emerald-300">
              {result.horse_name}
            </span>
            <UserRound className="h-3 w-3 shrink-0 text-slate-400 transition group-hover:text-emerald-600 group-active:text-emerald-600 dark:text-slate-500 dark:group-hover:text-emerald-400 dark:group-active:text-emerald-300" />
          </button>
        </div>

        <div className="flex shrink-0 flex-col items-end gap-0.5">
          <div className="flex items-center gap-1">
            <span className="text-[11px] font-semibold text-slate-600 tabular-nums dark:text-slate-300">
              {result.race_year}
            </span>
            <span
              className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold leading-none ${trackClass}`}
            >
              {result.track_condition}
            </span>
          </div>
          <span className="max-w-[100px] truncate text-[10px] font-medium leading-tight text-slate-500 dark:text-slate-400">
            {result.race_name}
          </span>
        </div>
      </div>

      {/* 2段目: 性齢・斤量・騎手（タップで即検索）・馬体重（増減色分け） */}
      <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-slate-600 dark:text-slate-300">
        <span>{result.sex_age ?? '-'}</span>
        <span className="tabular-nums">
          {result.weight_carried !== null
            ? `${result.weight_carried.toFixed(1)}kg`
            : '-'}
        </span>
        {result.jockey ? (
          <button
            type="button"
            onClick={() =>
              onOpenProfile({ type: 'jockey', name: result.jockey! })
            }
            title={`${result.jockey}のプロフィール・全G1成績を見る`}
            className="font-semibold text-slate-800 underline decoration-slate-300 decoration-dotted underline-offset-2 transition hover:text-sky-700 hover:decoration-sky-500 active:text-sky-700 dark:font-medium dark:text-slate-100 dark:decoration-slate-600 dark:hover:text-sky-300 dark:hover:decoration-sky-400 dark:active:text-sky-300"
          >
            {result.jockey}
          </button>
        ) : (
          <span className="text-slate-400 dark:text-slate-500">-</span>
        )}
        <span className="text-slate-500 tabular-nums dark:text-slate-400">
          {result.horse_weight !== null ? (
            <>
              {result.horse_weight}kg
              {result.weight_diff !== null && (
                <span className={`ml-0.5 ${weightDiffClass}`}>
                  {formatWeightDiff(result.weight_diff)}
                </span>
              )}
            </>
          ) : (
            '-'
          )}
        </span>
      </div>

      {/* 3段目: 走破タイム / 上がり3F / 通過順・脚質 / 人気・オッズ */}
      <div className="mt-2.5 grid grid-cols-[0.9fr_1.05fr_1fr_1.25fr] gap-1 rounded-xl bg-slate-50 px-2 py-2 text-center ring-1 ring-slate-200/80 dark:bg-slate-950/75 dark:ring-0">
        <div>
          <div className="text-[10px] text-slate-500">タイム</div>
          <div className="mt-0.5 text-xs font-semibold text-slate-900 tabular-nums dark:text-slate-100">
            {result.finish_time_str ?? (isScratched ? '取消' : '中止')}
          </div>
        </div>

        <div>
          <div className="text-[10px] text-slate-500">上がり3F</div>
          <div className="mt-0.5 flex items-center justify-center gap-1">
            <span
              className={`text-xs font-bold tabular-nums ${
                isTop3F
                  ? 'text-emerald-700 dark:text-emerald-300'
                  : 'text-slate-800 dark:text-slate-200'
              }`}
            >
              {result.last_3f !== null ? result.last_3f.toFixed(1) : '-'}
            </span>
            {isTop3F && (
              <span
                className={`rounded border px-1 py-0.2 text-[9px] font-bold leading-tight ${last3fBadgeClass}`}
              >
                {result.last_3f_rank === 1
                  ? '最速'
                  : `${result.last_3f_rank}位`}
              </span>
            )}
          </div>
        </div>

        <div className="min-w-0">
          <div className="truncate text-[10px] text-slate-500">
            通過・{result.running_style ?? '-'}
          </div>
          <div className="mt-0.5 truncate text-[11px] font-medium text-slate-800 tabular-nums dark:text-slate-200">
            {result.passing_order ?? '-'}
          </div>
        </div>

        <div className="min-w-0">
          <div className="text-[10px] text-slate-500">人気 / 単勝</div>
          <div className="mt-0.5 whitespace-nowrap text-[10.5px] font-semibold tabular-nums">
            <span
              className={
                result.popularity !== null && result.popularity <= 3
                  ? 'text-amber-700 dark:text-amber-300'
                  : 'text-slate-800 dark:text-slate-200'
              }
            >
              {result.popularity !== null ? `${result.popularity}人気` : '-'}
            </span>
            <span className="mx-0.5 text-slate-400 dark:text-slate-600">/</span>
            <span className="text-slate-600 dark:text-slate-300">
              {result.odds !== null ? `${result.odds.toFixed(1)}倍` : '-'}
            </span>
          </div>
        </div>
      </div>

      {/* 馬メモ記入済みバッジ（タップで即編集） */}
      {horseMemo && (
        <button
          type="button"
          onClick={() => onOpenHorseMemo(result.horse_name)}
          className="mt-2 flex w-full items-center gap-1.5 rounded-xl border border-amber-200/90 bg-amber-50/70 px-2.5 py-1.5 text-left text-[11px] text-amber-900 transition hover:bg-amber-100/70 active:scale-[0.99] dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200"
        >
          <StickyNote className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
          <div className="min-w-0 flex-1 truncate">
            {horseMemo.tags.length > 0 && (
              <span className="mr-1 font-bold">
                [{horseMemo.tags.slice(0, 2).join('・')}]
              </span>
            )}
            <span>{horseMemo.memo || 'メモを編集'}</span>
          </div>
        </button>
      )}

      {/* 4段目: アクションボタン */}
      <div className="mt-2.5 flex items-center justify-between gap-1.5">
        <button
          type="button"
          onClick={() => onTogglePin(result.id)}
          aria-pressed={isPinned}
          className={`flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl border text-xs font-semibold transition active:scale-[0.98] ${
            isPinned
              ? 'border-emerald-500 bg-emerald-50 text-emerald-800 dark:border-emerald-500/60 dark:bg-emerald-500/20 dark:text-emerald-200'
              : isTrayFull
                ? 'border-slate-200 bg-slate-100 text-slate-400 dark:border-slate-700/70 dark:bg-slate-800/50 dark:text-slate-400'
                : 'border-slate-300 bg-slate-50 text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800/90 dark:text-slate-100 dark:hover:border-slate-600'
          }`}
        >
          {isPinned ? (
            <>
              <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>比較トレイに追加済</span>
            </>
          ) : (
            <>
              <Plus className="h-3.5 w-3.5" />
              <span>{isTrayFull ? '比較上限 (5頭)' : '比較に追加'}</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={() => onOpenHorseMemo(result.horse_name)}
          aria-label={`${result.horse_name}の馬メモを編集`}
          className={`inline-flex h-9 shrink-0 items-center justify-center gap-1 rounded-xl border px-2.5 text-xs font-semibold transition active:scale-[0.98] ${
            horseMemo
              ? 'border-amber-400 bg-amber-50 text-amber-800 dark:border-amber-500/50 dark:bg-amber-500/20 dark:text-amber-200'
              : 'border-slate-300 bg-white text-slate-600 hover:border-amber-400 hover:bg-amber-50/50 dark:border-slate-700/90 dark:bg-slate-950/80 dark:text-slate-300'
          }`}
        >
          <StickyNote className="h-3.5 w-3.5" />
          <span>メモ</span>
        </button>

        <a
          href={buildNetkeibaHorseSearchUrl(result.horse_name)}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-9 shrink-0 items-center justify-center gap-1 rounded-xl border border-slate-300 bg-white px-2.5 text-xs font-semibold text-sky-700 transition hover:border-sky-400 hover:bg-sky-50 active:scale-[0.98] dark:border-slate-700/90 dark:bg-slate-950/80 dark:font-medium dark:text-sky-300 dark:hover:border-sky-500/50 dark:hover:bg-slate-900 dark:hover:text-sky-200"
          aria-label={`${result.horse_name}をnetkeibaで検索`}
        >
          <span>netkeiba</span>
          <ExternalLink className="h-3.5 w-3.5" />
        </a>
      </div>
    </article>
  );
}
