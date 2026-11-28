import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Plus,
  Save,
  Search,
  StickyNote,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import {
  DATA_LOSS_WARNING_LINES,
  HORSE_MEMO_QUICK_TAGS,
  toHorseMemoKey,
  type HorseMemo,
} from '../lib/userStore';
import type { HelpTopicId } from '../lib/helpGuide';
import { HelpIconButton } from './HelpGuideModal';

interface HorseMemoModalProps {
  open: boolean;
  targetHorseName: string | null; // null の場合は一覧モード
  horseMemos: Record<string, HorseMemo>;
  onSelectHorse: (horseName: string | null) => void;
  onSaveMemo: (horseName: string, memo: string, tags: string[]) => void;
  onDeleteMemo: (horseKey: string) => void;
  onGoBackupSettings: () => void;
  onOpenHelp: (topic: HelpTopicId) => void;
  onClose: () => void;
}

export function HorseMemoModal({
  open,
  targetHorseName,
  horseMemos,
  onSelectHorse,
  onSaveMemo,
  onDeleteMemo,
  onGoBackupSettings,
  onOpenHelp,
  onClose,
}: HorseMemoModalProps) {
  const [memoText, setMemoText] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [customTag, setCustomTag] = useState('');
  const [listQuery, setListQuery] = useState('');

  const targetKey = targetHorseName ? toHorseMemoKey(targetHorseName) : '';
  const existingMemo = targetKey ? horseMemos[targetKey] : undefined;

  useEffect(() => {
    if (!open) return;
    if (targetHorseName) {
      setMemoText(existingMemo?.memo ?? '');
      setTags(existingMemo?.tags ?? []);
      setCustomTag('');
    }
  }, [open, targetHorseName, existingMemo]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const sortedMemoList = useMemo(() => {
    const q = listQuery.trim().toLowerCase();
    return Object.values(horseMemos)
      .filter((m) => {
        if (!q) return true;
        return (
          m.horseName.toLowerCase().includes(q) ||
          m.memo.toLowerCase().includes(q) ||
          m.tags.some((t) => t.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }, [horseMemos, listQuery]);

  if (!open) return null;

  const toggleTag = (tag: string) => {
    setTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag],
    );
  };

  const handleAddCustomTag = () => {
    const t = customTag.trim().slice(0, 16);
    if (!t) return;
    if (!tags.includes(t)) {
      setTags((prev) => [...prev, t]);
    }
    setCustomTag('');
  };

  const handleSave = () => {
    if (!targetHorseName) return;
    const trimmed = memoText.trim();
    if (!trimmed && tags.length === 0) {
      if (existingMemo) {
        onDeleteMemo(existingMemo.horseKey);
      }
      onClose();
      return;
    }
    onSaveMemo(targetHorseName, trimmed, tags);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="horse-memo-modal-title"
      className="fixed inset-0 z-[55] flex items-end justify-center bg-slate-950/60 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[88dvh] w-full max-w-[440px] flex-col overflow-hidden rounded-t-3xl border border-slate-200 bg-white shadow-2xl sm:rounded-3xl dark:border-slate-800 dark:bg-slate-950">
        {/* ヘッダー */}
        <div className="flex items-start justify-between gap-2 border-b border-slate-200 px-4 pt-4 pb-3 dark:border-slate-800">
          <div className="flex min-w-0 items-center gap-2">
            {targetHorseName && Object.keys(horseMemos).length > 0 && (
              <button
                type="button"
                onClick={() => onSelectHorse(null)}
                aria-label="馬メモ一覧へ戻る"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-600 transition hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
            )}
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700 ring-1 ring-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-500/30">
              <StickyNote className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-1">
                <h2
                  id="horse-memo-modal-title"
                  className="truncate text-sm font-bold text-slate-900 dark:text-slate-100"
                >
                  {targetHorseName ? `${targetHorseName} の馬メモ` : '馬メモ一覧'}
                </h2>
                <HelpIconButton
                  size="xs"
                  label="馬メモ・バックアップの使い方"
                  onClick={() => onOpenHelp('user_data')}
                />
              </div>
              <p className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
                {targetHorseName
                  ? '馬一覧・比較トレイ・週末予想ボードに共通反映されます'
                  : `保存済み ${Object.keys(horseMemos).length}頭（タップで編集）`}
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

        {/* 本体 */}
        <div className="flex-1 overflow-y-auto px-4 py-3.5">
          {targetHorseName ? (
            <div className="space-y-3">
              {/* タグ選択 */}
              <div>
                <div className="mb-1.5 flex items-center gap-1 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  <Tag className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                  <span>適性・特徴タグ（任意・複数選択可）</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {HORSE_MEMO_QUICK_TAGS.map((tag) => {
                    const active = tags.includes(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => toggleTag(tag)}
                        aria-pressed={active}
                        className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition active:scale-95 ${
                          active
                            ? 'border-amber-500 bg-amber-50 text-amber-800 dark:border-amber-400/70 dark:bg-amber-500/20 dark:text-amber-200'
                            : 'border-slate-300 bg-slate-50 text-slate-600 hover:border-slate-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                        }`}
                      >
                        {tag}
                      </button>
                    );
                  })}
                  {tags
                    .filter(
                      (t) =>
                        !(HORSE_MEMO_QUICK_TAGS as readonly string[]).includes(
                          t,
                        ),
                    )
                    .map((custom) => (
                      <button
                        key={custom}
                        type="button"
                        onClick={() => toggleTag(custom)}
                        className="inline-flex items-center gap-1 rounded-full border border-emerald-500 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 dark:border-emerald-400/70 dark:bg-emerald-500/20 dark:text-emerald-200"
                      >
                        <span>{custom}</span>
                        <X className="h-3 w-3" />
                      </button>
                    ))}
                </div>

                <div className="mt-2 flex items-center gap-1.5">
                  <input
                    type="text"
                    value={customTag}
                    onChange={(e) => setCustomTag(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddCustomTag();
                      }
                    }}
                    placeholder="カスタムタグを追加（例: 叩き良化）"
                    maxLength={16}
                    className="h-9 flex-1 rounded-xl border border-slate-300 bg-slate-50 px-2.5 text-base text-slate-900 placeholder:text-xs placeholder:text-slate-400 focus:border-amber-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-slate-950"
                  />
                  <button
                    type="button"
                    onClick={handleAddCustomTag}
                    disabled={customTag.trim().length === 0}
                    className="inline-flex h-9 shrink-0 items-center gap-1 rounded-xl border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>追加</span>
                  </button>
                </div>
              </div>

              {/* 自由記述メモ */}
              <div>
                <label
                  htmlFor="horse-memo-textarea"
                  className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-300"
                >
                  メモ本文（走法・馬場適性・次走の狙いなど）
                </label>
                <textarea
                  id="horse-memo-textarea"
                  rows={4}
                  value={memoText}
                  onChange={(e) => setMemoText(e.target.value)}
                  placeholder="例：東京2400mの良馬場で瞬発力発揮。外枠だと掛かりやすいので内〜中枠なら軸候補。"
                  className="w-full resize-none rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-base leading-relaxed text-slate-900 placeholder:text-xs placeholder:text-slate-400 focus:border-amber-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-slate-950"
                />
              </div>

              {/* データ消失注意喚起 */}
              <DataLossNoticeBox onGoBackupSettings={onGoBackupSettings} />
            </div>
          ) : (
            <div className="space-y-3">
              {/* 検索窓 */}
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={listQuery}
                  onChange={(e) => setListQuery(e.target.value)}
                  placeholder="馬名・タグ・メモ内容で検索..."
                  className="h-10 w-full rounded-xl border border-slate-300 bg-slate-50 pr-8 pl-8 text-base text-slate-900 placeholder:text-xs placeholder:text-slate-400 focus:border-amber-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-slate-950"
                />
                {listQuery && (
                  <button
                    type="button"
                    onClick={() => setListQuery('')}
                    aria-label="検索をクリア"
                    className="absolute top-1/2 right-1.5 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 hover:text-slate-700"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {sortedMemoList.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 px-4 py-8 text-center dark:border-slate-800 dark:bg-slate-900/40">
                  <Bookmark className="mx-auto h-6 w-6 text-slate-400" />
                  <p className="mt-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {listQuery
                      ? '条件に一致する馬メモがありません'
                      : 'まだ馬メモが登録されていません'}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                    「分析・検索」の各馬カードや「比較・AI」「予想ボード」から馬ごとのメモを残せます。
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  {sortedMemoList.map((item) => (
                    <div
                      key={item.horseKey}
                      className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-900/60"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => onSelectHorse(item.horseName)}
                          className="min-w-0 flex-1 text-left"
                        >
                          <div className="text-xs font-bold text-slate-900 hover:text-amber-700 dark:text-slate-100 dark:hover:text-amber-300">
                            {item.horseName}
                          </div>
                          {item.tags.length > 0 && (
                            <div className="mt-1 flex flex-wrap gap-1">
                              {item.tags.map((t) => (
                                <span
                                  key={t}
                                  className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[9.5px] font-bold text-amber-800 dark:bg-amber-500/20 dark:text-amber-200"
                                >
                                  {t}
                                </span>
                              ))}
                            </div>
                          )}
                          {item.memo && (
                            <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                              {item.memo}
                            </p>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteMemo(item.horseKey)}
                          aria-label={`${item.horseName}のメモを削除`}
                          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/15 dark:hover:text-rose-300"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <DataLossNoticeBox onGoBackupSettings={onGoBackupSettings} />
            </div>
          )}
        </div>

        {/* フッター */}
        <div className="flex items-center justify-between gap-2 border-t border-slate-200 bg-slate-50/90 px-4 py-3 safe-bottom dark:border-slate-800 dark:bg-slate-900/80">
          {targetHorseName ? (
            <>
              {existingMemo ? (
                <button
                  type="button"
                  onClick={() => {
                    onDeleteMemo(existingMemo.horseKey);
                    onClose();
                  }}
                  className="inline-flex h-9 items-center gap-1 rounded-xl border border-rose-300 bg-rose-50 px-3 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 dark:border-rose-500/40 dark:bg-rose-500/10 dark:text-rose-300"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>削除</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onClose}
                  className="inline-flex h-9 items-center rounded-xl border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  キャンセル
                </button>
              )}

              <button
                type="button"
                onClick={handleSave}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-amber-600 px-4 text-xs font-bold text-white shadow-xs transition hover:bg-amber-700 active:scale-95 dark:bg-amber-500 dark:text-slate-950"
              >
                <Save className="h-3.5 w-3.5" />
                <span>メモを保存</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="ml-auto inline-flex h-9 items-center rounded-xl border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              閉じる
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export function DataLossNoticeBox({
  onGoBackupSettings,
  compact = false,
}: {
  onGoBackupSettings?: () => void;
  compact?: boolean;
}) {
  return (
    <div
      className={`rounded-xl border border-amber-200/90 bg-amber-50/70 text-[10.5px] leading-relaxed text-amber-950 dark:border-amber-500/30 dark:bg-amber-950/25 dark:text-amber-200 ${
        compact ? 'p-2.5' : 'p-3'
      }`}
    >
      <div className="mb-1 flex items-center gap-1.5 font-bold text-amber-900 dark:text-amber-200">
        <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
        <span>データ保存先と消失に関するご注意</span>
      </div>
      <div className="space-y-1 text-slate-700 dark:text-amber-100/85">
        {DATA_LOSS_WARNING_LINES.map((line) => (
          <p key={line}>{line}</p>
        ))}
      </div>
      {onGoBackupSettings && (
        <button
          type="button"
          onClick={onGoBackupSettings}
          className="mt-2 inline-flex items-center gap-1 font-bold text-amber-800 underline underline-offset-2 hover:text-amber-950 dark:text-amber-300"
        >
          <span>設定タブでバックアップ・暗号化同期を開く</span>
          <ArrowRight className="h-3 w-3" />
        </button>
      )}
    </div>
  );
}
