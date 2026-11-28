import {
  ArrowLeft,
  ExternalLink,
  GitCompareArrows,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { RaceResult } from '../types/keiba';
import {
  buildNetkeibaHorseSearchUrl,
  formatWeightDiff,
  getFinishBadgeStyle,
  getFrameColorStyle,
  getTrackConditionClass,
  getWeightDiffClass,
} from '../lib/format';
import { MAX_COMPARE_ITEMS } from '../lib/storage';

interface CompareTabProps {
  items: RaceResult[];
  onRemove: (id: number) => void;
  onClearAll: () => void;
  onGoAnalyze: () => void;
}

export function CompareTab({
  items,
  onRemove,
  onClearAll,
  onGoAnalyze,
}: CompareTabProps) {
  const bestTime = items.reduce<number | null>((best, r) => {
    if (r.finish_time === null) return best;
    return best === null || r.finish_time < best ? r.finish_time : best;
  }, null);

  const bestLast3f = items.reduce<number | null>((best, r) => {
    if (r.last_3f === null) return best;
    return best === null || r.last_3f < best ? r.last_3f : best;
  }, null);

  const bestFinish = items.reduce<number | null>((best, r) => {
    if (r.finish_order >= 99) return best;
    return best === null || r.finish_order < best ? r.finish_order : best;
  }, null);

  return (
    <div className="flex flex-col pb-24">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 px-3 py-3 backdrop-blur-md safe-top dark:border-slate-800/90 dark:bg-slate-950/92">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <GitCompareArrows className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            <h1 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              比較トレイ・AI整理
            </h1>
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700 ring-1 ring-slate-200 tabular-nums dark:bg-slate-800 dark:text-slate-300 dark:ring-0">
              {items.length} / {MAX_COMPARE_ITEMS}頭
            </span>
          </div>

          {items.length > 0 && (
            <button
              type="button"
              onClick={onClearAll}
              className="inline-flex items-center gap-1 rounded-lg border border-rose-300 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 transition active:scale-95 dark:border-rose-500/40 dark:bg-rose-500/10 dark:text-rose-300"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>一括クリア</span>
            </button>
          )}
        </div>
      </header>

      <div className="space-y-4 px-3 pt-3">
        {items.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-5 py-12 text-center dark:border-slate-800 dark:bg-slate-900/40">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-500 dark:bg-slate-800/80 dark:text-slate-400">
              <GitCompareArrows className="h-6 w-6" />
            </div>
            <h2 className="mt-3 text-sm font-bold text-slate-900 dark:text-slate-100">
              比較トレイは空です
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              「分析・検索」タブの各レース結果カードから、気になる馬を最大
              {MAX_COMPARE_ITEMS}頭までピン留めして横並び比較できます。
            </p>
            <button
              type="button"
              onClick={onGoAnalyze}
              className="mt-5 inline-flex items-center gap-1.5 rounded-xl bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-300 transition active:scale-95 dark:bg-emerald-500/20 dark:text-emerald-300 dark:ring-emerald-500/40"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>分析・検索タブで馬を選ぶ</span>
            </button>
          </div>
        ) : (
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs dark:border-slate-800 dark:bg-slate-900/80 dark:shadow-none">
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-500 dark:border-slate-800/80 dark:bg-slate-900 dark:text-slate-400">
              <span>左右スワイプで全項目を比較できます</span>
              <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                緑文字＝比較内トップ
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/90 dark:border-slate-800 dark:bg-slate-950/70">
                    <th className="sticky left-0 z-10 w-[66px] min-w-[66px] border-r border-slate-200 bg-slate-100 px-2 py-2.5 align-top text-[10px] font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
                      項目
                    </th>
                    {items.map((item) => {
                      const frame = getFrameColorStyle(item.frame_no);
                      return (
                        <th
                          key={item.id}
                          className="w-[138px] min-w-[138px] border-r border-slate-200 px-2 py-2.5 align-top last:border-r-0 dark:border-slate-800/70"
                        >
                          <div className="flex items-start justify-between gap-1">
                            <div className="flex items-center gap-1">
                              <span
                                className={`inline-flex h-5 w-4 items-center justify-center rounded border text-[10px] font-bold shadow-2xs tabular-nums ${frame.bg} ${frame.text} ${frame.border}`}
                              >
                                {item.frame_no}
                              </span>
                              <span className="rounded bg-slate-200/80 px-1 py-0.5 text-[10px] font-bold text-slate-800 tabular-nums dark:bg-slate-800 dark:text-slate-200">
                                {item.horse_no}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => onRemove(item.id)}
                              aria-label={`${item.horse_name}を比較トレイから削除`}
                              className="flex h-6 w-6 items-center justify-center rounded-md text-slate-400 hover:bg-slate-200 hover:text-rose-600 dark:hover:bg-slate-800 dark:hover:text-rose-300"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                          <div className="mt-1.5 line-clamp-2 text-[12.5px] font-bold leading-snug text-slate-900 dark:text-white">
                            {item.horse_name}
                          </div>
                          <div className="mt-1 flex items-center gap-1">
                            <span className="text-[10px] font-semibold text-slate-600 tabular-nums dark:text-slate-300">
                              {item.race_year}年
                            </span>
                            <span
                              className={`rounded border px-1 py-0.2 text-[9px] font-semibold ${getTrackConditionClass(item.track_condition)}`}
                            >
                              {item.track_condition}
                            </span>
                          </div>
                          <div className="mt-0.5 truncate text-[10px] font-medium text-slate-500 dark:text-slate-400">
                            {item.race_name}
                          </div>
                        </th>
                      );
                    })}
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-200 dark:divide-slate-800/80">
                  <CompareRow label="着順">
                    {items.map((item) => {
                      const isScratched =
                        item.finish_order >= 99 && item.popularity === null;
                      const badge = getFinishBadgeStyle(
                        item.finish_order,
                        isScratched,
                      );
                      const isBest =
                        bestFinish !== null && item.finish_order === bestFinish;
                      return (
                        <td
                          key={item.id}
                          className="border-r border-slate-200 px-2 py-2 last:border-r-0 dark:border-slate-800/60"
                        >
                          <span
                            className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs tabular-nums ${badge.className} ${
                              isBest ? 'ring-1 ring-emerald-500/60' : ''
                            }`}
                          >
                            {badge.label}
                          </span>
                        </td>
                      );
                    })}
                  </CompareRow>

                  <CompareRow label="タイム">
                    {items.map((item) => {
                      const isBest =
                        bestTime !== null && item.finish_time === bestTime;
                      return (
                        <td
                          key={item.id}
                          className={`border-r border-slate-200 px-2 py-2 font-semibold tabular-nums last:border-r-0 dark:border-slate-800/60 ${
                            isBest
                              ? 'text-emerald-700 dark:text-emerald-300'
                              : 'text-slate-900 dark:text-slate-100'
                          }`}
                        >
                          {item.finish_time_str ??
                            (item.finish_order >= 99 && item.popularity === null
                              ? '取消'
                              : '中止')}
                        </td>
                      );
                    })}
                  </CompareRow>

                  <CompareRow label="上がり3F">
                    {items.map((item) => {
                      const isBest =
                        bestLast3f !== null && item.last_3f === bestLast3f;
                      return (
                        <td
                          key={item.id}
                          className="border-r border-slate-200 px-2 py-2 tabular-nums last:border-r-0 dark:border-slate-800/60"
                        >
                          <span
                            className={`font-bold ${
                              isBest
                                ? 'text-emerald-700 dark:text-emerald-300'
                                : 'text-slate-900 dark:text-slate-100'
                            }`}
                          >
                            {item.last_3f !== null
                              ? item.last_3f.toFixed(1)
                              : '-'}
                          </span>
                          {item.last_3f_rank !== null &&
                            item.last_3f_rank <= 3 && (
                              <span className="ml-1 rounded bg-emerald-50 px-1 py-0.5 text-[10px] font-semibold text-emerald-700 ring-1 ring-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-0">
                                {item.last_3f_rank === 1
                                  ? '最速'
                                  : `${item.last_3f_rank}位`}
                              </span>
                            )}
                        </td>
                      );
                    })}
                  </CompareRow>

                  <CompareRow label="脚質/通過">
                    {items.map((item) => (
                      <td
                        key={item.id}
                        className="border-r border-slate-200 px-2 py-2 last:border-r-0 dark:border-slate-800/60"
                      >
                        <div className="font-semibold text-slate-800 dark:text-slate-200">
                          {item.running_style ?? '-'}
                        </div>
                        <div className="text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                          {item.passing_order ?? '-'}
                        </div>
                      </td>
                    ))}
                  </CompareRow>

                  <CompareRow label="人気/単勝">
                    {items.map((item) => (
                      <td
                        key={item.id}
                        className="border-r border-slate-200 px-2 py-2 whitespace-nowrap tabular-nums last:border-r-0 dark:border-slate-800/60"
                      >
                        <span className="font-semibold text-amber-700 dark:text-amber-300">
                          {item.popularity !== null
                            ? `${item.popularity}人気`
                            : '-'}
                        </span>
                        <span className="ml-1 text-slate-600 dark:text-slate-300">
                          ({item.odds !== null ? `${item.odds.toFixed(1)}倍` : '-'})
                        </span>
                      </td>
                    ))}
                  </CompareRow>

                  <CompareRow label="騎手">
                    {items.map((item) => (
                      <td
                        key={item.id}
                        className="border-r border-slate-200 px-2 py-2 font-medium text-slate-800 last:border-r-0 dark:border-slate-800/60 dark:text-slate-200"
                      >
                        {item.jockey ?? '-'}
                      </td>
                    ))}
                  </CompareRow>

                  <CompareRow label="性齢/斤量">
                    {items.map((item) => (
                      <td
                        key={item.id}
                        className="border-r border-slate-200 px-2 py-2 text-slate-700 tabular-nums last:border-r-0 dark:border-slate-800/60 dark:text-slate-300"
                      >
                        {item.sex_age ?? '-'} /{' '}
                        {item.weight_carried !== null
                          ? `${item.weight_carried.toFixed(1)}kg`
                          : '-'}
                      </td>
                    ))}
                  </CompareRow>

                  <CompareRow label="馬体重">
                    {items.map((item) => (
                      <td
                        key={item.id}
                        className="border-r border-slate-200 px-2 py-2 text-slate-700 tabular-nums last:border-r-0 dark:border-slate-800/60 dark:text-slate-300"
                      >
                        {item.horse_weight !== null ? (
                          <>
                            {item.horse_weight}kg{' '}
                            {item.weight_diff !== null && (
                              <span
                                className={getWeightDiffClass(item.weight_diff)}
                              >
                                {formatWeightDiff(item.weight_diff)}
                              </span>
                            )}
                          </>
                        ) : (
                          '-'
                        )}
                      </td>
                    ))}
                  </CompareRow>

                  <CompareRow label="詳細">
                    {items.map((item) => (
                      <td
                        key={item.id}
                        className="border-r border-slate-200 px-2 py-2 last:border-r-0 dark:border-slate-800/60"
                      >
                        <a
                          href={buildNetkeibaHorseSearchUrl(item.horse_name)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-semibold text-sky-700 hover:text-sky-600 dark:font-medium dark:text-sky-300 dark:hover:text-sky-200"
                        >
                          <span>netkeiba</span>
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      </td>
                    ))}
                  </CompareRow>
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Step 1-B プレースホルダー: AIファクト整理 */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs dark:border-slate-800 dark:bg-gradient-to-br dark:from-slate-900/95 dark:to-slate-900/50 dark:shadow-none">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-violet-50 text-violet-700 ring-1 ring-violet-200 dark:bg-violet-500/15 dark:text-violet-300 dark:ring-violet-500/30">
                <Sparkles className="h-4 w-4" />
              </span>
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                AIファクト整理
              </h2>
            </div>
            <span className="rounded-full border border-violet-300 bg-violet-50 px-2 py-0.5 text-[10px] font-semibold text-violet-700 dark:border-violet-500/30 dark:bg-violet-500/10 dark:text-violet-300">
              Step 1-B で実装予定
            </span>
          </div>

          <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
            比較トレイ内の過去データ数値のみを Gemini API (`gemini-2.5-flash`)
            に渡し、予想を行わずに「好走/凡走の条件差」「馬場・枠順・脚質の数値的な偏り」を客観的な箇条書きで整理する機能です。
          </p>

          <button
            type="button"
            disabled
            className="mt-3 flex h-11 w-full cursor-not-allowed items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-100 text-xs font-semibold text-slate-500 dark:border-slate-700/80 dark:bg-slate-800/60 dark:text-slate-400"
          >
            <Sparkles className="h-4 w-4" />
            <span>
              AIで傾向・ファクトを整理する（準備中・{items.length}頭選択中）
            </span>
          </button>
        </section>
      </div>
    </div>
  );
}

function CompareRow({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <tr>
      <th className="sticky left-0 z-10 w-[66px] min-w-[66px] border-r border-slate-200 bg-slate-50 px-2 py-2 text-[10px] font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-950/95 dark:text-slate-400">
        {label}
      </th>
      {children}
    </tr>
  );
}
