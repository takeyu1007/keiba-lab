export interface FrameColorStyle {
  bg: string;
  text: string;
  border: string;
}

/**
 * JRA公式枠色（1白・2黒・3赤・4青・5黄・6緑・7橙・8桃）
 * ライト／ダークどちらの背景でも枠色と輪郭がくっきり識別できるよう調整
 */
export function getFrameColorStyle(frameNo: number): FrameColorStyle {
  switch (frameNo) {
    case 1:
      return {
        bg: 'bg-white',
        text: 'text-slate-900',
        border: 'border-slate-400 dark:border-slate-300',
      };
    case 2:
      return {
        bg: 'bg-zinc-900',
        text: 'text-white',
        border: 'border-zinc-700 dark:border-zinc-500',
      };
    case 3:
      return {
        bg: 'bg-red-600',
        text: 'text-white',
        border: 'border-red-700 dark:border-red-400',
      };
    case 4:
      return {
        bg: 'bg-blue-600',
        text: 'text-white',
        border: 'border-blue-700 dark:border-blue-400',
      };
    case 5:
      return {
        bg: 'bg-yellow-400',
        text: 'text-slate-950',
        border: 'border-yellow-500 dark:border-yellow-200',
      };
    case 6:
      return {
        bg: 'bg-emerald-600',
        text: 'text-white',
        border: 'border-emerald-700 dark:border-emerald-400',
      };
    case 7:
      return {
        bg: 'bg-orange-500',
        text: 'text-white',
        border: 'border-orange-600 dark:border-orange-300',
      };
    case 8:
      return {
        bg: 'bg-pink-400',
        text: 'text-slate-950',
        border: 'border-pink-500 dark:border-pink-200',
      };
    default:
      return {
        bg: 'bg-slate-600',
        text: 'text-white',
        border: 'border-slate-500',
      };
  }
}

export function getFinishBadgeStyle(
  finishOrder: number,
  isScratched = false,
): {
  label: string;
  className: string;
} {
  if (finishOrder === 1) {
    return {
      label: '1着',
      className:
        'bg-gradient-to-br from-amber-300 via-yellow-400 to-amber-500 text-slate-950 font-extrabold shadow-xs shadow-amber-500/30 border border-amber-500/60',
    };
  }
  if (finishOrder === 2) {
    return {
      label: '2着',
      className:
        'bg-gradient-to-br from-slate-200 via-slate-300 to-slate-400 text-slate-950 font-extrabold shadow-xs border border-slate-400/80',
    };
  }
  if (finishOrder === 3) {
    return {
      label: '3着',
      className:
        'bg-gradient-to-br from-amber-600 via-orange-600 to-amber-700 text-white font-extrabold shadow-xs border border-amber-700/60',
    };
  }
  if (finishOrder >= 99) {
    return {
      label: isScratched ? '取消' : '中止',
      className:
        'bg-rose-50 text-rose-700 border border-rose-300 dark:bg-rose-950/80 dark:text-rose-300 dark:border-rose-700/60 font-semibold',
    };
  }
  return {
    label: `${finishOrder}着`,
    className:
      'bg-slate-100 text-slate-700 border border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700 font-semibold',
  };
}

export function getTrackConditionClass(track: string): string {
  switch (track) {
    case '良':
      return 'bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30';
    case '稍重':
      return 'bg-amber-50 text-amber-800 border-amber-300 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30';
    case '重':
      return 'bg-orange-50 text-orange-800 border-orange-300 dark:bg-orange-500/15 dark:text-orange-300 dark:border-orange-500/30';
    case '不良':
      return 'bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-700/50 dark:text-slate-300 dark:border-slate-600';
  }
}

export function formatWeightDiff(diff: number | null): string {
  if (diff === null) return '';
  if (diff > 0) return `(+${diff})`;
  return `(${diff})`;
}

export function getWeightDiffClass(diff: number | null): string {
  if (diff === null || diff === 0) return 'text-slate-500 dark:text-slate-400';
  if (diff > 0) return 'text-orange-600 dark:text-orange-400 font-semibold';
  return 'text-cyan-700 dark:text-cyan-400 font-semibold';
}

export function formatPercent(value: number): string {
  return `${value.toFixed(1)}%`;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function buildNetkeibaHorseSearchUrl(horseName: string): string {
  return `https://db.netkeiba.com/?pid=horse_list&word=${encodeURIComponent(horseName)}`;
}

export function buildJraSearchUrl(horseName: string): string {
  return `https://www.jra.go.jp/search/?q=${encodeURIComponent(horseName)}`;
}
