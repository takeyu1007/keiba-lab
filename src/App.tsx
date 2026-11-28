import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  AlertCircle,
  Database as DbIcon,
  RefreshCw,
  Sparkles,
  WifiOff,
  X,
} from 'lucide-react';
import type {
  ActiveTab,
  AggregateStats,
  DbMetadata,
  EntityProfileTarget,
  FilterState,
  MacroTrendData,
  RaceResult,
  RaceTimelineEdition,
} from './types/keiba';
import {
  GRADE_LABELS,
  PLACE_LABELS,
  SURFACE_LABELS,
  TRACK_CONDITION_LABELS,
} from './lib/codes';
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
import { SettingsTab, type SettingsSubTab } from './components/SettingsTab';
import { BottomNav } from './components/BottomNav';
import type { BatchModalTab } from './components/BatchMatchModal';
import type { FeedbackCategory } from './lib/feedback';
import type { HelpJumpTarget, HelpTopicId } from './lib/helpGuide';
import {
  applyPwaUpdate,
  checkPwaUpdate,
  getInitialPwaStatus,
  subscribePwaLifecycle,
  type PwaRuntimeStatus,
} from './lib/pwa';
import { decodeFiltersFromHash, encodeFiltersToHash } from './lib/urlState';
import {
  loadHorseMemos,
  loadPredictionBoards,
  loadSearchHistory,
  loadSearchPresets,
  mergeUserDataBundles,
  recordSearchHistoryEntry,
  saveHorseMemos,
  savePredictionBoards,
  saveSearchHistory,
  saveSearchPresets,
  toHorseMemoKey,
  type HorseMemo,
  type PredictionBoard,
  type SearchPreset,
  type SearchSnapshot,
  type UserBackupPayload,
} from './lib/userStore';

// 初回ロード軽量化のため、モーダル群は動的インポートでコード分割・遅延読み込み
const FeedbackModal = lazy(() =>
  import('./components/FeedbackModal').then((m) => ({
    default: m.FeedbackModal,
  })),
);
const RacePickerModal = lazy(() =>
  import('./components/RacePickerModal').then((m) => ({
    default: m.RacePickerModal,
  })),
);
const HelpGuideModal = lazy(() =>
  import('./components/HelpGuideModal').then((m) => ({
    default: m.HelpGuideModal,
  })),
);
const BatchMatchModal = lazy(() =>
  import('./components/BatchMatchModal').then((m) => ({
    default: m.BatchMatchModal,
  })),
);
const HorseMemoModal = lazy(() =>
  import('./components/HorseMemoModal').then((m) => ({
    default: m.HorseMemoModal,
  })),
);
const SearchHistoryModal = lazy(() =>
  import('./components/SearchHistoryModal').then((m) => ({
    default: m.SearchHistoryModal,
  })),
);
const EntityProfileModal = lazy(() =>
  import('./components/EntityProfileModal').then((m) => ({
    default: m.EntityProfileModal,
  })),
);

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
  ageBands: [],
  sexBands: [],
  weightDiffBands: [],
  last3fRankBands: [],
  topJockeys: [],
};

const DISTANCE_BAND_LABELS: Record<string, string> = {
  sprint: '短距離(〜1400m)',
  mile: 'マイル(1401〜1800m)',
  middle: '中距離(1801〜2200m)',
  long: '長距離(2201m〜)',
};

const FRAME_BAND_LABELS: Record<string, string> = {
  inner: '内枠1〜3',
  middle: '中枠4〜6',
  outer: '外枠7〜8',
};

const POPULARITY_BAND_LABELS: Record<string, string> = {
  fav: '1〜3人気',
  mid: '4〜9人気',
  long: '10人気〜',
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
  const [openBackupOnSettings, setOpenBackupOnSettings] = useState(false);
  const [settingsSubTab, setSettingsSubTab] =
    useState<SettingsSubTab>('config');
  const [pwaStatus, setPwaStatus] = useState<PwaRuntimeStatus>(() =>
    getInitialPwaStatus(),
  );
  const [updateBannerDismissed, setUpdateBannerDismissed] = useState(false);
  const [profileTarget, setProfileTarget] =
    useState<EntityProfileTarget | null>(null);

  const [activeTab, setActiveTab] = useState<ActiveTab>('analyze');
  const [filters, setFilters] = useState<FilterState>(DEFAULT_FILTER_STATE);
  const [rows, setRows] = useState<RaceResult[]>([]);
  const [stats, setStats] = useState<AggregateStats>(EMPTY_STATS);
  const [compareIds, setCompareIds] = useState<number[]>(() => loadCompareIds());
  const [horseMemos, setHorseMemos] = useState<Record<string, HorseMemo>>(() =>
    loadHorseMemos(),
  );
  const [searchHistory, setSearchHistory] = useState<SearchSnapshot[]>(() =>
    loadSearchHistory(),
  );
  const [searchPresets, setSearchPresets] = useState<SearchPreset[]>(() =>
    loadSearchPresets(),
  );
  const [predictionBoards, setPredictionBoards] = useState<
    Record<string, PredictionBoard>
  >(() => loadPredictionBoards());
  const [toast, setToast] = useState<string | null>(null);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [feedbackCategory, setFeedbackCategory] =
    useState<FeedbackCategory>('追加してほしいレース');
  const [racePickerOpen, setRacePickerOpen] = useState(false);
  const [batchMatchOpen, setBatchMatchOpen] = useState(false);
  const [batchModalInitialTab, setBatchModalInitialTab] =
    useState<BatchModalTab>('horses');
  const [horseMemoModal, setHorseMemoModal] = useState<{
    open: boolean;
    horseName: string | null;
  }>({ open: false, horseName: null });
  const [historyModalOpen, setHistoryModalOpen] = useState(false);
  const [helpTopic, setHelpTopic] = useState<HelpTopicId | null>(null);
  const urlHydratedRef = useRef(false);

  // カラーテーマ適用 + OS設定追従（system選択時）
  useEffect(() => {
    saveThemePreference(themePreference);
    setResolvedTheme(applyTheme(themePreference));

    if (themePreference !== 'system') return;
    return subscribeSystemTheme(() => {
      setResolvedTheme(applyTheme('system'));
    });
  }, [themePreference]);

  // Service Worker（完全オフラインPWA）登録・更新検知・オンライン/オフライン監視
  useEffect(() => {
    return subscribePwaLifecycle(setPwaStatus);
  }, []);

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

  useEffect(() => {
    saveHorseMemos(horseMemos);
  }, [horseMemos]);

  useEffect(() => {
    saveSearchHistory(searchHistory);
  }, [searchHistory]);

  useEffect(() => {
    saveSearchPresets(searchPresets);
  }, [searchPresets]);

  useEffect(() => {
    savePredictionBoards(predictionBoards);
  }, [predictionBoards]);

  const activeFilterCount = useMemo(() => {
    let count = filters.searchChips.length;
    if (filters.grades.length > 0) count += 1;
    if (filters.places.length > 0) count += 1;
    if (filters.surfaces.length > 0) count += 1;
    if (filters.distanceBands.length > 0) count += 1;
    if (filters.year.type !== 'all') count += 1;
    if (filters.frameBands.length > 0) count += 1;
    if (filters.runningStyles.length > 0) count += 1;
    if (filters.trackConditions.length > 0) count += 1;
    if (filters.popularityBands.length > 0) count += 1;
    return count;
  }, [filters]);

  // URLハッシュ (#race=...&p=... 等) から初回・hashchange時に全フィルタ状態を復元
  useEffect(() => {
    if (!metadata || metadata.raceStats.length === 0) return;

    const applyFromHash = (showNotice: boolean) => {
      const decoded = decodeFiltersFromHash(window.location.hash, metadata);
      if (decoded.hasParams) {
        setFilters(decoded.filters);
        setAnalyzeSubView(decoded.subView);
        if (showNotice) {
          showToast('URLの分析条件を復元しました');
        }
      }
      urlHydratedRef.current = true;
    };

    if (!urlHydratedRef.current) {
      applyFromHash(false);
    }

    const onHashChange = () => applyFromHash(true);
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [metadata, showToast]);

  // フィルタ・サブビュー変更時に URL ハッシュを最新化（#race=... 後方互換）
  useEffect(() => {
    if (!metadata || !urlHydratedRef.current) return;
    const nextHash = encodeFiltersToHash(filters, analyzeSubView, metadata);
    try {
      if (window.location.hash !== nextHash) {
        window.history.replaceState(
          null,
          '',
          `${window.location.pathname}${window.location.search}${nextHash}`,
        );
      }
    } catch {
      // ignore history errors
    }
  }, [filters, analyzeSubView, metadata]);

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
      if (selected) {
        showToast(`対象レースを「${selected.raceName}」に切り替えました`);
      } else {
        showToast('全レース横断表示に切り替えました');
      }
    },
    [metadata, showToast],
  );

  const handleCopyShareUrl = useCallback(async () => {
    const nextHash = encodeFiltersToHash(filters, analyzeSubView, metadata);
    const shareUrl = `${window.location.origin}${window.location.pathname}${window.location.search}${nextHash}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = shareUrl;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    showToast(
      nextHash
        ? '現在の絞り込み条件URLをコピーしました'
        : '全レース表示のURLをコピーしました',
    );
  }, [filters, analyzeSubView, metadata, showToast]);

  const handleApplyBatchHorses = useCallback(
    (horses: Array<{ id: number; name: string }>) => {
      if (horses.length === 0) return;
      setFilters((prev) => ({
        ...prev,
        searchChips: horses.map((h) => ({
          kind: 'horse' as const,
          id: h.id,
          label: h.name,
        })),
      }));
      setActiveTab('analyze');
      setAnalyzeSubView('list');
      showToast(`出馬表の該当馬 ${horses.length}頭 を分析フィルタに適用しました`);
    },
    [showToast],
  );

  const handleApplyBatchJockeys = useCallback(
    (jockeys: Array<{ id: number; name: string }>) => {
      if (jockeys.length === 0) return;
      setFilters((prev) => ({
        ...prev,
        searchChips: jockeys.map((j) => ({
          kind: 'jockey' as const,
          id: j.id,
          label: j.name,
        })),
      }));
      setActiveTab('analyze');
      setAnalyzeSubView('list');
      showToast(`該当騎手 ${jockeys.length}名 を分析フィルタに適用しました`);
    },
    [showToast],
  );

  const handleAddBatchToCompare = useCallback(
    (resultIds: number[], horseNames: string[]) => {
      if (resultIds.length === 0) return;
      const merged = Array.from(new Set([...resultIds])).slice(
        0,
        MAX_COMPARE_ITEMS,
      );
      setCompareIds(merged);
      setActiveTab('compare');
      showToast(
        `${horseNames.slice(0, MAX_COMPARE_ITEMS).length}頭の最新G1実績を比較トレイへ追加しました`,
      );
    },
    [showToast],
  );

  const getBatchHorseSummaries = useCallback(
    (horseIds: number[]) => {
      const engine = engineRef.current;
      if (!engine || horseIds.length === 0) return [];
      return engine.queryBatchHorseSummaries(horseIds);
    },
    // engineTick に依存させてチャンク切替後にも追従
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [engineTick],
  );

  const getBatchJockeySummaries = useCallback(
    (jockeyIds: number[]) => {
      const engine = engineRef.current;
      if (!engine || !metadata || jockeyIds.length === 0) return [];
      return engine.queryBatchJockeySummaries(
        jockeyIds,
        filters,
        metadata.maxYear,
      );
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [filters, metadata, engineTick],
  );

  const activeProfile = useMemo(() => {
    const engine = engineRef.current;
    if (!engine || !profileTarget) return null;
    return engine.queryEntityProfile(
      profileTarget.type,
      profileTarget.name,
      profileTarget.id,
    );
    // engineTick に依存させてチャンク切替後にも追従
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profileTarget, engineTick]);

  const handleApplyProfileFilter = useCallback(
    (target: EntityProfileTarget) => {
      const entity =
        target.type === 'jockey'
          ? metadata?.jockeyEntities.find(
              (e) =>
                (target.id !== undefined && e.id === target.id) ||
                e.name === target.name,
            )
          : metadata?.horseEntities.find(
              (e) =>
                (target.id !== undefined && e.id === target.id) ||
                e.name === target.name,
            );

      setFilters((prev) => {
        if (entity) {
          const exists = prev.searchChips.some(
            (c) => c.kind === target.type && c.id === entity.id,
          );
          if (exists) return prev;
          return {
            ...prev,
            searchChips: [
              ...prev.searchChips,
              target.type === 'jockey'
                ? { kind: 'jockey', id: entity.id, label: entity.name }
                : { kind: 'horse', id: entity.id, label: entity.name },
            ],
          };
        }
        const existsKw = prev.searchChips.some(
          (c) => c.kind === 'keyword' && c.label === target.name,
        );
        if (existsKw) return prev;
        return {
          ...prev,
          searchChips: [
            ...prev.searchChips,
            { kind: 'keyword', label: target.name },
          ],
        };
      });
      setBatchMatchOpen(false);
      setActiveTab('analyze');
      setAnalyzeSubView('list');
      showToast(
        `${target.type === 'jockey' ? '騎手' : '馬'}「${target.name}」を検索フィルタに追加しました`,
      );
    },
    [metadata, showToast],
  );

  const handleCheckPwaUpdate = useCallback(async () => {
    const result = await checkPwaUpdate();
    if (result === 'update-found') {
      setUpdateBannerDismissed(false);
      showToast('新しいバージョンが見つかりました');
    } else if (result === 'up-to-date') {
      showToast('現在最新のバージョンを利用中です');
    } else {
      showToast('この環境ではオフライン更新確認に対応していません');
    }
  }, [showToast]);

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
    setSettingsSubTab('config');
    setOpenDbOnSettings(false);
    setOpenBackupOnSettings(false);
    setOpenGeminiOnSettings(true);
    setActiveTab('settings');
    window.requestAnimationFrame(() => {
      document
        .getElementById('gemini-settings')
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }, []);

  const handleGoDbSettings = useCallback(() => {
    setSettingsSubTab('config');
    setOpenGeminiOnSettings(false);
    setOpenBackupOnSettings(false);
    setOpenDbOnSettings(true);
    setActiveTab('settings');
    window.requestAnimationFrame(() => {
      document
        .getElementById('db-settings')
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }, []);

  const handleGoBackupSettings = useCallback(() => {
    setHorseMemoModal({ open: false, horseName: null });
    setHistoryModalOpen(false);
    setBatchMatchOpen(false);
    setProfileTarget(null);
    setHelpTopic(null);
    setSettingsSubTab('config');
    setOpenGeminiOnSettings(false);
    setOpenDbOnSettings(false);
    setOpenBackupOnSettings(true);
    setActiveTab('settings');
    window.requestAnimationFrame(() => {
      document
        .getElementById('backup-settings')
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }, []);

  const handleSelectTab = useCallback((tab: ActiveTab) => {
    setSettingsSubTab('config');
    setOpenGeminiOnSettings(false);
    setOpenDbOnSettings(false);
    setOpenBackupOnSettings(false);
    setActiveTab(tab);
  }, []);

  const handleSaveHorseMemo = useCallback(
    (horseName: string, memo: string, tags: string[]) => {
      const horseKey = toHorseMemoKey(horseName);
      if (!horseKey) return;
      setHorseMemos((prev) => ({
        ...prev,
        [horseKey]: {
          horseKey,
          horseName,
          memo,
          tags,
          updatedAt: new Date().toISOString(),
        },
      }));
      showToast(`「${horseName}」の馬メモを保存しました`);
    },
    [showToast],
  );

  const handleDeleteHorseMemo = useCallback(
    (horseKey: string) => {
      setHorseMemos((prev) => {
        const next = { ...prev };
        delete next[horseKey];
        return next;
      });
      showToast('馬メモを削除しました');
    },
    [showToast],
  );

  const handleApplyHistoryHash = useCallback(
    (hash: string, label: string) => {
      if (!metadata) return;
      const decoded = decodeFiltersFromHash(hash, metadata);
      setFilters(decoded.filters);
      setAnalyzeSubView(decoded.subView);
      setActiveTab('analyze');
      showToast(`条件「${label}」を復元しました`);
    },
    [metadata, showToast],
  );

  const handleSavePreset = useCallback(
    (name: string, hash: string, summary: string) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      setSearchPresets((prev) => {
        const filtered = prev.filter(
          (p) => !(p.name === trimmed && p.hash === hash),
        );
        return [
          {
            id: `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
            name: trimmed,
            hash,
            summary,
            savedAt: new Date().toISOString(),
          },
          ...filtered,
        ];
      });
      showToast(`「${trimmed}」をピン留め保存しました`);
    },
    [showToast],
  );

  const handleDeletePreset = useCallback(
    (id: string) => {
      setSearchPresets((prev) => prev.filter((p) => p.id !== id));
      showToast('ピン留め条件を削除しました');
    },
    [showToast],
  );

  const handleDeleteHistoryItem = useCallback((id: string) => {
    setSearchHistory((prev) => prev.filter((h) => h.id !== id));
  }, []);

  const handleClearHistory = useCallback(() => {
    setSearchHistory([]);
    showToast('検索履歴をクリアしました');
  }, [showToast]);

  const handleSaveBoard = useCallback((board: PredictionBoard) => {
    setPredictionBoards((prev) => ({
      ...prev,
      [board.boardId]: board,
    }));
  }, []);

  const handleDeleteBoard = useCallback(
    (boardId: string) => {
      setPredictionBoards((prev) => {
        const next = { ...prev };
        delete next[boardId];
        return next;
      });
      showToast('予想ボードを削除しました');
    },
    [showToast],
  );

  const handleImportUserBackup = useCallback(
    (payload: UserBackupPayload, mode: 'merge' | 'overwrite') => {
      const merged = mergeUserDataBundles(
        {
          horseMemos,
          searchHistory,
          searchPresets,
          predictionBoards,
        },
        payload,
        mode,
      );
      setHorseMemos(merged.horseMemos);
      setSearchHistory(merged.searchHistory);
      setSearchPresets(merged.searchPresets);
      setPredictionBoards(merged.predictionBoards);
      showToast(
        mode === 'merge'
          ? 'バックアップデータをマージ復元しました'
          : 'バックアップデータで上書き復元しました',
      );
    },
    [horseMemos, searchHistory, searchPresets, predictionBoards, showToast],
  );

  const handleOpenFeedback = useCallback(
    (category: FeedbackCategory = '追加してほしいレース') => {
      setFeedbackCategory(category);
      setFeedbackOpen(true);
    },
    [],
  );

  const handleOpenHelp = useCallback((topic: HelpTopicId = 'overview') => {
    setHelpTopic(topic);
  }, []);

  const handleJumpFromHelp = useCallback(
    (target: HelpJumpTarget) => {
      setOpenGeminiOnSettings(false);
      setOpenDbOnSettings(false);
      setOpenBackupOnSettings(false);
      setHelpTopic(null);

      if (target.openBackupSettings) {
        handleGoBackupSettings();
        return;
      }

      setSettingsSubTab(target.openReleaseNotes ? 'releases' : 'config');
      setActiveTab(target.tab);
      if (target.tab === 'analyze' && target.subView) {
        setAnalyzeSubView(target.subView);
      }

      if (target.openPredictionBoard) {
        setBatchModalInitialTab('board');
        setBatchMatchOpen(true);
      } else if (target.openBatchMatch) {
        setBatchModalInitialTab('horses');
        setBatchMatchOpen(true);
      } else if (target.openHistory) {
        setHistoryModalOpen(true);
      } else if (target.openHorseMemos) {
        setHorseMemoModal({ open: true, horseName: null });
      } else {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    },
    [handleGoBackupSettings],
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
    () => JSON.stringify({ f: filters, t: engineTick }),
    [filters, engineTick],
  );

  const conditionSummary = useMemo(() => {
    const parts: string[] = [scopeLabel];
    if (filters.grades.length > 0) {
      parts.push(
        filters.grades.map((g) => GRADE_LABELS[g] ?? `G${g}`).join('・'),
      );
    }
    if (filters.places.length > 0) {
      parts.push(
        filters.places.map((p) => PLACE_LABELS[p] ?? String(p)).join('・'),
      );
    }
    if (filters.surfaces.length > 0) {
      parts.push(
        filters.surfaces
          .map((s) => SURFACE_LABELS[s] ?? '')
          .filter(Boolean)
          .join('・'),
      );
    }
    if (filters.distanceBands.length > 0) {
      parts.push(
        filters.distanceBands
          .map((d) => DISTANCE_BAND_LABELS[d] ?? d)
          .join('・'),
      );
    }
    if (filters.year.type === 'recent3') parts.push('直近3年');
    else if (filters.year.type === 'recent5') parts.push('直近5年');
    else if (filters.year.type === 'recent10') parts.push('直近10年');
    else if (filters.year.type === 'range') {
      parts.push(`${filters.year.from ?? ''}〜${filters.year.to ?? ''}年`);
    } else if (
      filters.year.type === 'years' &&
      filters.year.years.length > 0
    ) {
      parts.push(`${filters.year.years.length}年指定`);
    }
    if (filters.frameBands.length > 0) {
      parts.push(
        filters.frameBands.map((b) => FRAME_BAND_LABELS[b] ?? b).join('・'),
      );
    }
    if (filters.runningStyles.length > 0) {
      parts.push(filters.runningStyles.join('・'));
    }
    if (filters.trackConditions.length > 0) {
      parts.push(
        filters.trackConditions
          .map((t) => TRACK_CONDITION_LABELS[t] ?? String(t))
          .join('・'),
      );
    }
    if (filters.popularityBands.length > 0) {
      parts.push(
        filters.popularityBands
          .map((p) => POPULARITY_BAND_LABELS[p] ?? p)
          .join('・'),
      );
    }

    const jockeyNames = filters.searchChips
      .filter((c) => c.kind === 'jockey')
      .map((c) => c.label);
    const horseNames = filters.searchChips
      .filter((c) => c.kind === 'horse')
      .map((c) => c.label);
    const keywords = filters.searchChips
      .filter((c) => c.kind === 'keyword')
      .map((c) => c.label);
    if (jockeyNames.length > 0) parts.push(`騎手:${jockeyNames.join('・')}`);
    if (horseNames.length > 0) parts.push(`馬:${horseNames.join('・')}`);
    if (keywords.length > 0) parts.push(`検索:${keywords.join('・')}`);

    return parts.filter(Boolean).join(' / ');
  }, [scopeLabel, filters]);

  const currentEncodedHash = useMemo(
    () => encodeFiltersToHash(filters, analyzeSubView, metadata),
    [filters, analyzeSubView, metadata],
  );

  // フィルタ条件変更時に直近8件の検索履歴を自動保存（デバウンスで連打ノイズを抑制）
  useEffect(() => {
    if (!metadata || !urlHydratedRef.current) return;
    if (!currentEncodedHash) return;
    const timer = window.setTimeout(() => {
      setSearchHistory((prev) =>
        recordSearchHistoryEntry(prev, currentEncodedHash, conditionSummary),
      );
    }, 900);
    return () => window.clearTimeout(timer);
  }, [currentEncodedHash, conditionSummary, metadata]);

  const userDataBundle = useMemo(
    () => ({
      horseMemos,
      searchHistory,
      searchPresets,
      predictionBoards,
    }),
    [horseMemos, searchHistory, searchPresets, predictionBoards],
  );

  const defaultBoardTitle = useMemo(() => {
    const yr = metadata?.maxYear || new Date().getFullYear();
    return selectedRaceStat
      ? `${yr} ${selectedRaceStat.raceName}`
      : `${yr} 週末G1予想`;
  }, [metadata?.maxYear, selectedRaceStat]);

  const jockeyBatchScopeLabel = useMemo(() => {
    const parts: string[] = [scopeLabel];
    if (filters.places.length > 0) {
      parts.push(
        filters.places.map((p) => PLACE_LABELS[p] ?? String(p)).join('・'),
      );
    }
    if (filters.surfaces.length > 0) {
      parts.push(
        filters.surfaces
          .map((s) => SURFACE_LABELS[s] ?? '')
          .filter(Boolean)
          .join('・'),
      );
    }
    if (filters.distanceBands.length > 0) {
      parts.push(
        filters.distanceBands
          .map((d) => DISTANCE_BAND_LABELS[d] ?? d)
          .join('・'),
      );
    }
    if (filters.trackConditions.length > 0) {
      parts.push(
        filters.trackConditions
          .map((t) => TRACK_CONDITION_LABELS[t] ?? String(t))
          .join('・'),
      );
    }
    return parts.filter(Boolean).join(' / ');
  }, [scopeLabel, filters]);

  const macroTrends = useMemo<MacroTrendData>(() => {
    const engine = engineRef.current;
    if (!engine || !metadata || analyzeSubView !== 'trends') {
      return EMPTY_MACRO_TRENDS;
    }
    return engine.queryMacroTrends(filters, metadata.maxYear);
  }, [filters, metadata, engineTick, analyzeSubView]);

  const raceTimeline = useMemo<RaceTimelineEdition[]>(() => {
    const engine = engineRef.current;
    if (
      !engine ||
      !metadata ||
      analyzeSubView !== 'trends' ||
      filters.raceNameId === null
    ) {
      return [];
    }
    return engine.queryRaceTimeline(
      filters.raceNameId,
      filters.year,
      metadata.maxYear,
    );
  }, [filters.raceNameId, filters.year, metadata, engineTick, analyzeSubView]);

  const handleRunMacroAnalysis = useCallback(async () => {
    const engine = engineRef.current;
    if (!engine || !metadata || !geminiConfig.apiKey.trim()) return;
    const latestTrends = engine.queryMacroTrends(filters, metadata.maxYear);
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
    filters,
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
            {/* オフライン動作中インジケータ */}
            {!pwaStatus.online && (
              <div
                role="status"
                className="flex items-center justify-center gap-1.5 border-b border-amber-300/80 bg-amber-50 px-3 py-1.5 text-[11px] font-semibold text-amber-900 dark:border-amber-500/35 dark:bg-amber-950/60 dark:text-amber-200"
              >
                <WifiOff className="h-3.5 w-3.5 shrink-0" />
                <span>オフライン動作中（端末キャッシュで検索・予想OK）</span>
              </div>
            )}

            {/* Service Worker 新バージョン更新案内バナー */}
            {pwaStatus.updateAvailable && !updateBannerDismissed && (
              <div
                role="status"
                className="flex items-center justify-between gap-2 border-b border-violet-300 bg-violet-50 px-3 py-2 text-[11px] text-violet-950 dark:border-violet-500/40 dark:bg-violet-950/70 dark:text-violet-100"
              >
                <div className="flex min-w-0 items-center gap-1.5 font-bold">
                  <Sparkles className="h-3.5 w-3.5 shrink-0 text-violet-600 dark:text-violet-300" />
                  <span className="truncate">
                    新しいバージョンの Keiba Lab があります
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={applyPwaUpdate}
                    className="rounded-lg bg-violet-600 px-2.5 py-1 text-[10.5px] font-bold text-white transition hover:bg-violet-700 active:scale-95 dark:bg-violet-500 dark:text-slate-950"
                  >
                    今すぐ更新
                  </button>
                  <button
                    type="button"
                    onClick={() => setUpdateBannerDismissed(true)}
                    aria-label="更新案内を閉じる"
                    className="flex h-6 w-6 items-center justify-center rounded-md text-violet-600 hover:bg-violet-100 dark:text-violet-300 dark:hover:bg-violet-900/60"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}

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
                  jockeyEntities={metadata.jockeyEntities}
                  horseEntities={metadata.horseEntities}
                  filters={filters}
                  activeFilterCount={activeFilterCount}
                  compareIds={compareIds}
                  hasMore={rows.length < stats.total}
                  subView={analyzeSubView}
                  macroTrends={macroTrends}
                  raceTimeline={raceTimeline}
                  conditionSummary={conditionSummary}
                  conditionSignature={macroConditionSig}
                  geminiConfig={geminiConfig}
                  macroAnalyzing={macroAnalyzing}
                  macroResult={macroResult}
                  macroAnalyzedSig={macroAnalyzedSig}
                  macroError={macroError}
                  horseMemos={horseMemos}
                  savedHistoryBadgeCount={
                    searchHistory.length + searchPresets.length
                  }
                  onChangeSubView={setAnalyzeSubView}
                  onRunMacroAnalysis={() => void handleRunMacroAnalysis()}
                  onGoGeminiSettings={handleGoGeminiSettings}
                  onLoadMore={handleLoadMore}
                  onChangeFilters={setFilters}
                  onResetFilters={handleResetFilters}
                  onOpenRacePicker={() => setRacePickerOpen(true)}
                  onClearRaceFilter={() => handleSelectRace(null)}
                  onToggleCompare={handleToggleCompare}
                  onOpenProfile={setProfileTarget}
                  onOpenHorseMemo={(horseName) =>
                    setHorseMemoModal({ open: true, horseName })
                  }
                  onOpenHistory={() => setHistoryModalOpen(true)}
                  onOpenFeedback={handleOpenFeedback}
                  onOpenHelp={handleOpenHelp}
                  onOpenBatchMatch={() => {
                    setBatchModalInitialTab('horses');
                    setBatchMatchOpen(true);
                  }}
                  onCopyShareUrl={() => void handleCopyShareUrl()}
                />
              )}

              {activeTab === 'compare' && (
                <CompareTab
                  items={compareItems}
                  missingCount={missingCompareCount}
                  horseMemos={horseMemos}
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
                  onOpenProfile={setProfileTarget}
                  onOpenHorseMemo={(horseName) =>
                    setHorseMemoModal({ open: true, horseName })
                  }
                  onOpenHelp={handleOpenHelp}
                  onOpenBatchMatch={() => {
                    setBatchModalInitialTab('horses');
                    setBatchMatchOpen(true);
                  }}
                />
              )}

              {activeTab === 'links' && (
                <LinksTab
                  onOpenFeedback={handleOpenFeedback}
                  onOpenHelp={handleOpenHelp}
                />
              )}

              {activeTab === 'settings' && (
                <SettingsTab
                  metadata={metadata}
                  themePreference={themePreference}
                  resolvedTheme={resolvedTheme}
                  geminiConfig={geminiConfig}
                  userData={userDataBundle}
                  pwaStatus={pwaStatus}
                  defaultSubTab={settingsSubTab}
                  defaultOpenGemini={openGeminiOnSettings}
                  defaultOpenDb={openDbOnSettings}
                  defaultOpenBackup={openBackupOnSettings}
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
                  onImportUserBackup={handleImportUserBackup}
                  onCheckPwaUpdate={handleCheckPwaUpdate}
                  onApplyPwaUpdate={applyPwaUpdate}
                  onOpenHorseMemoList={() =>
                    setHorseMemoModal({ open: true, horseName: null })
                  }
                  onOpenSearchHistory={() => setHistoryModalOpen(true)}
                  onOpenPredictionBoard={() => {
                    setBatchModalInitialTab('board');
                    setBatchMatchOpen(true);
                  }}
                  onOpenFeedback={handleOpenFeedback}
                  onOpenHelp={handleOpenHelp}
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

            <Suspense fallback={null}>
              {feedbackOpen && (
                <FeedbackModal
                  open={feedbackOpen}
                  initialCategory={feedbackCategory}
                  dbVersion={metadata.version}
                  theme={resolvedTheme}
                  appState={{
                    tab: activeTab,
                    activeFilterCount,
                    hasSearchQuery: filters.searchChips.length > 0,
                    compareCount: compareItems.length,
                    hasGeminiApiKey: geminiConfig.apiKey.trim().length > 0,
                  }}
                  onClose={() => setFeedbackOpen(false)}
                  onSubmitted={() =>
                    showToast('フィードバックを送信しました！ありがとうございます')
                  }
                />
              )}

              {racePickerOpen && (
                <RacePickerModal
                  open={racePickerOpen}
                  raceStats={metadata.raceStats}
                  totalRecords={metadata.totalRecords}
                  totalEditions={metadata.editionCount}
                  selectedRaceNameId={filters.raceNameId}
                  onSelect={handleSelectRace}
                  onClose={() => setRacePickerOpen(false)}
                />
              )}

              {batchMatchOpen && (
                <BatchMatchModal
                  open={batchMatchOpen}
                  initialTab={batchModalInitialTab}
                  defaultBoardTitle={defaultBoardTitle}
                  jockeyScopeLabel={jockeyBatchScopeLabel}
                  horseEntities={metadata.horseEntities}
                  jockeyEntities={metadata.jockeyEntities}
                  horseMemos={horseMemos}
                  predictionBoards={predictionBoards}
                  getHorseSummaries={getBatchHorseSummaries}
                  getJockeySummaries={getBatchJockeySummaries}
                  onApplyHorseFilter={handleApplyBatchHorses}
                  onApplyJockeyFilter={handleApplyBatchJockeys}
                  onAddToCompare={handleAddBatchToCompare}
                  onSaveBoard={handleSaveBoard}
                  onDeleteBoard={handleDeleteBoard}
                  onOpenProfile={setProfileTarget}
                  onOpenHorseMemo={(horseName) =>
                    setHorseMemoModal({ open: true, horseName })
                  }
                  onGoBackupSettings={handleGoBackupSettings}
                  onOpenHelp={handleOpenHelp}
                  onClose={() => setBatchMatchOpen(false)}
                />
              )}

              {historyModalOpen && (
                <SearchHistoryModal
                  open={historyModalOpen}
                  currentHash={currentEncodedHash}
                  currentSummary={conditionSummary}
                  history={searchHistory}
                  presets={searchPresets}
                  onApplyHash={handleApplyHistoryHash}
                  onSavePreset={handleSavePreset}
                  onDeletePreset={handleDeletePreset}
                  onDeleteHistoryItem={handleDeleteHistoryItem}
                  onClearHistory={handleClearHistory}
                  onGoBackupSettings={handleGoBackupSettings}
                  onOpenHelp={handleOpenHelp}
                  onClose={() => setHistoryModalOpen(false)}
                />
              )}

              {horseMemoModal.open && (
                <HorseMemoModal
                  open={horseMemoModal.open}
                  targetHorseName={horseMemoModal.horseName}
                  horseMemos={horseMemos}
                  onSelectHorse={(horseName) =>
                    setHorseMemoModal((prev) => ({ ...prev, horseName }))
                  }
                  onSaveMemo={handleSaveHorseMemo}
                  onDeleteMemo={handleDeleteHorseMemo}
                  onGoBackupSettings={handleGoBackupSettings}
                  onOpenHelp={handleOpenHelp}
                  onClose={() =>
                    setHorseMemoModal({ open: false, horseName: null })
                  }
                />
              )}

              {activeProfile && (
                <EntityProfileModal
                  profile={activeProfile}
                  horseMemos={horseMemos}
                  compareIds={compareIds}
                  isTrayFull={compareIds.length >= MAX_COMPARE_ITEMS}
                  onSaveHorseMemo={handleSaveHorseMemo}
                  onDeleteHorseMemo={handleDeleteHorseMemo}
                  onToggleCompare={handleToggleCompare}
                  onApplyFilter={handleApplyProfileFilter}
                  onSelectEntity={setProfileTarget}
                  onOpenHelp={handleOpenHelp}
                  onClose={() => setProfileTarget(null)}
                />
              )}

              {helpTopic && (
                <HelpGuideModal
                  topic={helpTopic}
                  activeTab={activeTab}
                  onSelectTopic={setHelpTopic}
                  onClose={() => setHelpTopic(null)}
                  onJump={handleJumpFromHelp}
                />
              )}
            </Suspense>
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
