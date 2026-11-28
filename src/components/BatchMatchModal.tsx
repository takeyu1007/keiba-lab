import { useEffect, useMemo, useState } from 'react';
import {
  CheckSquare,
  ClipboardList,
  Filter,
  GitCompareArrows,
  LayoutGrid,
  Plus,
  Sparkles,
  Square,
  StickyNote,
  Trash2,
  UserRound,
  Users,
  X,
} from 'lucide-react';
import type {
  BatchHorseSummary,
  BatchJockeySummary,
  EntityProfileTarget,
  SearchEntity,
} from '../types/keiba';
import type { HelpTopicId } from '../lib/helpGuide';
import {
  matchRacecardText,
  parseRacecardEntries,
  SAMPLE_RACECARD_TEXT,
} from '../lib/batchMatch';
import {
  calcExpectedValue,
  PREDICTION_MARKS,
  toHorseMemoKey,
  type HorseMemo,
  type PredictionBoard,
  type PredictionBoardEntry,
  type PredictionMark,
} from '../lib/userStore';
import { resolveAssetUrl } from '../lib/db';
import {
  formatPercent,
  getFinishBadgeStyle,
  getFrameColorStyle,
} from '../lib/format';
import { MAX_COMPARE_ITEMS } from '../lib/storage';
import { HelpIconButton } from './HelpIconButton';
import { DataLossNoticeBox } from './DataLossNoticeBox';

export type BatchModalTab = 'horses' | 'jockeys' | 'board';

interface BatchMatchModalProps {
  open: boolean;
  initialTab?: BatchModalTab;
  defaultBoardTitle: string;
  jockeyScopeLabel: string;
  horseEntities: SearchEntity[];
  jockeyEntities: SearchEntity[];
  horseMemos: Record<string, HorseMemo>;
  predictionBoards: Record<string, PredictionBoard>;
  getHorseSummaries: (horseIds: number[]) => BatchHorseSummary[];
  getJockeySummaries: (jockeyIds: number[]) => BatchJockeySummary[];
  onApplyHorseFilter: (horses: Array<{ id: number; name: string }>) => void;
  onApplyJockeyFilter: (jockeys: Array<{ id: number; name: string }>) => void;
  onAddToCompare: (resultIds: number[], horseNames: string[]) => void;
  onSaveBoard: (board: PredictionBoard) => void;
  onDeleteBoard: (boardId: string) => void;
  onOpenProfile: (target: EntityProfileTarget) => void;
  onOpenHorseMemo: (horseName: string) => void;
  onGoBackupSettings: () => void;
  onOpenHelp: (topic: HelpTopicId) => void;
  onClose: () => void;
}

function makeBoardId(title: string): string {
  const cleaned = title
    .trim()
    .replace(/[\s\u3000/\\:*?"<>|]+/g, '_')
    .slice(0, 40);
  return cleaned || `race_${new Date().getFullYear()}`;
}

export function BatchMatchModal({
  open,
  initialTab = 'horses',
  defaultBoardTitle,
  jockeyScopeLabel,
  horseEntities,
  jockeyEntities,
  horseMemos,
  predictionBoards,
  getHorseSummaries,
  getJockeySummaries,
  onApplyHorseFilter,
  onApplyJockeyFilter,
  onAddToCompare,
  onSaveBoard,
  onDeleteBoard,
  onOpenProfile,
  onOpenHorseMemo,
  onGoBackupSettings,
  onOpenHelp,
  onClose,
}: BatchMatchModalProps) {
  const [rawText, setRawText] = useState('');
  const [resultTab, setResultTab] = useState<BatchModalTab>(initialTab);
  const [selectedHorseIds, setSelectedHorseIds] = useState<number[]>([]);
  const [activeBoardId, setActiveBoardId] = useState<string>('');
  const [boardTitleInput, setBoardTitleInput] = useState(defaultBoardTitle);

  useEffect(() => {
    if (!open) return;
    setResultTab(initialTab);
    setBoardTitleInput((prev) => prev || defaultBoardTitle);
  }, [open, initialTab, defaultBoardTitle]);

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

  const savedBoardList = useMemo(
    () =>
      Object.values(predictionBoards).sort((a, b) =>
        b.updatedAt.localeCompare(a.updatedAt),
      ),
    [predictionBoards],
  );

  // 既に保存済みボードがあれば初期選択
  useEffect(() => {
    if (!activeBoardId && savedBoardList.length > 0) {
      setActiveBoardId(savedBoardList[0].boardId);
      setBoardTitleInput(savedBoardList[0].raceTitle);
    }
  }, [activeBoardId, savedBoardList]);

  const activeBoard = activeBoardId
    ? predictionBoards[activeBoardId] ?? null
    : null;

  const matchResult = useMemo(
    () => matchRacecardText(rawText, horseEntities, jockeyEntities),
    [rawText, horseEntities, jockeyEntities],
  );

  const horseSummaries = useMemo(
    () => getHorseSummaries(matchResult.matchedHorses.map((h) => h.id)),
    [matchResult.matchedHorses, getHorseSummaries],
  );

  const horseSummaryById = useMemo(() => {
    const map = new Map<number, BatchHorseSummary>();
    for (const s of horseSummaries) map.set(s.horseId, s);
    return map;
  }, [horseSummaries]);

  // 予想ボードに載っている全DB登録馬のG1サマリーもまとめて取得
  const boardHorseSummaryById = useMemo(() => {
    if (!activeBoard) return horseSummaryById;
    const ids = activeBoard.entries
      .map((e) => e.horseId)
      .filter((id): id is number => id !== null);
    if (ids.length === 0) return horseSummaryById;
    const rows = getHorseSummaries(ids);
    const map = new Map<number, BatchHorseSummary>(horseSummaryById);
    for (const s of rows) map.set(s.horseId, s);
    return map;
  }, [activeBoard, horseSummaryById, getHorseSummaries]);

  const jockeySummaries = useMemo(
    () => getJockeySummaries(matchResult.matchedJockeys.map((j) => j.id)),
    [matchResult.matchedJockeys, getJockeySummaries],
  );

  // マッチ結果が更新されたら該当馬を自動全選択
  useEffect(() => {
    setSelectedHorseIds(horseSummaries.map((h) => h.horseId));
  }, [horseSummaries]);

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

  /**
   * 貼り付けた出馬表テキストから週末予想ボードを作成／更新する
   * （既存ボードに同じ馬がいれば印・メモ・想定勝率を維持してマージ）
   */
  const handleBuildBoardFromPaste = () => {
    const parsed = parseRacecardEntries(rawText, horseEntities, jockeyEntities);
    if (parsed.length === 0) return;

    const title = (boardTitleInput || defaultBoardTitle).trim();
    const boardId = makeBoardId(title);
    const prevBoard = predictionBoards[boardId];
    const prevByKey = new Map<string, PredictionBoardEntry>();
    if (prevBoard) {
      for (const e of prevBoard.entries) prevByKey.set(e.horseKey, e);
    }

    const mergedEntries: PredictionBoardEntry[] = parsed.map((entry) => {
      const prev = prevByKey.get(entry.horseKey);
      if (!prev) return entry;
      return {
        ...entry,
        frameNo: entry.frameNo ?? prev.frameNo,
        horseNo: entry.horseNo ?? prev.horseNo,
        weightCarried: entry.weightCarried ?? prev.weightCarried,
        odds: entry.odds ?? prev.odds,
        mark: prev.mark,
        raceMemo: prev.raceMemo,
        winProbPct: prev.winProbPct,
      };
    });

    const nextBoard: PredictionBoard = {
      boardId,
      raceTitle: title,
      rawText,
      entries: mergedEntries,
      updatedAt: new Date().toISOString(),
    };
    onSaveBoard(nextBoard);
    setActiveBoardId(boardId);
    setResultTab('board');
  };

  const handleUpdateBoardEntry = (
    horseKey: string,
    patch: Partial<PredictionBoardEntry>,
  ) => {
    if (!activeBoard) return;
    const nextEntries = activeBoard.entries.map((entry) =>
      entry.horseKey === horseKey ? { ...entry, ...patch } : entry,
    );
    onSaveBoard({
      ...activeBoard,
      entries: nextEntries,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleBoardCompareMarked = () => {
    if (!activeBoard) return;
    // 印付き馬（消以外）を優先し、過去G1実績IDがある馬を最大5頭比較トレイへ
    const markRank: Record<PredictionMark, number> = {
      '◎': 0,
      '○': 1,
      '▲': 2,
      '△': 3,
      '☆': 4,
      '': 5,
      '消': 6,
    };
    const candidates = [...activeBoard.entries]
      .filter((e) => e.mark !== '消' && e.horseId !== null)
      .sort((a, b) => markRank[a.mark] - markRank[b.mark]);

    const pickedIds: number[] = [];
    const pickedNames: string[] = [];
    for (const c of candidates) {
      if (pickedIds.length >= MAX_COMPARE_ITEMS) break;
      const summary = c.horseId ? boardHorseSummaryById.get(c.horseId) : null;
      if (summary) {
        pickedIds.push(summary.latestResultId);
        pickedNames.push(summary.horseName);
      }
    }
    if (pickedIds.length === 0) return;
    onAddToCompare(pickedIds, pickedNames);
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
      <div className="flex max-h-[92dvh] w-full max-w-[440px] flex-col overflow-hidden rounded-t-3xl border border-slate-200 bg-white shadow-2xl sm:rounded-3xl dark:border-slate-800 dark:bg-slate-950">
        {/* ヘッダー */}
        <div className="flex items-start justify-between gap-2 border-b border-slate-200 px-4 pt-3.5 pb-2.5 dark:border-slate-800">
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
                  出馬表照合・週末予想ボード
                </h2>
                <HelpIconButton
                  size="xs"
                  label="出馬表照合・予想ボードの使い方を見る"
                  onClick={() => onOpenHelp('batch_match')}
                />
              </div>
              <p className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
                出馬表コピペから過去G1照合・印・メモ・期待値EV計算まで完結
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

        {/* 入力エリア（予想ボード表示時はコンパクトに折りたたみ可能、馬・騎手タブ時は展開） */}
        <div className="border-b border-slate-200/80 bg-slate-50/70 px-4 py-2.5 dark:border-slate-800/80 dark:bg-slate-900/50">
          {resultTab !== 'board' && (
            <>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label
                  htmlFor="batch-racecard-textarea"
                  className="text-[11px] font-semibold text-slate-600 dark:text-slate-300"
                >
                  出馬表テキストを貼り付け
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
                rows={3}
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                placeholder={
                  '例：\n1 1 ドウデュース 牡5 58.0 武豊 2.1\n2 2 ジャスティンパレス 牡5 58.0 C.ルメール 5.4'
                }
                className="w-full resize-none rounded-xl border border-slate-300 bg-white px-3 py-2 text-base leading-snug text-slate-900 placeholder:text-xs placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
              />
            </>
          )}

          {/* 3タブ切替：該当馬 / 該当騎手 / 予想ボード */}
          <div
            className={`${resultTab !== 'board' ? 'mt-2' : ''} grid grid-cols-3 gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-950`}
          >
            <button
              type="button"
              onClick={() => setResultTab('horses')}
              className={`flex h-8 items-center justify-center gap-1 rounded-lg text-[11px] font-bold transition ${
                resultTab === 'horses'
                  ? 'bg-white text-emerald-700 shadow-2xs dark:bg-slate-800 dark:text-emerald-300'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <span>該当馬</span>
              <span className="rounded-full bg-emerald-100 px-1.5 py-0.2 text-[9.5px] font-bold text-emerald-800 tabular-nums dark:bg-emerald-500/20 dark:text-emerald-200">
                {horseSummaries.length}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setResultTab('jockeys')}
              className={`flex h-8 items-center justify-center gap-1 rounded-lg text-[11px] font-bold transition ${
                resultTab === 'jockeys'
                  ? 'bg-white text-sky-700 shadow-2xs dark:bg-slate-800 dark:text-sky-300'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Users className="h-3 w-3 shrink-0" />
              <span>騎手</span>
              <span className="rounded-full bg-sky-100 px-1.5 py-0.2 text-[9.5px] font-bold text-sky-800 tabular-nums dark:bg-sky-500/20 dark:text-sky-200">
                {jockeySummaries.length}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setResultTab('board')}
              className={`flex h-8 items-center justify-center gap-1 rounded-lg text-[11px] font-bold transition ${
                resultTab === 'board'
                  ? 'bg-white text-amber-700 shadow-2xs dark:bg-slate-800 dark:text-amber-300'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <LayoutGrid className="h-3 w-3 shrink-0" />
              <span>予想ボード</span>
              {savedBoardList.length > 0 && (
                <span className="rounded-full bg-amber-100 px-1.5 py-0.2 text-[9.5px] font-bold text-amber-800 tabular-nums dark:bg-amber-500/20 dark:text-amber-200">
                  {savedBoardList.length}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* メイン領域 */}
        <div className="flex-1 overflow-y-auto px-4 py-3">
          {resultTab === 'board' ? (
            <div className="space-y-3">
              {/* ボード選択・作成バー */}
              <div className="space-y-2 rounded-2xl border border-amber-200/90 bg-amber-50/50 p-3 dark:border-amber-500/30 dark:bg-amber-950/20">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-amber-900 dark:text-amber-200">
                    週末予想ボード（自動保存）
                  </span>
                  {savedBoardList.length > 0 && (
                    <select
                      aria-label="保存済み予想ボードを選択"
                      value={activeBoardId}
                      onChange={(e) => {
                        const nextId = e.target.value;
                        setActiveBoardId(nextId);
                        const found = predictionBoards[nextId];
                        if (found) setBoardTitleInput(found.raceTitle);
                      }}
                      className="h-7 max-w-[170px] rounded-lg border border-amber-300 bg-white px-2 text-[11px] font-semibold text-slate-800 dark:border-amber-500/40 dark:bg-slate-900 dark:text-slate-100"
                    >
                      {savedBoardList.map((b) => (
                        <option key={b.boardId} value={b.boardId}>
                          {b.raceTitle} ({b.entries.length}頭)
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={boardTitleInput}
                    onChange={(e) => setBoardTitleInput(e.target.value)}
                    placeholder="レース名（例: 2026 ジャパンカップ）"
                    className="h-9 flex-1 rounded-xl border border-slate-300 bg-white px-2.5 text-base text-slate-900 placeholder:text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                  <button
                    type="button"
                    onClick={handleBuildBoardFromPaste}
                    disabled={rawText.trim().length === 0}
                    className="inline-flex h-9 shrink-0 items-center gap-1 rounded-xl bg-amber-600 px-2.5 text-[11px] font-bold text-white transition hover:bg-amber-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400 dark:bg-amber-500 dark:text-slate-950 dark:disabled:bg-slate-800 dark:disabled:text-slate-600"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>出馬表から反映</span>
                  </button>
                </div>

                {rawText.trim().length === 0 && (
                  <p className="text-[10px] text-slate-500 dark:text-slate-400">
                    ※ 「該当馬」タブで出馬表テキストを貼り付けてから「出馬表から反映」を押すと、全出走馬の枠・馬番・斤量・当日オッズ付きボードを生成します。
                  </p>
                )}
              </div>

              {!activeBoard || activeBoard.entries.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 px-4 py-7 text-center dark:border-slate-800 dark:bg-slate-900/40">
                  <LayoutGrid className="mx-auto h-6 w-6 text-slate-400" />
                  <p className="mt-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
                    まだ予想ボードがありません
                  </p>
                  <p className="mt-1 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                    「該当馬」タブで出馬表を貼り付け（または「サンプル」を押下）し、上の「出馬表から反映」ボタンで週末予想ボードを作成できます。
                  </p>
                  <button
                    type="button"
                    onClick={() => setResultTab('horses')}
                    className="mt-3 inline-flex items-center gap-1 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-200"
                  >
                    <span>出馬表の貼り付けへ戻る</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-bold text-slate-700 dark:text-slate-200">
                      {activeBoard.raceTitle}（{activeBoard.entries.length}頭）
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteBoard(activeBoard.boardId);
                        setActiveBoardId('');
                      }}
                      className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-rose-600 hover:underline dark:text-rose-400"
                    >
                      <Trash2 className="h-3 w-3" />
                      <span>このボードを削除</span>
                    </button>
                  </div>

                  {activeBoard.entries.map((entry) => {
                    const summary = entry.horseId
                      ? boardHorseSummaryById.get(entry.horseId)
                      : undefined;
                    const horseMemo = horseMemos[entry.horseKey];
                    const ev = calcExpectedValue(entry.winProbPct, entry.odds);
                    const highEv = ev !== null && ev >= 1.0;
                    const frameStyle = entry.frameNo
                      ? getFrameColorStyle(entry.frameNo)
                      : null;

                    return (
                      <article
                        key={entry.horseKey}
                        className={`rounded-2xl border p-2.5 transition ${
                          entry.mark === '◎'
                            ? 'border-rose-400 bg-rose-50/40 dark:border-rose-500/50 dark:bg-rose-950/20'
                            : entry.mark === '○'
                              ? 'border-amber-400 bg-amber-50/40 dark:border-amber-500/50 dark:bg-amber-950/20'
                              : entry.mark === '消'
                                ? 'border-slate-200 bg-slate-100/70 opacity-65 dark:border-slate-800 dark:bg-slate-900/40'
                                : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/80'
                        }`}
                      >
                        {/* 1行目: 枠・馬番・馬名・G1実績・馬メモボタン */}
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-1.5">
                            {frameStyle && entry.frameNo && (
                              <span
                                className={`inline-flex h-5 w-4 shrink-0 items-center justify-center rounded border text-[10px] font-bold tabular-nums ${frameStyle.bg} ${frameStyle.text} ${frameStyle.border}`}
                              >
                                {entry.frameNo}
                              </span>
                            )}
                            {entry.horseNo !== null && (
                              <span className="inline-flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded bg-slate-100 px-1 text-[10px] font-bold text-slate-800 tabular-nums dark:bg-slate-800 dark:text-slate-200">
                                {entry.horseNo}
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                onOpenProfile({
                                  type: 'horse',
                                  name: entry.horseName,
                                  id: entry.horseId ?? undefined,
                                })
                              }
                              title={`${entry.horseName}のプロフィール・全G1成績を見る`}
                              className="truncate text-left text-xs font-bold text-slate-900 underline decoration-slate-300 decoration-dotted underline-offset-2 hover:text-emerald-700 dark:text-white dark:decoration-slate-600 dark:hover:text-emerald-300"
                            >
                              {entry.horseName}
                            </button>
                          </div>

                          <div className="flex shrink-0 items-center gap-1">
                            {summary ? (
                              <span className="rounded-full bg-emerald-50 px-1.5 py-0.5 text-[9.5px] font-bold text-emerald-800 tabular-nums dark:bg-emerald-500/15 dark:text-emerald-300">
                                G1 {summary.wins}-{summary.seconds}-
                                {summary.thirds}-{summary.others}
                              </span>
                            ) : (
                              <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[9.5px] font-semibold text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                                G1初
                              </span>
                            )}

                            <button
                              type="button"
                              onClick={() => onOpenHorseMemo(entry.horseName)}
                              title="永続馬メモを編集"
                              className={`inline-flex items-center gap-0.5 rounded-lg border px-1.5 py-0.5 text-[10px] font-semibold transition active:scale-95 ${
                                horseMemo
                                  ? 'border-amber-400 bg-amber-50 text-amber-800 dark:border-amber-500/50 dark:bg-amber-500/20 dark:text-amber-200'
                                  : 'border-slate-200 bg-slate-50 text-slate-500 hover:border-amber-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400'
                              }`}
                            >
                              <StickyNote className="h-3 w-3" />
                              <span>{horseMemo ? 'メモ有' : 'メモ'}</span>
                            </button>
                          </div>
                        </div>

                        {/* 騎手・斤量・永続馬メモ抜粋 */}
                        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] text-slate-500 dark:text-slate-400">
                          {entry.jockeyName && (
                            <button
                              type="button"
                              onClick={() =>
                                onOpenProfile({
                                  type: 'jockey',
                                  name: entry.jockeyName!,
                                  id: entry.jockeyId ?? undefined,
                                })
                              }
                              title={`${entry.jockeyName}のプロフィール・全G1成績を見る`}
                              className="font-semibold text-sky-700 underline decoration-sky-300 decoration-dotted underline-offset-2 hover:text-sky-600 dark:text-sky-300"
                            >
                              {entry.jockeyName}
                            </button>
                          )}
                          {entry.weightCarried !== null && (
                            <span className="tabular-nums">
                              {entry.weightCarried.toFixed(1)}kg
                            </span>
                          )}
                          {horseMemo && horseMemo.tags.length > 0 && (
                            <span className="text-amber-700 dark:text-amber-300">
                              [{horseMemo.tags.slice(0, 2).join('・')}]
                            </span>
                          )}
                          {horseMemo && horseMemo.memo && (
                            <span className="truncate text-amber-800/90 dark:text-amber-200/85">
                              {horseMemo.memo}
                            </span>
                          )}
                        </div>

                        {/* 印セレクタ */}
                        <div className="mt-2 flex items-center gap-1">
                          {PREDICTION_MARKS.map((m) => {
                            const active = entry.mark === m;
                            const activeTone =
                              m === '◎'
                                ? 'border-rose-500 bg-rose-600 text-white'
                                : m === '○'
                                  ? 'border-amber-500 bg-amber-500 text-slate-950'
                                  : m === '▲'
                                    ? 'border-emerald-500 bg-emerald-600 text-white'
                                    : m === '△' || m === '☆'
                                      ? 'border-sky-500 bg-sky-600 text-white'
                                      : 'border-slate-600 bg-slate-700 text-white';
                            return (
                              <button
                                key={m}
                                type="button"
                                onClick={() =>
                                  handleUpdateBoardEntry(entry.horseKey, {
                                    mark: active ? '' : m,
                                  })
                                }
                                className={`flex h-7 flex-1 items-center justify-center rounded-lg border text-xs font-extrabold transition active:scale-95 ${
                                  active
                                    ? activeTone
                                    : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-400'
                                }`}
                              >
                                {m}
                              </button>
                            );
                          })}
                        </div>

                        {/* オッズ × 想定勝率(%) → リアルタイム期待値 EV */}
                        <div className="mt-2 grid grid-cols-[1fr_1fr_auto] items-center gap-1.5">
                          <label className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[10px] text-slate-500 dark:border-slate-800 dark:bg-slate-950">
                            <span className="shrink-0">オッズ</span>
                            <input
                              type="number"
                              step="0.1"
                              min="1"
                              inputMode="decimal"
                              value={entry.odds ?? ''}
                              onChange={(e) => {
                                const v = e.target.value;
                                handleUpdateBoardEntry(entry.horseKey, {
                                  odds: v === '' ? null : Number(v),
                                });
                              }}
                              placeholder="-"
                              className="w-full min-w-0 bg-transparent text-right text-xs font-bold text-slate-900 tabular-nums focus:outline-none dark:text-slate-100"
                            />
                          </label>

                          <label className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[10px] text-slate-500 dark:border-slate-800 dark:bg-slate-950">
                            <span className="shrink-0">勝率%</span>
                            <input
                              type="number"
                              step="1"
                              min="0"
                              max="100"
                              inputMode="decimal"
                              value={entry.winProbPct ?? ''}
                              onChange={(e) => {
                                const v = e.target.value;
                                handleUpdateBoardEntry(entry.horseKey, {
                                  winProbPct: v === '' ? null : Number(v),
                                });
                              }}
                              placeholder="-"
                              className="w-full min-w-0 bg-transparent text-right text-xs font-bold text-slate-900 tabular-nums focus:outline-none dark:text-slate-100"
                            />
                          </label>

                          <div
                            className={`flex h-7 min-w-[74px] items-center justify-center rounded-lg border px-2 text-[11px] font-extrabold tabular-nums ${
                              highEv
                                ? 'border-emerald-400 bg-emerald-100 text-emerald-800 dark:border-emerald-400/70 dark:bg-emerald-500/25 dark:text-emerald-200'
                                : ev !== null
                                  ? 'border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                                  : 'border-slate-200/70 bg-slate-50/50 text-slate-400 dark:border-slate-800 dark:bg-slate-950/40 dark:text-slate-600'
                            }`}
                          >
                            {ev !== null ? `EV ${ev.toFixed(2)}` : 'EV -'}
                          </div>
                        </div>

                        {/* 今回の予想メモ */}
                        <input
                          type="text"
                          value={entry.raceMemo}
                          onChange={(e) =>
                            handleUpdateBoardEntry(entry.horseKey, {
                              raceMemo: e.target.value,
                            })
                          }
                          placeholder="今回の予想メモ（展開・調教・パドック気配など）"
                          className="mt-1.5 h-8 w-full rounded-lg border border-slate-200 bg-slate-50/80 px-2.5 text-base text-slate-800 placeholder:text-[11px] placeholder:text-slate-400 focus:border-amber-500 focus:bg-white focus:outline-none dark:border-slate-800 dark:bg-slate-950/70 dark:text-slate-200 dark:placeholder:text-slate-500 dark:focus:bg-slate-950"
                        />
                      </article>
                    );
                  })}
                </div>
              )}

              <DataLossNoticeBox
                onGoBackupSettings={onGoBackupSettings}
                compact
              />
            </div>
          ) : rawText.trim().length === 0 ? (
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
                  G1初出走馬のみのレースでも、「予想ボード」へ取り込んで印・オッズ・EV計算を行えます。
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
                      onClick={() =>
                        setSelectedHorseIds(
                          horseSummaries.map((h) => h.horseId),
                        )
                      }
                      className="font-semibold text-emerald-700 hover:underline dark:text-emerald-400"
                    >
                      全選択
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedHorseIds([])}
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
                  const savedMemo = horseMemos[toHorseMemoKey(horse.horseName)];
                  return (
                    <div
                      key={horse.horseId}
                      className={`flex w-full items-start gap-2 rounded-2xl border p-2.5 transition ${
                        checked
                          ? 'border-emerald-400 bg-emerald-50/60 dark:border-emerald-500/50 dark:bg-emerald-500/10'
                          : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/70'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => toggleHorse(horse.horseId)}
                        className="flex min-w-0 flex-1 items-start gap-2 text-left"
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

                          {savedMemo && (
                            <div className="mt-1 truncate text-[10px] font-medium text-amber-800 dark:text-amber-300">
                              📝{' '}
                              {savedMemo.tags.length > 0
                                ? `[${savedMemo.tags.slice(0, 2).join('・')}] `
                                : ''}
                              {savedMemo.memo}
                            </div>
                          )}
                        </div>
                      </button>

                      <div className="flex shrink-0 flex-col gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            onOpenProfile({
                              type: 'horse',
                              name: horse.horseName,
                              id: horse.horseId,
                            })
                          }
                          aria-label={`${horse.horseName}のプロフィールを見る`}
                          title="プロフィール・全G1成績を見る"
                          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-emerald-700 transition hover:border-emerald-400 hover:bg-emerald-50 active:scale-95 dark:border-slate-700 dark:bg-slate-900 dark:text-emerald-300"
                        >
                          <UserRound className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenHorseMemo(horse.horseName)}
                          aria-label={`${horse.horseName}の馬メモを編集`}
                          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border transition active:scale-95 ${
                            savedMemo
                              ? 'border-amber-400 bg-amber-50 text-amber-700 dark:border-amber-500/50 dark:bg-amber-500/20 dark:text-amber-300'
                              : 'border-slate-200 bg-white text-slate-400 hover:border-amber-300 hover:text-amber-600 dark:border-slate-700 dark:bg-slate-900'
                          }`}
                        >
                          <StickyNote className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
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
                                onClick={() =>
                                  onOpenProfile({
                                    type: 'jockey',
                                    name: j.jockeyName,
                                    id: j.jockeyId,
                                  })
                                }
                                title={`${j.jockeyName}のプロフィール・全G1成績を見る`}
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
          {resultTab === 'board' ? (
            <div className="flex items-center justify-between gap-2">
              {activeBoard && activeBoard.entries.some((e) => e.horseId !== null) ? (
                <button
                  type="button"
                  onClick={handleBoardCompareMarked}
                  className="flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl border border-violet-300 bg-violet-50 px-3 text-xs font-bold text-violet-800 transition hover:bg-violet-100 active:scale-[0.99] dark:border-violet-500/40 dark:bg-violet-500/15 dark:text-violet-200"
                >
                  <GitCompareArrows className="h-3.5 w-3.5 shrink-0" />
                  <span>印付き上位5頭を比較トレイへ</span>
                </button>
              ) : (
                <span className="text-[10px] text-slate-400 dark:text-slate-500">
                  印・オッズ・勝率・メモは自動保存されます
                </span>
              )}
              <button
                type="button"
                onClick={onClose}
                className="inline-flex h-9 shrink-0 items-center justify-center rounded-xl border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                閉じる
              </button>
            </div>
          ) : selectedHorses.length > 0 ? (
            <div className="space-y-1.5">
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={handleApplySelectedHorses}
                  className="flex h-9 items-center justify-center gap-1 rounded-xl bg-emerald-600 px-2.5 text-[11px] font-bold text-white shadow-xs transition hover:bg-emerald-700 active:scale-[0.99] dark:bg-emerald-500 dark:text-slate-950"
                >
                  <Filter className="h-3.5 w-3.5 shrink-0" />
                  <span>フィルタ適用 ({selectedHorses.length})</span>
                </button>
                <button
                  type="button"
                  onClick={handleAddSelectedToCompare}
                  className="flex h-9 items-center justify-center gap-1 rounded-xl border border-violet-300 bg-violet-50 px-2.5 text-[11px] font-bold text-violet-800 transition hover:bg-violet-100 active:scale-[0.99] dark:border-violet-500/40 dark:bg-violet-500/15 dark:text-violet-200"
                >
                  <GitCompareArrows className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    比較へ ({Math.min(selectedHorses.length, MAX_COMPARE_ITEMS)}/5)
                  </span>
                </button>
              </div>
              <button
                type="button"
                onClick={handleBuildBoardFromPaste}
                className="flex h-9 w-full items-center justify-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 text-xs font-bold text-amber-900 transition hover:bg-amber-100 active:scale-[0.99] dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-200"
              >
                <LayoutGrid className="h-3.5 w-3.5 shrink-0" />
                <span>この出馬表で週末予想ボードを作成・開く</span>
              </button>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2">
              {rawText.trim().length > 0 ? (
                <button
                  type="button"
                  onClick={handleBuildBoardFromPaste}
                  className="flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 text-xs font-bold text-amber-900 transition hover:bg-amber-100 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-200"
                >
                  <LayoutGrid className="h-3.5 w-3.5 shrink-0" />
                  <span>G1初出走馬も含めて予想ボード作成</span>
                </button>
              ) : (
                <span className="text-[10px] text-slate-400 dark:text-slate-500">
                  出馬表を貼ると一括照合・予想ボードが使えます
                </span>
              )}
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
