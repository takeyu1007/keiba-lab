import { lazy, Suspense, useEffect, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  CloudDownload,
  CloudUpload,
  Database,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  HardDrive,
  HelpCircle,
  Info,
  KeyRound,
  Layers,
  LayoutGrid,
  Loader2,
  Lock,
  Map as MapIcon,
  MessageSquarePlus,
  Moon,
  Palette,
  PlugZap,
  RefreshCw,
  Save,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  StickyNote,
  Sun,
  Trash2,
  Upload,
  Wifi,
  WifiOff,
} from 'lucide-react';
import type { DbMetadata } from '../types/keiba';
import type { ResolvedTheme, ThemePreference } from '../lib/theme';
import {
  DEFAULT_GEMINI_MODEL,
  GEMINI_MODEL_PRESETS,
  listAvailableGeminiModels,
  testGeminiConnection,
  type AvailableGeminiModel,
  type GeminiConfig,
} from '../lib/gemini';
import type { FeedbackCategory } from '../lib/feedback';
import {
  FREE_TIER_ASSURANCE_POINTS,
  GEMINI_OFFICIAL_LINKS,
  type HelpTopicId,
} from '../lib/helpGuide';
import { formatFileSize } from '../lib/format';
import { resolveAssetUrl } from '../lib/db';
import {
  buildUserBackupPayload,
  validateUserBackupPayload,
  type UserBackupPayload,
  type UserDataBundle,
} from '../lib/userStore';
import {
  loadEncryptedCloudBackup,
  saveEncryptedCloudBackup,
} from '../lib/cryptoSync';
import type { PwaRuntimeStatus } from '../lib/pwa';
import {
  APP_VERSION,
  RELEASE_NOTES,
  type ReleaseChangeTag,
} from '../lib/releaseNotes';
import { HelpIconButton } from './HelpIconButton';
import { DataLossNoticeBox } from './DataLossNoticeBox';

const ApiKeyGuideModal = lazy(() =>
  import('./ApiKeyGuideModal').then((m) => ({ default: m.ApiKeyGuideModal })),
);

export type SettingsSubTab = 'config' | 'releases';

interface SettingsTabProps {
  metadata: DbMetadata;
  themePreference: ThemePreference;
  resolvedTheme: ResolvedTheme;
  geminiConfig: GeminiConfig;
  userData: UserDataBundle;
  pwaStatus: PwaRuntimeStatus;
  defaultSubTab?: SettingsSubTab;
  defaultOpenGemini?: boolean;
  defaultOpenDb?: boolean;
  defaultOpenBackup?: boolean;
  reloading: boolean;
  togglingChunkId: string | null;
  onChangeTheme: (pref: ThemePreference) => void;
  onSaveGeminiApiKey: (apiKey: string) => void;
  onClearGeminiApiKey: () => void;
  onChangeGeminiModel: (model: string) => void;
  onReloadDb: () => void;
  onClearCacheAndReload: () => void;
  onToggleChunk: (chunkId: string, enabled: boolean) => void;
  onImportUserBackup: (
    payload: UserBackupPayload,
    mode: 'merge' | 'overwrite',
  ) => void;
  onCheckPwaUpdate: () => Promise<void>;
  onApplyPwaUpdate: () => void;
  onOpenHorseMemoList: () => void;
  onOpenSearchHistory: () => void;
  onOpenPredictionBoard: () => void;
  onOpenFeedback: (category?: FeedbackCategory) => void;
  onOpenHelp: (topic: HelpTopicId) => void;
}

const MANUAL_THEME_OPTIONS: {
  value: 'light' | 'dark';
  label: string;
  icon: typeof Sun;
}[] = [
  { value: 'light', label: 'ライト', icon: Sun },
  { value: 'dark', label: 'ダーク', icon: Moon },
];

type ConnectionTestState =
  | { status: 'idle' }
  | { status: 'testing' }
  | { status: 'success'; elapsedMs: number; model: string }
  | { status: 'error'; message: string };

type ModelListState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'loaded'; models: AvailableGeminiModel[] }
  | { status: 'error'; message: string };

export function SettingsTab({
  metadata,
  themePreference,
  resolvedTheme,
  geminiConfig,
  userData,
  pwaStatus,
  defaultSubTab = 'config',
  defaultOpenGemini = false,
  defaultOpenDb = false,
  defaultOpenBackup = false,
  reloading,
  togglingChunkId,
  onChangeTheme,
  onSaveGeminiApiKey,
  onClearGeminiApiKey,
  onChangeGeminiModel,
  onReloadDb,
  onClearCacheAndReload,
  onToggleChunk,
  onImportUserBackup,
  onCheckPwaUpdate,
  onApplyPwaUpdate,
  onOpenHorseMemoList,
  onOpenSearchHistory,
  onOpenPredictionBoard,
  onOpenFeedback,
  onOpenHelp,
}: SettingsTabProps) {
  const hasSavedKey = geminiConfig.apiKey.trim().length > 0;
  const [settingsSubTab, setSettingsSubTab] =
    useState<SettingsSubTab>(defaultSubTab);
  const [checkingPwaUpdate, setCheckingPwaUpdate] = useState(false);

  useEffect(() => {
    setSettingsSubTab(defaultSubTab);
  }, [defaultSubTab]);

  // 各設定セクションの折りたたみ状態（未設定のGemini API、または直接遷移時のみ自動展開）
  const [themeOpen, setThemeOpen] = useState(false);
  const [geminiOpen, setGeminiOpen] = useState(
    () => defaultOpenGemini || !hasSavedKey,
  );
  const [backupOpen, setBackupOpen] = useState(() => defaultOpenBackup);
  const [dbOpen, setDbOpen] = useState(() => defaultOpenDb);
  const [raceListOpen, setRaceListOpen] = useState(false);

  // マイデータ バックアップ・暗号化同期UI状態
  const [restoreMode, setRestoreMode] = useState<'merge' | 'overwrite'>('merge');
  const [syncPassphrase, setSyncPassphrase] = useState('');
  const [maskPassphrase, setMaskPassphrase] = useState(false);
  const [syncBusy, setSyncBusy] = useState<'save' | 'load' | null>(null);
  const [syncStatus, setSyncStatus] = useState<
    { type: 'ok' | 'error'; message: string } | null
  >(null);

  // 保存済みキーは平文・初期値に出さず、新規入力／上書き入力専用とする
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [keyEditorOpen, setKeyEditorOpen] = useState(false);

  const isPresetModel = (modelId: string) =>
    GEMINI_MODEL_PRESETS.some((p) => p.id === modelId);

  const isCustomModelActive = !isPresetModel(geminiConfig.model);
  const [advancedModelOpen, setAdvancedModelOpen] = useState(
    () => !isPresetModel(geminiConfig.model),
  );
  const [modelListState, setModelListState] = useState<ModelListState>({
    status: 'idle',
  });
  const [testState, setTestState] = useState<ConnectionTestState>({
    status: 'idle',
  });
  const [guideOpen, setGuideOpen] = useState(false);
  const [freeInfoOpen, setFreeInfoOpen] = useState(false);
  const [visualGuideOpen, setVisualGuideOpen] = useState(false);

  const loadedChunks = metadata.chunks.filter((c) => c.loaded);
  const allFromCache =
    metadata.masterSource === 'indexeddb' &&
    loadedChunks.every((c) => c.source === 'indexeddb');

  const generatedLabel = metadata.generatedAt
    ? new Date(metadata.generatedAt).toLocaleString('ja-JP')
    : '-';

  const effectiveModel = geminiConfig.model || DEFAULT_GEMINI_MODEL;

  const candidateKey = apiKeyInput.trim();

  const handleSaveKeyClick = () => {
    if (!candidateKey) return;
    onSaveGeminiApiKey(candidateKey);
    setApiKeyInput('');
    setKeyEditorOpen(false);
    setGuideOpen(false);
    setTestState({ status: 'idle' });
  };

  const handleClearKeyClick = () => {
    setApiKeyInput('');
    setKeyEditorOpen(false);
    setTestState({ status: 'idle' });
    setModelListState({ status: 'idle' });
    onClearGeminiApiKey();
  };

  const handleSelectModel = (modelId: string) => {
    setTestState({ status: 'idle' });
    onChangeGeminiModel(modelId);
  };

  const handleFetchAvailableModels = async () => {
    const keyToUse = candidateKey || geminiConfig.apiKey;
    if (!keyToUse) {
      setModelListState({
        status: 'error',
        message: '先に Gemini APIキーを入力または保存してください。',
      });
      return;
    }

    setModelListState({ status: 'loading' });
    try {
      const models = await listAvailableGeminiModels(keyToUse);
      setModelListState({ status: 'loaded', models });
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'モデル一覧の取得に失敗しました。';
      setModelListState({ status: 'error', message });
    }
  };

  const handleRunConnectionTest = async () => {
    const keyToTest = candidateKey || geminiConfig.apiKey;
    if (!keyToTest) {
      setTestState({
        status: 'error',
        message: '先に Gemini APIキーを入力または保存してください。',
      });
      return;
    }

    setTestState({ status: 'testing' });
    try {
      const result = await testGeminiConnection(keyToTest, effectiveModel);
      setTestState({
        status: 'success',
        elapsedMs: result.elapsedMs,
        model: result.model,
      });
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : '接続テスト中に予期しないエラーが発生しました。';
      setTestState({ status: 'error', message });
    }
  };

  const themeSummary =
    (resolvedTheme === 'dark' ? 'ダーク' : 'ライト') +
    (themePreference === 'system' ? '（端末追従）' : '');

  const horseMemoCount = Object.keys(userData.horseMemos).length;
  const boardCount = Object.keys(userData.predictionBoards).length;
  const historyPresetCount =
    userData.searchHistory.length + userData.searchPresets.length;
  const hasAnyLocalUserData =
    horseMemoCount > 0 || boardCount > 0 || historyPresetCount > 0;

  const restoreModeSummaryLabel =
    restoreMode === 'merge' ? '既存データを残して追加' : 'すべて入れ替え（上書き）';

  const confirmOverwriteIfNeeded = (): boolean => {
    if (restoreMode !== 'overwrite' || !hasAnyLocalUserData) return true;
    return window.confirm(
      `「すべて入れ替え（上書き）」が選ばれています。\n\n現在この端末に保存されているデータ（馬メモ${horseMemoCount}件・予想ボード${boardCount}件・履歴/保存${historyPresetCount}件）はすべて消去され、復元データの内容に置き換わります。\n\nよろしいですか？（いまのデータを残したい場合は「キャンセル」して「残して追加」を選んでください）`,
    );
  };

  const handleExportJson = () => {
    const payload = buildUserBackupPayload(userData);
    const json = JSON.stringify(payload, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const d = new Date();
    const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
    const a = document.createElement('a');
    a.href = url;
    a.download = `keibalab-backup-${ymd}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setSyncStatus({
      type: 'ok',
      message: `JSONファイル（馬メモ${horseMemoCount}件・ボード${boardCount}件）を保存しました。`,
    });
  };

  const handleImportJsonFile = async (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as unknown;
      const valid = validateUserBackupPayload(parsed);
      if (!confirmOverwriteIfNeeded()) return;
      onImportUserBackup(valid, restoreMode);
      setSyncStatus({
        type: 'ok',
        message: `JSONファイルから復元しました（${restoreModeSummaryLabel}）。`,
      });
    } catch (err) {
      setSyncStatus({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'JSONファイルの読み込みに失敗しました。',
      });
    }
  };

  const handleCloudSave = async () => {
    if (syncPassphrase.trim().length < 4) {
      setSyncStatus({
        type: 'error',
        message: '合言葉は4文字以上で入力してください。',
      });
      return;
    }
    setSyncBusy('save');
    setSyncStatus(null);
    try {
      const payload = buildUserBackupPayload(userData);
      const res = await saveEncryptedCloudBackup(payload, syncPassphrase);
      setSyncStatus({
        type: 'ok',
        message: `端末内でAES-256-GCM暗号化し、クラウドへ保存しました（${(res.sizeChars / 1024).toFixed(1)}KB）。`,
      });
    } catch (err) {
      setSyncStatus({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'クラウド保存中にエラーが発生しました。',
      });
    } finally {
      setSyncBusy(null);
    }
  };

  const handleCloudLoad = async () => {
    if (syncPassphrase.trim().length < 4) {
      setSyncStatus({
        type: 'error',
        message: '合言葉は4文字以上で入力してください。',
      });
      return;
    }
    setSyncBusy('load');
    setSyncStatus(null);
    try {
      const loaded = await loadEncryptedCloudBackup(syncPassphrase);
      if (!loaded) {
        setSyncStatus({
          type: 'error',
          message:
            'この合言葉に対応するバックアップが見つかりませんでした。',
        });
        return;
      }
      if (!confirmOverwriteIfNeeded()) return;
      onImportUserBackup(loaded.payload, restoreMode);
      setSyncStatus({
        type: 'ok',
        message: `クラウドから復号・復元しました（${restoreModeSummaryLabel}）。`,
      });
    } catch (err) {
      setSyncStatus({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'クラウド復元中にエラーが発生しました。',
      });
    } finally {
      setSyncBusy(null);
    }
  };

  const raceSummaryLabel = (() => {
    if (metadata.raceNames.length === 0) return 'チャンク未選択';
    if (metadata.raceStats.length === 1) {
      const only = metadata.raceStats[0];
      return `${only.raceName}（${only.gradeLabel}・${metadata.editionCount}開催）`;
    }
    if (metadata.gradeSummaries.length > 0) {
      const breakdown = metadata.gradeSummaries
        .map((g) => `${g.gradeLabel}: ${g.raceNameCount}`)
        .join(' / ');
      return `全${metadata.raceNames.length}レース（${breakdown}）・${metadata.editionCount}開催`;
    }
    return `全${metadata.raceNames.length}レース（${metadata.editionCount}開催）`;
  })();

  return (
    <div className="flex flex-col pb-24">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 px-3 py-3 backdrop-blur-md safe-top dark:border-slate-800/90 dark:bg-slate-950/92">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Settings className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            <h1 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              設定・データ管理
            </h1>
          </div>
          <HelpIconButton
            size="header"
            label="サイトマップ・使い方ガイドを開く"
            onClick={() => onOpenHelp('overview')}
          />
        </div>

        {/* サブタブ切替：設定・管理 / リリースノート */}
        <div
          role="tablist"
          aria-label="設定サブタブ"
          className="mt-2.5 grid grid-cols-2 gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-900"
        >
          <button
            type="button"
            role="tab"
            aria-selected={settingsSubTab === 'config'}
            onClick={() => setSettingsSubTab('config')}
            className={`flex h-8 items-center justify-center gap-1.5 rounded-lg text-xs font-bold transition ${
              settingsSubTab === 'config'
                ? 'bg-white text-emerald-700 shadow-2xs dark:bg-slate-800 dark:text-emerald-300'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            <Settings className="h-3.5 w-3.5" />
            <span>設定・管理</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={settingsSubTab === 'releases'}
            onClick={() => setSettingsSubTab('releases')}
            className={`flex h-8 items-center justify-center gap-1.5 rounded-lg text-xs font-bold transition ${
              settingsSubTab === 'releases'
                ? 'bg-white text-violet-700 shadow-2xs dark:bg-slate-800 dark:text-violet-300'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>リリースノート</span>
            <span className="rounded-full bg-violet-100 px-1.5 py-0.2 font-mono text-[9.5px] font-bold text-violet-700 dark:bg-violet-500/20 dark:text-violet-300">
              {APP_VERSION}
            </span>
          </button>
        </div>
      </header>

      {settingsSubTab === 'releases' ? (
        <ReleaseNotesView
          dbVersion={metadata.version}
          pwaStatus={pwaStatus}
          checkingUpdate={checkingPwaUpdate}
          onCheckUpdate={async () => {
            setCheckingPwaUpdate(true);
            try {
              await onCheckPwaUpdate();
            } finally {
              setCheckingPwaUpdate(false);
            }
          }}
          onApplyUpdate={onApplyPwaUpdate}
          onOpenFeedback={onOpenFeedback}
        />
      ) : (
      <div className="space-y-3 px-3 pt-3">
        {/* 常設（折りたたまない）：アプリ全体マップ・使い方ガイド */}
        <section className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs dark:border-slate-800 dark:bg-slate-900/80 dark:shadow-none">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30">
              <MapIcon className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <h2 className="text-xs font-bold text-slate-900 dark:text-slate-100">
                サイトマップ・使い方ガイド
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                全機能の一覧・画面ジャンプ・指標や用語の解説
              </p>
            </div>
          </div>

          <div className="mt-2.5 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onOpenHelp('overview')}
              className="flex h-9 items-center justify-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 text-xs font-bold text-emerald-800 transition hover:bg-emerald-100 active:scale-[0.99] dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-200"
            >
              <MapIcon className="h-3.5 w-3.5" />
              <span>全体マップ</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenHelp('glossary')}
              className="flex h-9 items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 active:scale-[0.99] dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200"
            >
              <BookOpen className="h-3.5 w-3.5" />
              <span>用語・計算式</span>
            </button>
          </div>
        </section>

        {/* 常設（折りたたまない）：ご意見・要望を送る */}
        <section className="rounded-2xl border border-emerald-300/80 bg-gradient-to-br from-emerald-50/90 via-white to-white p-4 shadow-2xs dark:border-emerald-500/35 dark:from-emerald-950/35 dark:via-slate-900/90 dark:to-slate-900/80 dark:shadow-none">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-600 text-white shadow-2xs dark:bg-emerald-500 dark:text-slate-950">
              <MessageSquarePlus className="h-4 w-4" />
            </span>
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              ご意見・要望を送る
            </h2>
          </div>

          <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
            追加してほしいレースや機能のご要望、使いにくい点などがあれば気軽にお送りください（ログイン不要・匿名OK）。
          </p>

          <button
            type="button"
            onClick={() => onOpenFeedback('追加してほしいレース')}
            className="mt-3 flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 text-xs font-bold text-white shadow-xs transition hover:bg-emerald-700 active:scale-[0.99] dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
          >
            <MessageSquarePlus className="h-4 w-4" />
            <span>ご意見・要望フォームを開く</span>
          </button>
        </section>

        {/* 折りたたみ ①：表示テーマ */}
        <CollapsibleCard
          icon={<Palette className="h-4 w-4" />}
          iconBoxClass="bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-400 dark:ring-emerald-500/30"
          title="表示テーマ"
          summary={themeSummary}
          open={themeOpen}
          onToggle={() => setThemeOpen((prev) => !prev)}
        >
          <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
            屋外の競馬場など明るい場所ではライト、夜間はダークが見やすくおすすめです。
          </p>

          <div
            role="radiogroup"
            aria-label="カラーテーマ選択"
            className={`mt-2.5 grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1 transition-opacity dark:bg-slate-950/80 ${
              themePreference === 'system' ? 'opacity-50' : 'opacity-100'
            }`}
          >
            {MANUAL_THEME_OPTIONS.map((opt) => {
              const Icon = opt.icon;
              const isSystem = themePreference === 'system';
              const active = resolvedTheme === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  aria-disabled={isSystem}
                  onClick={() => onChangeTheme(opt.value)}
                  className={`flex h-10 items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-semibold transition active:scale-[0.98] ${
                    active
                      ? 'bg-white text-emerald-700 shadow-xs ring-1 ring-emerald-300 dark:bg-emerald-500/20 dark:text-emerald-200 dark:ring-emerald-400/50'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>

          <label className="mt-2.5 flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 transition hover:border-slate-300 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-300 dark:hover:border-slate-700">
            <input
              type="checkbox"
              checked={themePreference === 'system'}
              onChange={(e) =>
                onChangeTheme(e.target.checked ? 'system' : resolvedTheme)
              }
              className="h-4 w-4 rounded border-slate-400 accent-emerald-600 dark:border-slate-600 dark:bg-slate-900 dark:accent-emerald-500"
            />
            <span>端末のテーマ設定に合わせる</span>
          </label>
        </CollapsibleCard>

        {/* 折りたたみ ②：Gemini API 設定 */}
        <CollapsibleCard
          id="gemini-settings"
          icon={<KeyRound className="h-4 w-4" />}
          iconBoxClass="bg-violet-50 text-violet-700 ring-violet-200 dark:bg-violet-500/15 dark:text-violet-300 dark:ring-violet-500/30"
          title="Gemini API 設定"
          summary={hasSavedKey ? `設定済み・${geminiConfig.model}` : '未設定'}
          summaryTone={hasSavedKey ? 'emerald' : 'amber'}
          open={geminiOpen}
          onToggle={() => setGeminiOpen((prev) => !prev)}
        >
          {/* APIキー設定領域: 保存済み時は安心ガイド含めすべて自動折りたたみ＆平文表示なし */}
          {hasSavedKey ? (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2.5 dark:border-emerald-500/35 dark:bg-emerald-500/10">
                <div className="flex items-center gap-2 text-xs font-bold text-emerald-800 dark:text-emerald-200">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  <span>APIキー設定済み</span>
                </div>
                <button
                  type="button"
                  onClick={() => setKeyEditorOpen((prev) => !prev)}
                  aria-expanded={keyEditorOpen}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition hover:bg-slate-50 active:scale-95 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <span>キーを変更・削除</span>
                  {keyEditorOpen ? (
                    <ChevronUp className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>

              {keyEditorOpen && (
                <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/80 p-3 dark:border-slate-800 dark:bg-slate-950/60">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    セキュリティ保護のため現在のキーは表示されません。変更する場合は新しいキーを入力して上書きしてください。
                  </p>
                  <input
                    type="password"
                    value={apiKeyInput}
                    onChange={(e) => {
                      setApiKeyInput(e.target.value);
                      setTestState({ status: 'idle' });
                    }}
                    placeholder="新しいAPIキー（AIza... / AQ....）を入力"
                    aria-label="新しいGemini APIキー"
                    autoComplete="off"
                    spellCheck={false}
                    className="h-11 w-full rounded-xl border border-slate-300 bg-white px-3 font-mono text-base text-slate-900 placeholder:font-sans placeholder:text-sm placeholder:text-slate-400 focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={handleSaveKeyClick}
                      disabled={candidateKey.length === 0}
                      className="flex h-10 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 text-xs font-semibold text-white transition hover:bg-emerald-700 active:scale-[0.99] disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400 dark:disabled:bg-slate-800 dark:disabled:text-slate-500"
                    >
                      <Save className="h-3.5 w-3.5" />
                      <span>上書き保存</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleClearKeyClick}
                      className="flex h-10 items-center justify-center gap-1.5 rounded-xl border border-rose-300 bg-rose-50 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 active:scale-[0.99] dark:border-rose-500/40 dark:bg-rose-500/10 dark:text-rose-300 dark:hover:bg-rose-500/15"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>キーを削除</span>
                    </button>
                  </div>

                  <ApiKeyGuideAccordion
                    open={guideOpen}
                    onToggle={() => setGuideOpen((prev) => !prev)}
                    onOpenVisualGuide={() => setVisualGuideOpen(true)}
                  />

                  <FreeTierAssuranceAccordion
                    open={freeInfoOpen}
                    onToggle={() => setFreeInfoOpen((prev) => !prev)}
                  />
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-2.5">
              {/* 1. 一番上：Gemini APIキー入力＆保存 */}
              <div className="space-y-2">
                <label
                  htmlFor="gemini-api-key-input"
                  className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300"
                >
                  Gemini APIキー
                </label>
                <input
                  id="gemini-api-key-input"
                  type="password"
                  value={apiKeyInput}
                  onChange={(e) => {
                    setApiKeyInput(e.target.value);
                    setTestState({ status: 'idle' });
                  }}
                  placeholder="AIza... / AQ...."
                  autoComplete="off"
                  spellCheck={false}
                  className="h-11 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 font-mono text-base text-slate-900 placeholder:font-sans placeholder:text-sm placeholder:text-slate-400 focus:border-violet-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-violet-500/20 dark:border-slate-700 dark:bg-slate-950/90 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-slate-950"
                />

                <button
                  type="button"
                  onClick={handleSaveKeyClick}
                  disabled={candidateKey.length === 0}
                  className="flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 text-xs font-semibold text-white transition hover:bg-emerald-700 active:scale-[0.99] disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400 dark:disabled:bg-slate-800 dark:disabled:text-slate-500"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>APIキーを保存する</span>
                </button>

                <p className="text-[10.5px] leading-relaxed text-slate-500 dark:text-slate-400">
                  キーはこの端末のブラウザ内（
                  <code className="rounded bg-slate-100 px-1 py-0.5 text-[10px] text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                    localStorage
                  </code>
                  ）のみに保存され、Google Gemini API へ直接通信します。
                </p>
              </div>

              {/* 2. APIキーの取得方法（折りたたみ） */}
              <ApiKeyGuideAccordion
                open={guideOpen}
                onToggle={() => setGuideOpen((prev) => !prev)}
                onOpenVisualGuide={() => setVisualGuideOpen(true)}
              />

              {/* 3. 無料枠で安心・勝手に課金されない根拠（折りたたみ） */}
              <FreeTierAssuranceAccordion
                open={freeInfoOpen}
                onToggle={() => setFreeInfoOpen((prev) => !prev)}
              />
            </div>
          )}

          {/* 使用モデル選択（2択タブ ＋ 折りたたみ上級者設定でAPI実在モデル一覧取得） */}
          <div className="mt-4 space-y-2.5 border-t border-slate-200 pt-3.5 dark:border-slate-800">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                AIの動作モード
              </span>
              <code className="max-w-[60%] truncate rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-violet-300">
                {geminiConfig.model}
              </code>
            </div>

            {/* 基本の2択タブ */}
            <div
              role="radiogroup"
              aria-label="AIの動作モード"
              className="grid grid-cols-2 gap-2"
            >
              {GEMINI_MODEL_PRESETS.map((preset) => {
                const selected = geminiConfig.model === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => handleSelectModel(preset.id)}
                    className={`flex flex-col items-start rounded-xl border p-2.5 text-left transition active:scale-[0.98] ${
                      selected
                        ? 'border-violet-500 bg-violet-50/90 ring-1 ring-violet-500/30 dark:border-violet-400/70 dark:bg-violet-500/15 dark:ring-violet-400/20'
                        : 'border-slate-200 bg-slate-50 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-950/60 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="flex w-full items-center justify-between gap-1">
                      <span
                        className={`text-xs font-bold ${
                          selected
                            ? 'text-violet-900 dark:text-violet-100'
                            : 'text-slate-800 dark:text-slate-200'
                        }`}
                      >
                        {preset.label}
                      </span>
                      <span
                        className={`shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-bold ${
                          selected
                            ? 'bg-violet-600 text-white dark:bg-violet-400 dark:text-slate-950'
                            : 'bg-slate-200/80 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                        }`}
                      >
                        {preset.tag}
                      </span>
                    </div>
                    <p className="mt-1 text-[10px] leading-snug text-slate-500 dark:text-slate-400">
                      {preset.description}
                    </p>
                    <span className="mt-1.5 w-full truncate font-mono text-[9px] text-slate-400 dark:text-slate-500">
                      {preset.id}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* 折りたたみ：上級者向け（APIから利用可能なモデル一覧を取得して選択） */}
            <div className="rounded-xl border border-slate-200/90 bg-slate-50/70 dark:border-slate-800/90 dark:bg-slate-950/40">
              <button
                type="button"
                onClick={() => setAdvancedModelOpen((prev) => !prev)}
                aria-expanded={advancedModelOpen}
                className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-[11px] font-medium text-slate-600 transition hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
              >
                <span className="flex min-w-0 items-center gap-1.5">
                  <SlidersHorizontal className="h-3.5 w-3.5 shrink-0 text-slate-400 dark:text-slate-500" />
                  <span className="truncate">
                    上級者向け設定（別のモデルを選ぶ）
                  </span>
                  {isCustomModelActive && (
                    <span className="shrink-0 rounded-full bg-violet-100 px-1.5 py-0.5 text-[9px] font-bold text-violet-700 dark:bg-violet-500/20 dark:text-violet-300">
                      変更中
                    </span>
                  )}
                </span>
                {advancedModelOpen ? (
                  <ChevronUp className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                )}
              </button>

              {advancedModelOpen && (
                <div className="space-y-2.5 border-t border-slate-200/80 px-3 py-2.5 dark:border-slate-800/80">
                  <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                    普段は上の2択のままで問題ありません。別の世代や新モデルを試したい場合は、APIキーで実際に使えるモデル一覧を取得して選べます。
                  </p>

                  <button
                    type="button"
                    onClick={() => void handleFetchAvailableModels()}
                    disabled={
                      modelListState.status === 'loading' ||
                      (candidateKey.length === 0 && !hasSavedKey)
                    }
                    className="flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white text-[11px] font-semibold text-slate-700 transition hover:bg-slate-100 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    {modelListState.status === 'loading' ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        <span>モデル一覧を取得中...</span>
                      </>
                    ) : (
                      <>
                        <RefreshCw className="h-3.5 w-3.5" />
                        <span>
                          {modelListState.status === 'loaded'
                            ? '利用可能なモデル一覧を再取得'
                            : '利用可能なモデル一覧を取得'}
                        </span>
                      </>
                    )}
                  </button>

                  {candidateKey.length === 0 && !hasSavedKey && (
                    <p className="text-[10px] text-slate-400 dark:text-slate-500">
                      ※ 先に上で API キーを入力・保存すると一覧を取得できます。
                    </p>
                  )}

                  {modelListState.status === 'error' && (
                    <div
                      role="alert"
                      className="flex items-start gap-1.5 rounded-lg border border-rose-300 bg-rose-50 p-2 text-[11px] text-rose-800 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-200"
                    >
                      <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span>{modelListState.message}</span>
                    </div>
                  )}

                  {modelListState.status === 'loaded' && (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-[10px] font-medium text-slate-500 dark:text-slate-400">
                        <span>
                          タップしてモデルを切り替え（{modelListState.models.length}件）
                        </span>
                      </div>
                      <div className="max-h-52 space-y-1 overflow-y-auto pr-0.5">
                        {modelListState.models.map((m) => {
                          const selected = geminiConfig.model === m.id;
                          return (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() => handleSelectModel(m.id)}
                              className={`flex w-full items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-left transition active:scale-[0.99] ${
                                selected
                                  ? 'border-violet-500 bg-violet-50 text-violet-900 dark:border-violet-400/70 dark:bg-violet-500/15 dark:text-violet-100'
                                  : 'border-slate-200 bg-white text-slate-800 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900/80 dark:text-slate-200 dark:hover:border-slate-700'
                              }`}
                            >
                              <div className="min-w-0 flex-1">
                                <div className="truncate font-mono text-[11px] font-bold">
                                  {m.id}
                                </div>
                                {m.displayName !== m.id && (
                                  <div className="truncate text-[10px] text-slate-500 dark:text-slate-400">
                                    {m.displayName}
                                  </div>
                                )}
                              </div>
                              {selected && (
                                <Check className="h-3.5 w-3.5 shrink-0 text-violet-600 dark:text-violet-400" />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* 疎通テスト */}
          <div className="mt-3.5 space-y-2 border-t border-slate-200 pt-3.5 dark:border-slate-800">
            <button
              type="button"
              onClick={() => void handleRunConnectionTest()}
              disabled={
                testState.status === 'testing' ||
                (candidateKey.length === 0 && !hasSavedKey)
              }
              className="flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-violet-300 bg-violet-50 text-xs font-semibold text-violet-800 transition hover:bg-violet-100 active:scale-[0.99] disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-50 disabled:text-slate-400 dark:border-violet-500/40 dark:bg-violet-500/15 dark:text-violet-200 dark:hover:bg-violet-500/20 dark:disabled:border-slate-800 dark:disabled:bg-slate-900 dark:disabled:text-slate-600"
            >
              {testState.status === 'testing' ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>接続テスト実行中...</span>
                </>
              ) : (
                <>
                  <PlugZap className="h-4 w-4" />
                  <span>接続テスト（最小トークンで疎通確認）</span>
                </>
              )}
            </button>

            {testState.status === 'success' && (
              <div
                role="status"
                className="flex items-start gap-2 rounded-xl border border-emerald-300 bg-emerald-50 p-2.5 text-xs text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-200"
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <div className="min-w-0">
                  <div className="font-bold">
                    接続成功（{testState.elapsedMs}ms）
                  </div>
                  <div className="mt-0.5 text-[11px] opacity-90">
                    モデル{' '}
                    <code className="font-mono">{testState.model}</code>{' '}
                    からの正常応答を確認しました。
                  </div>
                </div>
              </div>
            )}

            {testState.status === 'error' && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-rose-300 bg-rose-50 p-2.5 text-xs text-rose-800 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-200"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
                <div className="min-w-0 leading-relaxed">
                  {testState.message}
                </div>
              </div>
            )}
          </div>
        </CollapsibleCard>

        {/* 折りたたみ ③：マイデータ・バックアップ・ゼロ知識暗号化同期 */}
        <CollapsibleCard
          id="backup-settings"
          icon={<Lock className="h-4 w-4" />}
          iconBoxClass="bg-amber-50 text-amber-700 ring-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-500/30"
          title="マイデータ・バックアップ・同期"
          summary={`メモ${horseMemoCount}・ボード${boardCount}`}
          open={backupOpen}
          onToggle={() => setBackupOpen((prev) => !prev)}
        >
          <div className="space-y-3.5">
            {/* マイデータ一覧へのショートカット */}
            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={onOpenHorseMemoList}
                className="flex flex-col items-center justify-center gap-1 rounded-xl border border-amber-200 bg-amber-50/70 px-2 py-2 text-center transition hover:bg-amber-100/70 active:scale-95 dark:border-amber-500/30 dark:bg-amber-500/10"
              >
                <StickyNote className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                <span className="text-[10.5px] font-bold text-slate-900 dark:text-slate-100">
                  馬メモ ({horseMemoCount})
                </span>
              </button>
              <button
                type="button"
                onClick={onOpenSearchHistory}
                className="flex flex-col items-center justify-center gap-1 rounded-xl border border-sky-200 bg-sky-50/70 px-2 py-2 text-center transition hover:bg-sky-100/70 active:scale-95 dark:border-sky-500/30 dark:bg-sky-500/10"
              >
                <Clock className="h-4 w-4 text-sky-600 dark:text-sky-400" />
                <span className="text-[10.5px] font-bold text-slate-900 dark:text-slate-100">
                  履歴/保存 ({historyPresetCount})
                </span>
              </button>
              <button
                type="button"
                onClick={onOpenPredictionBoard}
                className="flex flex-col items-center justify-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50/70 px-2 py-2 text-center transition hover:bg-emerald-100/70 active:scale-95 dark:border-emerald-500/30 dark:bg-emerald-500/10"
              >
                <LayoutGrid className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                <span className="text-[10.5px] font-bold text-slate-900 dark:text-slate-100">
                  予想ボード ({boardCount})
                </span>
              </button>
            </div>

            {/* データ消失に関する注意喚起 */}
            <DataLossNoticeBox />

            {/* 復元モード選択（残して追加 / すべて入れ替え） */}
            <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/90 p-2.5 dark:border-slate-800 dark:bg-slate-950/60">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                  復元（読み込み）するときの扱い
                </span>
                <span className="text-[10px] text-slate-500 dark:text-slate-400">
                  JSON・クラウド共通
                </span>
              </div>
              <div
                role="radiogroup"
                aria-label="復元するときのデータ反映方法"
                className="grid grid-cols-2 gap-2"
              >
                <button
                  type="button"
                  role="radio"
                  aria-checked={restoreMode === 'merge'}
                  onClick={() => setRestoreMode('merge')}
                  className={`flex flex-col items-start rounded-xl border p-2.5 text-left transition active:scale-[0.98] ${
                    restoreMode === 'merge'
                      ? 'border-emerald-500 bg-emerald-50/90 ring-1 ring-emerald-500/30 dark:border-emerald-400/70 dark:bg-emerald-500/15 dark:ring-emerald-400/20'
                      : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900/80 dark:hover:border-slate-700'
                  }`}
                >
                  <div className="flex w-full items-center justify-between gap-1">
                    <span
                      className={`text-[11.5px] font-bold ${
                        restoreMode === 'merge'
                          ? 'text-emerald-900 dark:text-emerald-100'
                          : 'text-slate-800 dark:text-slate-200'
                      }`}
                    >
                      残して追加
                    </span>
                    <span
                      className={`shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-bold ${
                        restoreMode === 'merge'
                          ? 'bg-emerald-600 text-white dark:bg-emerald-400 dark:text-slate-950'
                          : 'bg-slate-200/80 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                      }`}
                    >
                      おすすめ
                    </span>
                  </div>
                  <p className="mt-1 text-[10px] leading-snug text-slate-600 dark:text-slate-400">
                    いま端末にあるメモを残したまま合体します（同じ馬・レースは新しい方で更新）。
                  </p>
                </button>

                <button
                  type="button"
                  role="radio"
                  aria-checked={restoreMode === 'overwrite'}
                  onClick={() => setRestoreMode('overwrite')}
                  className={`flex flex-col items-start rounded-xl border p-2.5 text-left transition active:scale-[0.98] ${
                    restoreMode === 'overwrite'
                      ? 'border-rose-500 bg-rose-50/90 ring-1 ring-rose-500/30 dark:border-rose-400/70 dark:bg-rose-500/15 dark:ring-rose-400/20'
                      : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900/80 dark:hover:border-slate-700'
                  }`}
                >
                  <div className="flex w-full items-center justify-between gap-1">
                    <span
                      className={`text-[11.5px] font-bold ${
                        restoreMode === 'overwrite'
                          ? 'text-rose-900 dark:text-rose-100'
                          : 'text-slate-800 dark:text-slate-200'
                      }`}
                    >
                      すべて入れ替え
                    </span>
                    <span
                      className={`shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-bold ${
                        restoreMode === 'overwrite'
                          ? 'bg-rose-600 text-white dark:bg-rose-400 dark:text-slate-950'
                          : 'bg-slate-200/80 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                      }`}
                    >
                      上書き
                    </span>
                  </div>
                  <p className="mt-1 text-[10px] leading-snug text-slate-600 dark:text-slate-400">
                    いま端末にあるメモ・履歴・ボードを一度すべて消し、復元データだけに置き換えます。
                  </p>
                </button>
              </div>

              {restoreMode === 'overwrite' && hasAnyLocalUserData && (
                <p className="rounded-lg border border-rose-200 bg-rose-50/80 px-2.5 py-1.5 text-[10px] leading-relaxed text-rose-800 dark:border-rose-500/35 dark:bg-rose-950/40 dark:text-rose-200">
                  ※ 復元を実行すると、現在この端末にあるデータ（馬メモ{horseMemoCount}件・予想ボード{boardCount}件・履歴/保存{historyPresetCount}件）は消去されます。迷う場合は「残して追加」が安全です。
                </p>
              )}
            </div>

            {/* ① ローカル JSON バックアップ／復元 */}
            <div className="space-y-2 border-t border-slate-200 pt-3 dark:border-slate-800">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                  ① ファイル保存・復元（JSON）
                </span>
                <HelpIconButton
                  size="xs"
                  label="バックアップ・同期の詳しい説明"
                  onClick={() => onOpenHelp('user_data')}
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleExportJson}
                  className="flex h-9 items-center justify-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 text-xs font-bold text-emerald-800 transition hover:bg-emerald-100 active:scale-[0.98] dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-200"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>JSON保存</span>
                </button>
                <label className="flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700 transition hover:bg-slate-100 active:scale-[0.98] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
                  <Upload className="h-3.5 w-3.5" />
                  <span>JSON復元</span>
                  <input
                    type="file"
                    accept=".json,application/json"
                    onChange={(e) => void handleImportJsonFile(e)}
                    className="sr-only"
                  />
                </label>
              </div>
            </div>

            {/* ② ゼロ知識・暗号化クラウド同期（合言葉方式・任意） */}
            <div className="space-y-2 border-t border-slate-200 pt-3 dark:border-slate-800">
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-700 dark:text-slate-200">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>② 合言葉クラウド同期（ゼロ知識暗号化・任意）</span>
              </div>
              <p className="rounded-lg bg-slate-50 px-2.5 py-2 text-[10.5px] leading-relaxed text-slate-600 ring-1 ring-slate-200/80 dark:bg-slate-950/70 dark:text-slate-300 dark:ring-slate-800">
                ※端末内で暗号化（AES-256-GCM）してから送信するため、アプリ運営者を含め第三者がメモの中身を見ることは技術的に不可能です。合言葉を忘れると復元できないため必ず控えてください。
              </p>

              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="sync-passphrase-input"
                    className="text-[11px] font-semibold text-slate-700 dark:text-slate-300"
                  >
                    同期用の合言葉（4文字以上）
                  </label>
                  <button
                    type="button"
                    onClick={() => setMaskPassphrase((prev) => !prev)}
                    aria-pressed={maskPassphrase}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10.5px] font-semibold text-slate-600 transition hover:bg-slate-100 active:scale-95 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                  >
                    {maskPassphrase ? (
                      <>
                        <Eye className="h-3 w-3" />
                        <span>文字を表示</span>
                      </>
                    ) : (
                      <>
                        <EyeOff className="h-3 w-3" />
                        <span>•••で隠す</span>
                      </>
                    )}
                  </button>
                </div>

                <input
                  id="sync-passphrase-input"
                  type={maskPassphrase ? 'password' : 'text'}
                  value={syncPassphrase}
                  onChange={(e) => {
                    setSyncPassphrase(e.target.value);
                    setSyncStatus(null);
                  }}
                  placeholder="例：自分だけの合言葉（他人と被らない語）"
                  aria-label="クラウド同期用の合言葉"
                  autoComplete="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  className="h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-base text-slate-900 placeholder:text-xs placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-emerald-400 dark:focus:bg-slate-950"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => void handleCloudSave()}
                  disabled={syncBusy !== null || syncPassphrase.trim().length < 4}
                  className="flex h-9 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 text-xs font-bold text-white transition hover:bg-emerald-700 active:scale-[0.98] disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400 dark:bg-emerald-500 dark:text-slate-950 dark:disabled:bg-slate-800 dark:disabled:text-slate-600"
                >
                  {syncBusy === 'save' ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <CloudUpload className="h-3.5 w-3.5" />
                  )}
                  <span>暗号化して保存</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleCloudLoad()}
                  disabled={syncBusy !== null || syncPassphrase.trim().length < 4}
                  className="flex h-9 items-center justify-center gap-1.5 rounded-xl border border-sky-300 bg-sky-50 text-xs font-bold text-sky-800 transition hover:bg-sky-100 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 dark:border-sky-500/40 dark:bg-sky-500/15 dark:text-sky-200"
                >
                  {syncBusy === 'load' ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <CloudDownload className="h-3.5 w-3.5" />
                  )}
                  <span>クラウド復元</span>
                </button>
              </div>
            </div>

            {syncStatus && (
              <div
                role={syncStatus.type === 'error' ? 'alert' : 'status'}
                className={`flex items-start gap-2 rounded-xl border p-2.5 text-[11px] leading-relaxed ${
                  syncStatus.type === 'ok'
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-200'
                    : 'border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-200'
                }`}
              >
                {syncStatus.type === 'ok' ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
                )}
                <span>{syncStatus.message}</span>
              </div>
            )}
          </div>
        </CollapsibleCard>

        {/* 折りたたみ ④：データベース管理（SQLite状態 ＋ 分割チャンク ＋ IndexedDBキャッシュを1つに統合） */}
        <CollapsibleCard
          id="db-settings"
          icon={<Database className="h-4 w-4" />}
          iconBoxClass="bg-sky-50 text-sky-700 ring-sky-200 dark:bg-sky-500/15 dark:text-sky-400 dark:ring-sky-500/30"
          title="データベース管理"
          summary={`${metadata.totalRecords.toLocaleString()}件・${allFromCache ? 'IDBキャッシュ' : '通信取得'}`}
          open={dbOpen}
          onToggle={() => setDbOpen((prev) => !prev)}
        >
          {/* サブブロック 1: SQLite ステータス */}
          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-700 dark:text-slate-200">
                <span>SQLite 状態</span>
                <HelpIconButton
                  size="xs"
                  label="DB・チャンク・キャッシュの仕組み"
                  onClick={() => onOpenHelp('settings_db')}
                />
              </span>
              <span className="rounded-full bg-emerald-50 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-700 ring-1 ring-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30">
                v{metadata.version}
              </span>
            </div>

            <dl className="divide-y divide-slate-200 text-xs dark:divide-slate-800/80">
              <StatusRow
                label="読み込み済みレコード"
                value={`${metadata.totalRecords.toLocaleString()} 件`}
                highlight
              />
              <StatusRow label="収録レース" value={raceSummaryLabel} />
              <StatusRow
                label="対象期間"
                value={
                  metadata.minYear > 0
                    ? `${metadata.minYear}年 〜 ${metadata.maxYear}年 (${metadata.minDate} 〜 ${metadata.maxDate})`
                    : '-'
                }
              />
              <StatusRow
                label="展開済みSQLite容量"
                value={`${formatFileSize(metadata.totalLoadedBytes)}（マスタ ${formatFileSize(metadata.masterSizeBytes)}）`}
              />
              <StatusRow label="ビルド日時" value={generatedLabel} />
            </dl>

            {metadata.raceStats.length > 0 && (
              <div className="mt-2 rounded-xl border border-slate-200/90 bg-slate-50/70 dark:border-slate-800/90 dark:bg-slate-950/40">
                <button
                  type="button"
                  onClick={() => setRaceListOpen((prev) => !prev)}
                  aria-expanded={raceListOpen}
                  className="flex w-full items-center justify-between gap-2 px-2.5 py-2 text-left text-[11px] font-medium text-slate-600 transition hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
                >
                  <span>
                    収録レースの内訳を表示（{metadata.raceStats.length}件）
                  </span>
                  {raceListOpen ? (
                    <ChevronUp className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  )}
                </button>
                {raceListOpen && (
                  <div className="max-h-48 divide-y divide-slate-200/70 overflow-y-auto border-t border-slate-200/80 px-2.5 py-1 text-[11px] dark:divide-slate-800/70 dark:border-slate-800/80">
                    {metadata.raceStats.map((rs) => (
                      <div
                        key={`${rs.raceNameId}-${rs.gradeCode}`}
                        className="flex items-center justify-between gap-2 py-1.5"
                      >
                        <div className="flex min-w-0 items-center gap-1.5">
                          <span className="shrink-0 rounded bg-slate-200/80 px-1.5 py-0.5 text-[9px] font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                            {rs.gradeLabel}
                          </span>
                          <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                            {rs.raceName}
                          </span>
                        </div>
                        <span className="shrink-0 text-[10px] text-slate-500 tabular-nums dark:text-slate-400">
                          {rs.minYear === rs.maxYear
                            ? `${rs.minYear}年`
                            : `${rs.minYear}〜${rs.maxYear}`}
                          ・{rs.editionCount}R ({rs.recordCount.toLocaleString()}件)
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={onReloadDb}
              disabled={reloading}
              className="mt-2.5 flex h-9 w-full items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 text-xs font-semibold text-slate-800 transition hover:bg-slate-100 active:scale-[0.99] disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-100 dark:hover:border-slate-600 dark:hover:bg-slate-800"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${reloading ? 'animate-spin' : ''}`}
              />
              <span>{reloading ? '再確認中...' : 'manifest.json を再確認'}</span>
            </button>
          </div>

          {/* サブブロック 2: 分割DBチャンク管理 */}
          <div className="mt-4 border-t border-slate-200 pt-3.5 dark:border-slate-800">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-[11px] font-bold text-slate-700 dark:text-slate-200">
                <Layers className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
                <span>データチャンク（分割DB）</span>
              </span>
              <span className="text-[11px] font-medium text-slate-500 tabular-nums dark:text-slate-400">
                {loadedChunks.length} / {metadata.chunks.length} 読込中
              </span>
            </div>

            <p className="mt-1 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
              チェックを入れたチャンクだけを動的に読み込んで{' '}
              <code className="rounded bg-slate-100 px-1 py-0.5 text-[10px] text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                ATTACH DATABASE
              </code>{' '}
              で横断検索します。
            </p>

            <div className="mt-2.5 space-y-2">
              {metadata.chunks.map((chunk) => {
                const busy = togglingChunkId === chunk.info.id;
                return (
                  <label
                    key={chunk.info.id}
                    className={`flex cursor-pointer items-center justify-between gap-3 rounded-xl border px-3 py-2.5 transition ${
                      chunk.loaded
                        ? 'border-emerald-300 bg-emerald-50/70 dark:border-emerald-500/40 dark:bg-emerald-500/10'
                        : 'border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-950/60'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <input
                        type="checkbox"
                        checked={chunk.loaded}
                        disabled={busy || reloading}
                        onChange={(e) =>
                          onToggleChunk(chunk.info.id, e.target.checked)
                        }
                        className="h-4 w-4 rounded border-slate-400 accent-emerald-600 dark:border-slate-600 dark:bg-slate-900 dark:accent-emerald-500"
                      />
                      <div className="min-w-0">
                        <div className="truncate text-xs font-bold text-slate-900 dark:text-slate-100">
                          {chunk.info.label}
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                          {chunk.info.records.toLocaleString()}件 ・{' '}
                          {formatFileSize(chunk.info.sizeBytes)}
                        </div>
                      </div>
                    </div>

                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        busy
                          ? 'bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300'
                          : !chunk.loaded
                            ? 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                            : chunk.source === 'indexeddb'
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300'
                              : 'bg-sky-100 text-sky-800 dark:bg-sky-500/20 dark:text-sky-300'
                      }`}
                    >
                      {busy
                        ? '切替中'
                        : !chunk.loaded
                          ? '未読込'
                          : chunk.source === 'indexeddb'
                            ? 'IDBキャッシュ'
                            : '通信取得'}
                    </span>
                  </label>
                );
              })}
            </div>
          </div>

          {/* サブブロック 3: IndexedDB キャッシュ */}
          <div className="mt-4 border-t border-slate-200 pt-3.5 dark:border-slate-800">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-[11px] font-bold text-slate-700 dark:text-slate-200">
                <HardDrive className="h-3.5 w-3.5 text-amber-600 dark:text-amber-300" />
                <span>IndexedDB キャッシュ</span>
              </span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                  allFromCache
                    ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-0'
                    : 'bg-sky-50 text-sky-700 ring-1 ring-sky-200 dark:bg-sky-500/15 dark:text-sky-300 dark:ring-0'
                }`}
              >
                {allFromCache ? 'キャッシュヒット' : '初回/更新取得'}
              </span>
            </div>

            <dl className="mt-2 divide-y divide-slate-200 text-xs dark:divide-slate-800/80">
              <StatusRow
                label="今回の読込経路"
                value={
                  allFromCache
                    ? 'IndexedDB（オフライン即時展開）'
                    : 'ネットワーク取得 → IDB保存済'
                }
              />
              <StatusRow
                label="キャッシュ保存数"
                value={
                  metadata.cacheStats.supported
                    ? `${metadata.cacheStats.entryCount} ファイル (${formatFileSize(metadata.cacheStats.totalBytes)})`
                    : 'ブラウザ非対応'
                }
              />
              <StatusRow
                label="キャッシュバージョン"
                value={
                  metadata.cacheStats.versions.length > 0
                    ? metadata.cacheStats.versions.join(', ')
                    : 'なし'
                }
                mono
              />
            </dl>

            <button
              type="button"
              onClick={onClearCacheAndReload}
              disabled={reloading || !metadata.cacheStats.supported}
              className="mt-2.5 flex h-9 w-full items-center justify-center gap-1.5 rounded-xl border border-rose-300 bg-rose-50 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 active:scale-[0.99] disabled:opacity-50 dark:border-rose-500/40 dark:bg-rose-500/10 dark:text-rose-300 dark:hover:bg-rose-500/15"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>キャッシュを削除して最新DBを再取得</span>
            </button>
          </div>

          {/* サブブロック 4: 完全オフライン PWA (Service Worker) */}
          <div className="mt-4 border-t border-slate-200 pt-3.5 dark:border-slate-800">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-[11px] font-bold text-slate-700 dark:text-slate-200">
                {pwaStatus.online ? (
                  <Wifi className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <WifiOff className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                )}
                <span>オフライン PWA（Service Worker）</span>
              </span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                  pwaStatus.updateAvailable
                    ? 'bg-violet-100 text-violet-800 dark:bg-violet-500/20 dark:text-violet-300'
                    : pwaStatus.offlineReady
                      ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-0'
                      : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                }`}
              >
                {pwaStatus.updateAvailable
                  ? '新バージョンあり'
                  : pwaStatus.offlineReady
                    ? 'オフライン起動OK'
                    : pwaStatus.supported
                      ? '準備中'
                      : '本番ビルド時有効'}
              </span>
            </div>

            <p className="mt-1 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
              HTML・JS・CSS・WASM・画像ガイドを端末にキャッシュし、競馬場内の弱電波や機内モードでもホーム画面から即起動できます。
            </p>

            <div className="mt-2.5 flex gap-2">
              {pwaStatus.updateAvailable ? (
                <button
                  type="button"
                  onClick={onApplyPwaUpdate}
                  className="flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl bg-violet-600 text-xs font-bold text-white transition hover:bg-violet-700 active:scale-[0.99] dark:bg-violet-500 dark:text-slate-950"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>今すぐ最新バージョンへ更新</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={checkingPwaUpdate || !pwaStatus.supported}
                  onClick={async () => {
                    setCheckingPwaUpdate(true);
                    try {
                      await onCheckPwaUpdate();
                    } finally {
                      setCheckingPwaUpdate(false);
                    }
                  }}
                  className="flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 active:scale-[0.99] disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${checkingPwaUpdate ? 'animate-spin' : ''}`}
                  />
                  <span>
                    {checkingPwaUpdate ? '更新確認中...' : 'アプリの更新を確認'}
                  </span>
                </button>
              )}
            </div>
          </div>
        </CollapsibleCard>
      </div>
      )}

      {visualGuideOpen && (
        <Suspense fallback={null}>
          <ApiKeyGuideModal
            open={visualGuideOpen}
            onClose={() => setVisualGuideOpen(false)}
          />
        </Suspense>
      )}
    </div>
  );
}

function ReleaseNotesView({
  dbVersion,
  pwaStatus,
  checkingUpdate,
  onCheckUpdate,
  onApplyUpdate,
  onOpenFeedback,
}: {
  dbVersion: string;
  pwaStatus: PwaRuntimeStatus;
  checkingUpdate: boolean;
  onCheckUpdate: () => Promise<void>;
  onApplyUpdate: () => void;
  onOpenFeedback: (category?: FeedbackCategory) => void;
}) {
  const tagStyle = (tag: ReleaseChangeTag) => {
    switch (tag) {
      case '新機能':
        return 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300';
      case '改善':
        return 'bg-sky-100 text-sky-800 dark:bg-sky-500/20 dark:text-sky-300';
      case 'データ':
        return 'bg-violet-100 text-violet-800 dark:bg-violet-500/20 dark:text-violet-300';
      case '修正':
      default:
        return 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300';
    }
  };

  return (
    <div className="space-y-3 px-3 pt-3">
      {/* 現在のバージョン＆オフライン状態サマリー */}
      <section className="rounded-2xl border border-violet-200/90 bg-gradient-to-br from-violet-50/80 via-white to-white p-3.5 shadow-2xs dark:border-violet-500/30 dark:from-violet-950/30 dark:via-slate-900/90 dark:to-slate-900/80 dark:shadow-none">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-1.5">
              <span className="font-mono text-sm font-extrabold text-slate-900 dark:text-white">
                Keiba Lab {APP_VERSION}
              </span>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 font-mono text-[10px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                DB v{dbVersion}
              </span>
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
              今後の機能追加・改善・データ更新の履歴をここに掲載します。
            </p>
          </div>
          {pwaStatus.offlineReady && (
            <span className="shrink-0 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300">
              オフラインOK
            </span>
          )}
        </div>

        <div className="mt-2.5 flex items-center gap-2">
          {pwaStatus.updateAvailable ? (
            <button
              type="button"
              onClick={onApplyUpdate}
              className="flex h-8 flex-1 items-center justify-center gap-1.5 rounded-xl bg-violet-600 text-[11px] font-bold text-white transition hover:bg-violet-700 active:scale-[0.99] dark:bg-violet-500 dark:text-slate-950"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>新バージョンを今すぐ適用</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={checkingUpdate || !pwaStatus.supported}
              onClick={() => void onCheckUpdate()}
              className="flex h-8 flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white text-[11px] font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <RefreshCw
                className={`h-3 w-3 ${checkingUpdate ? 'animate-spin' : ''}`}
              />
              <span>{checkingUpdate ? '確認中...' : '最新バージョンを確認'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onOpenFeedback('機能のご要望')}
            className="flex h-8 shrink-0 items-center justify-center gap-1 rounded-xl border border-emerald-300 bg-emerald-50 px-2.5 text-[11px] font-bold text-emerald-800 transition hover:bg-emerald-100 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-200"
          >
            <MessageSquarePlus className="h-3.5 w-3.5" />
            <span>要望を送る</span>
          </button>
        </div>
      </section>

      {/* リリース履歴タイムライン */}
      <div className="space-y-2.5">
        {RELEASE_NOTES.map((entry, idx) => (
          <article
            key={entry.version}
            className={`rounded-2xl border p-3.5 shadow-2xs dark:shadow-none ${
              idx === 0
                ? 'border-violet-300/80 bg-white dark:border-violet-500/35 dark:bg-slate-900/90'
                : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/70'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <div className="flex items-center gap-1.5">
                <span className="rounded-lg bg-slate-900 px-2 py-0.5 font-mono text-[11px] font-extrabold text-white dark:bg-slate-100 dark:text-slate-950">
                  {entry.version}
                </span>
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  {entry.phase}
                </span>
                {entry.status === 'beta' && (
                  <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[9.5px] font-extrabold text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
                    先行テスト
                  </span>
                )}
              </div>
              <time className="text-[10.5px] font-medium text-slate-400 tabular-nums dark:text-slate-500">
                {entry.date}
              </time>
            </div>

            <h3 className="mt-2 text-xs font-bold text-slate-900 dark:text-slate-100">
              {entry.title}
            </h3>

            <ul className="mt-2 space-y-1.5">
              {entry.highlights.map((item, i) => (
                <li
                  key={i}
                  className="flex items-start gap-1.5 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300"
                >
                  <span
                    className={`mt-0.5 shrink-0 rounded px-1.5 py-0.2 text-[9.5px] font-bold ${tagStyle(item.tag)}`}
                  >
                    {item.tag}
                  </span>
                  <span className="min-w-0 flex-1">{item.text}</span>
                </li>
              ))}
            </ul>
          </article>
        ))}
      </div>
    </div>
  );
}

function CollapsibleCard({
  id,
  icon,
  iconBoxClass,
  title,
  summary,
  summaryTone = 'neutral',
  open,
  onToggle,
  children,
}: {
  id?: string;
  icon: React.ReactNode;
  iconBoxClass: string;
  title: string;
  summary: string;
  summaryTone?: 'neutral' | 'emerald' | 'amber';
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  const pillClass =
    summaryTone === 'emerald'
      ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30'
      : summaryTone === 'amber'
        ? 'bg-amber-50 text-amber-800 ring-1 ring-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-500/30'
        : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300';

  return (
    <section
      id={id}
      className="scroll-mt-16 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs dark:border-slate-800 dark:bg-slate-900/80 dark:shadow-none"
    >
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-2 px-4 py-3.5 text-left transition hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ring-1 ${iconBoxClass}`}
          >
            {icon}
          </span>
          <h2 className="truncate text-sm font-bold text-slate-900 dark:text-slate-100">
            {title}
          </h2>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <span
            className={`max-w-[140px] truncate rounded-full px-2 py-0.5 text-[10px] font-semibold tabular-nums ${pillClass}`}
          >
            {summary}
          </span>
          {open ? (
            <ChevronUp className="h-4 w-4 text-slate-400" />
          ) : (
            <ChevronDown className="h-4 w-4 text-slate-400" />
          )}
        </div>
      </button>

      {open && (
        <div className="border-t border-slate-200 px-4 py-3.5 dark:border-slate-800">
          {children}
        </div>
      )}
    </section>
  );
}

function FreeTierAssuranceAccordion({
  open,
  onToggle,
}: {
  open: boolean;
  onToggle: () => void;
}) {
  return (
    <div className="overflow-hidden rounded-xl border border-emerald-200/90 bg-emerald-50/60 dark:border-emerald-500/30 dark:bg-emerald-950/25">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left transition hover:bg-emerald-100/50 dark:hover:bg-emerald-500/10"
      >
        <div className="flex min-w-0 items-center gap-1.5">
          <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
          <span className="truncate text-xs font-bold text-emerald-900 dark:text-emerald-200">
            無料枠で安心・勝手に課金されません
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <span className="rounded-full bg-emerald-600 px-1.5 py-0.5 text-[9px] font-bold text-white dark:bg-emerald-500 dark:text-slate-950">
            クレカ不要
          </span>
          {open ? (
            <ChevronUp className="h-4 w-4 text-emerald-700 dark:text-emerald-300" />
          ) : (
            <ChevronDown className="h-4 w-4 text-emerald-700 dark:text-emerald-300" />
          )}
        </div>
      </button>

      {open && (
        <div className="border-t border-emerald-200/80 p-3 dark:border-emerald-500/25">
          <ol className="space-y-2 text-[11px] leading-relaxed text-slate-700 dark:text-slate-300">
            {FREE_TIER_ASSURANCE_POINTS.map((pt) => (
              <li
                key={pt.num}
                className="flex items-start gap-2 rounded-xl bg-white/85 p-2 ring-1 ring-emerald-200/60 dark:bg-slate-950/60 dark:ring-emerald-500/20"
              >
                <span className="mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-[10px] font-extrabold text-white dark:bg-emerald-500 dark:text-slate-950">
                  {pt.num}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="font-bold text-slate-900 dark:text-slate-100">
                    {pt.title}
                  </div>
                  <p className="mt-0.5 text-[10.5px] leading-relaxed text-slate-600 dark:text-slate-300">
                    {pt.body}
                  </p>
                </div>
              </li>
            ))}
          </ol>

          {/* 実際の無料枠表示スクリーンショット（機密マスク＋緑枠ハイライト済み） */}
          <figure className="mt-2.5 overflow-hidden rounded-xl border border-emerald-200/90 bg-slate-950 dark:border-emerald-500/30">
            <img
              src={resolveAssetUrl('images/api-guide/step11.webp')}
              alt="Google AI Studio の APIキー一覧画面（請求階層が「無料枠」となっている確認例）"
              loading="lazy"
              className="w-full object-contain"
            />
            <figcaption className="border-t border-slate-800 bg-slate-900/95 px-2.5 py-1.5 text-[10px] leading-snug text-slate-200">
              実際の画面例：緑枠のように請求階層が{' '}
              <strong className="text-emerald-300">「無料枠」</strong>
              （お支払い情報を設定）になっていれば完全無料のまま利用できます。
            </figcaption>
          </figure>

          {/* Google 公式ドキュメント根拠リンク */}
          <div className="mt-2.5 border-t border-emerald-200/80 pt-2.5 dark:border-emerald-500/25">
            <div className="mb-1.5 text-[10px] font-bold text-emerald-900/90 dark:text-emerald-300">
              Google 公式ドキュメントで根拠を確認する
            </div>
            <div className="space-y-1.5">
              {GEMINI_OFFICIAL_LINKS.map((link) => (
                <a
                  key={link.url}
                  href={link.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between gap-2 rounded-lg border border-sky-200/90 bg-white/95 px-2.5 py-1.5 text-[11px] font-semibold text-sky-800 transition hover:border-sky-300 hover:bg-sky-50/70 active:scale-[0.99] dark:border-sky-500/30 dark:bg-slate-950/75 dark:text-sky-300 dark:hover:bg-sky-500/10"
                >
                  <span className="min-w-0 truncate">{link.label}</span>
                  <ExternalLink className="h-3 w-3 shrink-0" />
                </a>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function ApiKeyGuideAccordion({
  open,
  onToggle,
  onOpenVisualGuide,
}: {
  open: boolean;
  onToggle: () => void;
  onOpenVisualGuide: () => void;
}) {
  return (
    <div>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-2 rounded-xl bg-white px-3 py-2 text-left text-xs font-semibold text-slate-700 ring-1 ring-slate-200/80 transition hover:bg-slate-100 dark:bg-slate-900/80 dark:text-slate-300 dark:ring-slate-800 dark:hover:bg-slate-900"
      >
        <span className="flex items-center gap-1.5">
          <HelpCircle className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
          <span>APIキーの取得方法（無料・画像付きガイド）</span>
        </span>
        {open ? (
          <ChevronUp className="h-4 w-4 shrink-0 text-slate-400" />
        ) : (
          <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
        )}
      </button>

      {open && (
        <div className="mt-2 space-y-2.5 rounded-xl border border-slate-200 bg-white p-3 text-[11px] leading-relaxed text-slate-600 dark:border-slate-800 dark:bg-slate-950/80 dark:text-slate-300">
          <ol className="list-decimal space-y-2 pl-4">
            <li>
              下のリンクから{' '}
              <strong className="text-slate-900 dark:text-white">
                Google AI Studio
              </strong>{' '}
              を開き、「Get started」からGoogleアカウントでログインします。
            </li>
            <li>
              左上メニュー（≡）→「Dashboard」→「API キー」→「API
              キーを作成」からプロジェクトとキーを作成します。作成後、APIキー一覧画面で該当キーの
              <strong className="text-slate-900 dark:text-white">
                「請求階層」列が『無料枠』（「お支払い情報を設定」と表示された状態）
              </strong>
              になっていることを必ず確認してください。
              <span className="mt-0.5 block font-semibold text-amber-800 dark:text-amber-300">
                ※「お支払い情報を設定」は押さないでください（請求先アカウントを紐づけると従量課金『Tier 1』へ切り替わります）。
              </span>
            </li>
            <li>
              「鍵をコピー」で発行された文字列（
              <code className="font-mono">AIza...</code> /{' '}
              <code className="font-mono">AQ....</code>
              ）をコピーし、上の入力欄に貼り付けて保存します。
            </li>
          </ol>

          {/* 誤課金（Tier 1）防止の注意事項メモ */}
          <div className="rounded-lg border border-amber-200/90 bg-amber-50/70 p-2.5 text-[11px] leading-relaxed text-slate-700 dark:border-amber-500/30 dark:bg-amber-950/25 dark:text-slate-300">
            <div className="mb-1 flex items-center gap-1.5 font-bold text-amber-900 dark:text-amber-200">
              <Info className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
              <span>無料枠でのご利用に関する注意</span>
            </div>
            <ul className="space-y-1.5 pl-1">
              <li>
                <strong className="text-slate-900 dark:text-slate-100">
                  完全無料で使う場合：
                </strong>
                請求先アカウントを紐づけなければ一切課金されません。1日・1分あたりの上限回数に達した場合は一時的にエラーになるだけで、自動的に料金が発生することはありません。
              </li>
              <li>
                <strong className="text-slate-900 dark:text-slate-100">
                  すでに他の用途でGoogle Cloudの課金設定がある方：
                </strong>
                新規プロジェクト作成時に請求先が紐づいて「Tier
                1（有料枠）」になる場合があるため、一覧画面の「請求階層」を確認し、必要に応じて請求先の紐づけを解除してください。
              </li>
            </ul>
          </div>

          <div className="space-y-2 pt-0.5">
            <button
              type="button"
              onClick={onOpenVisualGuide}
              className="flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 text-xs font-bold text-emerald-800 transition hover:bg-emerald-100 active:scale-[0.99] dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-200 dark:hover:bg-emerald-500/20"
            >
              <BookOpen className="h-3.5 w-3.5 shrink-0" />
              <span>画像付きステップガイドを見る（全11画面）</span>
            </button>

            <a
              href="https://aistudio.google.com/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-sky-300 bg-sky-50/50 px-3 text-xs font-semibold text-sky-700 transition hover:bg-sky-50 dark:border-sky-500/40 dark:bg-slate-900 dark:text-sky-300 dark:hover:bg-slate-800"
            >
              <span>Google AI Studio を開く</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>
      )}
    </div>
  );
}

function StatusRow({
  label,
  value,
  highlight = false,
  mono = false,
}: {
  label: string;
  value: string;
  highlight?: boolean;
  mono?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-3 py-2">
      <dt className="shrink-0 text-slate-500 dark:text-slate-400">{label}</dt>
      <dd
        className={`truncate text-right tabular-nums ${
          highlight
            ? 'font-bold text-emerald-700 dark:text-emerald-300'
            : 'font-medium text-slate-800 dark:text-slate-200'
        } ${mono ? 'font-mono text-[11px]' : ''}`}
      >
        {value}
      </dd>
    </div>
  );
}
