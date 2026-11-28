import { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BarChart3,
  Check,
  Copy,
  KeyRound,
  Loader2,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import type {
  AggregateStats,
  MacroTrendData,
  TrendBucketRow,
} from '../types/keiba';
import {
  formatMacroReportMarkdown,
  MACRO_TREND_SECTIONS,
  type GeminiConfig,
  type MacroTrendAnalysisResult,
} from '../lib/gemini';
import { formatPercent, getFrameColorStyle } from '../lib/format';
import type { HelpTopicId } from '../lib/helpGuide';
import { HelpIconButton } from './HelpGuideModal';

interface MacroTrendPanelProps {
  trends: MacroTrendData;
  overallStats: AggregateStats;
  conditionSummary: string;
  conditionSignature: string;
  geminiConfig: GeminiConfig;
  analyzing: boolean;
  analysisResult: MacroTrendAnalysisResult | null;
  analyzedSignature: string | null;
  analysisError: string | null;
  onRunAnalysis: () => void;
  onGoGeminiSettings: () => void;
  onOpenHelp: (topic: HelpTopicId) => void;
}

const MIN_HIGHLIGHT_SAMPLE = 5;

export function MacroTrendPanel({
  trends,
  overallStats,
  conditionSummary,
  conditionSignature,
  geminiConfig,
  analyzing,
  analysisResult,
  analyzedSignature,
  analysisError,
  onRunAnalysis,
  onGoGeminiSettings,
  onOpenHelp,
}: MacroTrendPanelProps) {
  const [frameMode, setFrameMode] = useState<'band' | 'each'>('band');
  const [copied, setCopied] = useState(false);

  const hasApiKey = geminiConfig.apiKey.trim().length > 0;
  const isStale =
    analysisResult !== null && analyzedSignature !== conditionSignature;

  const handleCopy = async () => {
    if (!analysisResult) return;
    const text = formatMacroReportMarkdown(
      analysisResult.report,
      analysisResult.conditionSummary,
    );
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  if (overallStats.total === 0) {
    return (
      <div className="px-3">
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-10 text-center dark:border-slate-800 dark:bg-slate-900/40">
          <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
            集計対象のデータが0件です
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            検索条件やフィルタを緩めると条件別の傾向集計が表示されます。
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3 px-3">
      {/* AI マクロ傾向言語化カード */}
      <section className="rounded-2xl border border-violet-300/80 bg-gradient-to-br from-violet-50/90 via-white to-white p-3.5 shadow-2xs dark:border-violet-500/35 dark:from-violet-950/35 dark:via-slate-900/90 dark:to-slate-900/80 dark:shadow-none">
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-violet-600 text-white shadow-2xs dark:bg-violet-500 dark:text-slate-950">
              <Sparkles className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-1">
                <h2 className="text-xs font-bold text-slate-900 dark:text-slate-100">
                  マクロ傾向 AI 言語化
                </h2>
                <HelpIconButton
                  size="xs"
                  label="傾向集計・AI言語化の見方"
                  onClick={() => onOpenHelp('trends_ai')}
                />
              </div>
              <p className="truncate text-[10px] text-slate-500 dark:text-slate-400">
                対象: {conditionSummary}（{overallStats.total.toLocaleString()}件）
              </p>
            </div>
          </div>

          {hasApiKey && (
            <span className="shrink-0 rounded-full bg-violet-100 px-2 py-0.5 font-mono text-[9px] font-semibold text-violet-800 dark:bg-violet-500/20 dark:text-violet-300">
              {geminiConfig.model}
            </span>
          )}
        </div>

        {!hasApiKey ? (
          <div className="mt-3 rounded-xl border border-dashed border-violet-300 bg-white/80 p-3 dark:border-violet-500/35 dark:bg-slate-950/60">
            <div className="flex items-start gap-2">
              <KeyRound className="mt-0.5 h-4 w-4 shrink-0 text-violet-600 dark:text-violet-400" />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Gemini APIキーを登録すると傾向を言語化できます
                </p>
                <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                  下の4切り口の集計値（軽量JSON）のみを送信し、買い材料・割引材料・穴条件を整理します。
                </p>
                <button
                  type="button"
                  onClick={onGoGeminiSettings}
                  className="mt-2 inline-flex items-center gap-1 rounded-lg bg-violet-600 px-3 py-1.5 text-[11px] font-bold text-white transition hover:bg-violet-700 active:scale-95 dark:bg-violet-500 dark:text-slate-950 dark:hover:bg-violet-400"
                >
                  <span>設定タブでAPIキーを登録</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="mt-3 space-y-2.5">
            <button
              type="button"
              onClick={onRunAnalysis}
              disabled={analyzing}
              className="flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-violet-600 text-xs font-bold text-white shadow-xs transition hover:bg-violet-700 active:scale-[0.99] disabled:opacity-60 dark:bg-violet-500 dark:text-slate-950 dark:hover:bg-violet-400"
            >
              {analyzing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>クロス集計の傾向を分析中...</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  <span>
                    {analysisResult
                      ? '現在の条件で傾向を再生成'
                      : 'この条件の傾向を AI で言語化'}
                  </span>
                </>
              )}
            </button>

            {analysisError && (
              <div
                role="alert"
                className="rounded-xl border border-rose-300 bg-rose-50 p-2.5 text-xs text-rose-800 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-200"
              >
                <div className="flex items-start gap-2">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <p className="leading-relaxed">{analysisError}</p>
                    <button
                      type="button"
                      onClick={onGoGeminiSettings}
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-700 underline underline-offset-2 dark:text-rose-300"
                    >
                      <span>API設定を確認</span>
                      <ArrowRight className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              </div>
            )}

            {analysisResult && (
              <div className="space-y-2 rounded-xl border border-slate-200 bg-white/95 p-3 dark:border-slate-800 dark:bg-slate-950/70">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {isStale && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
                        <RefreshCw className="h-2.5 w-2.5" />
                        <span>条件が変更されました（再生成）</span>
                      </span>
                    )}
                    <span className="text-[10px] text-slate-500 dark:text-slate-400">
                      分析条件: {analysisResult.conditionSummary}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleCopy()}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[10px] font-semibold text-slate-700 transition hover:bg-slate-100 active:scale-95 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                  >
                    {copied ? (
                      <>
                        <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                        <span>コピー済み</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" />
                        <span>コピー</span>
                      </>
                    )}
                  </button>
                </div>

                <div className="space-y-2">
                  {MACRO_TREND_SECTIONS.map((sec) => {
                    const body = analysisResult.report[sec.key];
                    if (!body) return null;
                    const toneStyle =
                      sec.tone === 'emerald'
                        ? 'border-emerald-200/90 bg-emerald-50/70 dark:border-emerald-500/30 dark:bg-emerald-500/10'
                        : sec.tone === 'rose'
                          ? 'border-rose-200/90 bg-rose-50/70 dark:border-rose-500/30 dark:bg-rose-500/10'
                          : sec.tone === 'amber'
                            ? 'border-amber-200/90 bg-amber-50/70 dark:border-amber-500/30 dark:bg-amber-500/10'
                            : 'border-slate-200 bg-slate-50/80 dark:border-slate-800 dark:bg-slate-900/70';

                    const badgeStyle =
                      sec.tone === 'emerald'
                        ? 'text-emerald-800 dark:text-emerald-300'
                        : sec.tone === 'rose'
                          ? 'text-rose-800 dark:text-rose-300'
                          : sec.tone === 'amber'
                            ? 'text-amber-800 dark:text-amber-300'
                            : 'text-slate-700 dark:text-slate-300';

                    return (
                      <div
                        key={sec.key}
                        className={`rounded-xl border p-2.5 ${toneStyle}`}
                      >
                        <div className={`text-[11px] font-bold ${badgeStyle}`}>
                          {sec.badge} {sec.title}
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-slate-800 dark:text-slate-200">
                          {body}
                        </p>
                      </div>
                    );
                  })}
                </div>

                <div className="flex items-center justify-between pt-0.5 text-[10px] text-slate-400 tabular-nums dark:text-slate-500">
                  <span>
                    {analysisResult.model} ・ {analysisResult.elapsedMs}ms
                  </span>
                  {analysisResult.totalTokens !== null && (
                    <span>{analysisResult.totalTokens} tokens</span>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* ハイライト凡例 */}
      <div className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-white px-3 py-1.5 text-[10px] text-slate-500 dark:border-slate-800/80 dark:bg-slate-900/60 dark:text-slate-400">
        <span className="inline-flex items-center gap-1 font-semibold text-slate-600 dark:text-slate-300">
          <BarChart3 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
          <span>条件別クロス集計</span>
        </span>
        <span>母数{MIN_HIGHLIGHT_SAMPLE}件〜：複勝40%超 / 単回収100%超を強調</span>
      </div>

      {/* ① 枠順別（帯別 ⇔ 1〜8枠別 切替付き） */}
      <TrendTableCard
        title="① 枠順別"
        rows={frameMode === 'band' ? trends.frameBands : trends.frames}
        showFrameBadge={frameMode === 'each'}
        headerRight={
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-[10px] font-semibold dark:border-slate-700 dark:bg-slate-950">
            <button
              type="button"
              onClick={() => setFrameMode('band')}
              className={`rounded-md px-2 py-0.5 transition ${
                frameMode === 'band'
                  ? 'bg-white text-emerald-700 shadow-2xs dark:bg-slate-800 dark:text-emerald-300'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              帯別
            </button>
            <button
              type="button"
              onClick={() => setFrameMode('each')}
              className={`rounded-md px-2 py-0.5 transition ${
                frameMode === 'each'
                  ? 'bg-white text-emerald-700 shadow-2xs dark:bg-slate-800 dark:text-emerald-300'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              1〜8枠
            </button>
          </div>
        }
      />

      {/* ② 脚質別 */}
      <TrendTableCard title="② 脚質別" rows={trends.runningStyles} />

      {/* ③ 人気帯別 */}
      <TrendTableCard title="③ 人気帯別" rows={trends.popularityBands} />

      {/* ④ 馬場状態別 */}
      <TrendTableCard title="④ 馬場状態別" rows={trends.trackConditions} />
    </div>
  );
}

function TrendTableCard({
  title,
  rows,
  showFrameBadge = false,
  headerRight,
}: {
  title: string;
  rows: TrendBucketRow[];
  showFrameBadge?: boolean;
  headerRight?: React.ReactNode;
}) {
  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs dark:border-slate-800 dark:bg-slate-900/80 dark:shadow-none">
      <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/90 px-3 py-2 dark:border-slate-800 dark:bg-slate-900">
        <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100">
          {title}
        </h3>
        {headerRight}
      </div>

      {rows.length === 0 ? (
        <div className="px-3 py-4 text-center text-[11px] text-slate-400 dark:text-slate-500">
          該当データなし
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[330px] border-collapse text-right text-[11px] tabular-nums">
            <thead>
              <tr className="border-b border-slate-200/90 bg-slate-50/60 text-[10px] font-semibold text-slate-500 dark:border-slate-800 dark:bg-slate-950/50 dark:text-slate-400">
                <th className="px-2.5 py-1.5 text-left">条件</th>
                <th className="px-1.5 py-1.5">件数</th>
                <th className="px-1.5 py-1.5">1-2-3着</th>
                <th className="px-1.5 py-1.5">勝率</th>
                <th className="px-1.5 py-1.5">連対</th>
                <th className="px-1.5 py-1.5">複勝</th>
                <th className="px-2.5 py-1.5">単回収</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
              {rows.map((row) => {
                const enough = row.total >= MIN_HIGHLIGHT_SAMPLE;
                const highShow = enough && row.showRate >= 40;
                const highRoi = enough && row.winRoi >= 100;
                const midRoi = enough && !highRoi && row.winRoi >= 80;
                const highlightRow = highShow || highRoi;

                const frameNo = showFrameBadge
                  ? Number(row.key.replace('frame_', ''))
                  : null;
                const frameStyle =
                  frameNo !== null && Number.isFinite(frameNo)
                    ? getFrameColorStyle(frameNo)
                    : null;

                return (
                  <tr
                    key={row.key}
                    className={
                      highlightRow
                        ? 'bg-emerald-50/65 dark:bg-emerald-500/10'
                        : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/40'
                    }
                  >
                    <td className="px-2.5 py-2 text-left font-bold whitespace-nowrap text-slate-900 dark:text-slate-100">
                      <span className="inline-flex items-center gap-1.5">
                        {frameStyle && frameNo !== null && (
                          <span
                            className={`inline-flex h-4 w-4 items-center justify-center rounded border text-[9px] font-bold ${frameStyle.bg} ${frameStyle.text} ${frameStyle.border}`}
                          >
                            {frameNo}
                          </span>
                        )}
                        <span>{row.label}</span>
                      </span>
                    </td>
                    <td className="px-1.5 py-2 text-slate-600 dark:text-slate-300">
                      {row.total}
                    </td>
                    <td className="px-1.5 py-2 whitespace-nowrap text-slate-600 dark:text-slate-300">
                      {row.wins}-{row.seconds}-{row.thirds}
                    </td>
                    <td className="px-1.5 py-2 text-slate-700 dark:text-slate-200">
                      {formatPercent(row.winRate)}
                    </td>
                    <td className="px-1.5 py-2 text-slate-700 dark:text-slate-200">
                      {formatPercent(row.placeRate)}
                    </td>
                    <td
                      className={`px-1.5 py-2 ${
                        highShow
                          ? 'font-bold text-emerald-700 dark:text-emerald-300'
                          : 'text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {formatPercent(row.showRate)}
                    </td>
                    <td
                      className={`px-2.5 py-2 ${
                        highRoi
                          ? 'font-bold text-emerald-700 dark:text-emerald-300'
                          : midRoi
                            ? 'font-semibold text-amber-700 dark:text-amber-300'
                            : 'text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {formatPercent(row.winRoi)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
