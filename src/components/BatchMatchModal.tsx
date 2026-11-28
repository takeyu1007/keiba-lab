import { useEffect, useMemo, useState } from 'react';
import {
  CheckSquare,
  ClipboardList,
  Filter,
  GitCompareArrows,
  Sparkles,
  Square,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import type {
  BatchHorseSummary,
  BatchJockeySummary,
  SearchEntity,
} from '../types/keiba';
import type { HelpTopicId } from '../lib/helpGuide';
import {
  matchRacecardText,
  SAMPLE_RACECARD_TEXT,
} from '../lib/batchMatch';
import { resolveAssetUrl } from '../lib/db';
import { formatPercent, getFinishBadgeStyle } from '../lib/format';
import { MAX_COMPARE_ITEMS } from '../lib/storage';
import { HelpIconButton } from './HelpGuideModal';

interface BatchMatchModalProps {
  open: boolean;
  jockeyScopeLabel: string;
  horseEntities: SearchEntity[];
  jockeyEntities: SearchEntity[];
  getHorseSummaries: (horseIds: number[]) => BatchHorseSummary[];
  getJockeySummaries: (jockeyIds: number[]) => BatchJockeySummary[];
  onApplyHorseFilter: (horses: Array<{ id: number; name: string }>) => void;
  onApplyJockeyFilter: (jockeys: Array<{ id: number; name: string }>) => void;
  onAddToCompare: (resultIds: number[], horseNames: string[]) => void;
  onOpenHelp: (topic: HelpTopicId) => void;
  onClose: () => void;
}

export function BatchMatchModal({
  open,
  jockeyScopeLabel,
  horseEntities,
  jockeyEntities,
  getHorseSummaries,
  getJockeySummaries,
  onApplyHorseFilter,
  onApplyJockeyFilter,
  onAddToCompare,
  onOpenHelp,
  onClose,
}: BatchMatchModalProps) {
  const [rawText, setRawText] = useState('');
  const [resultTab, setResultTab] = useState<'horses' | 'jockeys'>('horses');
  const [selectedHorseIds, setSelectedHorseIds] = useState<number[]>([]);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  const matchResult = useMemo(
    () => matchRacecardText(rawText, horseEntities, jockeyEntities),
    [rawText, horseEntities, jockeyEntities],
  );

  const horseSummaries = useMemo(
    () => getHorseSummaries(matchResult.matchedHorses.map((h) => h.id)),
    [matchResult.matchedHorses, getHorseSummaries],
  );

  const jockeySummaries = useMemo(
    () => getJockeySummaries(matchResult.matchedJockeys.map((j) => j.id)),
    [matchResult.matchedJockeys, getJockeySummaries],
  );

  // マッチ結果が更新されたら該当馬を自動全選択
  useEffect(() => {
    setSelectedHorseIds(horseSummaries.map((h) => h.horseId));
    if (horseSummaries.length === 0 && jockeySummaries.length > 0) {
      setResultTab('jockeys');
    } else if (horseSummaries.length > 0) {
      setResultTab('horses');
    }
  }, [horseSummaries, jockeySummaries.length]);

  if (!open) return null;

  const selectedHorseSet = new Set(selectedHorseIds);
  const selectedHorses = horseSummaries.filter((h) =>
    selectedHorseSet.has(h.horseId),
  );

  const toggleHorse = (horseId: number) => {
    setSelectedHorseIds((prev) =>
      prev.includes(horseId)
        ? prev.filter((id) => id !== horseId)
        : [...prev, horseId],
    );
  };

  const handleSelectAllHorses = () => {
    setSelectedHorseIds(horseSummaries.map((h) => h.horseId));
  };

  const handleClearSelection = () => {
    setSelectedHorseIds([]);
  };

  const handleApplySelectedHorses = () => {
    if (selectedHorses.length === 0) return;
    onApplyHorseFilter(
      selectedHorses.map((h) => ({ id: h.horseId, name: h.horseName })),
    );
    onClose();
  };

  const handleAddSelectedToCompare = () => {
    if (selectedHorses.length === 0) return;
    const picked = selectedHorses.slice(0, MAX_COMPARE_ITEMS);
    onAddToCompare(
      picked.map((h) => h.latestResultId),
      picked.map((h) => h.horseName),
    );
    onClose();
  };

  const handleApplyMatchedJockeys = () => {
    if (jockeySummaries.length === 0) return;
    onApplyJockeyFilter(
      jockeySummaries.map((j) => ({ id: j.jockeyId, name: j.jockeyName })),
    );
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="batch-match-modal-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[90dvh] w-full max-w-[440px] flex-col overflow-hidden rounded-t-3xl border border-slate-200 bg-white shadow-2xl sm:rounded-3xl dark:border-slate-800 dark:bg-slate-950">
        {/* ヘッダー */}
        <div className="flex items-start justify-between gap-2 border-b border-slate-200 px-4 pt-4 pb-3 dark:border-slate-800">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30">
              <ClipboardList className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-1">
                <h2
                  id="batch-match-modal-title"
                  className="truncate text-sm font-bold text-slate-900 dark:text-slate-100"
                >
                  出馬表から一括照合
                </h2>
                <HelpIconButton
                  size="xs"
                  label="出馬表バッチ照合の使い方を見る"
                  onClick={() => onOpenHelp('batch_match')}
                />
              </div>
              <p className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
                JRA・netkeiba の出馬表コピペや馬名リストから自動抽出
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="閉じる"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* 入力エリア */}
        <div className="border-b border-slate-200/80 bg-slate-50/70 px-4 py-3 dark:border-slate-800/80 dark:bg-slate-900/50">
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <label
              htmlFor="batch-racecard-textarea"
              className="text-[11px] font-semibold text-slate-600 dark:text-slate-300"
            >
              出馬表テキストを貼り付け（改行・スペース・カンマ区切り対応）
            </label>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => setRawText(SAMPLE_RACECARD_TEXT)}
                className="inline-flex items-center gap-0.5 rounded-lg border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 transition hover:bg-emerald-100 active:scale-95 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-300"
              >
                <Sparkles className="h-2.5 w-2.5" />
                <span>サンプル</span>
              </button>
              {rawText.length > 0 && (
                <button
                  type="button"
                  onClick={() => setRawText('')}
                  aria-label="貼り付けテキストをクリア"
                  className="inline-flex items-center gap-0.5 rounded-lg border border-slate-300 bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-600 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                >
                  <Trash2 className="h-2.5 w-2.5" />
                  <span>クリア</span>
                </button>
              )}
            </div>
          </div>

          <textarea
            id="batch-racecard-textarea"
            rows={4}
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            placeholder={
              '例：\n1 1 ドウデュース 牡5 58.0 武豊\n2 2 ジャスティンパレス 牡5 58.0 C.ルメール\n（または馬名だけカンマ・改行区切りで入力）'
            }
            className="w-full resize-none rounded-xl border border-slate-300 bg-white px-3 py-2 text-base leading-snug text-slate-900 placeholder:text-xs placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
          />

          {/* 照合結果タブ切替 */}
          <div className="mt-2.5 grid grid-cols-2 gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-950">
            <button
              type="button"
              onClick={() => setResultTab('horses')}
              className={`flex h-8 items-center justify-center gap-1.5 rounded-lg text-[11px] font-bold transition ${
                resultTab === 'horses'
                  ? 'bg-white text-emerald-700 shadow-2xs dark:bg-slate-800 dark:text-emerald-300'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <span>該当馬（過去G1あり）</span>
              <span className="rounded-full bg-emerald-100 px-1.5 py-0.2 text-[10px] font-bold text-emerald-800 tabular-nums dark:bg-emerald-500/20 dark:text-emerald-200">
                {horseSummaries.length}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setResultTab('jockeys')}
              className={`flex h-8 items-center justify-center gap-1.5 rounded-lg text-[11px] font-bold transition ${
                resultTab === 'jockeys'
                  ? 'bg-white text-sky-700 shadow-2xs dark:bg-slate-800 dark:text-sky-300'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Users className="h-3.5 w-3.5" />
              <span>該当騎手成績</span>
              <span className="rounded-full bg-sky-100 px-1.5 py-0.2 text-[10px] font-bold text-sky-800 tabular-nums dark:bg-sky-500/20 dark:text-sky-200">
                {jockeySummaries.length}
              </span>
            </button>
          </div>
        </div>

        {/* 照合結果リスト */}
        <div className="flex-1 overflow-y-auto px-4 py-3">
          {rawText.trim().length === 0 ? (
            <div className="space-y-2.5 rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 p-3.5 text-left dark:border-slate-800 dark:bg-slate-900/40">
              <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
                かんたん3ステップ（スマホ・PC対応）
              </div>
              <ol className="list-decimal space-y-1.5 pl-4 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                <li>
                  JRA公式 または netkeiba の「出馬表」ページを開く
                </li>
                <li>
                  <strong className="text-slate-800 dark:text-slate-100">
                    1番の馬名付近〜最終番まで
                  </strong>
                  を長押しドラッグ（PCはマウスドラッグ）で選択してコピー
                </li>
                <li>
                  上の枠にそのまま貼り付け（枠番・性齢・オッズ等の余計な文字は消さずにOK）
                </li>
              </ol>
              <p className="rounded-lg bg-amber-50/80 px-2.5 py-1.5 text-[10.5px] leading-relaxed text-amber-900 ring-1 ring-amber-200/80 dark:bg-amber-950/30 dark:text-amber-200 dark:ring-amber-500/30">
                ※ ページ全体を「すべて選択」するとニュース欄の別の馬まで拾うため、出馬表の表だけ選ぶのがコツです。右上の「✨ サンプル」で動作を試せます。
              </p>

              {/* 実画面イメージ（2枚） */}
              <div className="grid grid-cols-2 gap-2 pt-0.5">
                <figure className="overflow-hidden rounded-xl border border-slate-200 bg-slate-950 dark:border-slate-700">
                  <img
                    src={resolveAssetUrl('images/batch-guide/step01-copy.webp')}
                    alt="出馬表を選択してコピーする画面例"
                    loading="lazy"
                    className="aspect-[4/4.2] w-full object-cover object-top"
                  />
                  <figcaption className="border-t border-slate-800 bg-slate-900/95 px-2 py-1 text-[9.5px] font-semibold text-slate-200">
                    ① 出馬表を選択コピー
                  </figcaption>
                </figure>
                <figure className="overflow-hidden rounded-xl border border-slate-200 bg-slate-950 dark:border-slate-700">
                  <img
                    src={resolveAssetUrl('images/batch-guide/step02-paste.webp')}
                    alt="貼り付けて自動抽出した結果画面例"
                    loading="lazy"
                    className="aspect-[4/4.2] w-full object-cover object-top"
                  />
                  <figcaption className="border-t border-slate-800 bg-slate-900/95 px-2 py-1 text-[9.5px] font-semibold text-slate-200">
                    ② 貼るだけで自動抽出
                  </figcaption>
                </figure>
              </div>
            </div>
          ) : resultTab === 'horses' ? (
            horseSummaries.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 px-4 py-7 text-center dark:border-slate-800 dark:bg-slate-900/40">
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  DB内に過去G1出走歴がある馬が見つかりませんでした
                </p>
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  G1初出走馬のみのレースの場合は、「該当騎手成績」タブで騎手別のコース・レース成績を確認できます。
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-slate-600 tabular-nums dark:text-slate-300">
                    選択中: {selectedHorses.length} / {horseSummaries.length}頭
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleSelectAllHorses}
                      className="font-semibold text-emerald-700 hover:underline dark:text-emerald-400"
                    >
                      全選択
                    </button>
                    <button
                      type="button"
                      onClick={handleClearSelection}
                      className="font-semibold text-slate-500 hover:underline dark:text-slate-400"
                    >
                      解除
                    </button>
                  </div>
                </div>

                {horseSummaries.map((horse) => {
                  const checked = selectedHorseSet.has(horse.horseId);
                  const latestBadge = getFinishBadgeStyle(
                    horse.latestFinish,
                    false,
                  );
                  return (
                    <button
                      key={horse.horseId}
                      type="button"
                      onClick={() => toggleHorse(horse.horseId)}
                      className={`flex w-full items-start gap-2.5 rounded-2xl border p-2.5 text-left transition active:scale-[0.99] ${
                        checked
                          ? 'border-emerald-400 bg-emerald-50/60 dark:border-emerald-500/50 dark:bg-emerald-500/10'
                          : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900/70'
                      }`}
                    >
                      <span className="mt-0.5 shrink-0 text-emerald-600 dark:text-emerald-400">
                        {checked ? (
                          <CheckSquare className="h-4 w-4" />
                        ) : (
                          <Square className="h-4 w-4 text-slate-400 dark:text-slate-600" />
                        )}
                      </span>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-xs font-bold text-slate-900 dark:text-slate-100">
                            {horse.horseName}
                          </span>
                          <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700 tabular-nums dark:bg-slate-800 dark:text-slate-200">
                            G1 {horse.wins}-{horse.seconds}-{horse.thirds}-
                            {horse.others}
                          </span>
                        </div>

                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px] text-slate-500 dark:text-slate-400">
                          <span className="font-medium text-slate-600 dark:text-slate-300">
                            最新: {horse.latestYear} {horse.latestRaceName}
                          </span>
                          <span
                            className={`rounded px-1.5 py-0.2 text-[10px] font-bold tabular-nums ${latestBadge.className}`}
                          >
                            {latestBadge.label}
                          </span>
                          {horse.latestJockey && (
                            <span>({horse.latestJockey})</span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )
          ) : jockeySummaries.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 px-4 py-7 text-center dark:border-slate-800 dark:bg-slate-900/40">
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                マスタに一致する騎手が見つかりませんでした
              </p>
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                騎手名が含まれる出馬表テキストを貼り付けると、現在条件の騎手別成績を集計します。
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2 rounded-xl bg-sky-50/80 px-3 py-1.5 text-[10px] text-sky-900 dark:bg-sky-500/10 dark:text-sky-200">
                <span className="truncate font-semibold">
                  集計対象: {jockeyScopeLabel}
                </span>
                <button
                  type="button"
                  onClick={handleApplyMatchedJockeys}
                  className="shrink-0 font-bold text-sky-700 underline underline-offset-2 dark:text-sky-300"
                >
                  全員をフィルタ適用
                </button>
              </div>

              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/80">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[310px] border-collapse text-right text-[11px] tabular-nums">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-[10px] font-semibold text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
                        <th className="px-2.5 py-1.5 text-left">騎手</th>
                        <th className="px-1.5 py-1.5">件数</th>
                        <th className="px-1.5 py-1.5">1-2-3着</th>
                        <th className="px-1.5 py-1.5">複勝</th>
                        <th className="px-2.5 py-1.5">単回収</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
                      {jockeySummaries.map((j) => {
                        const highShow =
                          j.scopeTotal >= 5 && j.scopeShowRate >= 40;
                        const highRoi =
                          j.scopeTotal >= 5 && j.scopeWinRoi >= 100;
                        return (
                          <tr
                            key={j.jockeyId}
                            className={
                              highShow || highRoi
                                ? 'bg-emerald-50/60 dark:bg-emerald-500/10'
                                : ''
                            }
                          >
                            <td className="px-2.5 py-2 text-left font-bold whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => {
                                  onApplyJockeyFilter([
                                    { id: j.jockeyId, name: j.jockeyName },
                                  ]);
                                  onClose();
                                }}
                                className="text-sky-700 underline decoration-sky-300 decoration-dotted underline-offset-2 hover:text-sky-600 dark:text-sky-300"
                              >
                                {j.jockeyName}
                              </button>
                            </td>
                            {j.scopeTotal === 0 ? (
                              <td
                                colSpan={4}
                                className="px-2.5 py-2 text-right text-[10px] text-slate-400 dark:text-slate-500"
                              >
                                選択条件 0戦（全G1: {j.allTotal}戦 / 複勝
                                {j.allShows3}回）
                              </td>
                            ) : (
                              <>
                                <td className="px-1.5 py-2 text-slate-600 dark:text-slate-300">
                                  {j.scopeTotal}
                                </td>
                                <td className="px-1.5 py-2 whitespace-nowrap text-slate-600 dark:text-slate-300">
                                  {j.scopeWins}-{j.scopeSeconds}-{j.scopeThirds}
                                </td>
                                <td
                                  className={`px-1.5 py-2 ${
                                    highShow
                                      ? 'font-bold text-emerald-700 dark:text-emerald-300'
                                      : 'text-slate-700 dark:text-slate-200'
                                  }`}
                                >
                                  {formatPercent(j.scopeShowRate)}
                                </td>
                                <td
                                  className={`px-2.5 py-2 ${
                                    highRoi
                                      ? 'font-bold text-emerald-700 dark:text-emerald-300'
                                      : 'text-slate-700 dark:text-slate-200'
                                  }`}
                                >
                                  {formatPercent(j.scopeWinRoi)}
                                </td>
                              </>
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* フッター アクションバー */}
        <div className="space-y-2 border-t border-slate-200 bg-slate-50/95 px-4 py-3 safe-bottom dark:border-slate-800 dark:bg-slate-900/90">
          {selectedHorses.length > 0 ? (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={handleApplySelectedHorses}
                className="flex h-10 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 text-xs font-bold text-white shadow-xs transition hover:bg-emerald-700 active:scale-[0.99] dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
              >
                <Filter className="h-3.5 w-3.5 shrink-0" />
                <span>分析フィルタに適用 ({selectedHorses.length}頭)</span>
              </button>
              <button
                type="button"
                onClick={handleAddSelectedToCompare}
                className="flex h-10 items-center justify-center gap-1.5 rounded-xl border border-violet-300 bg-violet-50 px-3 text-xs font-bold text-violet-800 transition hover:bg-violet-100 active:scale-[0.99] dark:border-violet-500/40 dark:bg-violet-500/15 dark:text-violet-200"
              >
                <GitCompareArrows className="h-3.5 w-3.5 shrink-0" />
                <span>
                  比較トレイへ追加 ({Math.min(selectedHorses.length, MAX_COMPARE_ITEMS)}/
                  {MAX_COMPARE_ITEMS}頭)
                </span>
              </button>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] text-slate-400 dark:text-slate-500">
                該当馬をチェックすると一括フィルタ・比較へ送れます
              </span>
              <button
                type="button"
                onClick={onClose}
                className="inline-flex h-9 shrink-0 items-center justify-center rounded-xl border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                閉じる
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
