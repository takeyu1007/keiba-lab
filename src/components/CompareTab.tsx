import { useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  ClipboardList,
  Copy,
  Database,
  ExternalLink,
  GitCompareArrows,
  KeyRound,
  Loader2,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  StickyNote,
  Trash2,
  UserRound,
  X,
} from 'lucide-react';
import type { EntityProfileTarget, RaceResult } from '../types/keiba';
import { toHorseMemoKey, type HorseMemo } from '../lib/userStore';
import {
  BASE_FACT_REPORT_SECTIONS,
  formatFactReportMarkdown,
  USER_FOCUS_QUICK_CHIPS,
  USER_FOCUS_SECTION,
  type FactAnalysisResult,
  type GeminiConfig,
} from '../lib/gemini';
import {
  buildNetkeibaHorseSearchUrl,
  formatWeightDiff,
  getFinishBadgeStyle,
  getFrameColorStyle,
  getTrackConditionClass,
  getWeightDiffClass,
} from '../lib/format';
import { MAX_COMPARE_ITEMS } from '../lib/storage';
import type { HelpTopicId } from '../lib/helpGuide';
import { HelpIconButton } from './HelpIconButton';

interface CompareTabProps {
  items: RaceResult[];
  missingCount: number;
  horseMemos: Record<string, HorseMemo>;
  geminiConfig: GeminiConfig;
  userFocus: string;
  analyzing: boolean;
  analysisResult: FactAnalysisResult | null;
  analyzedIds: number[];
  analysisError: string | null;
  onChangeUserFocus: (value: string) => void;
  onRunAnalysis: () => void;
  onRemove: (id: number) => void;
  onClearAll: () => void;
  onGoAnalyze: () => void;
  onGoSettings: () => void;
  onGoDbSettings: () => void;
  onOpenProfile: (target: EntityProfileTarget) => void;
  onOpenHorseMemo: (horseName: string) => void;
  onOpenHelp: (topic: HelpTopicId) => void;
  onOpenBatchMatch: () => void;
}

function normalizeIdSignature(ids: number[]): string {
  return [...ids].sort((a, b) => a - b).join(',');
}

export function CompareTab({
  items,
  missingCount,
  horseMemos,
  geminiConfig,
  userFocus,
  analyzing,
  analysisResult,
  analyzedIds,
  analysisError,
  onChangeUserFocus,
  onRunAnalysis,
  onRemove,
  onClearAll,
  onGoAnalyze,
  onGoSettings,
  onGoDbSettings,
  onOpenProfile,
  onOpenHorseMemo,
  onOpenHelp,
  onOpenBatchMatch,
}: CompareTabProps) {
  const [copied, setCopied] = useState(false);

  const hasApiKey = geminiConfig.apiKey.trim().length > 0;
  const currentIdSig = normalizeIdSignature(items.map((i) => i.id));
  const analyzedIdSig = normalizeIdSignature(analyzedIds);
  const isResultStale =
    analysisResult !== null && analyzedIdSig !== currentIdSig;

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

  const handleToggleFocusChip = (chip: string) => {
    if (userFocus.trim() === chip) {
      onChangeUserFocus('');
    } else {
      onChangeUserFocus(chip);
    }
  };

  const handleCopyResult = async () => {
    if (!analysisResult) return;
    const text = formatFactReportMarkdown(
      analysisResult.report,
      analysisResult.userFocus,
    );
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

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
              {missingCount > 0 ? ` (+未読込${missingCount})` : ''}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            {(items.length > 0 || missingCount > 0) && (
              <button
                type="button"
                onClick={onClearAll}
                className="inline-flex items-center gap-1 rounded-lg border border-rose-300 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 transition active:scale-95 dark:border-rose-500/40 dark:bg-rose-500/10 dark:text-rose-300"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>一括クリア</span>
              </button>
            )}
            <HelpIconButton
              size="header"
              label="比較トレイ・AIファクト整理の使い方"
              onClick={() => onOpenHelp('compare_ai')}
            />
          </div>
        </div>
      </header>

      <div className="space-y-4 px-3 pt-3">
        {missingCount > 0 && (
          <div
            role="status"
            className="rounded-2xl border border-amber-300 bg-amber-50/90 p-3.5 text-xs text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200"
          >
            <div className="flex items-start gap-2">
              <Database className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <div className="min-w-0 flex-1">
                <p className="font-bold">
                  ロードされていないチャンクに {missingCount}頭 のデータがあります
                </p>
                <p className="mt-1 text-[11px] leading-relaxed text-amber-800/90 dark:text-amber-200/85">
                  比較トレイの選択状態は保持されています。「設定・DB」タブで対象のデータチャンクを再度 ON にすると元通り復元されます。
                </p>
                <button
                  type="button"
                  onClick={onGoDbSettings}
                  className="mt-2 inline-flex items-center gap-1 rounded-lg border border-amber-400/70 bg-white/90 px-2.5 py-1.5 text-[11px] font-semibold text-amber-900 transition hover:bg-white active:scale-95 dark:border-amber-400/40 dark:bg-amber-500/15 dark:text-amber-100 dark:hover:bg-amber-500/25"
                >
                  <span>設定・DB でチャンクを確認する</span>
                  <ArrowRight className="h-3 w-3" />
                </button>
              </div>
            </div>
          </div>
        )}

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
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={onGoAnalyze}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-300 transition active:scale-95 dark:bg-emerald-500/20 dark:text-emerald-300 dark:ring-emerald-500/40"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>分析・検索タブで馬を選ぶ</span>
              </button>
              <button
                type="button"
                onClick={onOpenBatchMatch}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 active:scale-95 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                <ClipboardList className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>出馬表から一括照合</span>
              </button>
            </div>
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
                          <button
                            type="button"
                            onClick={() =>
                              onOpenProfile({
                                type: 'horse',
                                name: item.horse_name,
                              })
                            }
                            title={`${item.horse_name}のプロフィール・全G1成績を見る`}
                            className="mt-1.5 line-clamp-2 text-left text-[12.5px] font-bold leading-snug text-slate-900 underline decoration-slate-300 decoration-dotted underline-offset-2 hover:text-emerald-700 dark:text-white dark:decoration-slate-600 dark:hover:text-emerald-300"
                          >
                            {item.horse_name}
                          </button>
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
                        {item.jockey ? (
                          <button
                            type="button"
                            onClick={() =>
                              onOpenProfile({
                                type: 'jockey',
                                name: item.jockey!,
                              })
                            }
                            className="text-left font-semibold text-sky-700 underline decoration-sky-300 decoration-dotted underline-offset-2 hover:text-sky-600 dark:text-sky-300"
                          >
                            {item.jockey}
                          </button>
                        ) : (
                          '-'
                        )}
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

                  <CompareRow label="馬メモ">
                    {items.map((item) => {
                      const memo = horseMemos[toHorseMemoKey(item.horse_name)];
                      return (
                        <td
                          key={item.id}
                          className="border-r border-slate-200 px-2 py-2 align-top last:border-r-0 dark:border-slate-800/60"
                        >
                          <button
                            type="button"
                            onClick={() => onOpenHorseMemo(item.horse_name)}
                            className={`flex w-full items-start gap-1 rounded-lg border px-1.5 py-1 text-left text-[10.5px] transition active:scale-95 ${
                              memo
                                ? 'border-amber-300 bg-amber-50/80 text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-200'
                                : 'border-dashed border-slate-300 text-slate-400 hover:border-amber-400 hover:text-amber-700 dark:border-slate-700 dark:text-slate-500'
                            }`}
                          >
                            <StickyNote className="mt-0.5 h-3 w-3 shrink-0" />
                            <span className="line-clamp-2 min-w-0 flex-1 leading-snug">
                              {memo
                                ? [
                                    memo.tags.length > 0
                                      ? `[${memo.tags.slice(0, 2).join('・')}]`
                                      : '',
                                    memo.memo,
                                  ]
                                    .filter(Boolean)
                                    .join(' ')
                                : 'メモを追加'}
                            </span>
                          </button>
                        </td>
                      );
                    })}
                  </CompareRow>

                  <CompareRow label="詳細">
                    {items.map((item) => (
                      <td
                        key={item.id}
                        className="border-r border-slate-200 px-2 py-2 last:border-r-0 dark:border-slate-800/60"
                      >
                        <div className="flex flex-col items-start gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              onOpenProfile({
                                type: 'horse',
                                name: item.horse_name,
                              })
                            }
                            className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:text-emerald-600 dark:text-emerald-300"
                          >
                            <UserRound className="h-3 w-3" />
                            <span>プロフィール</span>
                          </button>
                          <a
                            href={buildNetkeibaHorseSearchUrl(item.horse_name)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-semibold text-sky-700 hover:text-sky-600 dark:font-medium dark:text-sky-300 dark:hover:text-sky-200"
                          >
                            <span>netkeiba</span>
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        </div>
                      </td>
                    ))}
                  </CompareRow>
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Step 1-B 本実装: AIファクト整理（仮説・着眼点＋追加フォーカス対応） */}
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
            <span className="max-w-[160px] truncate rounded-full border border-violet-300 bg-violet-50 px-2 py-0.5 font-mono text-[10px] font-semibold text-violet-700 dark:border-violet-500/30 dark:bg-violet-500/10 dark:text-violet-300">
              {geminiConfig.model}
            </span>
          </div>

          <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
            比較トレイ内のデータ同士を突き合わせ、予想や単なる数値の羅列を避けつつ、勝敗を分ける相関・仮説・次に検証すべき着眼点を構造化整理します。
          </p>

          {/* APIキー未設定時のガード表示 */}
          {!hasApiKey ? (
            <div className="mt-3 rounded-xl border border-amber-300 bg-amber-50/90 p-3 dark:border-amber-500/40 dark:bg-amber-500/10">
              <div className="flex items-start gap-2 text-xs text-amber-900 dark:text-amber-200">
                <KeyRound className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                <div>
                  <p className="font-bold">Gemini APIキーが未設定です</p>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-amber-800/90 dark:text-amber-200/80">
                    設定タブでAPIキーを登録してください（無料枠で利用できます）。
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onGoSettings}
                className="mt-2.5 flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-amber-600 text-xs font-bold text-white transition hover:bg-amber-700 active:scale-[0.99] dark:bg-amber-500 dark:text-slate-950 dark:hover:bg-amber-400"
              >
                <span>設定タブでAPIキーを登録する</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <>
              {/* 追加で深掘りしたい観点（任意） */}
              <div className="mt-3 space-y-2 rounded-xl border border-slate-200 bg-slate-50/90 p-3 dark:border-slate-800 dark:bg-slate-950/60">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="ai-user-focus-input"
                    className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-300"
                  >
                    <SlidersHorizontal className="h-3 w-3 text-violet-600 dark:text-violet-400" />
                    <span>追加で深掘りしたい観点（任意）</span>
                  </label>
                  {userFocus.trim().length > 0 && (
                    <span className="rounded-full bg-violet-100 px-2 py-0.5 text-[10px] font-semibold text-violet-700 dark:bg-violet-500/20 dark:text-violet-300">
                      ⑤観点を追加
                    </span>
                  )}
                </div>

                {/* クイックチップ */}
                <div className="flex flex-wrap gap-1.5">
                  {USER_FOCUS_QUICK_CHIPS.map((chip) => {
                    const active = userFocus.trim() === chip;
                    return (
                      <button
                        key={chip}
                        type="button"
                        onClick={() => handleToggleFocusChip(chip)}
                        aria-pressed={active}
                        className={`rounded-full border px-2 py-1 text-[11px] font-medium transition active:scale-95 ${
                          active
                            ? 'border-violet-500 bg-violet-100 text-violet-800 dark:border-violet-400/70 dark:bg-violet-500/25 dark:text-violet-200'
                            : 'border-slate-300 bg-white text-slate-600 hover:border-slate-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-slate-600'
                        }`}
                      >
                        {chip}
                      </button>
                    );
                  })}
                </div>

                {/* 1行テキスト入力（16pxでiOSズーム防止） */}
                <div className="relative">
                  <input
                    id="ai-user-focus-input"
                    type="text"
                    value={userFocus}
                    onChange={(e) => onChangeUserFocus(e.target.value)}
                    placeholder="例: ルメール騎乗時とそれ以外の違い、内枠の走り方"
                    className="h-10 w-full rounded-xl border border-slate-300 bg-white pr-8 pl-3 text-base text-slate-900 placeholder:text-xs placeholder:text-slate-400 focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500"
                  />
                  {userFocus.length > 0 && (
                    <button
                      type="button"
                      onClick={() => onChangeUserFocus('')}
                      aria-label="追加観点をクリア"
                      className="absolute top-1/2 right-1 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={onRunAnalysis}
                disabled={analyzing || items.length === 0}
                className="mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 text-xs font-bold text-white shadow-sm shadow-violet-600/20 transition hover:from-violet-700 hover:to-indigo-700 active:scale-[0.99] disabled:cursor-not-allowed disabled:from-slate-200 disabled:to-slate-200 disabled:text-slate-400 disabled:shadow-none dark:from-violet-500 dark:to-indigo-500 dark:hover:from-violet-400 dark:hover:to-indigo-400 dark:disabled:from-slate-800 dark:disabled:to-slate-800 dark:disabled:text-slate-500"
              >
                {analyzing ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>AIで仮説・着眼点を整理しています...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" />
                    <span>
                      {items.length === 0
                        ? '比較トレイに馬を追加すると実行できます'
                        : `AIで傾向・仮説を整理する（${items.length}頭${userFocus.trim() ? '・5観点' : '・4観点'}）`}
                    </span>
                  </>
                )}
              </button>
            </>
          )}

          {/* ローディングスケルトン */}
          {analyzing && (
            <div
              className="mt-3 space-y-2.5 rounded-xl border border-violet-200 bg-violet-50/50 p-3.5 dark:border-violet-500/30 dark:bg-violet-950/20"
              aria-live="polite"
            >
              <div className="flex items-center gap-2 text-[11px] font-semibold text-violet-700 dark:text-violet-300">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>
                  {geminiConfig.model} で相関・仮説を分析中（他タブへ移動しても継続します）...
                </span>
              </div>
              <div className="space-y-2 animate-pulse">
                <div className="h-3 w-11/12 rounded bg-violet-200/80 dark:bg-violet-500/20" />
                <div className="h-3 w-full rounded bg-violet-200/70 dark:bg-violet-500/15" />
                <div className="h-3 w-4/5 rounded bg-violet-200/80 dark:bg-violet-500/20" />
                <div className="h-3 w-9/12 rounded bg-violet-200/60 dark:bg-violet-500/15" />
              </div>
            </div>
          )}

          {/* APIエラー表示 */}
          {analysisError && !analyzing && (
            <div
              role="alert"
              className="mt-3 rounded-xl border border-rose-300 bg-rose-50 p-3 text-xs text-rose-800 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-200"
            >
              <div className="flex items-start gap-2">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
                <div className="min-w-0 leading-relaxed">{analysisError}</div>
              </div>
              <div className="mt-2.5 flex items-center gap-2">
                <button
                  type="button"
                  onClick={onRunAnalysis}
                  disabled={items.length === 0}
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-rose-300 bg-white px-2.5 text-[11px] font-semibold text-rose-700 transition active:scale-95 disabled:opacity-50 dark:border-rose-500/40 dark:bg-slate-900 dark:text-rose-200"
                >
                  <RefreshCw className="h-3 w-3" />
                  <span>再試行</span>
                </button>
                <button
                  type="button"
                  onClick={onGoSettings}
                  className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-[11px] font-semibold text-rose-700 underline underline-offset-2 dark:text-rose-200"
                >
                  <span>API設定を確認</span>
                </button>
              </div>
            </div>
          )}

          {/* 生成結果カード（タブ切替でも保持・固定4観点＋任意5観点目） */}
          {analysisResult && !analyzing && (
            <div className="mt-3 rounded-xl border border-violet-200 bg-slate-50/90 p-3.5 dark:border-violet-500/30 dark:bg-slate-950/80">
              {isResultStale && (
                <div className="mb-2.5 flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-[11px] font-semibold text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-200">
                  <span>※比較対象が変更されています（再生成で更新）</span>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-1.5 border-b border-slate-200 pb-2 dark:border-slate-800">
                <span className="text-[11px] font-bold text-violet-700 dark:text-violet-300">
                  分析レポート（予想禁止・仮説と着眼点）
                </span>
                <span className="text-[10px] font-medium text-slate-500 tabular-nums dark:text-slate-400">
                  {analysisResult.elapsedMs}ms
                  {analysisResult.totalTokens !== null
                    ? ` / ${analysisResult.totalTokens}tok`
                    : ''}
                </span>
              </div>

              <dl className="mt-2.5 space-y-2.5">
                {BASE_FACT_REPORT_SECTIONS.map((sec) => (
                  <div
                    key={sec.key}
                    className="rounded-lg border border-slate-200/90 bg-white p-2.5 dark:border-slate-800 dark:bg-slate-900/80"
                  >
                    <dt className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
                      <span className="text-[11px] font-bold text-violet-700 dark:text-violet-300">
                        {sec.badge} {sec.title}
                      </span>
                      <span className="text-[10px] font-medium text-slate-400 dark:text-slate-500">
                        {sec.subtitle}
                      </span>
                    </dt>
                    <dd className="mt-1 text-xs leading-relaxed text-slate-800 dark:text-slate-200">
                      {renderInlineBold(analysisResult.report[sec.key] ?? '')}
                    </dd>
                  </div>
                ))}

                {analysisResult.report.user_focus_analysis && (
                  <div className="rounded-lg border border-violet-300 bg-violet-50/70 p-2.5 dark:border-violet-500/40 dark:bg-violet-950/35">
                    <dt className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] font-bold text-violet-800 dark:text-violet-200">
                        {USER_FOCUS_SECTION.badge} {USER_FOCUS_SECTION.title}
                      </span>
                      {analysisResult.userFocus && (
                        <span className="rounded-full bg-violet-200/70 px-2 py-0.5 text-[10px] font-semibold text-violet-900 dark:bg-violet-500/25 dark:text-violet-200">
                          {analysisResult.userFocus}
                        </span>
                      )}
                    </dt>
                    <dd className="mt-1 text-xs leading-relaxed text-slate-900 dark:text-slate-100">
                      {renderInlineBold(
                        analysisResult.report.user_focus_analysis,
                      )}
                    </dd>
                  </div>
                )}
              </dl>

              <div className="mt-3 flex items-center justify-end gap-2 border-t border-slate-200 pt-2.5 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => void handleCopyResult()}
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 text-[11px] font-semibold text-slate-700 transition hover:bg-slate-100 active:scale-95 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                      <span>コピー済</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>コピー</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={onRunAnalysis}
                  disabled={items.length === 0 || !hasApiKey}
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-violet-300 bg-violet-50 px-2.5 text-[11px] font-semibold text-violet-700 transition hover:bg-violet-100 active:scale-95 disabled:opacity-50 dark:border-violet-500/40 dark:bg-violet-500/15 dark:text-violet-200 dark:hover:bg-violet-500/25"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>再生成</span>
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

/**
 * Gemini応答の **太字** マークダウンだけを安全に <strong> へ変換する
 */
function renderInlineBold(text: string): React.ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong
          key={i}
          className="font-bold text-slate-950 dark:text-white"
        >
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <span key={i}>{part}</span>;
  });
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
