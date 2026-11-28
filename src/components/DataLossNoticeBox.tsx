import { AlertTriangle, ArrowRight } from 'lucide-react';
import { DATA_LOSS_WARNING_LINES } from '../lib/userStore';

/**
 * localStorage 保存データの消失リスク注意喚起ボックス
 * （HorseMemoModal のコード分割を妨げないよう独立モジュール化）
 */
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
