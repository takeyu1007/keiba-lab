import { Compass, ExternalLink, MessageSquarePlus } from 'lucide-react';
import type { FeedbackCategory } from '../lib/feedback';
import type { HelpTopicId } from '../lib/helpGuide';
import { HelpIconButton } from './HelpGuideModal';

interface LinkItem {
  title: string;
  desc: string;
  url: string;
  badge: string;
}

interface LinkGroup {
  heading: string;
  caption: string;
  items: LinkItem[];
}

const LINK_GROUPS: readonly LinkGroup[] = [
  {
    heading: 'JRA 公式情報',
    caption: '出馬表・馬場状態・公式オッズ・年間スケジュール',
    items: [
      {
        title: 'JRA 日本中央競馬会（公式）',
        desc: '出馬表・オッズ・公式レース結果・開催お知らせ',
        url: 'https://www.jra.go.jp/',
        badge: '公式',
      },
      {
        title: 'JRA 馬場情報',
        desc: '開催競馬場の芝/ダート状態・含水率・クッション値',
        url: 'https://www.jra.go.jp/keiba/baba/',
        badge: '馬場',
      },
      {
        title: 'JRA レーシングカレンダー',
        desc: '年間開催スケジュール・重賞レース一覧',
        url: 'https://www.jra.go.jp/keiba/calendar/',
        badge: '日程',
      },
    ],
  },
  {
    heading: 'データベース・予想補完',
    caption: '血統・調教タイム・パドック・リアルタイム情報の確認',
    items: [
      {
        title: 'netkeiba.com トップ',
        desc: '最新ニュース・リアルタイムオッズ・レース特集',
        url: 'https://www.netkeiba.com/',
        badge: '総合',
      },
      {
        title: 'netkeiba 競走馬データベース',
        desc: '血統・全戦績・調教タイム・騎手データ検索',
        url: 'https://db.netkeiba.com/',
        badge: 'DB',
      },
      {
        title: 'netkeiba レース一覧',
        desc: '当日の出馬表・オッズ・パドック速報',
        url: 'https://race.netkeiba.com/top/',
        badge: '出馬表',
      },
    ],
  },
];

interface LinksTabProps {
  onOpenFeedback: (category?: FeedbackCategory) => void;
  onOpenHelp: (topic: HelpTopicId) => void;
}

export function LinksTab({ onOpenFeedback, onOpenHelp }: LinksTabProps) {
  return (
    <div className="flex flex-col pb-24">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 px-3 py-3 backdrop-blur-md safe-top dark:border-slate-800/90 dark:bg-slate-950/92">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Compass className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            <h1 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              外部リンク集
            </h1>
          </div>
          <HelpIconButton
            size="header"
            label="サイトマップ・使い方ガイドを開く"
            onClick={() => onOpenHelp('overview')}
          />
        </div>
      </header>

      <div className="space-y-4 px-3 pt-3">
        <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
          リアルタイムオッズ・馬場クッション値・パドック・血統などの最新情報は、外部サイトと併用して確認できます。
        </p>

        {LINK_GROUPS.map((group) => (
          <section
            key={group.heading}
            className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs dark:border-slate-800 dark:bg-slate-900/80 dark:shadow-none"
          >
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {group.heading}
            </h2>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              {group.caption}
            </p>

            <div className="mt-3 space-y-2">
              {group.items.map((link) => (
                <a
                  key={link.url}
                  href={link.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 transition hover:border-sky-400 hover:bg-sky-50/40 active:scale-[0.99] dark:border-slate-800 dark:bg-slate-950/70 dark:hover:border-sky-500/40 dark:hover:bg-slate-900"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="rounded bg-sky-100 px-1.5 py-0.5 text-[10px] font-semibold text-sky-800 dark:bg-sky-500/15 dark:text-sky-300">
                        {link.badge}
                      </span>
                      <span className="truncate text-xs font-bold text-slate-900 dark:text-slate-100">
                        {link.title}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
                      {link.desc}
                    </p>
                  </div>
                  <ExternalLink className="h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400" />
                </a>
              ))}
            </div>
          </section>
        ))}

        {/* リンク追加リクエスト導線 */}
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white/80 p-3.5 text-center dark:border-slate-800 dark:bg-slate-900/40">
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            よく使う競馬サイトや馬場・天気ページがあれば追加できます
          </p>
          <button
            type="button"
            onClick={() => onOpenFeedback('機能のご要望')}
            className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 underline decoration-emerald-300 underline-offset-2 transition hover:text-emerald-600 dark:text-emerald-400 dark:decoration-emerald-500/40"
          >
            <MessageSquarePlus className="h-3.5 w-3.5" />
            <span>リンクの追加をリクエストする</span>
          </button>
        </div>
      </div>
    </div>
  );
}
