export interface FrameColorStyle {
  bg: string;
  text: string;
  border: string;
}

/**
 * JRA公式枠色（1白・2黒・3赤・4青・5黄・6緑・7橙・8桃）
 */
export function getFrameColorStyle(frameNo: number): FrameColorStyle {
  switch (frameNo) {
    case 1:
      return { bg: 'bg-white', text: 'text-slate-900', border: 'border-slate-300' };
    case 2:
      return { bg: 'bg-zinc-900', text: 'text-white', border: 'border-zinc-500' };
    case 3:
      return { bg: 'bg-red-600', text: 'text-white', border: 'border-red-400' };
    case 4:
      return { bg: 'bg-blue-600', text: 'text-white', border: 'border-blue-400' };
    case 5:
      return { bg: 'bg-yellow-400', text: 'text-slate-950', border: 'border-yellow-200' };
    case 6:
      return { bg: 'bg-emerald-600', text: 'text-white', border: 'border-emerald-400' };
    case 7:
      return { bg: 'bg-orange-500', text: 'text-white', border: 'border-orange-300' };
    case 8:
      return { bg: 'bg-pink-400', text: 'text-slate-950', border: 'border-pink-200' };
    default:
      return { bg: 'bg-slate-700', text: 'text-slate-100', border: 'border-slate-500' };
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
        'bg-gradient-to-br from-amber-300 via-yellow-400 to-amber-500 text-slate-950 font-extrabold shadow-sm shadow-amber-500/30',
    };
  }
  if (finishOrder === 2) {
    return {
      label: '2着',
      className:
        'bg-gradient-to-br from-slate-200 via-slate-300 to-slate-400 text-slate-950 font-extrabold shadow-sm',
    };
  }
  if (finishOrder === 3) {
    return {
      label: '3着',
      className:
        'bg-gradient-to-br from-amber-600 via-orange-600 to-amber-700 text-white font-extrabold shadow-sm',
    };
  }
  if (finishOrder >= 99) {
    return {
      label: isScratched ? '取消' : '中止',
      className: 'bg-rose-950/80 text-rose-300 border border-rose-700/60 font-semibold',
    };
  }
  return {
    label: `${finishOrder}着`,
    className: 'bg-slate-800 text-slate-300 border border-slate-700 font-semibold',
  };
}

export function getTrackConditionClass(track: string): string {
  switch (track) {
    case '良':
      return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30';
    case '稍重':
      return 'bg-amber-500/15 text-amber-300 border-amber-500/30';
    case '重':
      return 'bg-orange-500/15 text-orange-300 border-orange-500/30';
    case '不良':
      return 'bg-rose-500/15 text-rose-300 border-rose-500/30';
    default:
      return 'bg-slate-700/50 text-slate-300 border-slate-600';
  }
}

export function formatWeightDiff(diff: number | null): string {
  if (diff === null) return '';
  if (diff > 0) return `(+${diff})`;
  return `(${diff})`;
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
