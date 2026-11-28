import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, Database as DbIcon, RefreshCw } from 'lucide-react';
import type {
  ActiveTab,
  AggregateStats,
  DbMetadata,
  FilterState,
  RaceResult,
} from './types/keiba';
import {
  clearSqliteCache,
  DEFAULT_FILTER_STATE,
  KeibaDatabaseEngine,
  PAGE_SIZE,
} from './lib/db';
import {
  loadCompareIds,
  MAX_COMPARE_ITEMS,
  saveCompareIds,
} from './lib/storage';
import { AnalyzeTab } from './components/AnalyzeTab';
import { CompareTab } from './components/CompareTab';
import { SettingsTab } from './components/SettingsTab';
import { BottomNav } from './components/BottomNav';

const EMPTY_STATS: AggregateStats = {
  total: 0,
  wins: 0,
  places2: 0,
  shows3: 0,
  winRate: 0,
  placeRate: 0,
  showRate: 0,
  winRoi: 0,
};

export function App() {
  const engineRef = useRef<KeibaDatabaseEngine | null>(null);
  const [engineTick, setEngineTick] = useState(0);
  const [metadata, setMetadata] = useState<DbMetadata | null>(null);
  const [loading, setLoading] = useState(true);
  const [reloading, setReloading] = useState(false);
  const [togglingChunkId, setTogglingChunkId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<ActiveTab>('analyze');
  const [filters, setFilters] = useState<FilterState>(DEFAULT_FILTER_STATE);
  const [rows, setRows] = useState<RaceResult[]>([]);
  const [stats, setStats] = useState<AggregateStats>(EMPTY_STATS);
  const [compareIds, setCompareIds] = useState<number[]>(() => loadCompareIds());
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 2600);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const initDatabase = useCallback(
    async (options?: { isReload?: boolean; bypassCache?: boolean }) => {
      const isReload = options?.isReload ?? false;
      const bypassCache = options?.bypassCache ?? false;

      if (isReload) {
        setReloading(true);
      } else {
        setLoading(true);
      }
      setError(null);

      try {
        const nextEngine = await KeibaDatabaseEngine.create({ bypassCache });
        engineRef.current?.close();
        engineRef.current = nextEngine;
        const meta = await nextEngine.getMetadata();
        setMetadata(meta);
        setEngineTick((t) => t + 1);

        if (isReload) {
          showToast(
            bypassCache
              ? `キャッシュ削除後に v${meta.version} を再取得しました`
              : `DB (v${meta.version}) を再読み込みしました`,
          );
        }
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : 'データベースの読み込み中に不明なエラーが発生しました';
        setError(message);
      } finally {
        setLoading(false);
        setReloading(false);
      }
    },
    [showToast],
  );

  useEffect(() => {
    void initDatabase({ isReload: false, bypassCache: false });
    return () => {
      engineRef.current?.close();
      engineRef.current = null;
    };
  }, [initDatabase]);

  useEffect(() => {
    saveCompareIds(compareIds);
  }, [compareIds]);

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (filters.query.trim().length > 0) count += 1;
    if (filters.year.type !== 'all') count += 1;
    if (filters.frameBand !== null) count += 1;
    if (filters.runningStyle !== null) count += 1;
    if (filters.track !== null) count += 1;
    if (filters.popularityBand !== null) count += 1;
    return count;
  }, [filters]);

  // フィルタ・並び替え・チャンク変更時:
  // 1) SQL集約クエリでサマリーを1行取得
  // 2) 一覧は LIMIT 50 OFFSET 0 の先頭ページのみ取得
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine || !metadata) {
      setStats(EMPTY_STATS);
      setRows([]);
      return;
    }
    const nextStats = engine.queryAggregateStats(filters, metadata.maxYear);
    const firstPage = engine.queryRacePage(
      filters,
      metadata.maxYear,
      PAGE_SIZE,
      0,
    );
    setStats(nextStats);
    setRows(firstPage);
  }, [filters, metadata, engineTick]);

  const handleLoadMore = useCallback(() => {
    const engine = engineRef.current;
    if (!engine || !metadata) return;
    const nextPage = engine.queryRacePage(
      filters,
      metadata.maxYear,
      PAGE_SIZE,
      rows.length,
    );
    if (nextPage.length > 0) {
      setRows((prev) => [...prev, ...nextPage]);
    }
  }, [filters, metadata, rows.length]);

  const compareItems = useMemo(() => {
    const engine = engineRef.current;
    if (!engine) return [];
    return engine.getRaceResultsByIds(compareIds);
    // engineTick に依存させてチャンク切替やリロード時にも追従する
  }, [compareIds, engineTick]);

  const handleToggleCompare = useCallback(
    (id: number) => {
      setCompareIds((prev) => {
        if (prev.includes(id)) {
          return prev.filter((item) => item !== id);
        }
        if (prev.length >= MAX_COMPARE_ITEMS) {
          showToast(`比較トレイは最大${MAX_COMPARE_ITEMS}頭まで登録できます`);
          return prev;
        }
        showToast(
          `比較トレイに追加しました (${prev.length + 1}/${MAX_COMPARE_ITEMS})`,
        );
        return [...prev, id];
      });
    },
    [showToast],
  );

  const handleRemoveCompare = useCallback((id: number) => {
    setCompareIds((prev) => prev.filter((item) => item !== id));
  }, []);

  const handleClearCompare = useCallback(() => {
    setCompareIds([]);
    showToast('比較トレイをクリアしました');
  }, [showToast]);

  const handleResetFilters = useCallback(() => {
    setFilters((prev) => ({ ...DEFAULT_FILTER_STATE, sortBy: prev.sortBy }));
  }, []);

  const handleToggleChunk = useCallback(
    async (chunkId: string, enabled: boolean) => {
      const engine = engineRef.current;
      if (!engine) return;
      setTogglingChunkId(chunkId);
      try {
        await engine.setChunkEnabled(chunkId, enabled);
        const meta = await engine.getMetadata();
        setMetadata(meta);
        setEngineTick((t) => t + 1);
        showToast(
          enabled
            ? 'チャンクをアタッチしました'
            : 'チャンクをデタッチしました',
        );
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'チャンク切替に失敗しました';
        showToast(msg);
      } finally {
        setTogglingChunkId(null);
      }
    },
    [showToast],
  );

  const handleClearCacheAndReload = useCallback(async () => {
    await clearSqliteCache();
    await initDatabase({ isReload: true, bypassCache: true });
  }, [initDatabase]);

  return (
    <div className="min-h-dvh bg-slate-950 text-slate-100">
      {/* スマホ幅（〜440px）中央寄せシェル */}
      <div className="relative mx-auto min-h-dvh w-full max-w-[440px] border-x border-slate-800/70 bg-slate-950 shadow-2xl shadow-black/60">
        {loading ? (
          <div className="flex min-h-dvh flex-col items-center justify-center px-6 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/30">
              <DbIcon className="h-7 w-7 animate-pulse" />
            </div>
            <h1 className="mt-4 text-base font-bold text-slate-100">
              Keiba Lab
            </h1>
            <p className="mt-1 text-xs text-slate-400">
              マニフェスト・SQLite データベースを展開しています...
            </p>
          </div>
        ) : error || !metadata ? (
          <div className="flex min-h-dvh flex-col items-center justify-center px-6 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-500/15 text-rose-400 ring-1 ring-rose-500/30">
              <AlertCircle className="h-7 w-7" />
            </div>
            <h1 className="mt-4 text-base font-bold text-slate-100">
              データベースを読み込めませんでした
            </h1>
            <p className="mt-2 break-all text-xs text-slate-400">{error}</p>
            <button
              type="button"
              onClick={() => void initDatabase({ isReload: false })}
              className="mt-5 inline-flex items-center gap-1.5 rounded-xl bg-emerald-500/20 px-4 py-2.5 text-xs font-semibold text-emerald-300 ring-1 ring-emerald-500/40"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>再試行</span>
            </button>
          </div>
        ) : (
          <>
            <main>
              {activeTab === 'analyze' && (
                <AnalyzeTab
                  results={rows}
                  stats={stats}
                  totalInDb={metadata.totalRecords}
                  availableYears={metadata.years}
                  filters={filters}
                  activeFilterCount={activeFilterCount}
                  compareIds={compareIds}
                  hasMore={rows.length < stats.total}
                  onLoadMore={handleLoadMore}
                  onChangeFilters={setFilters}
                  onResetFilters={handleResetFilters}
                  onToggleCompare={handleToggleCompare}
                />
              )}

              {activeTab === 'compare' && (
                <CompareTab
                  items={compareItems}
                  onRemove={handleRemoveCompare}
                  onClearAll={handleClearCompare}
                  onGoAnalyze={() => setActiveTab('analyze')}
                />
              )}

              {activeTab === 'settings' && (
                <SettingsTab
                  metadata={metadata}
                  reloading={reloading}
                  togglingChunkId={togglingChunkId}
                  onReloadDb={() =>
                    void initDatabase({ isReload: true, bypassCache: false })
                  }
                  onClearCacheAndReload={() => void handleClearCacheAndReload()}
                  onToggleChunk={(id, enabled) =>
                    void handleToggleChunk(id, enabled)
                  }
                />
              )}
            </main>

            <BottomNav
              activeTab={activeTab}
              compareCount={compareItems.length}
              onSelect={setActiveTab}
            />
          </>
        )}

        {/* 軽量トースト通知 */}
        {toast && (
          <div
            role="status"
            aria-live="polite"
            className="pointer-events-none fixed bottom-20 left-1/2 z-50 w-max max-w-[90vw] -translate-x-1/2 rounded-full border border-emerald-500/40 bg-slate-900/95 px-4 py-2 text-xs font-semibold text-emerald-200 shadow-lg shadow-black/50 backdrop-blur"
          >
            {toast}
          </div>
        )}
      </div>
    </div>
  );
}

export default App;
