import { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  MessageSquarePlus,
  Send,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  FEEDBACK_CATEGORIES,
  FEEDBACK_COOLDOWN_MS,
  getFeedbackEndpoint,
  MAX_FEEDBACK_MESSAGE_LENGTH,
  MAX_FEEDBACK_NAME_LENGTH,
  submitFeedback,
  type FeedbackAppStateSummary,
  type FeedbackCategory,
} from '../lib/feedback';

interface FeedbackModalProps {
  open: boolean;
  initialCategory: FeedbackCategory;
  dbVersion: string;
  theme: 'light' | 'dark';
  appState: FeedbackAppStateSummary;
  onClose: () => void;
  onSubmitted?: () => void;
}

export function FeedbackModal({
  open,
  initialCategory,
  dbVersion,
  theme,
  appState,
  onClose,
  onSubmitted,
}: FeedbackModalProps) {
  const endpoint = getFeedbackEndpoint();
  const isEndpointConfigured = endpoint.length > 0;

  const [category, setCategory] = useState<FeedbackCategory>(initialCategory);
  const [message, setMessage] = useState('');
  const [name, setName] = useState('');
  const [website, setWebsite] = useState(''); // ハニーポット

  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [cooldownUntil, setCooldownUntil] = useState<number>(0);
  const [cooldownLeftSec, setCooldownLeftSec] = useState<number>(0);

  // モーダルを開いたときに初期カテゴリを反映（送信エラー後の再入力内容は保持）
  useEffect(() => {
    if (!open) return;
    setCategory(initialCategory);
    setErrorMessage(null);
    if (submitted) {
      setSubmitted(false);
    }
  }, [open, initialCategory]);

  // 30秒クールダウンカウントダウン
  useEffect(() => {
    if (cooldownUntil <= Date.now()) {
      setCooldownLeftSec(0);
      return;
    }
    const update = () => {
      const rem = Math.ceil((cooldownUntil - Date.now()) / 1000);
      setCooldownLeftSec(rem > 0 ? rem : 0);
    };
    update();
    const id = window.setInterval(update, 500);
    return () => window.clearInterval(id);
  }, [cooldownUntil]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, submitting, onClose]);

  if (!open) return null;

  const trimmedMessage = message.trim();
  const remainingChars = MAX_FEEDBACK_MESSAGE_LENGTH - message.length;
  const isOverLimit = remainingChars < 0;
  const isCoolingDown = cooldownLeftSec > 0;
  const canSubmit =
    isEndpointConfigured &&
    !submitting &&
    !isCoolingDown &&
    trimmedMessage.length > 0 &&
    !isOverLimit;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;

    setSubmitting(true);
    setErrorMessage(null);

    try {
      await submitFeedback({
        category,
        message,
        name,
        website,
        dbVersion,
        theme,
        appState,
      });

      // 送信成功時のみフォームをクリアし、30秒クールダウンを開始
      setMessage('');
      setWebsite('');
      setSubmitted(true);
      setCooldownUntil(Date.now() + FEEDBACK_COOLDOWN_MS);
      onSubmitted?.();
    } catch (err) {
      // 送信失敗時は入力内容（message / name / category）を絶対に消さずに保持する
      const msg =
        err instanceof Error
          ? err.message
          : '送信に失敗しました。電波状況を確認して再度お試しください。';
      setErrorMessage(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="ご意見・要望を送る"
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/70 backdrop-blur-xs sm:items-center"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <div className="flex max-h-[90dvh] w-full max-w-[440px] flex-col overflow-hidden rounded-t-3xl border border-slate-200 bg-white shadow-2xl sm:rounded-3xl dark:border-slate-800 dark:bg-slate-950">
        {/* ヘッダー */}
        <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-400 dark:ring-emerald-500/30">
              <MessageSquarePlus className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                ご意見・要望を送る
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                ログイン不要・匿名でそのまま送信できます
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="閉じる"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-600 transition hover:bg-slate-200 disabled:opacity-50 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* 本体 */}
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="flex-1 space-y-3.5 overflow-y-auto px-4 py-3.5 safe-bottom"
        >
          {/* エンドポイント未設定時のガード表示 */}
          {!isEndpointConfigured && (
            <div
              role="status"
              className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-200"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <div className="leading-relaxed">
                現在フィードバック受付を停止しています（管理者設定待ち）。
              </div>
            </div>
          )}

          {/* 送信完了メッセージ */}
          {submitted && (
            <div
              role="status"
              className="rounded-xl border border-emerald-300 bg-emerald-50 p-3.5 text-xs text-emerald-900 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-200"
            >
              <div className="flex items-center gap-2 font-bold">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <span>送信しました！ご協力ありがとうございます</span>
              </div>
              <p className="mt-1 text-[11px] leading-relaxed opacity-90">
                いただいた内容は開発者へ届きました。今後の改善・データ追加の参考にさせていただきます。
              </p>
            </div>
          )}

          {/* 送信エラーメッセージ（入力内容は保持） */}
          {errorMessage && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-rose-300 bg-rose-50 p-3 text-xs text-rose-800 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-200"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
              <div className="leading-relaxed">{errorMessage}</div>
            </div>
          )}

          {/* 1. 種類チップ */}
          <div>
            <span className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              種類を選択
            </span>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {FEEDBACK_CATEGORIES.map((cat) => {
                const active = category === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    aria-pressed={active}
                    className={`rounded-full border px-2.5 py-1.5 text-xs font-semibold transition active:scale-95 ${
                      active
                        ? 'border-emerald-500 bg-emerald-50 text-emerald-800 shadow-2xs dark:border-emerald-400/70 dark:bg-emerald-500/20 dark:text-emerald-200'
                        : 'border-slate-300 bg-slate-50 text-slate-700 hover:border-slate-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. 内容（必須・最大2,000文字） */}
          <div>
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="feedback-message-input"
                className="text-[11px] font-semibold text-slate-600 dark:text-slate-300"
              >
                内容 <span className="text-rose-600 dark:text-rose-400">*</span>
              </label>
              <span
                className={`text-[10px] font-semibold tabular-nums ${
                  isOverLimit
                    ? 'text-rose-600 dark:text-rose-400'
                    : remainingChars < 200
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-slate-400 dark:text-slate-500'
                }`}
              >
                残り {remainingChars.toLocaleString()} 文字
              </span>
            </div>
            <textarea
              id="feedback-message-input"
              rows={4}
              value={message}
              onChange={(e) => {
                setMessage(e.target.value);
                if (submitted) setSubmitted(false);
                if (errorMessage) setErrorMessage(null);
              }}
              placeholder="例：有馬記念や日本ダービーも追加してほしい！／〇〇のボタンが見にくかった など"
              className="mt-1.5 w-full resize-none rounded-xl border border-slate-300 bg-slate-50 p-3 text-base text-slate-900 placeholder:text-xs placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-slate-950"
            />
          </div>

          {/* 3. お名前（任意・最大30文字） */}
          <div>
            <label
              htmlFor="feedback-name-input"
              className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300"
            >
              お名前（任意・未入力は「匿名」）
            </label>
            <input
              id="feedback-name-input"
              type="text"
              maxLength={MAX_FEEDBACK_NAME_LENGTH}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="ニックネーム（未入力OK）"
              className="mt-1.5 h-10 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 text-base text-slate-900 placeholder:text-xs placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-slate-950"
            />
          </div>

          {/* 隠しハニーポット（ボット対策：視覚・SR・タブ移動から除外） */}
          <div
            aria-hidden="true"
            className="pointer-events-none fixed -left-[9999px] h-0 w-0 overflow-hidden opacity-0"
          >
            <label htmlFor="feedback-website-hp">Website</label>
            <input
              id="feedback-website-hp"
              type="text"
              name="website"
              tabIndex={-1}
              autoComplete="off"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
            />
          </div>

          {/* プライバシー明記 */}
          <p className="flex items-start gap-1.5 text-[10.5px] leading-relaxed text-slate-500 dark:text-slate-400">
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <span>
              ※個人情報は送信されません（不具合調査のため画面サイズ・DBバージョン・表示条件のみ自動添付されます。APIキー等の機密情報は送信されません）。
            </span>
          </p>

          {/* 送信ボタン */}
          <button
            type="submit"
            disabled={!canSubmit}
            className="flex h-11 w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 text-xs font-bold text-white shadow-xs transition hover:bg-emerald-700 active:scale-[0.99] disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400 disabled:shadow-none dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400 dark:disabled:bg-slate-800 dark:disabled:text-slate-500"
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>送信しています...</span>
              </>
            ) : isCoolingDown ? (
              <span className="tabular-nums">
                再送信まであと {cooldownLeftSec} 秒
              </span>
            ) : (
              <>
                <Send className="h-3.5 w-3.5" />
                <span>送信する</span>
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
}
