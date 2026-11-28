import type { RunningStyle } from '../types/keiba';

export const GRADE_LABELS: Record<number, string> = {
  1: 'G1',
  2: 'G2',
  3: 'G3',
  4: 'OP',
  5: '3勝',
  6: '2勝',
  7: '1勝',
  8: '未勝利',
  9: '新馬',
};

export const PLACE_LABELS: Record<number, string> = {
  1: '札幌',
  2: '函館',
  3: '福島',
  4: '新潟',
  5: '東京',
  6: '中山',
  7: '中京',
  8: '京都',
  9: '阪神',
  10: '小倉',
};

export const SURFACE_LABELS: Record<number, string> = {
  1: '芝',
  2: 'ダート',
  3: '障害',
};

export const TURN_LABELS: Record<number, string> = {
  1: '左',
  2: '右',
  3: '直線',
};

export const TRACK_CONDITION_LABELS: Record<number, string> = {
  1: '良',
  2: '稍重',
  3: '重',
  4: '不良',
};

export const WEATHER_LABELS: Record<number, string> = {
  1: '晴',
  2: '曇',
  3: '小雨',
  4: '雨',
  5: '雪',
};

export const RUNNING_STYLE_LABELS: Record<number, RunningStyle> = {
  1: '逃げ',
  2: '先行',
  3: '差し',
  4: '追込',
};

export const RUNNING_STYLE_TO_CODE: Record<RunningStyle, number> = {
  逃げ: 1,
  先行: 2,
  差し: 3,
  追込: 4,
};

export const SEX_LABELS: Record<number, string> = {
  1: '牡',
  2: '牝',
  3: 'セ',
};

export function decodeRaceDate(dateInt: number): string {
  const s = String(dateInt).padStart(8, '0');
  if (s.length !== 8) return s;
  return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;
}

export function decodeFinishTime(seconds: number | null): string | null {
  if (seconds === null || !Number.isFinite(seconds)) return null;
  const rounded = Math.round(seconds * 10) / 10;
  const minutes = Math.floor(rounded / 60);
  const rem = rounded - minutes * 60;
  return `${minutes}:${rem.toFixed(1).padStart(4, '0')}`;
}

export function decodeSexAge(
  sexCode: number | null,
  age: number | null,
): string | null {
  if (sexCode === null || age === null) return null;
  const sex = SEX_LABELS[sexCode];
  return sex ? `${sex}${age}` : null;
}

export function decodePassingOrder(packed: number | null): string | null {
  if (packed === null || packed <= 0) return null;
  const parts: number[] = [];
  for (let i = 0; i < 4; i += 1) {
    const val = (packed >>> (i * 8)) & 0xff;
    if (val > 0) {
      parts.push(val);
    }
  }
  return parts.length > 0 ? parts.join('-') : null;
}
