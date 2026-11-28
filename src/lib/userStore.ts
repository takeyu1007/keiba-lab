import { normalizeForSearch } from './searchNormalize';

const KEY_HORSE_MEMOS = 'keibalab_v1_horse_memos';
const KEY_SEARCH_HISTORY = 'keibalab_v1_search_history';
const KEY_SEARCH_PRESETS = 'keibalab_v1_search_presets';
const KEY_PREDICTION_BOARDS = 'keibalab_v1_prediction_boards';

export const MAX_SEARCH_HISTORY = 8;

export const HORSE_MEMO_QUICK_TAGS = [
  '重馬場◎',
  '良馬場向き',
  '東京向き',
  '中山向き',
  '距離延長◎',
  '距離短縮◎',
  '内枠有利',
  '外枠有利',
  '要注目',
  '消し候補',
] as const;

export const PREDICTION_MARKS = ['◎', '○', '▲', '△', '☆', '消'] as const;
export type PredictionMark = '' | (typeof PREDICTION_MARKS)[number];

export interface HorseMemo {
  horseKey: string;
  horseName: string;
  memo: string;
  tags: string[];
  updatedAt: string;
}

export interface SearchSnapshot {
  id: string;
  hash: string;
  summary: string;
  savedAt: string;
}

export interface SearchPreset extends SearchSnapshot {
  name: string;
}

export interface PredictionBoardEntry {
  horseKey: string;
  horseName: string;
  horseId: number | null;
  jockeyName: string | null;
  jockeyId: number | null;
  frameNo: number | null;
  horseNo: number | null;
  weightCarried: number | null;
  odds: number | null;
  mark: PredictionMark;
  raceMemo: string;
  winProbPct: number | null;
}

export interface PredictionBoard {
  boardId: string;
  raceTitle: string;
  rawText: string;
  entries: PredictionBoardEntry[];
  updatedAt: string;
}

export interface UserDataBundle {
  horseMemos: Record<string, HorseMemo>;
  searchHistory: SearchSnapshot[];
  searchPresets: SearchPreset[];
  predictionBoards: Record<string, PredictionBoard>;
}

export interface UserBackupPayload extends UserDataBundle {
  schemaVersion: 1;
  app: 'keiba-lab';
  exportedAt: string;
}

export const DATA_LOSS_WARNING_LINES = [
  '※データは端末内のブラウザ（localStorage）に保存されます。ブラウザの「Cookieと他のサイトデータ」の削除、シークレットモード利用、機種変更、またはiPhone Safariでホーム画面に追加せず7日間未アクセスの場合、保存したメモや履歴が消去されることがあります。',
  '※アプリ内の「DBキャッシュ削除」やアプリのアップデートでは消えません。大切なメモは設定タブの「ファイル保存」または「合言葉クラウド同期」でバックアップしてください。',
] as const;

export function toHorseMemoKey(horseName: string): string {
  return normalizeForSearch(horseName);
}

function safeReadJson<T>(key: string, fallback: T): T {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return fallback;
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWriteJson(key: string, value: unknown): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // quota / private browsing fallback
  }
}

export function loadHorseMemos(): Record<string, HorseMemo> {
  const raw = safeReadJson<Record<string, HorseMemo>>(KEY_HORSE_MEMOS, {});
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const cleaned: Record<string, HorseMemo> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (!v || typeof v !== 'object' || typeof v.horseName !== 'string') continue;
    const horseKey = v.horseKey || k || toHorseMemoKey(v.horseName);
    if (!horseKey) continue;
    cleaned[horseKey] = {
      horseKey,
      horseName: v.horseName,
      memo: typeof v.memo === 'string' ? v.memo : '',
      tags: Array.isArray(v.tags)
        ? v.tags.filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
        : [],
      updatedAt: typeof v.updatedAt === 'string' ? v.updatedAt : new Date().toISOString(),
    };
  }
  return cleaned;
}

export function saveHorseMemos(memos: Record<string, HorseMemo>): void {
  safeWriteJson(KEY_HORSE_MEMOS, memos);
}

export function loadSearchHistory(): SearchSnapshot[] {
  const raw = safeReadJson<SearchSnapshot[]>(KEY_SEARCH_HISTORY, []);
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (item): item is SearchSnapshot =>
        Boolean(item) &&
        typeof item.hash === 'string' &&
        item.hash.length > 0 &&
        typeof item.summary === 'string',
    )
    .slice(0, MAX_SEARCH_HISTORY);
}

export function saveSearchHistory(history: SearchSnapshot[]): void {
  safeWriteJson(KEY_SEARCH_HISTORY, history.slice(0, MAX_SEARCH_HISTORY));
}

export function recordSearchHistoryEntry(
  current: SearchSnapshot[],
  hash: string,
  summary: string,
): SearchSnapshot[] {
  const trimmedHash = hash.trim();
  if (!trimmedHash) return current;
  const now = new Date().toISOString();
  const filtered = current.filter((item) => item.hash !== trimmedHash);
  const next: SearchSnapshot[] = [
    {
      id: `h_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      hash: trimmedHash,
      summary,
      savedAt: now,
    },
    ...filtered,
  ].slice(0, MAX_SEARCH_HISTORY);
  return next;
}

export function loadSearchPresets(): SearchPreset[] {
  const raw = safeReadJson<SearchPreset[]>(KEY_SEARCH_PRESETS, []);
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (item): item is SearchPreset =>
      Boolean(item) &&
      typeof item.name === 'string' &&
      item.name.trim().length > 0 &&
      typeof item.hash === 'string',
  );
}

export function saveSearchPresets(presets: SearchPreset[]): void {
  safeWriteJson(KEY_SEARCH_PRESETS, presets);
}

export function loadPredictionBoards(): Record<string, PredictionBoard> {
  const raw = safeReadJson<Record<string, PredictionBoard>>(
    KEY_PREDICTION_BOARDS,
    {},
  );
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const cleaned: Record<string, PredictionBoard> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (!v || typeof v !== 'object' || !Array.isArray(v.entries)) continue;
    const boardId = v.boardId || k;
    cleaned[boardId] = {
      boardId,
      raceTitle: typeof v.raceTitle === 'string' ? v.raceTitle : boardId,
      rawText: typeof v.rawText === 'string' ? v.rawText : '',
      entries: v.entries,
      updatedAt: typeof v.updatedAt === 'string' ? v.updatedAt : new Date().toISOString(),
    };
  }
  return cleaned;
}

export function savePredictionBoards(
  boards: Record<string, PredictionBoard>,
): void {
  safeWriteJson(KEY_PREDICTION_BOARDS, boards);
}

export function buildUserBackupPayload(data: UserDataBundle): UserBackupPayload {
  return {
    schemaVersion: 1,
    app: 'keiba-lab',
    exportedAt: new Date().toISOString(),
    horseMemos: data.horseMemos,
    searchHistory: data.searchHistory,
    searchPresets: data.searchPresets,
    predictionBoards: data.predictionBoards,
  };
}

export function validateUserBackupPayload(raw: unknown): UserBackupPayload {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('バックアップJSONの形式が不正です。');
  }
  const obj = raw as Record<string, unknown>;
  if (obj.app !== 'keiba-lab' || obj.schemaVersion !== 1) {
    throw new Error('Keiba Lab のバックアップファイルではありません。');
  }

  const horseMemos =
    obj.horseMemos && typeof obj.horseMemos === 'object' && !Array.isArray(obj.horseMemos)
      ? (obj.horseMemos as Record<string, HorseMemo>)
      : {};
  const searchHistory = Array.isArray(obj.searchHistory)
    ? (obj.searchHistory as SearchSnapshot[]).slice(0, MAX_SEARCH_HISTORY)
    : [];
  const searchPresets = Array.isArray(obj.searchPresets)
    ? (obj.searchPresets as SearchPreset[])
    : [];
  const predictionBoards =
    obj.predictionBoards &&
    typeof obj.predictionBoards === 'object' &&
    !Array.isArray(obj.predictionBoards)
      ? (obj.predictionBoards as Record<string, PredictionBoard>)
      : {};

  return {
    schemaVersion: 1,
    app: 'keiba-lab',
    exportedAt:
      typeof obj.exportedAt === 'string'
        ? obj.exportedAt
        : new Date().toISOString(),
    horseMemos,
    searchHistory,
    searchPresets,
    predictionBoards,
  };
}

export function mergeUserDataBundles(
  current: UserDataBundle,
  incoming: UserDataBundle,
  mode: 'merge' | 'overwrite',
): UserDataBundle {
  if (mode === 'overwrite') {
    return {
      horseMemos: { ...incoming.horseMemos },
      searchHistory: [...incoming.searchHistory].slice(0, MAX_SEARCH_HISTORY),
      searchPresets: [...incoming.searchPresets],
      predictionBoards: { ...incoming.predictionBoards },
    };
  }

  // 馬メモ：更新日時が新しい方を採用
  const mergedMemos: Record<string, HorseMemo> = { ...current.horseMemos };
  for (const [k, v] of Object.entries(incoming.horseMemos)) {
    const existing = mergedMemos[k];
    if (!existing || v.updatedAt >= existing.updatedAt) {
      mergedMemos[k] = v;
    }
  }

  // 予想ボード：更新日時が新しい方を採用
  const mergedBoards: Record<string, PredictionBoard> = {
    ...current.predictionBoards,
  };
  for (const [k, v] of Object.entries(incoming.predictionBoards)) {
    const existing = mergedBoards[k];
    if (!existing || v.updatedAt >= existing.updatedAt) {
      mergedBoards[k] = v;
    }
  }

  // ピン留めプリセット：hash + name で重複排除
  const presetMap = new Map<string, SearchPreset>();
  for (const p of current.searchPresets) {
    presetMap.set(`${p.name}::${p.hash}`, p);
  }
  for (const p of incoming.searchPresets) {
    presetMap.set(`${p.name}::${p.hash}`, p);
  }
  const mergedPresets = Array.from(presetMap.values()).sort((a, b) =>
    b.savedAt.localeCompare(a.savedAt),
  );

  // 検索履歴：hash 重複排除して新しい順8件
  const historyMap = new Map<string, SearchSnapshot>();
  for (const h of [...current.searchHistory, ...incoming.searchHistory]) {
    const ex = historyMap.get(h.hash);
    if (!ex || h.savedAt > ex.savedAt) {
      historyMap.set(h.hash, h);
    }
  }
  const mergedHistory = Array.from(historyMap.values())
    .sort((a, b) => b.savedAt.localeCompare(a.savedAt))
    .slice(0, MAX_SEARCH_HISTORY);

  return {
    horseMemos: mergedMemos,
    searchHistory: mergedHistory,
    searchPresets: mergedPresets,
    predictionBoards: mergedBoards,
  };
}

export function calcExpectedValue(
  winProbPct: number | null,
  odds: number | null,
): number | null {
  if (
    winProbPct === null ||
    odds === null ||
    !Number.isFinite(winProbPct) ||
    !Number.isFinite(odds) ||
    winProbPct <= 0 ||
    odds <= 0
  ) {
    return null;
  }
  return (winProbPct / 100) * odds;
}
