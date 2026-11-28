import { useEffect, useState } from 'react';
import { Clock, Pin, Star, Trash2, X } from 'lucide-react';
import type { SearchPreset, SearchSnapshot } from '../lib/userStore';
import type { HelpTopicId } from '../lib/helpGuide';
import { HelpIconButton } from './HelpIconButton';
import { DataLossNoticeBox } from './DataLossNoticeBox';

interface SearchHistoryModalProps {
  open: boolean;
  currentHash: string;
  currentSummary: string;
  history: SearchSnapshot[];
  presets: SearchPreset[];
  onApplyHash: (hash: string, label: string) => void;
  onSavePreset: (name: string, hash: string, summary: string) => void;
  onDeletePreset: (id: string) => void;
  onDeleteHistoryItem: (id: string) => void;
  onClearHistory: () => void;
  onGoBackupSettings: () => void;
  onOpenHelp: (topic: HelpTopicId) => void;
  onClose: () => void;
}

function formatShortTime(iso: string): string {
  try {
    const d = new Date(iso);
    return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  } catch {
    return '';
  }
}

export function SearchHistoryModal({
  open,
  currentHash,
  currentSummary,
  history,
  presets,
  onApplyHash,
  onSavePreset,
  onDeletePreset,
  onDeleteHistoryItem,
  onClearHistory,
  onGoBackupSettings,
  onOpenHelp,
  onClose,
}: SearchHistoryModalProps) {
  const [presetName, setPresetName] = useState('');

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

  if (!open) return null;

  const handleCreateCurrentPreset = () => {
    const name = presetName.trim() || currentSummary.slice(0, 24);
    if (!name) return;
    onSavePreset(name, currentHash, currentSummary);
    setPresetName('');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="search-history-modal-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[88dvh] w-full max-w-[440px] flex-col overflow-hidden rounded-t-3xl border border-slate-200 bg-white shadow-2xl sm:rounded-3xl dark:border-slate-800 dark:bg-slate-950">
        {/* ヘッダー */}
        <div className="flex items-start justify-between gap-2 border-b border-slate-200 px-4 pt-4 pb-3 dark:border-slate-800">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-700 ring-1 ring-sky-200 dark:bg-sky-500/15 dark:text-sky-300 dark:ring-sky-500/30">
              <Clock className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-1">
                <h2
                  id="search-history-modal-title"
                  className="truncate text-sm font-bold text-slate-900 dark:text-slate-100"
                >
                  検索履歴・保存条件
                </h2>
                <HelpIconButton
                  size="xs"
                  label="検索履歴・プリセットの使い方"
                  onClick={() => onOpenHelp('user_data')}
                />
              </div>
              <p className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
                直近8件の自動履歴と、ピン留めしたマイ条件を1タップ復元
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

        {/* 現在の条件を名前付きピン留め */}
        <div className="border-b border-slate-200/80 bg-slate-50/80 px-4 py-3 dark:border-slate-800/80 dark:bg-slate-900/60">
          <div className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
            現在の条件をピン留め保存
          </div>
          <p className="mt-0.5 truncate text-[10px] text-slate-500 dark:text-slate-400">
            対象: {currentSummary}
          </p>
          <div className="mt-2 flex items-center gap-1.5">
            <input
              type="text"
              value={presetName}
              onChange={(e) => setPresetName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleCreateCurrentPreset();
                }
              }}
              placeholder="プリセット名（例: 東京芝・差し穴条件）"
              maxLength={32}
              className="h-10 flex-1 rounded-xl border border-slate-300 bg-white px-3 text-base text-slate-900 placeholder:text-xs placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
            <button
              type="button"
              onClick={handleCreateCurrentPreset}
              className="inline-flex h-10 shrink-0 items-center gap-1 rounded-xl bg-emerald-600 px-3 text-xs font-bold text-white shadow-2xs transition hover:bg-emerald-700 active:scale-95 dark:bg-emerald-500 dark:text-slate-950"
            >
              <Star className="h-3.5 w-3.5" />
              <span>ピン留め</span>
            </button>
          </div>
        </div>

        {/* 一覧本体 */}
        <div className="flex-1 space-y-4 overflow-y-auto px-4 py-3.5">
          {/* ピン留めプリセット */}
          <section>
            <div className="mb-2 flex items-center justify-between">
              <h3 className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-200">
                <Pin className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                <span>ピン留め保存条件（{presets.length}件）</span>
              </h3>
            </div>

            {presets.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-3 py-4 text-center text-[11px] text-slate-500 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-400">
                よく使う分析条件に名前を付けて固定保存できます（自動履歴で押し出されません）。
              </div>
            ) : (
              <div className="space-y-1.5">
                {presets.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-amber-200/90 bg-amber-50/50 p-2.5 dark:border-amber-500/30 dark:bg-amber-500/10"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onApplyHash(p.hash, p.name);
                        onClose();
                      }}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="truncate text-xs font-bold text-slate-900 dark:text-slate-100">
                        ★ {p.name}
                      </div>
                      <div className="mt-0.5 truncate text-[10px] text-slate-500 dark:text-slate-400">
                        {p.summary}
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeletePreset(p.id)}
                      aria-label={`${p.name}を削除`}
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/15 dark:hover:text-rose-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* 自動検索履歴（直近8件） */}
          <section>
            <div className="mb-2 flex items-center justify-between">
              <h3 className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-200">
                <Clock className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
                <span>最近の検索履歴（直近{history.length}/8件）</span>
              </h3>
              {history.length > 0 && (
                <button
                  type="button"
                  onClick={onClearHistory}
                  className="text-[10px] font-semibold text-rose-600 hover:underline dark:text-rose-400"
                >
                  履歴をクリア
                </button>
              )}
            </div>

            {history.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-3 py-4 text-center text-[11px] text-slate-500 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-400">
                レースやフィルタを変更して検索すると自動でここに保存されます。
              </div>
            ) : (
              <div className="space-y-1.5">
                {history.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-1.5 rounded-xl border border-slate-200 bg-white p-2.5 dark:border-slate-800 dark:bg-slate-900/70"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onApplyHash(item.hash, item.summary);
                        onClose();
                      }}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="truncate text-xs font-semibold text-slate-800 hover:text-emerald-700 dark:text-slate-200 dark:hover:text-emerald-300">
                        {item.summary}
                      </div>
                      <div className="mt-0.5 text-[10px] text-slate-400 tabular-nums dark:text-slate-500">
                        {formatShortTime(item.savedAt)}
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        onSavePreset(
                          item.summary.slice(0, 26),
                          item.hash,
                          item.summary,
                        )
                      }
                      title="ピン留めプリセットに昇格"
                      aria-label="ピン留め保存する"
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-amber-500 hover:bg-amber-50 dark:hover:bg-amber-500/15"
                    >
                      <Star className="h-3.5 w-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => onDeleteHistoryItem(item.id)}
                      aria-label="履歴を削除"
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/15 dark:hover:text-rose-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          <DataLossNoticeBox onGoBackupSettings={onGoBackupSettings} compact />
        </div>

        {/* フッター */}
        <div className="flex justify-end border-t border-slate-200 bg-slate-50/90 px-4 py-3 safe-bottom dark:border-slate-800 dark:bg-slate-900/80">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-9 items-center rounded-xl border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            閉じる
          </button>
        </div>
      </div>
    </div>
  );
}
