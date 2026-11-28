const COMPARE_IDS_KEY = 'keibalab.compareIds.v1';
export const MAX_COMPARE_ITEMS = 5;

export function loadCompareIds(): string[] {
  try {
    const raw = window.localStorage.getItem(COMPARE_IDS_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((v): v is string => typeof v === 'string' && v.length > 0)
      .slice(0, MAX_COMPARE_ITEMS);
  } catch {
    return [];
  }
}

export function saveCompareIds(ids: string[]): void {
  try {
    window.localStorage.setItem(
      COMPARE_IDS_KEY,
      JSON.stringify(ids.slice(0, MAX_COMPARE_ITEMS)),
    );
  } catch {
    // Private browsing / quota error時は無視してインメモリ維持
  }
}
