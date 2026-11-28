import { HelpCircle } from 'lucide-react';

/**
 * 各機能の見出し横・ヘッダーに置く控えめな「?」ヘルプボタン
 * （HelpGuideModal の遅延読み込み・コード分割を妨げないよう独立モジュール化）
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
