import {
  Database,
  ExternalLink,
  HardDrive,
  KeyRound,
  Layers,
  RefreshCw,
  Settings,
  Trash2,
} from 'lucide-react';
import type { DbMetadata } from '../types/keiba';
import { formatFileSize } from '../lib/format';

interface SettingsTabProps {
  metadata: DbMetadata;
  reloading: boolean;
  togglingChunkId: string | null;
  onReloadDb: () => void;
  onClearCacheAndReload: () => void;
  onToggleChunk: (chunkId: string, enabled: boolean) => void;
}

const EXTERNAL_LINKS = [
  {
    title: 'JRA 日本中央競馬会（公式）',
    desc: '出馬表・オッズ・馬場情報・公式レース結果の確認',
    url: 'https://www.jra.go.jp/',
    badge: '公式',
  },
  {
    title: 'netkeiba.com トップ',
    desc: '最新ニュース・リアルタイムオッズ・予想データ補完',
    url: 'https://www.netkeiba.com/',
    badge: '総合',
  },
  {
    title: 'netkeiba 競走馬データベース',
    desc: '血統・全戦績・調教タイム・騎手データ検索',
    url: 'https://db.netkeiba.com/',
    badge: 'DB',
  },
  {
    title: 'JRA レーシングカレンダー',
    desc: '年間スケジュール・重賞レース一覧',
    url: 'https://www.jra.go.jp/keiba/calendar/',
    badge: '日程',
  },
];

export function SettingsTab({
  metadata,
  reloading,
  togglingChunkId,
  onReloadDb,
  onClearCacheAndReload,
  onToggleChunk,
}: SettingsTabProps) {
  const loadedChunks = metadata.chunks.filter((c) => c.loaded);
  const allFromCache =
    metadata.masterSource === 'indexeddb' &&
    loadedChunks.every((c) => c.source === 'indexeddb');

  const generatedLabel = metadata.generatedAt
    ? new Date(metadata.generatedAt).toLocaleString('ja-JP')
    : '-';

  return (
    <div className="flex flex-col pb-24">
      <header className="sticky top-0 z-20 border-b border-slate-800/90 bg-slate-950/92 px-3 py-3 backdrop-blur-md safe-top">
        <div className="flex items-center gap-2">
          <Settings className="h-4 w-4 text-emerald-400" />
          <h1 className="text-sm font-bold text-slate-100">設定・データ管理</h1>
        </div>
      </header>

      <div className="space-y-4 px-3 pt-3">
        {/* DBステータス */}
        <section className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/30">
                <Database className="h-4 w-4" />
              </span>
              <h2 className="text-sm font-bold text-slate-100">
                SQLite データベース状態
              </h2>
            </div>
            <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300 ring-1 ring-emerald-500/30">
              v{metadata.version}
            </span>
          </div>

          <dl className="mt-3 divide-y divide-slate-800/80 text-xs">
            <StatusRow
              label="読み込み済みレコード"
              value={`${metadata.totalRecords.toLocaleString()} 件`}
              highlight
            />
            <StatusRow
              label="収録レース"
              value={
                metadata.raceNames.length > 0
                  ? `${metadata.raceNames.join(' / ')}（${metadata.editionCount}開催）`
                  : 'チャンク未選択'
              }
            />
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

          <button
            type="button"
            onClick={onReloadDb}
            disabled={reloading}
            className="mt-3 flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/80 text-xs font-semibold text-slate-100 transition hover:border-slate-600 active:scale-[0.99] disabled:opacity-50"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${reloading ? 'animate-spin' : ''}`}
            />
            <span>{reloading ? '再確認中...' : 'manifest.json を再確認'}</span>
          </button>
        </section>

        {/* 分割DBチャンク管理（ATTACH DATABASE） */}
        <section className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-sky-500/15 text-sky-400 ring-1 ring-sky-500/30">
                <Layers className="h-4 w-4" />
              </span>
              <h2 className="text-sm font-bold text-slate-100">
                データチャンク（分割DB）
              </h2>
            </div>
            <span className="text-[11px] font-medium text-slate-400 tabular-nums">
              {loadedChunks.length} / {metadata.chunks.length} 読込中
            </span>
          </div>

          <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400">
            チェックを入れたチャンクだけを動的に読み込んで{' '}
            <code className="rounded bg-slate-800 px-1 py-0.5 text-[10px] text-slate-300">
              ATTACH DATABASE
            </code>{' '}
            で横断検索します。
          </p>

          <div className="mt-3 space-y-2">
            {metadata.chunks.map((chunk) => {
              const busy = togglingChunkId === chunk.info.id;
              return (
                <label
                  key={chunk.info.id}
                  className={`flex cursor-pointer items-center justify-between gap-3 rounded-xl border px-3 py-2.5 transition ${
                    chunk.loaded
                      ? 'border-emerald-500/40 bg-emerald-500/10'
                      : 'border-slate-800 bg-slate-950/60'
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
                      className="h-4 w-4 rounded border-slate-600 bg-slate-900 accent-emerald-500"
                    />
                    <div className="min-w-0">
                      <div className="truncate text-xs font-bold text-slate-100">
                        {chunk.info.label}
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-400 tabular-nums">
                        {chunk.info.records.toLocaleString()}件 ・{' '}
                        {formatFileSize(chunk.info.sizeBytes)}
                      </div>
                    </div>
                  </div>

                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                      busy
                        ? 'bg-amber-500/15 text-amber-300'
                        : !chunk.loaded
                          ? 'bg-slate-800 text-slate-400'
                          : chunk.source === 'indexeddb'
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-sky-500/20 text-sky-300'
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
        </section>

        {/* IndexedDB バイナリキャッシュ状態 */}
        <section className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/30">
                <HardDrive className="h-4 w-4" />
              </span>
              <h2 className="text-sm font-bold text-slate-100">
                IndexedDB キャッシュ
              </h2>
            </div>
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                allFromCache
                  ? 'bg-emerald-500/15 text-emerald-300'
                  : 'bg-sky-500/15 text-sky-300'
              }`}
            >
              {allFromCache ? 'キャッシュヒット' : '初回/更新取得'}
            </span>
          </div>

          <dl className="mt-3 divide-y divide-slate-800/80 text-xs">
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
            className="mt-3 flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/10 text-xs font-semibold text-rose-300 transition hover:bg-rose-500/15 active:scale-[0.99] disabled:opacity-50"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>キャッシュを削除して最新DBを再取得</span>
          </button>
        </section>

        {/* 外部リンク集 */}
        <section className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4">
          <h2 className="text-sm font-bold text-slate-100">外部リンク集</h2>
          <p className="mt-1 text-xs text-slate-400">
            リアルタイムオッズ・パドック・レース映像は公式サイト等と併用してください。
          </p>

          <div className="mt-3 space-y-2">
            {EXTERNAL_LINKS.map((link) => (
              <a
                key={link.url}
                href={link.url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2.5 transition hover:border-sky-500/40 active:scale-[0.99]"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="rounded bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-sky-300">
                      {link.badge}
                    </span>
                    <span className="truncate text-xs font-bold text-slate-100">
                      {link.title}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-[11px] text-slate-400">
                    {link.desc}
                  </p>
                </div>
                <ExternalLink className="h-4 w-4 shrink-0 text-sky-400" />
              </a>
            ))}
          </div>
        </section>

        {/* Gemini APIキー設定（Step 1-B プレースホルダー） */}
        <section className="rounded-2xl border border-slate-800/90 bg-slate-900/50 p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-800 text-slate-400">
                <KeyRound className="h-4 w-4" />
              </span>
              <h2 className="text-sm font-bold text-slate-200">
                Gemini APIキー設定
              </h2>
            </div>
            <span className="rounded-full border border-slate-700 bg-slate-800 px-2 py-0.5 text-[10px] font-semibold text-slate-400">
              Step 1-B で実装予定
            </span>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-slate-400">
            次ステップ（Step 1-B）で、ご自身の Gemini API キーをブラウザの
            <code className="mx-1 rounded bg-slate-800 px-1 py-0.5 text-[11px] text-slate-300">
              localStorage
            </code>
            に安全に保存・疎通テストできる設定フォームを追加予定です。
          </p>
        </section>
      </div>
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
      <dt className="shrink-0 text-slate-400">{label}</dt>
      <dd
        className={`truncate text-right tabular-nums ${
          highlight
            ? 'font-bold text-emerald-300'
            : 'font-medium text-slate-200'
        } ${mono ? 'font-mono text-[11px]' : ''}`}
      >
        {value}
      </dd>
    </div>
  );
}
