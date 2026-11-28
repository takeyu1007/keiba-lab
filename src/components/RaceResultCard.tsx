import { Check, ExternalLink, Plus } from 'lucide-react';
import type { RaceResult } from '../types/keiba';
import {
  buildNetkeibaHorseSearchUrl,
  formatWeightDiff,
  getFinishBadgeStyle,
  getFrameColorStyle,
  getTrackConditionClass,
} from '../lib/format';

interface RaceResultCardProps {
  result: RaceResult;
  isPinned: boolean;
  isTrayFull: boolean;
  onTogglePin: (id: number) => void;
}

export function RaceResultCard({
  result,
  isPinned,
  isTrayFull,
  onTogglePin,
}: RaceResultCardProps) {
  const frameStyle = getFrameColorStyle(result.frame_no);
  const isScratched = result.finish_order >= 99 && result.popularity === null;
  const finishBadge = getFinishBadgeStyle(result.finish_order, isScratched);
  const trackClass = getTrackConditionClass(result.track_condition);

  const isTop3F = result.last_3f_rank !== null && result.last_3f_rank <= 3;
  const last3fBadgeClass =
    result.last_3f_rank === 1
      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/50'
      : result.last_3f_rank === 2
        ? 'bg-sky-500/20 text-sky-300 border-sky-400/50'
        : 'bg-amber-500/20 text-amber-300 border-amber-400/50';

  return (
    <article
      className={`rounded-2xl border p-3 transition ${
        isPinned
          ? 'border-emerald-500/60 bg-slate-900/95 shadow-md shadow-emerald-950/40'
          : 'border-slate-800/90 bg-slate-900/75'
      }`}
    >
      {/* 1段目: 着順・枠/馬番・馬名・年/馬場 */}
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
              className={`inline-flex h-6 w-5 items-center justify-center rounded border text-[11px] font-bold tabular-nums ${frameStyle.bg} ${frameStyle.text} ${frameStyle.border}`}
            >
              {result.frame_no}
            </span>
            <span className="inline-flex h-6 min-w-[22px] items-center justify-center rounded bg-slate-800 px-1 text-xs font-bold text-slate-200 tabular-nums">
              {result.horse_no}
            </span>
          </div>

          <h2 className="truncate text-[15px] font-bold leading-snug text-white">
            {result.horse_name}
          </h2>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <span className="text-[11px] font-semibold text-slate-400 tabular-nums">
            {result.race_year}
          </span>
          <span
            className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold leading-none ${trackClass}`}
          >
            {result.track_condition}
          </span>
        </div>
      </div>

      {/* 2段目: 性齢・斤量・騎手・馬体重 */}
      <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-slate-300">
        <span>{result.sex_age ?? '-'}</span>
        <span className="tabular-nums">
          {result.weight_carried !== null
            ? `${result.weight_carried.toFixed(1)}kg`
            : '-'}
        </span>
        <span className="font-medium text-slate-200">
          {result.jockey ?? '-'}
        </span>
        <span className="text-slate-400 tabular-nums">
          {result.horse_weight !== null
            ? `${result.horse_weight}kg${formatWeightDiff(result.weight_diff)}`
            : '-'}
        </span>
      </div>

      {/* 3段目: 走破タイム / 上がり3F / 通過順・脚質 / 人気・オッズ */}
      <div className="mt-2.5 grid grid-cols-4 gap-1.5 rounded-xl bg-slate-950/75 px-2.5 py-2 text-center">
        <div>
          <div className="text-[10px] text-slate-500">タイム</div>
          <div className="mt-0.5 text-xs font-semibold text-slate-100 tabular-nums">
            {result.finish_time_str ?? (isScratched ? '取消' : '中止')}
          </div>
        </div>

        <div>
          <div className="text-[10px] text-slate-500">上がり3F</div>
          <div className="mt-0.5 flex items-center justify-center gap-1">
            <span
              className={`text-xs font-bold tabular-nums ${
                isTop3F ? 'text-emerald-300' : 'text-slate-200'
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

        <div>
          <div className="text-[10px] text-slate-500">
            通過・{result.running_style ?? '-'}
          </div>
          <div className="mt-0.5 truncate text-[11px] font-medium text-slate-200 tabular-nums">
            {result.passing_order ?? '-'}
          </div>
        </div>

        <div>
          <div className="text-[10px] text-slate-500">人気 / 単勝</div>
          <div className="mt-0.5 text-[11px] font-semibold tabular-nums">
            <span
              className={
                result.popularity !== null && result.popularity <= 3
                  ? 'text-amber-300'
                  : 'text-slate-200'
              }
            >
              {result.popularity !== null ? `${result.popularity}人` : '-'}
            </span>
            <span className="mx-0.5 text-slate-600">/</span>
            <span className="text-slate-300">
              {result.odds !== null ? result.odds.toFixed(1) : '-'}
            </span>
          </div>
        </div>
      </div>

      {/* 4段目: アクションボタン */}
      <div className="mt-2.5 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => onTogglePin(result.id)}
          aria-pressed={isPinned}
          className={`flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl border text-xs font-semibold transition active:scale-[0.98] ${
            isPinned
              ? 'border-emerald-500/60 bg-emerald-500/20 text-emerald-200'
              : isTrayFull
                ? 'border-slate-700/70 bg-slate-800/50 text-slate-400'
                : 'border-slate-700 bg-slate-800/90 text-slate-100 hover:border-slate-600'
          }`}
        >
          {isPinned ? (
            <>
              <Check className="h-3.5 w-3.5 text-emerald-400" />
              <span>比較トレイに追加済</span>
            </>
          ) : (
            <>
              <Plus className="h-3.5 w-3.5" />
              <span>{isTrayFull ? '比較上限 (5頭)' : '比較に追加'}</span>
            </>
          )}
        </button>

        <a
          href={buildNetkeibaHorseSearchUrl(result.horse_name)}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-9 shrink-0 items-center justify-center gap-1 rounded-xl border border-slate-700/90 bg-slate-950/80 px-3 text-xs font-medium text-sky-300 transition hover:border-sky-500/50 hover:text-sky-200 active:scale-[0.98]"
          aria-label={`${result.horse_name}をnetkeibaで検索`}
        >
          <span>netkeiba</span>
          <ExternalLink className="h-3.5 w-3.5" />
        </a>
      </div>
    </article>
  );
}
