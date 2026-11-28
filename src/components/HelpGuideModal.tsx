import { useEffect } from 'react';
import {
  ArrowRight,
  BookOpen,
  Compass,
  ExternalLink,
  HelpCircle,
  Map as MapIcon,
  X,
} from 'lucide-react';
import type { ActiveTab } from '../types/keiba';
import { resolveAssetUrl } from '../lib/db';
import {
  HELP_TOPIC_ORDER,
  HELP_TOPICS,
  SITEMAP_GROUPS,
  type HelpJumpTarget,
  type HelpTopicId,
} from '../lib/helpGuide';

interface HelpGuideModalProps {
  topic: HelpTopicId | null;
  activeTab: ActiveTab;
  onSelectTopic: (topic: HelpTopicId) => void;
  onClose: () => void;
  onJump: (target: HelpJumpTarget) => void;
}

export function HelpGuideModal({
  topic,
  activeTab,
  onSelectTopic,
  onClose,
  onJump,
}: HelpGuideModalProps) {
  useEffect(() => {
    if (!topic) return;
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
  }, [topic, onClose]);

  if (!topic) return null;

  const current = HELP_TOPICS[topic];
  const isOverview = topic === 'overview';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="help-guide-modal-title"
      className="fixed inset-0 z-[60] flex items-end justify-center bg-slate-950/60 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[88dvh] w-full max-w-[440px] flex-col overflow-hidden rounded-t-3xl border border-slate-200 bg-white shadow-2xl sm:rounded-3xl dark:border-slate-800 dark:bg-slate-950">
        {/* モーダルヘッダー */}
        <div className="flex items-start justify-between gap-2 border-b border-slate-200 px-4 pt-4 pb-3 dark:border-slate-800">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30">
              {isOverview ? (
                <MapIcon className="h-4 w-4" />
              ) : (
                <BookOpen className="h-4 w-4" />
              )}
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[9px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  {current.badge}
                </span>
                <h2
                  id="help-guide-modal-title"
                  className="truncate text-sm font-bold text-slate-900 dark:text-slate-100"
                >
                  {current.title}
                </h2>
              </div>
              <p className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
                {current.subtitle}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="ガイドを閉じる"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* トピック切替ピルバー */}
        <div className="border-b border-slate-200/80 bg-slate-50/90 px-3 py-2 dark:border-slate-800/80 dark:bg-slate-900/70">
          <div className="flex gap-1.5 overflow-x-auto pb-0.5">
            {HELP_TOPIC_ORDER.map((id) => {
              const item = HELP_TOPICS[id];
              const selected = id === topic;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onSelectTopic(id)}
                  className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition active:scale-95 ${
                    selected
                      ? 'border-emerald-500 bg-emerald-600 text-white shadow-2xs dark:border-emerald-400 dark:bg-emerald-500 dark:text-slate-950'
                      : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                  }`}
                >
                  {item.shortTitle}
                </button>
              );
            })}
          </div>
        </div>

        {/* コンテンツ本体 */}
        <div className="flex-1 overflow-y-auto px-4 py-3.5">
          {isOverview ? (
            <div className="space-y-3">
              <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                Keiba Lab は、過去 G1 データの分析から比較・AI 整理までをスマホ完結で行えるアプリです。気になる機能はそのまま開いたり、詳しい見方を確認できます。
              </p>

              {SITEMAP_GROUPS.map((group) => {
                const isCurrentTab = group.tab === activeTab;
                const accentBadge =
                  group.accent === 'emerald'
                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300'
                    : group.accent === 'violet'
                      ? 'bg-violet-100 text-violet-800 dark:bg-violet-500/20 dark:text-violet-300'
                      : group.accent === 'sky'
                        ? 'bg-sky-100 text-sky-800 dark:bg-sky-500/20 dark:text-sky-300'
                        : 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300';

                return (
                  <section
                    key={group.tab}
                    className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-900/60"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${accentBadge}`}
                      >
                        {group.tabLabel}
                      </span>
                      {isCurrentTab && (
                        <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                          現在表示中
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                      {group.tagline}
                    </p>

                    <div className="mt-2 space-y-2">
                      {group.features.map((feat) => (
                        <div
                          key={feat.title}
                          className="rounded-xl border border-slate-200/90 bg-white p-2.5 dark:border-slate-800 dark:bg-slate-950/70"
                        >
                          <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                            {feat.title}
                          </div>
                          <p className="mt-0.5 text-[11px] leading-relaxed text-slate-600 dark:text-slate-400">
                            {feat.summary}
                          </p>
                          <div className="mt-2 flex flex-wrap items-center gap-1.5">
                            {feat.helpTopic && (
                              <button
                                type="button"
                                onClick={() => onSelectTopic(feat.helpTopic!)}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[10px] font-semibold text-slate-700 transition hover:bg-slate-100 active:scale-95 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                              >
                                <BookOpen className="h-3 w-3" />
                                <span>使い方・見方</span>
                              </button>
                            )}
                            {feat.jumpTarget && (
                              <button
                                type="button"
                                onClick={() => onJump(feat.jumpTarget!)}
                                className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2 py-1 text-[10px] font-bold text-emerald-700 ring-1 ring-emerald-200 transition hover:bg-emerald-100 active:scale-95 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30"
                              >
                                <span>{feat.jumpTarget.label}</span>
                                <ArrowRight className="h-3 w-3" />
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                );
              })}

              {/* 用語・計算式へのショートカット */}
              <button
                type="button"
                onClick={() => onSelectTopic('glossary')}
                className="flex w-full items-center justify-between gap-2 rounded-2xl border border-dashed border-emerald-300 bg-emerald-50/50 px-3.5 py-2.5 text-left transition hover:bg-emerald-50 active:scale-[0.99] dark:border-emerald-500/35 dark:bg-emerald-500/10 dark:hover:bg-emerald-500/15"
              >
                <div className="flex items-center gap-2">
                  <Compass className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  <div>
                    <div className="text-xs font-bold text-emerald-900 dark:text-emerald-200">
                      用語・計算式・脚質判定ルールを見る
                    </div>
                    <div className="text-[10px] text-emerald-700/80 dark:text-emerald-300/80">
                      単回収率・上がり3F・脚質4分類などの定義一覧
                    </div>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              {current.points.map((pt) => (
                <article
                  key={pt.heading}
                  className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-900/60"
                >
                  <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100">
                    {pt.heading}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    {pt.body}
                  </p>
                  {pt.example && (
                    <p className="mt-1.5 rounded-lg bg-white px-2.5 py-1.5 text-[11px] leading-relaxed text-emerald-800 ring-1 ring-emerald-200/80 dark:bg-slate-950/70 dark:text-emerald-300 dark:ring-emerald-500/25">
                      {pt.example}
                    </p>
                  )}
                  {pt.images && pt.images.length > 0 && (
                    <div className="mt-2.5 space-y-2">
                      {pt.images.map((img) => (
                        <figure
                          key={img.src}
                          className="overflow-hidden rounded-xl border border-slate-200 bg-slate-950 dark:border-slate-700"
                        >
                          <img
                            src={resolveAssetUrl(img.src)}
                            alt={img.alt}
                            loading="lazy"
                            className="mx-auto max-h-[340px] w-full object-contain"
                          />
                          <figcaption className="border-t border-slate-800 bg-slate-900/95 px-2.5 py-1.5 text-[10px] font-medium text-slate-200">
                            {img.caption}
                          </figcaption>
                        </figure>
                      ))}
                    </div>
                  )}
                  {pt.links && pt.links.length > 0 && (
                    <div className="mt-2 space-y-1.5">
                      {pt.links.map((link) => (
                        <a
                          key={link.url}
                          href={link.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center justify-between gap-2 rounded-lg border border-sky-200/90 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-sky-800 transition hover:border-sky-300 hover:bg-sky-50/70 dark:border-sky-500/30 dark:bg-slate-950/70 dark:text-sky-300 dark:hover:bg-sky-500/10"
                        >
                          <span className="min-w-0 truncate">{link.label}</span>
                          <ExternalLink className="h-3 w-3 shrink-0" />
                        </a>
                      ))}
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </div>

        {/* フッター */}
        <div className="flex items-center justify-between gap-2 border-t border-slate-200 bg-slate-50/90 px-4 py-3 safe-bottom dark:border-slate-800 dark:bg-slate-900/80">
          {!isOverview ? (
            <button
              type="button"
              onClick={() => onSelectTopic('overview')}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 active:scale-95 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <MapIcon className="h-3.5 w-3.5" />
              <span>全体マップを見る</span>
            </button>
          ) : (
            <span className="text-[10px] text-slate-400 dark:text-slate-500">
              各画面の「?」からも直接開けます
            </span>
          )}

          <div className="flex items-center gap-1.5">
            {!isOverview &&
              current.jumpTarget &&
              current.jumpTarget.tab !== activeTab && (
                <button
                  type="button"
                  onClick={() => onJump(current.jumpTarget!)}
                  className="inline-flex h-9 items-center gap-1 rounded-xl bg-emerald-600 px-3 text-xs font-bold text-white transition hover:bg-emerald-700 active:scale-95 dark:bg-emerald-500 dark:text-slate-950"
                >
                  <span>{current.jumpTarget.label}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              )}
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-9 items-center justify-center rounded-xl border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 active:scale-95 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              閉じる
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * 各機能の見出し横・ヘッダーに置く控えめな「?」ヘルプボタン
 */
export function HelpIconButton({
  onClick,
  label,
  size = 'sm',
}: {
  onClick: () => void;
  label: string;
  size?: 'xs' | 'sm' | 'header';
}) {
  if (size === 'header') {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label={label}
        title={label}
        className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-slate-600 transition hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700 active:scale-95 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-emerald-500/40 dark:hover:bg-emerald-500/15 dark:hover:text-emerald-300"
      >
        <HelpCircle className="h-3.5 w-3.5" />
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className={`inline-flex shrink-0 items-center justify-center rounded-full text-slate-400 transition hover:bg-emerald-50 hover:text-emerald-700 active:scale-95 dark:text-slate-500 dark:hover:bg-emerald-500/15 dark:hover:text-emerald-300 ${
        size === 'xs' ? 'h-5 w-5' : 'h-6 w-6'
      }`}
    >
      <HelpCircle className={size === 'xs' ? 'h-3.5 w-3.5' : 'h-4 w-4'} />
    </button>
  );
}
