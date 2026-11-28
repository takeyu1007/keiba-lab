import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, Database as DbIcon, RefreshCw } from 'lucide-react';
import type {
  ActiveTab,
  AggregateStats,
  DbMetadata,
  FilterState,
  MacroTrendData,
  RaceResult,
} from './types/keiba';
import { GRADE_LABELS, PLACE_LABELS, SURFACE_LABELS } from './lib/codes';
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
import {
  applyTheme,
  loadThemePreference,
  saveThemePreference,
  subscribeSystemTheme,
  type ResolvedTheme,
  type ThemePreference,
} from './lib/theme';
import {
  analyzeCompareItemsWithGemini,
  analyzeMacroTrendWithGemini,
  clearGeminiApiKey,
  DEFAULT_GEMINI_MODEL,
  loadGeminiConfig,
  saveGeminiApiKey,
  saveGeminiModel,
  type FactAnalysisResult,
  type GeminiConfig,
  type MacroTrendAnalysisResult,
} from './lib/gemini';
import { AnalyzeTab, type AnalyzeSubView } from './components/AnalyzeTab';
import { CompareTab } from './components/CompareTab';
import { LinksTab } from './components/LinksTab';
import { SettingsTab } from './components/SettingsTab';
import { BottomNav } from './components/BottomNav';
import { FeedbackModal } from './components/FeedbackModal';
import { RacePickerModal } from './components/RacePickerModal';
import type { FeedbackCategory } from './lib/feedback';

const EMPTY_STATS: AggregateStats = {
  total: 0,
  wins: 0,
  seconds: 0,
  thirds: 0,
  others: 0,
  places2: 0,
  shows3: 0,
  winRate: 0,
  placeRate: 0,
  showRate: 0,
  winRoi: 0,
};

const EMPTY_MACRO_TRENDS: MacroTrendData = {
  frameBands: [],
  frames: [],
  runningStyles: [],
  popularityBands: [],
  trackConditions: [],
};

const DISTANCE_BAND_LABELS: Record<string, string> = {
  sprint: '短距離(〜1400m)',
  mile: 'マイル(1401〜1800m)',
  middle: '中距離(1801〜2200m)',
  long: '長距離(2201m〜)',
};

export function App() {
  const engineRef = useRef<KeibaDatabaseEngine | null>(null);
  const [engineTick, setEngineTick] = useState(0);
  const [metadata, setMetadata] = useState<DbMetadata | null>(null);
  const [loading, setLoading] = useState(true);
  const [reloading, setReloading] = useState(false);
  const [togglingChunkId, setTogglingChunkId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [themePreference, setThemePreference] = useState<ThemePreference>(() =>
    loadThemePreference(),
  );
  const [resolvedTheme, setResolvedTheme] = useState<ResolvedTheme>(() =>
    applyTheme(loadThemePreference()),
  );
  const [geminiConfig, setGeminiConfig] = useState<GeminiConfig>(() =>
    loadGeminiConfig(),
  );

  // タブ切り替えでもAI分析結果を保持するため App レベルで管理
  const [aiUserFocus, setAiUserFocus] = useState('');
  const [aiAnalyzing, setAiAnalyzing] = useState(false);
  const [aiResult, setAiResult] = useState<FactAnalysisResult | null>(null);
  const [aiAnalyzedIds, setAiAnalyzedIds] = useState<number[]>([]);
  const [aiError, setAiError] = useState<string | null>(null);
  const [analyzeSubView, setAnalyzeSubView] = useState<AnalyzeSubView>('list');
  const [macroAnalyzing, setMacroAnalyzing] = useState(false);
  const [macroResult, setMacroResult] =
    useState<MacroTrendAnalysisResult | null>(null);
  const [macroAnalyzedSig, setMacroAnalyzedSig] = useState<string | null>(null);
  const [macroError, setMacroError] = useState<string | null>(null);
  const [openGeminiOnSettings, setOpenGeminiOnSettings] = useState(false);
  const [openDbOnSettings, setOpenDbOnSettings] = useState(false);

  const [activeTab, setActiveTab] = useState<ActiveTab>('analyze');
  const [filters, setFilters] = useState<FilterState>(DEFAULT_FILTER_STATE);
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [rows, setRows] = useState<RaceResult[]>([]);
  const [stats, setStats] = useState<AggregateStats>(EMPTY_STATS);
  const [compareIds, setCompareIds] = useState<number[]>(() => loadCompareIds());
  const [toast, setToast] = useState<string | null>(null);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [feedbackCategory, setFeedbackCategory] =
    useState<FeedbackCategory>('追加してほしいレース');
  const [racePickerOpen, setRacePickerOpen] = useState(false);

  // カラーテーマ適用 + OS設定追従（system選択時）
  useEffect(() => {
    saveThemePreference(themePreference);
    setResolvedTheme(applyTheme(themePreference));

    if (themePreference !== 'system') return;
    return subscribeSystemTheme(() => {
      setResolvedTheme(applyTheme('system'));
    });
  }, [themePreference]);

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
    if (filters.grade !== null) count += 1;
    if (filters.place !== null) count += 1;
    if (filters.surface !== null) count += 1;
    if (filters.distanceBand !== null) count += 1;
    if (filters.year.type !== 'all') count += 1;
    if (filters.frameBand !== null) count += 1;
    if (filters.runningStyle !== null) count += 1;
    if (filters.track !== null) count += 1;
    if (filters.popularityBand !== null) count += 1;
    return count;
  }, [filters]);

  // URLハッシュ (#race=...) から初期・変更時の対象レースを復元
  useEffect(() => {
    if (!metadata || metadata.raceStats.length === 0) return;
    const syncFromHash = () => {
      const rawHash = window.location.hash.replace(/^#/, '');
      const params = new URLSearchParams(rawHash);
      const raceParam = params.get('race');
      if (!raceParam) return;
      const matched = metadata.raceStats.find((r) => r.raceName === raceParam);
      if (matched) {
        setFilters((prev) =>
          prev.raceNameId === matched.raceNameId
            ? prev
            : { ...prev, raceNameId: matched.raceNameId },
        );
      }
    };
    syncFromHash();
    window.addEventListener('hashchange', syncFromHash);
    return () => window.removeEventListener('hashchange', syncFromHash);
  }, [metadata]);

  // 検索テキスト入力のデバウンス（180ms）。空文字リセット時は即時反映
  useEffect(() => {
    const trimmed = filters.query.trim();
    if (trimmed.length === 0) {
      setDebouncedQuery('');
      return;
    }
    const timer = window.setTimeout(() => {
      setDebouncedQuery(filters.query);
    }, 180);
    return () => window.clearTimeout(timer);
  }, [filters.query]);

  const queryFilters = useMemo<FilterState>(
    () =>
      filters.query === debouncedQuery
        ? filters
        : { ...filters, query: debouncedQuery },
    [filters, debouncedQuery],
  );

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
    const nextStats = engine.queryAggregateStats(queryFilters, metadata.maxYear);
    const firstPage = engine.queryRacePage(
      queryFilters,
      metadata.maxYear,
      PAGE_SIZE,
      0,
    );
    setStats(nextStats);
    setRows(firstPage);
  }, [queryFilters, metadata, engineTick]);

  const handleLoadMore = useCallback(() => {
    const engine = engineRef.current;
    if (!engine || !metadata) return;
    const nextPage = engine.queryRacePage(
      queryFilters,
      metadata.maxYear,
      PAGE_SIZE,
      rows.length,
    );
    if (nextPage.length > 0) {
      setRows((prev) => [...prev, ...nextPage]);
    }
  }, [queryFilters, metadata, rows.length]);

  const compareItems = useMemo(() => {
    const engine = engineRef.current;
    if (!engine) return [];
    return engine.getRaceResultsByIds(compareIds);
    // engineTick に依存させてチャンク切替やリロード時にも追従する
  }, [compareIds, engineTick]);

  const missingCompareCount = Math.max(
    0,
    compareIds.length - compareItems.length,
  );

  const handleRunAiAnalysis = useCallback(async () => {
    if (!geminiConfig.apiKey.trim() || compareItems.length === 0) return;

    const targetIds = compareItems.map((i) => i.id);
    setAiAnalyzing(true);
    setAiError(null);

    try {
      const result = await analyzeCompareItemsWithGemini(
        compareItems,
        geminiConfig.apiKey,
        geminiConfig.model,
        aiUserFocus,
      );
      setAiResult(result);
      setAiAnalyzedIds(targetIds);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'AIファクト整理の実行中にエラーが発生しました。';
      setAiError(message);
    } finally {
      setAiAnalyzing(false);
    }
  }, [compareItems, geminiConfig.apiKey, geminiConfig.model, aiUserFocus]);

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
    setFilters((prev) => ({
      ...DEFAULT_FILTER_STATE,
      raceNameId: prev.raceNameId,
      sortBy: prev.sortBy,
    }));
  }, []);

  const handleSelectRace = useCallback(
    (raceNameId: number | null) => {
      setFilters((prev) => ({ ...prev, raceNameId }));
      const selected =
        raceNameId !== null
          ? metadata?.raceStats.find((r) => r.raceNameId === raceNameId)
          : null;
      try {
        if (selected) {
          const nextHash = `#race=${encodeURIComponent(selected.raceName)}`;
          if (window.location.hash !== nextHash) {
            window.history.replaceState(
              null,
              '',
              `${window.location.pathname}${window.location.search}${nextHash}`,
            );
          }
          showToast(`対象レースを「${selected.raceName}」に切り替えました`);
        } else {
          if (window.location.hash) {
            window.history.replaceState(
              null,
              '',
              `${window.location.pathname}${window.location.search}`,
            );
          }
          showToast('全レース横断表示に切り替えました');
        }
      } catch {
        // ignore history errors
      }
    },
    [metadata, showToast],
  );

  const handleQuickSearch = useCallback(
    (keyword: string) => {
      setFilters((prev) => ({ ...prev, query: keyword }));
      showToast(`「${keyword}」で絞り込みました`);
    },
    [showToast],
  );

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

  const handleChangeTheme = useCallback(
    (pref: ThemePreference) => {
      setThemePreference(pref);
      const label =
        pref === 'system'
          ? '端末設定に合わせる'
          : pref === 'light'
            ? 'ライトモード'
            : 'ダークモード';
      showToast(`表示テーマを「${label}」に変更しました`);
    },
    [showToast],
  );

  const handleSaveGeminiApiKey = useCallback(
    (apiKey: string) => {
      const trimmed = apiKey.trim();
      saveGeminiApiKey(trimmed);
      setGeminiConfig((prev) => ({ ...prev, apiKey: trimmed }));
      showToast('Gemini APIキーを端末に保存しました');
    },
    [showToast],
  );

  const handleClearGeminiApiKey = useCallback(() => {
    clearGeminiApiKey();
    setGeminiConfig((prev) => ({ ...prev, apiKey: '' }));
    showToast('Gemini APIキーを削除しました');
  }, [showToast]);

  const handleChangeGeminiModel = useCallback(
    (model: string) => {
      const nextModel = model.trim() || DEFAULT_GEMINI_MODEL;
      saveGeminiModel(nextModel);
      setGeminiConfig((prev) => ({ ...prev, model: nextModel }));
      showToast(`使用モデルを「${nextModel}」に設定しました`);
    },
    [showToast],
  );

  const handleGoGeminiSettings = useCallback(() => {
    setOpenDbOnSettings(false);
    setOpenGeminiOnSettings(true);
    setActiveTab('settings');
    window.requestAnimationFrame(() => {
      document
        .getElementById('gemini-settings')
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }, []);

  const handleGoDbSettings = useCallback(() => {
    setOpenGeminiOnSettings(false);
    setOpenDbOnSettings(true);
    setActiveTab('settings');
    window.requestAnimationFrame(() => {
      document
        .getElementById('db-settings')
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }, []);

  const handleSelectTab = useCallback((tab: ActiveTab) => {
    setOpenGeminiOnSettings(false);
    setOpenDbOnSettings(false);
    setActiveTab(tab);
  }, []);

  const handleOpenFeedback = useCallback(
    (category: FeedbackCategory = '追加してほしいレース') => {
      setFeedbackCategory(category);
      setFeedbackOpen(true);
    },
    [],
  );

  const selectedRaceStat = useMemo(
    () =>
      filters.raceNameId !== null
        ? (metadata?.raceStats.find(
            (r) => r.raceNameId === filters.raceNameId,
          ) ?? null)
        : null,
    [filters.raceNameId, metadata],
  );

  const scopeLabel = selectedRaceStat
    ? selectedRaceStat.raceName
    : metadata && metadata.raceNames.length === 1
      ? metadata.raceNames[0]
      : metadata && metadata.raceNames.length > 1
        ? `全${metadata.raceNames.length}レース`
        : 'チャンク未選択';

  // マクロ傾向分析用の条件シグネチャ・人間可読ラベル・GROUP BY クロス集計
  const macroConditionSig = useMemo(
    () => JSON.stringify({ f: queryFilters, t: engineTick }),
    [queryFilters, engineTick],
  );

  const conditionSummary = useMemo(() => {
    const parts: string[] = [scopeLabel];
    if (queryFilters.grade !== null) {
      parts.push(GRADE_LABELS[queryFilters.grade] ?? `G${queryFilters.grade}`);
    }
    if (queryFilters.place !== null) {
      parts.push(PLACE_LABELS[queryFilters.place] ?? String(queryFilters.place));
    }
    if (queryFilters.surface !== null) {
      parts.push(SURFACE_LABELS[queryFilters.surface] ?? '');
    }
    if (queryFilters.distanceBand !== null) {
      parts.push(
        DISTANCE_BAND_LABELS[queryFilters.distanceBand] ??
          queryFilters.distanceBand,
      );
    }
    if (queryFilters.year.type === 'recent3') parts.push('直近3年');
    else if (queryFilters.year.type === 'recent5') parts.push('直近5年');
    else if (queryFilters.year.type === 'recent10') parts.push('直近10年');
    else if (queryFilters.year.type === 'range') {
      parts.push(
        `${queryFilters.year.from ?? ''}〜${queryFilters.year.to ?? ''}年`,
      );
    } else if (
      queryFilters.year.type === 'years' &&
      queryFilters.year.years.length > 0
    ) {
      parts.push(`${queryFilters.year.years.length}年指定`);
    }
    if (queryFilters.frameBand === 'inner') parts.push('内枠1〜3');
    else if (queryFilters.frameBand === 'middle') parts.push('中枠4〜6');
    else if (queryFilters.frameBand === 'outer') parts.push('外枠7〜8');
    if (queryFilters.runningStyle) parts.push(queryFilters.runningStyle);
    if (queryFilters.track === 'good') parts.push('良馬場');
    else if (queryFilters.track === 'soft') parts.push('稍重〜不良');
    if (queryFilters.popularityBand === 'fav') parts.push('1〜3人気');
    else if (queryFilters.popularityBand === 'mid') parts.push('4〜9人気');
    else if (queryFilters.popularityBand === 'long') parts.push('10人気〜');
    if (queryFilters.query.trim()) {
      parts.push(`検索:${queryFilters.query.trim()}`);
    }
    return parts.filter(Boolean).join(' / ');
  }, [scopeLabel, queryFilters]);

  const macroTrends = useMemo<MacroTrendData>(() => {
    const engine = engineRef.current;
    if (!engine || !metadata || analyzeSubView !== 'trends') {
      return EMPTY_MACRO_TRENDS;
    }
    return engine.queryMacroTrends(queryFilters, metadata.maxYear);
  }, [queryFilters, metadata, engineTick, analyzeSubView]);

  const handleRunMacroAnalysis = useCallback(async () => {
    const engine = engineRef.current;
    if (!engine || !metadata || !geminiConfig.apiKey.trim()) return;
    const latestTrends = engine.queryMacroTrends(queryFilters, metadata.maxYear);
    if (stats.total === 0) return;

    setMacroAnalyzing(true);
    setMacroError(null);
    const sigAtStart = macroConditionSig;
    try {
      const result = await analyzeMacroTrendWithGemini(
        latestTrends,
        stats,
        conditionSummary,
        geminiConfig.apiKey,
        geminiConfig.model,
      );
      setMacroResult(result);
      setMacroAnalyzedSig(sigAtStart);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'マクロ傾向のAI言語化中にエラーが発生しました。';
      setMacroError(message);
    } finally {
      setMacroAnalyzing(false);
    }
  }, [
    metadata,
    geminiConfig.apiKey,
    geminiConfig.model,
    queryFilters,
    stats,
    macroConditionSig,
    conditionSummary,
  ]);

  return (
    <div className="min-h-dvh bg-slate-100 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* スマホ幅（〜440px）中央寄せシェル */}
      <div className="relative mx-auto min-h-dvh w-full max-w-[440px] border-x border-slate-200 bg-slate-50 shadow-xl shadow-slate-300/50 dark:border-slate-800/70 dark:bg-slate-950 dark:shadow-2xl dark:shadow-black/60">
        {loading ? (
          <div className="flex min-h-dvh flex-col items-center justify-center px-6 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-400 dark:ring-emerald-500/30">
              <DbIcon className="h-7 w-7 animate-pulse" />
            </div>
            <h1 className="mt-4 text-base font-bold text-slate-900 dark:text-slate-100">
              Keiba Lab
            </h1>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              マニフェスト・SQLite データベースを展開しています...
            </p>
          </div>
        ) : error || !metadata ? (
          <div className="flex min-h-dvh flex-col items-center justify-center px-6 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-50 text-rose-600 ring-1 ring-rose-200 dark:bg-rose-500/15 dark:text-rose-400 dark:ring-rose-500/30">
              <AlertCircle className="h-7 w-7" />
            </div>
            <h1 className="mt-4 text-base font-bold text-slate-900 dark:text-slate-100">
              データベースを読み込めませんでした
            </h1>
            <p className="mt-2 break-all text-xs text-slate-500 dark:text-slate-400">
              {error}
            </p>
            <button
              type="button"
              onClick={() => void initDatabase({ isReload: false })}
              className="mt-5 inline-flex items-center gap-1.5 rounded-xl bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-300 dark:bg-emerald-500/20 dark:text-emerald-300 dark:ring-emerald-500/40"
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
                  scopeLabel={scopeLabel}
                  isRaceFiltered={selectedRaceStat !== null}
                  availableYears={metadata.years}
                  availableGrades={metadata.availableGrades}
                  availablePlaces={metadata.availablePlaces}
                  filters={filters}
                  activeFilterCount={activeFilterCount}
                  compareIds={compareIds}
                  hasMore={rows.length < stats.total}
                  subView={analyzeSubView}
                  macroTrends={macroTrends}
                  conditionSummary={conditionSummary}
                  conditionSignature={macroConditionSig}
                  geminiConfig={geminiConfig}
                  macroAnalyzing={macroAnalyzing}
                  macroResult={macroResult}
                  macroAnalyzedSig={macroAnalyzedSig}
                  macroError={macroError}
                  onChangeSubView={setAnalyzeSubView}
                  onRunMacroAnalysis={() => void handleRunMacroAnalysis()}
                  onGoGeminiSettings={handleGoGeminiSettings}
                  onLoadMore={handleLoadMore}
                  onChangeFilters={setFilters}
                  onResetFilters={handleResetFilters}
                  onOpenRacePicker={() => setRacePickerOpen(true)}
                  onClearRaceFilter={() => handleSelectRace(null)}
                  onToggleCompare={handleToggleCompare}
                  onQuickSearch={handleQuickSearch}
                  onOpenFeedback={handleOpenFeedback}
                />
              )}

              {activeTab === 'compare' && (
                <CompareTab
                  items={compareItems}
                  missingCount={missingCompareCount}
                  geminiConfig={geminiConfig}
                  userFocus={aiUserFocus}
                  analyzing={aiAnalyzing}
                  analysisResult={aiResult}
                  analyzedIds={aiAnalyzedIds}
                  analysisError={aiError}
                  onChangeUserFocus={setAiUserFocus}
                  onRunAnalysis={() => void handleRunAiAnalysis()}
                  onRemove={handleRemoveCompare}
                  onClearAll={handleClearCompare}
                  onGoAnalyze={() => handleSelectTab('analyze')}
                  onGoSettings={handleGoGeminiSettings}
                  onGoDbSettings={handleGoDbSettings}
                />
              )}

              {activeTab === 'links' && (
                <LinksTab onOpenFeedback={handleOpenFeedback} />
              )}

              {activeTab === 'settings' && (
                <SettingsTab
                  metadata={metadata}
                  themePreference={themePreference}
                  resolvedTheme={resolvedTheme}
                  geminiConfig={geminiConfig}
                  defaultOpenGemini={openGeminiOnSettings}
                  defaultOpenDb={openDbOnSettings}
                  reloading={reloading}
                  togglingChunkId={togglingChunkId}
                  onChangeTheme={handleChangeTheme}
                  onSaveGeminiApiKey={handleSaveGeminiApiKey}
                  onClearGeminiApiKey={handleClearGeminiApiKey}
                  onChangeGeminiModel={handleChangeGeminiModel}
                  onReloadDb={() =>
                    void initDatabase({ isReload: true, bypassCache: false })
                  }
                  onClearCacheAndReload={() => void handleClearCacheAndReload()}
                  onToggleChunk={(id, enabled) =>
                    void handleToggleChunk(id, enabled)
                  }
                  onOpenFeedback={handleOpenFeedback}
                />
              )}

              {/* アプリ共通フッター（データ出典・ライセンス表記） */}
              <footer className="-mt-16 border-t border-slate-200/80 px-4 pb-24 pt-3 text-center text-[10px] leading-relaxed text-slate-400 dark:border-slate-800/70 dark:text-slate-500">
                <p>
                  データ出典:{' '}
                  <a
                    href="https://www.kaggle.com/datasets/takamotoki/jra-horse-racing-dataset"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline decoration-slate-300 underline-offset-2 hover:text-slate-600 dark:decoration-slate-700 dark:hover:text-slate-300"
                  >
                    takamotoki / JRA Horse Racing Dataset
                  </a>{' '}
                  (
                  <a
                    href="https://creativecommons.org/licenses/by/4.0/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline decoration-slate-300 underline-offset-2 hover:text-slate-600 dark:decoration-slate-700 dark:hover:text-slate-300"
                  >
                    CC BY 4.0
                  </a>
                  ・改変利用) ／ Japan Horse Racing Data 2010-2025 (
                  <a
                    href="https://creativecommons.org/publicdomain/zero/1.0/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline decoration-slate-300 underline-offset-2 hover:text-slate-600 dark:decoration-slate-700 dark:hover:text-slate-300"
                  >
                    CC0 1.0
                  </a>
                  )
                </p>
                <p className="mt-0.5">
                  Keiba Lab — 論理的な競馬データ分析のためのクライアント完結型ツール
                </p>
              </footer>
            </main>

            <BottomNav
              activeTab={activeTab}
              compareCount={compareIds.length}
              onSelect={handleSelectTab}
            />

            <FeedbackModal
              open={feedbackOpen}
              initialCategory={feedbackCategory}
              dbVersion={metadata.version}
              theme={resolvedTheme}
              appState={{
                tab: activeTab,
                activeFilterCount,
                hasSearchQuery: filters.query.trim().length > 0,
                compareCount: compareItems.length,
                hasGeminiApiKey: geminiConfig.apiKey.trim().length > 0,
              }}
              onClose={() => setFeedbackOpen(false)}
              onSubmitted={() =>
                showToast('フィードバックを送信しました！ありがとうございます')
              }
            />

            <RacePickerModal
              open={racePickerOpen}
              raceStats={metadata.raceStats}
              totalRecords={metadata.totalRecords}
              totalEditions={metadata.editionCount}
              selectedRaceNameId={filters.raceNameId}
              onSelect={handleSelectRace}
              onClose={() => setRacePickerOpen(false)}
            />
          </>
        )}

        {/* 軽量トースト通知 */}
        {toast && (
          <div
            role="status"
            aria-live="polite"
            className="pointer-events-none fixed bottom-20 left-1/2 z-50 w-max max-w-[90vw] -translate-x-1/2 rounded-full border border-emerald-400/50 bg-slate-900/95 px-4 py-2 text-xs font-semibold text-emerald-200 shadow-lg shadow-black/30 backdrop-blur"
          >
            {toast}
          </div>
        )}
      </div>
    </div>
  );
}

export default App;
