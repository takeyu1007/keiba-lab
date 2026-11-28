import { useEffect, useState } from 'react';
import {
  Award,
  BarChart3,
  Check,
  ChevronDown,
  ExternalLink,
  Filter,
  GitCompareArrows,
  History,
  Pencil,
  Plus,
  Save,
  StickyNote,
  Tag,
  Trash2,
  UserRound,
  X,
} from 'lucide-react';
import type {
  EntityProfileData,
  EntityProfileTarget,
  TrendBucketRow,
} from '../types/keiba';
import type { HelpTopicId } from '../lib/helpGuide';
import {
  HORSE_MEMO_QUICK_TAGS,
  toHorseMemoKey,
  type HorseMemo,
} from '../lib/userStore';
import {
  buildNetkeibaHorseSearchUrl,
  formatPercent,
  getFinishBadgeStyle,
  getFrameColorStyle,
  getTrackConditionClass,
} from '../lib/format';
import { HelpIconButton } from './HelpIconButton';

type AptitudeTab = 'place' | 'distance' | 'track' | 'style' | 'frame';

interface EntityProfileModalProps {
  profile: EntityProfileData | null;
  horseMemos: Record<string, HorseMemo>;
  compareIds: number[];
  isTrayFull: boolean;
  onSaveHorseMemo: (horseName: string, memo: string, tags: string[]) => void;
  onDeleteHorseMemo: (horseKey: string) => void;
  onToggleCompare: (resultId: number) => void;
  onApplyFilter: (target: EntityProfileTarget) => void;
  onSelectEntity: (target: EntityProfileTarget) => void;
  onOpenHelp: (topic: HelpTopicId) => void;
  onClose: () => void;
}

const HISTORY_INITIAL_LIMIT = 20;

export function EntityProfileModal({
  profile,
  horseMemos,
  compareIds,
  isTrayFull,
  onSaveHorseMemo,
  onDeleteHorseMemo,
  onToggleCompare,
  onApplyFilter,
  onSelectEntity,
  onOpenHelp,
  onClose,
}: EntityProfileModalProps) {
  const [aptitudeTab, setAptitudeTab] = useState<AptitudeTab>('place');
  const [showAllHistory, setShowAllHistory] = useState(false);

  // 馬メモ インライン編集状態
  const [memoEditing, setMemoEditing] = useState(false);
  const [memoText, setMemoText] = useState('');
  const [memoTags, setMemoTags] = useState<string[]>([]);
  const [customTag, setCustomTag] = useState('');

  const horseKey =
    profile?.type === 'horse' ? toHorseMemoKey(profile.name) : '';
  const savedMemo = horseKey ? horseMemos[horseKey] : undefined;

  useEffect(() => {
    if (!profile) return;
    setAptitudeTab('place');
    setShowAllHistory(false);
    setMemoEditing(false);
  }, [profile?.type, profile?.name]);

  useEffect(() => {
    if (!profile || profile.type !== 'horse') return;
    setMemoText(savedMemo?.memo ?? '');
    setMemoTags(savedMemo?.tags ?? []);
    setCustomTag('');
  }, [profile?.type, profile?.name, savedMemo]);

  useEffect(() => {
    if (!profile) return;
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
  }, [profile, onClose]);

  if (!profile) return null;

  const isHorse = profile.type === 'horse';
  const latestRecord = profile.history[0] ?? null;
  const isLatestPinned =
    latestRecord !== null && compareIds.includes(latestRecord.id);

  const aptitudeTabs: Array<{ id: AptitudeTab; label: string }> = isHorse
    ? [
        { id: 'place', label: '競馬場' },
        { id: 'distance', label: '距離帯' },
        { id: 'track', label: '馬場' },
        { id: 'style', label: '脚質' },
      ]
    : [
        { id: 'place', label: '競馬場' },
        { id: 'distance', label: '距離帯' },
        { id: 'track', label: '馬場' },
        { id: 'style', label: '脚質' },
        { id: 'frame', label: '枠順' },
      ];

  const activeAptitudeRows: TrendBucketRow[] =
    aptitudeTab === 'place'
      ? profile.byPlace
      : aptitudeTab === 'distance'
        ? profile.byDistanceBand
        : aptitudeTab === 'track'
          ? profile.byTrackCondition
          : aptitudeTab === 'style'
            ? profile.byRunningStyle
            : profile.byFrameBand;

  const visibleHistory = showAllHistory
    ? profile.history
    : profile.history.slice(0, HISTORY_INITIAL_LIMIT);

  const bestFinishBadge =
    profile.summary.bestFinish !== null
      ? getFinishBadgeStyle(profile.summary.bestFinish, false)
      : null;

  const toggleTag = (tag: string) => {
    setMemoTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag],
    );
  };

  const handleAddCustomTag = () => {
    const cleaned = customTag.trim();
    if (!cleaned) return;
    setMemoTags((prev) => (prev.includes(cleaned) ? prev : [...prev, cleaned]));
    setCustomTag('');
  };

  const handleSaveMemoClick = () => {
    const cleanedText = memoText.trim();
    if (!cleanedText && memoTags.length === 0) {
      if (savedMemo) onDeleteHorseMemo(horseKey);
    } else {
      onSaveHorseMemo(profile.name, cleanedText, memoTags);
    }
    setMemoEditing(false);
  };

  const handleDeleteMemoClick = () => {
    if (!savedMemo) return;
    onDeleteHorseMemo(horseKey);
    setMemoEditing(false);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="entity-profile-modal-title"
      className="fixed inset-0 z-[58] flex items-end justify-center bg-slate-950/65 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[90dvh] w-full max-w-[440px] flex-col overflow-hidden rounded-t-3xl border border-slate-200 bg-white shadow-2xl sm:rounded-3xl dark:border-slate-800 dark:bg-slate-950">
        {/* ヘッダー */}
        <div className="flex items-start justify-between gap-2 border-b border-slate-200 px-4 pt-4 pb-3 dark:border-slate-800">
          <div className="flex min-w-0 items-center gap-2.5">
            <span
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ring-1 ${
                isHorse
                  ? 'bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30'
                  : 'bg-sky-50 text-sky-700 ring-sky-200 dark:bg-sky-500/15 dark:text-sky-300 dark:ring-sky-500/30'
              }`}
            >
              {isHorse ? (
                <Award className="h-4.5 w-4.5" />
              ) : (
                <UserRound className="h-4.5 w-4.5" />
              )}
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[9.5px] font-bold ${
                    isHorse
                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300'
                      : 'bg-sky-100 text-sky-800 dark:bg-sky-500/20 dark:text-sky-300'
                  }`}
                >
                  {isHorse ? '馬プロフィール' : '騎手プロフィール'}
                </span>
                <HelpIconButton
                  size="xs"
                  label="プロフィールの見方・使い方"
                  onClick={() => onOpenHelp('profile')}
                />
              </div>
              <h2
                id="entity-profile-modal-title"
                className="mt-0.5 truncate text-base font-extrabold text-slate-900 dark:text-white"
              >
                {profile.name}
              </h2>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {isHorse && (
              <a
                href={buildNetkeibaHorseSearchUrl(profile.name)}
                target="_blank"
                rel="noopener noreferrer"
                title={`${profile.name}をnetkeibaで検索`}
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 text-[11px] font-semibold text-sky-700 transition hover:bg-sky-50 dark:border-slate-700 dark:bg-slate-900 dark:text-sky-300"
              >
                <span>netkeiba</span>
                <ExternalLink className="h-3 w-3" />
              </a>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="閉じる"
              className="flex h-8 w-8 items-center justify-center rounded-full text-slate-500 transition hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* 本体スクロール領域 */}
        <div className="flex-1 space-y-3.5 overflow-y-auto px-4 py-3.5">
          {/* 1. 通算G1成績サマリー */}
          <section className="rounded-2xl border border-slate-200 bg-slate-50/80 p-3 dark:border-slate-800 dark:bg-slate-900/70">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-100">
                <BarChart3 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>収録DB 通算成績</span>
              </div>
              <div className="flex items-center gap-1.5 text-[11px] font-bold tabular-nums">
                <span className="rounded-full bg-white px-2 py-0.5 text-slate-700 ring-1 ring-slate-200 dark:bg-slate-950 dark:text-slate-200 dark:ring-slate-800">
                  {profile.summary.total}戦 ({profile.summary.wins}-
                  {profile.summary.seconds}-{profile.summary.thirds}-
                  {profile.summary.others})
                </span>
                {bestFinishBadge && (
                  <span
                    className={`rounded-md px-1.5 py-0.5 text-[10px] ${bestFinishBadge.className}`}
                  >
                    最高{bestFinishBadge.label}
                  </span>
                )}
              </div>
            </div>

            {profile.summary.total === 0 ? (
              <p className="mt-2 rounded-xl border border-dashed border-slate-300 bg-white px-3 py-3 text-center text-[11px] text-slate-500 dark:border-slate-700 dark:bg-slate-950/60 dark:text-slate-400">
                現在ロード済みのG1データベース内に該当レースの出走履歴はありません（G1初挑戦または未収録）。
              </p>
            ) : (
              <div className="mt-2.5 grid grid-cols-4 gap-1.5 text-center tabular-nums">
                <StatMiniBox
                  label="勝率"
                  value={formatPercent(profile.summary.winRate)}
                />
                <StatMiniBox
                  label="連対率"
                  value={formatPercent(profile.summary.placeRate)}
                />
                <StatMiniBox
                  label="複勝率"
                  value={formatPercent(profile.summary.showRate)}
                  highlight={
                    profile.summary.total >= 3 && profile.summary.showRate >= 40
                  }
                />
                <StatMiniBox
                  label="単回収"
                  value={formatPercent(profile.summary.winRoi)}
                  highlight={
                    profile.summary.total >= 3 && profile.summary.winRoi >= 100
                  }
                />
              </div>
            )}
          </section>

          {/* 2. 馬メモ（馬プロフィール時のみ・インライン閲覧＆編集） */}
          {isHorse && (
            <section className="rounded-2xl border border-amber-200/90 bg-amber-50/50 p-3 dark:border-amber-500/30 dark:bg-amber-950/20">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-amber-900 dark:text-amber-200">
                  <StickyNote className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                  <span>馬メモ</span>
                </div>
                {!memoEditing && (
                  <button
                    type="button"
                    onClick={() => setMemoEditing(true)}
                    className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-white px-2 py-0.5 text-[10.5px] font-bold text-amber-800 transition hover:bg-amber-50 active:scale-95 dark:border-amber-500/40 dark:bg-slate-900 dark:text-amber-200"
                  >
                    <Pencil className="h-3 w-3" />
                    <span>{savedMemo ? '編集' : 'メモを追加'}</span>
                  </button>
                )}
              </div>

              {memoEditing ? (
                <div className="mt-2.5 space-y-2.5">
                  <div className="flex flex-wrap gap-1.5">
                    {HORSE_MEMO_QUICK_TAGS.map((tag) => {
                      const active = memoTags.includes(tag);
                      return (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => toggleTag(tag)}
                          className={`inline-flex items-center gap-0.5 rounded-full border px-2 py-0.5 text-[10.5px] font-semibold transition active:scale-95 ${
                            active
                              ? 'border-amber-500 bg-amber-500 text-white dark:border-amber-400 dark:bg-amber-400 dark:text-slate-950'
                              : 'border-slate-300 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                          }`}
                        >
                          <Tag className="h-2.5 w-2.5" />
                          <span>{tag}</span>
                        </button>
                      );
                    })}
                    {memoTags
                      .filter(
                        (t) =>
                          !(HORSE_MEMO_QUICK_TAGS as readonly string[]).includes(
                            t,
                          ),
                      )
                      .map((tag) => (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => toggleTag(tag)}
                          className="inline-flex items-center gap-0.5 rounded-full border border-amber-500 bg-amber-500 px-2 py-0.5 text-[10.5px] font-semibold text-white dark:bg-amber-400 dark:text-slate-950"
                        >
                          <span>{tag} ×</span>
                        </button>
                      ))}
                  </div>

                  <div className="flex items-center gap-1.5">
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
                      placeholder="カスタムタグを追加"
                      maxLength={16}
                      className="h-8 flex-1 rounded-lg border border-slate-300 bg-white px-2.5 text-base text-slate-900 placeholder:text-xs placeholder:text-slate-400 focus:border-amber-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-slate-950"
                    />
                    <button
                      type="button"
                      onClick={handleAddCustomTag}
                      disabled={customTag.trim().length === 0}
                      className="inline-flex h-8 shrink-0 items-center gap-0.5 rounded-lg border border-slate-300 bg-white px-2 text-[11px] font-semibold text-slate-700 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                    >
                      <Plus className="h-3 w-3" />
                      <span>追加</span>
                    </button>
                  </div>

                  <textarea
                    rows={3}
                    value={memoText}
                    onChange={(e) => setMemoText(e.target.value)}
                    placeholder="走法・馬場適性・次走の狙いなど..."
                    className="w-full resize-none rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-base leading-relaxed text-slate-900 placeholder:text-xs placeholder:text-slate-400 focus:border-amber-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-slate-950"
                  />

                  <div className="flex items-center justify-between gap-2">
                    {savedMemo ? (
                      <button
                        type="button"
                        onClick={handleDeleteMemoClick}
                        className="inline-flex h-8 items-center gap-1 rounded-lg border border-rose-300 bg-rose-50 px-2.5 text-[11px] font-semibold text-rose-700 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-300"
                      >
                        <Trash2 className="h-3 w-3" />
                        <span>削除</span>
                      </button>
                    ) : (
                      <span />
                    )}
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setMemoText(savedMemo?.memo ?? '');
                          setMemoTags(savedMemo?.tags ?? []);
                          setMemoEditing(false);
                        }}
                        className="inline-flex h-8 items-center rounded-lg border border-slate-300 bg-white px-2.5 text-[11px] font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                      >
                        キャンセル
                      </button>
                      <button
                        type="button"
                        onClick={handleSaveMemoClick}
                        className="inline-flex h-8 items-center gap-1 rounded-lg bg-amber-600 px-3 text-[11px] font-bold text-white shadow-2xs transition hover:bg-amber-700 active:scale-95 dark:bg-amber-500 dark:text-slate-950"
                      >
                        <Save className="h-3 w-3" />
                        <span>保存</span>
                      </button>
                    </div>
                  </div>
                </div>
              ) : savedMemo ? (
                <div className="mt-2 space-y-1.5">
                  {savedMemo.tags.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {savedMemo.tags.map((t) => (
                        <span
                          key={t}
                          className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900 dark:bg-amber-500/20 dark:text-amber-200"
                        >
                          {t}
                        </span>
                      ))}
                    </div>
                  )}
                  {savedMemo.memo && (
                    <p className="whitespace-pre-wrap text-xs leading-relaxed text-slate-800 dark:text-slate-200">
                      {savedMemo.memo}
                    </p>
                  )}
                </div>
              ) : (
                <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                  まだメモは登録されていません。適性や狙い目を残しておくと、馬一覧や予想ボードに自動表示されます。
                </p>
              )}
            </section>
          )}

          {/* 3. 条件別適性ミニ集計 */}
          {profile.summary.total > 0 && (
            <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/70">
              <div className="border-b border-slate-200 bg-slate-50/90 px-3 py-2 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                    条件別適性
                  </span>
                  <span className="text-[9.5px] text-slate-400 dark:text-slate-500">
                    3戦〜：複40%/単回100%強調
                  </span>
                </div>
                <div
                  role="tablist"
                  aria-label="条件別適性タブ"
                  className={`mt-2 grid gap-1 rounded-lg bg-slate-200/70 p-0.5 dark:bg-slate-950 ${
                    aptitudeTabs.length === 5 ? 'grid-cols-5' : 'grid-cols-4'
                  }`}
                >
                  {aptitudeTabs.map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={aptitudeTab === tab.id}
                      onClick={() => setAptitudeTab(tab.id)}
                      className={`rounded-md py-1 text-[10.5px] font-bold transition ${
                        aptitudeTab === tab.id
                          ? 'bg-white text-emerald-700 shadow-2xs dark:bg-slate-800 dark:text-emerald-300'
                          : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              {activeAptitudeRows.length === 0 ? (
                <div className="px-3 py-4 text-center text-[11px] text-slate-400">
                  該当データなし
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-right text-[11px] tabular-nums">
                    <thead>
                      <tr className="border-b border-slate-200/80 bg-slate-50/50 text-[10px] font-semibold text-slate-500 dark:border-slate-800 dark:bg-slate-950/50 dark:text-slate-400">
                        <th className="px-2.5 py-1.5 text-left">条件</th>
                        <th className="px-1.5 py-1.5">戦</th>
                        <th className="px-1.5 py-1.5">1-2-3着</th>
                        <th className="px-1.5 py-1.5">複勝</th>
                        <th className="px-2.5 py-1.5">単回収</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
                      {activeAptitudeRows.map((row) => {
                        const enough = row.total >= 3;
                        const highShow = enough && row.showRate >= 40;
                        const highRoi = enough && row.winRoi >= 100;
                        const highlight = highShow || highRoi;
                        return (
                          <tr
                            key={row.key}
                            className={
                              highlight
                                ? 'bg-emerald-50/60 dark:bg-emerald-500/10'
                                : ''
                            }
                          >
                            <td className="px-2.5 py-1.5 text-left font-bold whitespace-nowrap text-slate-800 dark:text-slate-100">
                              {row.label}
                            </td>
                            <td className="px-1.5 py-1.5 text-slate-600 dark:text-slate-300">
                              {row.total}
                            </td>
                            <td className="px-1.5 py-1.5 whitespace-nowrap text-slate-600 dark:text-slate-300">
                              {row.wins}-{row.seconds}-{row.thirds}
                            </td>
                            <td
                              className={`px-1.5 py-1.5 ${
                                highShow
                                  ? 'font-bold text-emerald-700 dark:text-emerald-300'
                                  : 'text-slate-700 dark:text-slate-200'
                              }`}
                            >
                              {formatPercent(row.showRate)}
                            </td>
                            <td
                              className={`px-2.5 py-1.5 ${
                                highRoi
                                  ? 'font-bold text-emerald-700 dark:text-emerald-300'
                                  : 'text-slate-700 dark:text-slate-200'
                              }`}
                            >
                              {formatPercent(row.winRoi)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {/* 4. 全出走履歴リスト（開催日降順） */}
          {profile.history.length > 0 && (
            <section className="space-y-2">
              <div className="flex items-center justify-between px-0.5">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-100">
                  <History className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
                  <span>全出走履歴（{profile.history.length}戦）</span>
                </div>
                <span className="text-[10px] text-slate-400 dark:text-slate-500">
                  新しい順
                </span>
              </div>

              <div className="space-y-1.5">
                {visibleHistory.map((r) => {
                  const isScratched =
                    r.finish_order >= 99 && r.popularity === null;
                  const badge = getFinishBadgeStyle(
                    r.finish_order,
                    isScratched,
                  );
                  const frame = getFrameColorStyle(r.frame_no);
                  const trackCls = getTrackConditionClass(r.track_condition);
                  const partnerName = isHorse ? r.jockey : r.horse_name;
                  const partnerType: 'horse' | 'jockey' = isHorse
                    ? 'jockey'
                    : 'horse';

                  return (
                    <article
                      key={r.id}
                      className="rounded-xl border border-slate-200 bg-white px-2.5 py-2 dark:border-slate-800 dark:bg-slate-900/70"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-1.5">
                          <span
                            className={`inline-flex h-6 min-w-[32px] shrink-0 items-center justify-center rounded-md px-1 text-[11px] tabular-nums ${badge.className}`}
                          >
                            {badge.label}
                          </span>
                          <span className="shrink-0 text-[10.5px] font-bold text-slate-500 tabular-nums dark:text-slate-400">
                            {r.race_year}
                          </span>
                          <span className="truncate text-xs font-bold text-slate-900 dark:text-slate-100">
                            {r.race_name}
                          </span>
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          <span
                            className={`inline-flex h-4.5 w-4 items-center justify-center rounded border text-[9.5px] font-bold tabular-nums ${frame.bg} ${frame.text} ${frame.border}`}
                          >
                            {r.frame_no}
                          </span>
                          <span
                            className={`rounded border px-1 py-0.2 text-[9.5px] font-semibold ${trackCls}`}
                          >
                            {r.track_condition}
                          </span>
                        </div>
                      </div>

                      <div className="mt-1 flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-[10.5px] text-slate-600 dark:text-slate-400">
                        <div className="flex flex-wrap items-center gap-x-1.5 tabular-nums">
                          <span>
                            {r.place} {r.surface}
                            {r.distance}m
                          </span>
                          <span>
                            {r.popularity !== null ? `${r.popularity}人気` : '-'}
                          </span>
                          <span>
                            {r.finish_time_str ?? (isScratched ? '取消' : '中止')}
                          </span>
                          {r.last_3f !== null && (
                            <span
                              className={
                                r.last_3f_rank !== null && r.last_3f_rank <= 3
                                  ? 'font-bold text-emerald-700 dark:text-emerald-300'
                                  : ''
                              }
                            >
                              上{r.last_3f.toFixed(1)}
                              {r.last_3f_rank === 1
                                ? '(最速)'
                                : r.last_3f_rank !== null && r.last_3f_rank <= 3
                                  ? `(${r.last_3f_rank}位)`
                                  : ''}
                            </span>
                          )}
                        </div>

                        {partnerName && (
                          <button
                            type="button"
                            onClick={() =>
                              onSelectEntity({
                                type: partnerType,
                                name: partnerName,
                              })
                            }
                            className="truncate font-semibold text-sky-700 underline decoration-sky-300 decoration-dotted underline-offset-2 hover:text-sky-600 dark:text-sky-300"
                          >
                            {partnerName}
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>

              {!showAllHistory &&
                profile.history.length > HISTORY_INITIAL_LIMIT && (
                  <button
                    type="button"
                    onClick={() => setShowAllHistory(true)}
                    className="flex h-9 w-full items-center justify-center gap-1 rounded-xl border border-slate-300 bg-slate-50 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    <ChevronDown className="h-3.5 w-3.5" />
                    <span>
                      さらに表示（残り
                      {profile.history.length - HISTORY_INITIAL_LIMIT}戦）
                    </span>
                  </button>
                )}
            </section>
          )}
        </div>

        {/* フッター連動アクション */}
        <div className="flex items-center gap-2 border-t border-slate-200 bg-slate-50/95 px-4 py-3 safe-bottom dark:border-slate-800 dark:bg-slate-900/90">
          {isHorse && latestRecord && (
            <button
              type="button"
              onClick={() => onToggleCompare(latestRecord.id)}
              className={`flex h-10 shrink-0 items-center justify-center gap-1 rounded-xl border px-3 text-xs font-bold transition active:scale-[0.98] ${
                isLatestPinned
                  ? 'border-emerald-500 bg-emerald-50 text-emerald-800 dark:border-emerald-500/60 dark:bg-emerald-500/20 dark:text-emerald-200'
                  : isTrayFull
                    ? 'border-slate-200 bg-slate-100 text-slate-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-500'
                    : 'border-violet-300 bg-violet-50 text-violet-800 hover:bg-violet-100 dark:border-violet-500/40 dark:bg-violet-500/15 dark:text-violet-200'
              }`}
            >
              {isLatestPinned ? (
                <>
                  <Check className="h-3.5 w-3.5" />
                  <span>比較中</span>
                </>
              ) : (
                <>
                  <GitCompareArrows className="h-3.5 w-3.5" />
                  <span>比較に追加</span>
                </>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              onApplyFilter({
                type: profile.type,
                name: profile.name,
                id: profile.id ?? undefined,
              });
              onClose();
            }}
            className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 text-xs font-bold text-white shadow-xs transition hover:bg-emerald-700 active:scale-[0.99] dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
          >
            <Filter className="h-3.5 w-3.5" />
            <span>
              この{isHorse ? '馬' : '騎手'}で検索フィルタを適用
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}

function StatMiniBox({
  label,
  value,
  highlight = false,
}: {
  label: string;
  value: string;
  highlight?: boolean;
}) {
  return (
    <div
      className={`rounded-xl border px-1.5 py-2 ${
        highlight
          ? 'border-emerald-300 bg-emerald-50/90 dark:border-emerald-500/40 dark:bg-emerald-500/15'
          : 'border-slate-200/80 bg-white dark:border-slate-800 dark:bg-slate-950/70'
      }`}
    >
      <div className="text-[9.5px] font-medium text-slate-500 dark:text-slate-400">
        {label}
      </div>
      <div
        className={`mt-0.5 text-xs font-extrabold ${
          highlight
            ? 'text-emerald-700 dark:text-emerald-300'
            : 'text-slate-900 dark:text-slate-100'
        }`}
      >
        {value}
      </div>
    </div>
  );
}

export default EntityProfileModal;
