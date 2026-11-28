import { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Info,
  LayoutList,
  Layers,
  ShieldCheck,
  X,
} from 'lucide-react';
import { resolveAssetUrl } from '../lib/db';
import { GEMINI_OFFICIAL_LINKS } from '../lib/helpGuide';

interface GuideStep {
  step: number;
  title: string;
  description: string;
  image: string;
  tip?: string;
  warning?: string;
  actionUrl?: string;
  actionLabel?: string;
}

const API_KEY_GUIDE_STEPS: readonly GuideStep[] = [
  {
    step: 1,
    title: 'Google AI Studio を開いて「Get started」をタップ',
    description:
      '下のボタンから Google AI Studio を新規タブで開き、画面の「Get started」をタップします。',
    image: 'images/api-guide/step01.webp',
    tip: 'クレジットカードの登録は一切不要です。Google アカウントだけで「Free Tier（無料枠）」のキーを発行でき、請求先を紐づけない限り料金は発生しません。',
    actionUrl: 'https://aistudio.google.com/welcome',
    actionLabel: 'Google AI Studio を開く',
  },
  {
    step: 2,
    title: 'Google アカウントでログイン',
    description:
      'お持ちの Google アカウントのメールアドレスを入力し、「次へ」をタップしてログインします。',
    image: 'images/api-guide/step02.webp',
    tip: '普段スマホで使っている Google アカウントでOKです（新規作成も無料）。',
  },
  {
    step: 3,
    title: '左上のメニューアイコン（≡）をタップ',
    description:
      'ログイン後のトップ画面が表示されたら、画面左上の三本線メニュー（≡）をタップします。',
    image: 'images/api-guide/step03.webp',
  },
  {
    step: 4,
    title: 'メニュー内の「Dashboard」をタップ',
    description:
      '開いた左メニューの「MANAGE」セクションにある「Dashboard」をタップします。',
    image: 'images/api-guide/step04.webp',
  },
  {
    step: 5,
    title: '「API キー」をタップ',
    description:
      'Dashboard メニューの「プロジェクト」内にある「API キー」をタップします。',
    image: 'images/api-guide/step05.webp',
    tip: 'ログイン済みであれば、下のショートカットから直接 API キー画面へ飛ぶこともできます。',
    actionUrl: 'https://aistudio.google.com/api-keys',
    actionLabel: 'API キー画面を直接開く',
  },
  {
    step: 6,
    title: '右上の「API キーを作成」をタップ',
    description:
      'API キー一覧画面が開いたら、右上にある「API キーを作成」ボタンをタップします。',
    image: 'images/api-guide/step06.webp',
  },
  {
    step: 7,
    title: '「+ プロジェクトを作成」を選択',
    description:
      '「インポートしたプロジェクトを選択」のプルダウンを開き、「+ プロジェクトを作成」をタップします。',
    image: 'images/api-guide/step07.webp',
    tip: 'すでに使いたい無料プロジェクトがある場合は、それをそのまま選んでもOKです。',
  },
  {
    step: 8,
    title: 'プロジェクト名を入力して作成',
    description:
      '分かりやすいプロジェクト名（例：keibaLab）を入力し、「プロジェクトを作成」をタップします。',
    image: 'images/api-guide/step08.webp',
  },
  {
    step: 9,
    title: 'キー名とプロジェクトを確認して「キーを作成」',
    description:
      'キー名（例：keibaLab）を入力し、作成したプロジェクトが選ばれていることを確認して「キーを作成」をタップします。',
    image: 'images/api-guide/step09.webp',
  },
  {
    step: 10,
    title: '「鍵をコピー」して Keiba Lab に貼り付け',
    description:
      '右下の「鍵をコピー」をタップし、このアプリの「Gemini APIキー」入力欄へ貼り付けて保存します。',
    image: 'images/api-guide/step10.webp',
    tip: '次の最終ステップで、キーが「無料枠」で発行されているかの確認画面もあわせてチェックできます。',
  },
  {
    step: 11,
    title: '請求階層が「無料枠」であることを確認して完了',
    description:
      'APIキー一覧画面の「請求階層」列に『無料枠』（「お支払い情報を設定」）と表示されていれば完全無料の状態です。この状態ならクレジットカード未登録のため、構造上いっさい課金されません。',
    image: 'images/api-guide/step11.webp',
    tip: '無料枠の上限に達しても自動で有料化されることはなく、一時的な制限エラー（429）になるだけです。1分制限は約30〜60秒、1日上限も毎日17:00頃（日本時間）に自動リセットされます。',
    warning:
      '「お支払い情報を設定」は押さないでください。請求先アカウント（クレジットカード）を紐づけない限り、完全無料のまま安心して利用できます。',
  },
];

interface ApiKeyGuideModalProps {
  open: boolean;
  onClose: () => void;
}

export function ApiKeyGuideModal({ open, onClose }: ApiKeyGuideModalProps) {
  const [stepIdx, setStepIdx] = useState(0);
  const [viewMode, setViewMode] = useState<'stepper' | 'list'>('stepper');
  const touchStartX = useRef<number | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (viewMode === 'stepper') {
        if (e.key === 'ArrowRight') {
          setStepIdx((i) => Math.min(API_KEY_GUIDE_STEPS.length - 1, i + 1));
        } else if (e.key === 'ArrowLeft') {
          setStepIdx((i) => Math.max(0, i - 1));
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose, viewMode]);

  if (!open) return null;

  const total = API_KEY_GUIDE_STEPS.length;
  const current = API_KEY_GUIDE_STEPS[stepIdx];
  const isFirst = stepIdx === 0;
  const isLast = stepIdx === total - 1;

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
    const dx = endX - touchStartX.current;
    touchStartX.current = null;
    if (Math.abs(dx) < 48) return;
    if (dx < 0 && !isLast) setStepIdx((i) => i + 1);
    if (dx > 0 && !isFirst) setStepIdx((i) => i - 1);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Gemini APIキー取得ガイド"
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/70 backdrop-blur-xs sm:items-center"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex h-[88dvh] max-h-[740px] w-full max-w-[440px] flex-col overflow-hidden rounded-t-3xl border border-slate-200 bg-white shadow-2xl sm:rounded-3xl dark:border-slate-800 dark:bg-slate-950">
        {/* モーダルヘッダー */}
        <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
          <div className="min-w-0">
            <h2 className="truncate text-sm font-bold text-slate-900 dark:text-slate-100">
              APIキー取得ガイド（無料・画像付き）
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              スマホ画面の手順に沿って約2分で完了します
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="ガイドを閉じる"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-600 transition hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* 表示切替バー（ステップ送り / 一覧表示） */}
        <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2 dark:border-slate-800 dark:bg-slate-900/70">
          <div className="inline-flex rounded-lg bg-slate-200/80 p-0.5 dark:bg-slate-950">
            <button
              type="button"
              onClick={() => setViewMode('stepper')}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${
                viewMode === 'stepper'
                  ? 'bg-white text-emerald-700 shadow-2xs dark:bg-emerald-500/20 dark:text-emerald-200'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Layers className="h-3 w-3" />
              <span>1つずつ見る</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${
                viewMode === 'list'
                  ? 'bg-white text-emerald-700 shadow-2xs dark:bg-emerald-500/20 dark:text-emerald-200'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <LayoutList className="h-3 w-3" />
              <span>全{total}手順を一覧</span>
            </button>
          </div>

          {viewMode === 'stepper' && (
            <span className="text-[11px] font-bold text-emerald-700 tabular-nums dark:text-emerald-400">
              STEP {current.step} / {total}
            </span>
          )}
        </div>

        {/* コンテンツ本体 */}
        {viewMode === 'stepper' ? (
          <>
            <div
              className="flex-1 overflow-y-auto px-4 py-3.5"
              onTouchStart={handleTouchStart}
              onTouchEnd={handleTouchEnd}
            >
              {/* 進捗プログレスバー */}
              <div className="mb-3 flex gap-1">
                {API_KEY_GUIDE_STEPS.map((s, idx) => (
                  <button
                    key={s.step}
                    type="button"
                    onClick={() => setStepIdx(idx)}
                    aria-label={`ステップ${s.step}へ移動`}
                    className={`h-1.5 flex-1 rounded-full transition ${
                      idx === stepIdx
                        ? 'bg-emerald-600 dark:bg-emerald-400'
                        : idx < stepIdx
                          ? 'bg-emerald-300 dark:bg-emerald-500/50'
                          : 'bg-slate-200 dark:bg-slate-800'
                    }`}
                  />
                ))}
              </div>

              <div className="flex items-start gap-2">
                <span className="inline-flex h-6 min-w-[24px] shrink-0 items-center justify-center rounded-full bg-emerald-600 px-1.5 text-xs font-extrabold text-white tabular-nums dark:bg-emerald-500 dark:text-slate-950">
                  {current.step}
                </span>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold leading-snug text-slate-900 dark:text-white">
                    {current.title}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    {current.description}
                  </p>
                </div>
              </div>

              {/* 実際のスマホ画面スクショ（緑枠ハイライト付き） */}
              <div className="mt-3 overflow-hidden rounded-2xl border border-slate-200 bg-slate-950 shadow-sm dark:border-slate-700">
                <img
                  src={resolveAssetUrl(current.image)}
                  alt={`ステップ${current.step}: ${current.title}`}
                  className="mx-auto max-h-[360px] w-full object-contain"
                />
              </div>

              {current.actionUrl && current.actionLabel && (
                <a
                  href={current.actionUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-3 inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-sky-300 bg-sky-50 px-3 text-xs font-bold text-sky-800 transition hover:bg-sky-100 active:scale-[0.99] dark:border-sky-500/40 dark:bg-sky-500/15 dark:text-sky-200 dark:hover:bg-sky-500/20"
                >
                  <span>{current.actionLabel}</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}

              {current.tip && (
                <div className="mt-3 flex items-start gap-2 rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-[11px] leading-relaxed text-slate-600 dark:border-slate-800 dark:bg-slate-900/80 dark:text-slate-300">
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-600 dark:text-sky-400" />
                  <span>{current.tip}</span>
                </div>
              )}

              {current.warning && (
                <div className="mt-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-[11px] leading-relaxed text-amber-950 dark:border-amber-500/40 dark:bg-amber-950/35 dark:text-amber-200">
                  <div className="mb-1 flex items-center gap-1.5 font-bold text-amber-900 dark:text-amber-200">
                    <Info className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                    <span>無料枠のまま使うための重要確認</span>
                  </div>
                  <p>{current.warning}</p>
                </div>
              )}

              {isLast && (
                <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 dark:border-emerald-500/30 dark:bg-emerald-950/25">
                  <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-bold text-emerald-900 dark:text-emerald-200">
                    <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    <span>Google 公式ドキュメント（無料枠・制限仕様）</span>
                  </div>
                  <div className="space-y-1.5">
                    {GEMINI_OFFICIAL_LINKS.map((link) => (
                      <a
                        key={link.url}
                        href={link.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-between gap-2 rounded-lg border border-sky-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-sky-800 hover:bg-sky-50 dark:border-sky-500/30 dark:bg-slate-950/80 dark:text-sky-300"
                      >
                        <span className="min-w-0 truncate">{link.label}</span>
                        <ExternalLink className="h-3 w-3 shrink-0" />
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* 下部ナビゲーション（前へ / 次へ） */}
            <div className="flex items-center gap-2 border-t border-slate-200 bg-white px-4 py-3 safe-bottom dark:border-slate-800 dark:bg-slate-950">
              <button
                type="button"
                onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
                disabled={isFirst}
                className="flex h-11 flex-1 items-center justify-center gap-1 rounded-xl border border-slate-300 bg-slate-50 text-xs font-semibold text-slate-700 transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                <ChevronLeft className="h-4 w-4" />
                <span>前へ</span>
              </button>

              {isLast ? (
                <button
                  type="button"
                  onClick={onClose}
                  className="flex h-11 flex-[1.5] items-center justify-center gap-1 rounded-xl bg-emerald-600 text-xs font-bold text-white transition hover:bg-emerald-700 active:scale-[0.98] dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
                >
                  <span>閉じてキーを貼り付ける</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setStepIdx((i) => Math.min(total - 1, i + 1))}
                  className="flex h-11 flex-[1.5] items-center justify-center gap-1 rounded-xl bg-emerald-600 text-xs font-bold text-white transition hover:bg-emerald-700 active:scale-[0.98] dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
                >
                  <span>次のステップへ</span>
                  <ChevronRight className="h-4 w-4" />
                </button>
              )}
            </div>
          </>
        ) : (
          <div className="flex-1 space-y-4 overflow-y-auto px-4 py-3.5 safe-bottom">
            {API_KEY_GUIDE_STEPS.map((s) => (
              <article
                key={s.step}
                className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-900/60"
              >
                <div className="flex items-start gap-2">
                  <span className="inline-flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-full bg-emerald-600 px-1 text-[11px] font-extrabold text-white tabular-nums dark:bg-emerald-500 dark:text-slate-950">
                    {s.step}
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100">
                      {s.title}
                    </h3>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                      {s.description}
                    </p>
                  </div>
                </div>

                <div className="mt-2.5 overflow-hidden rounded-xl border border-slate-200 bg-slate-950 dark:border-slate-700">
                  <img
                    src={resolveAssetUrl(s.image)}
                    alt={`ステップ${s.step}: ${s.title}`}
                    loading="lazy"
                    className="mx-auto max-h-[260px] w-full object-contain"
                  />
                </div>

                {s.warning && (
                  <p className="mt-2 rounded-lg border border-amber-300 bg-amber-50 p-2 text-[11px] leading-relaxed text-amber-900 dark:border-amber-500/40 dark:bg-amber-950/30 dark:text-amber-200">
                    {s.warning}
                  </p>
                )}
              </article>
            ))}

            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3 dark:border-emerald-500/30 dark:bg-emerald-950/25">
              <div className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-emerald-900 dark:text-emerald-200">
                <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <span>無料枠で安心・Google 公式根拠リンク</span>
              </div>
              <p className="text-[11px] leading-relaxed text-slate-700 dark:text-slate-300">
                クレカ未登録のまま発行される Free Tier は自動課金ゼロです。上限超過時も一時停止（429エラー）になるだけで、1分制限は約30〜60秒・1日上限も毎日17:00頃（日本時間）に自動リセットされます。
              </p>
              <div className="mt-2 space-y-1.5">
                {GEMINI_OFFICIAL_LINKS.map((link) => (
                  <a
                    key={link.url}
                    href={link.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between gap-2 rounded-lg border border-sky-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-sky-800 hover:bg-sky-50 dark:border-sky-500/30 dark:bg-slate-950/80 dark:text-sky-300"
                  >
                    <span className="min-w-0 truncate">{link.label}</span>
                    <ExternalLink className="h-3 w-3 shrink-0" />
                  </a>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="flex h-11 w-full items-center justify-center rounded-xl bg-emerald-600 text-xs font-bold text-white transition active:scale-[0.99] dark:bg-emerald-500 dark:text-slate-950"
            >
              ガイドを閉じてキーを貼り付ける
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
