import { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BarChart3,
  CalendarClock,
  Check,
  Copy,
  KeyRound,
  Layers,
  Loader2,
  RefreshCw,
  Sparkles,
  Trophy,
  UserRound,
} from 'lucide-react';
import type {
  AggregateStats,
  EntityProfileTarget,
  MacroTrendData,
  RaceTimelineEdition,
  TrendBucketRow,
} from '../types/keiba';
import {
  formatMacroReportMarkdown,
  MACRO_TREND_SECTIONS,
  type GeminiConfig,
  type MacroTrendAnalysisResult,
} from '../lib/gemini';
import {
  formatPercent,
  getFrameColorStyle,
  getTrackConditionClass,
} from '../lib/format';
import type { HelpTopicId } from '../lib/helpGuide';
import { HelpIconButton } from './HelpIconButton';

type TrendCategoryTab = 'basic' | 'detail' | 'timeline';

interface MacroTrendPanelProps {
  trends: MacroTrendData;
  overallStats: AggregateStats;
  conditionSummary: string;
  conditionSignature: string;
  isRaceFiltered: boolean;
  scopeLabel: string;
  raceTimeline: RaceTimelineEdition[];
  geminiConfig: GeminiConfig;
  analyzing: boolean;
  analysisResult: MacroTrendAnalysisResult | null;
  analyzedSignature: string | null;
  analysisError: string | null;
  onRunAnalysis: () => void;
  onGoGeminiSettings: () => void;
  onOpenProfile: (target: EntityProfileTarget) => void;
  onOpenRacePicker: () => void;
  onOpenHelp: (topic: HelpTopicId) => void;
}

const MIN_HIGHLIGHT_SAMPLE = 5;

export function MacroTrendPanel({
  trends,
  overallStats,
  conditionSummary,
  conditionSignature,
  isRaceFiltered,
  scopeLabel,
  raceTimeline,
  geminiConfig,
  analyzing,
  analysisResult,
  analyzedSignature,
  analysisError,
  onRunAnalysis,
  onGoGeminiSettings,
  onOpenProfile,
  onOpenRacePicker,
  onOpenHelp,
}: MacroTrendPanelProps) {
  const [categoryTab, setCategoryTab] = useState<TrendCategoryTab>('basic');
  const [frameMode, setFrameMode] = useState<'band' | 'each'>('band');
  const [ageSexMode, setAgeSexMode] = useState<'age' | 'sex'>('age');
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

  if (overallStats.total === 0 && !isRaceFiltered) {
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
                  下の8切り口（枠・脚質・人気・馬場・性齢・馬体重・上がり・騎手）の集計値のみを軽量JSONで送信し、買い材料・割引材料・穴条件を整理します。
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
              disabled={analyzing || overallStats.total === 0}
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

      {/* 傾向サブビュー切替（基本4軸 / 詳細4軸 / 開催年表） */}
      <div
        role="tablist"
        aria-label="傾向分析カテゴリ切替"
        className="grid grid-cols-3 gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-900"
      >
        <button
          type="button"
          role="tab"
          aria-selected={categoryTab === 'basic'}
          onClick={() => setCategoryTab('basic')}
          className={`flex h-9 items-center justify-center gap-1 rounded-lg text-[11px] font-bold transition ${
            categoryTab === 'basic'
              ? 'bg-white text-emerald-700 shadow-2xs dark:bg-slate-800 dark:text-emerald-300'
              : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
          }`}
        >
          <BarChart3 className="h-3.5 w-3.5 shrink-0" />
          <span>基本4軸</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={categoryTab === 'detail'}
          onClick={() => setCategoryTab('detail')}
          className={`flex h-9 items-center justify-center gap-1 rounded-lg text-[11px] font-bold transition ${
            categoryTab === 'detail'
              ? 'bg-white text-emerald-700 shadow-2xs dark:bg-slate-800 dark:text-emerald-300'
              : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
          }`}
        >
          <Layers className="h-3.5 w-3.5 shrink-0" />
          <span>詳細4軸</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={categoryTab === 'timeline'}
          onClick={() => setCategoryTab('timeline')}
          className={`flex h-9 items-center justify-center gap-1 rounded-lg text-[11px] font-bold transition ${
            categoryTab === 'timeline'
              ? 'bg-white text-sky-700 shadow-2xs dark:bg-slate-800 dark:text-sky-300'
              : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
          }`}
        >
          <CalendarClock className="h-3.5 w-3.5 shrink-0" />
          <span>開催年表</span>
          {isRaceFiltered && raceTimeline.length > 0 && (
            <span className="rounded-full bg-sky-100 px-1.5 py-0.2 text-[9px] font-bold text-sky-700 tabular-nums dark:bg-sky-500/20 dark:text-sky-300">
              {raceTimeline.length}
            </span>
          )}
        </button>
      </div>

      {/* ハイライト凡例（クロス集計表示時） */}
      {categoryTab !== 'timeline' && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-white px-3 py-1.5 text-[10px] text-slate-500 dark:border-slate-800/80 dark:bg-slate-900/60 dark:text-slate-400">
          <span className="inline-flex items-center gap-1 font-semibold text-slate-600 dark:text-slate-300">
            <BarChart3 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>
              {categoryTab === 'basic'
                ? '基本4軸（枠・脚質・人気・馬場）'
                : '詳細4軸（性齢・馬体重・上がり・騎手）'}
            </span>
          </span>
          <span className="shrink-0">
            母数{MIN_HIGHLIGHT_SAMPLE}〜：複40%/単回100%強調
          </span>
        </div>
      )}

      {/* カテゴリ①：基本4軸 */}
      {categoryTab === 'basic' && (
        <div className="space-y-3">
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
      )}

      {/* カテゴリ②：詳細4軸 */}
      {categoryTab === 'detail' && (
        <div className="space-y-3">
          {/* ⑤ 性齢別（年齢別 ⇔ 性別 切替付き） */}
          <TrendTableCard
            title="⑤ 性齢別"
            rows={ageSexMode === 'age' ? trends.ageBands : trends.sexBands}
            headerRight={
              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-[10px] font-semibold dark:border-slate-700 dark:bg-slate-950">
                <button
                  type="button"
                  onClick={() => setAgeSexMode('age')}
                  className={`rounded-md px-2 py-0.5 transition ${
                    ageSexMode === 'age'
                      ? 'bg-white text-emerald-700 shadow-2xs dark:bg-slate-800 dark:text-emerald-300'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  年齢別
                </button>
                <button
                  type="button"
                  onClick={() => setAgeSexMode('sex')}
                  className={`rounded-md px-2 py-0.5 transition ${
                    ageSexMode === 'sex'
                      ? 'bg-white text-emerald-700 shadow-2xs dark:bg-slate-800 dark:text-emerald-300'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  牡・セ / 牝
                </button>
              </div>
            }
          />

          {/* ⑥ 馬体重増減帯別 */}
          <TrendTableCard
            title="⑥ 馬体重増減帯別"
            rows={trends.weightDiffBands}
            headerRight={
              <span className="text-[10px] text-slate-400 dark:text-slate-500">
                計測なし除外
              </span>
            }
          />

          {/* ⑦ 上がり3F順位別 */}
          <TrendTableCard
            title="⑦ 上がり3F順位別"
            rows={trends.last3fRankBands}
          />

          {/* ⑧ 騎手別成績 TOP10（タップで騎手プロフィールを表示） */}
          <TrendTableCard
            title="⑧ 騎手別成績 TOP10"
            rows={trends.topJockeys}
            onRowLabelClick={(jockeyName) =>
              onOpenProfile({ type: 'jockey', name: jockeyName })
            }
            headerRight={
              <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2 py-0.5 text-[10px] font-semibold text-sky-700 dark:bg-sky-500/15 dark:text-sky-300">
                <UserRound className="h-2.5 w-2.5" />
                <span>タップで詳細</span>
              </span>
            }
          />
        </div>
      )}

      {/* カテゴリ③：個別レース 開催年表ビュー */}
      {categoryTab === 'timeline' && (
        <RaceTimelineSection
          isRaceFiltered={isRaceFiltered}
          scopeLabel={scopeLabel}
          editions={raceTimeline}
          onOpenRacePicker={onOpenRacePicker}
          onOpenProfile={onOpenProfile}
        />
      )}
    </div>
  );
}

function RaceTimelineSection({
  isRaceFiltered,
  scopeLabel,
  editions,
  onOpenRacePicker,
  onOpenProfile,
}: {
  isRaceFiltered: boolean;
  scopeLabel: string;
  editions: RaceTimelineEdition[];
  onOpenRacePicker: () => void;
  onOpenProfile: (target: EntityProfileTarget) => void;
}) {
  const summary = useMemo(() => {
    let fav1Wins = 0;
    let frontWins = 0;
    let backWins = 0;
    let bestGoodTime: number | null = null;
    let bestGoodTimeStr: string | null = null;
    let bestGoodYear: number | null = null;

    for (const ed of editions) {
      if (ed.first?.popularity === 1) fav1Wins += 1;
      const st = ed.first?.runningStyle;
      if (st === '逃げ' || st === '先行') frontWins += 1;
      else if (st === '差し' || st === '追込') backWins += 1;

      if (
        ed.trackCondition === '良' &&
        ed.winTime !== null &&
        (bestGoodTime === null || ed.winTime < bestGoodTime)
      ) {
        bestGoodTime = ed.winTime;
        bestGoodTimeStr = ed.winTimeStr;
        bestGoodYear = ed.raceYear;
      }
    }

    return {
      fav1Wins,
      frontWins,
      backWins,
      bestGoodTimeStr,
      bestGoodYear,
    };
  }, [editions]);

  if (!isRaceFiltered) {
    return (
      <section className="rounded-2xl border border-dashed border-sky-300 bg-sky-50/40 px-4 py-8 text-center dark:border-sky-500/35 dark:bg-sky-950/20">
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-sky-100 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300">
          <CalendarClock className="h-5 w-5" />
        </div>
        <h3 className="mt-3 text-sm font-bold text-slate-900 dark:text-slate-100">
          個別レースを選ぶと「開催年表」が見られます
        </h3>
        <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
          ジャパンカップや有馬記念など特定レースを選ぶと、過去10年の勝ち時計・最速上がり3F・1〜3着馬と人気・脚質を年表で一望できます。
        </p>
        <button
          type="button"
          onClick={onOpenRacePicker}
          className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-sky-700 active:scale-95 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400"
        >
          <Trophy className="h-3.5 w-3.5" />
          <span>対象レースを選ぶ</span>
        </button>
      </section>
    );
  }

  if (editions.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-8 text-center dark:border-slate-800 dark:bg-slate-900/40">
        <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
          選択中の開催年条件に一致する「{scopeLabel}」の開催データがありません
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      {/* 年表トレンドサマリー */}
      <section className="rounded-2xl border border-sky-200/90 bg-sky-50/50 p-3 dark:border-sky-500/30 dark:bg-sky-950/20">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1.5">
            <CalendarClock className="h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400" />
            <h3 className="truncate text-xs font-bold text-slate-900 dark:text-slate-100">
              {scopeLabel} 開催年表（{editions.length}開催）
            </h3>
          </div>
          <span className="shrink-0 text-[10px] text-slate-500 dark:text-slate-400">
            降順（新→旧）
          </span>
        </div>

        <div className="mt-2 grid grid-cols-3 gap-1.5 text-center">
          <div className="rounded-xl bg-white/90 px-2 py-1.5 ring-1 ring-slate-200/80 dark:bg-slate-950/70 dark:ring-slate-800">
            <div className="text-[9px] font-medium text-slate-500 dark:text-slate-400">
              1番人気勝利
            </div>
            <div className="mt-0.5 text-xs font-bold text-amber-700 tabular-nums dark:text-amber-300">
              {summary.fav1Wins}勝 / {editions.length}R
            </div>
          </div>
          <div className="rounded-xl bg-white/90 px-2 py-1.5 ring-1 ring-slate-200/80 dark:bg-slate-950/70 dark:ring-slate-800">
            <div className="text-[9px] font-medium text-slate-500 dark:text-slate-400">
              良馬場最速
            </div>
            <div className="mt-0.5 text-xs font-bold text-emerald-700 tabular-nums dark:text-emerald-300">
              {summary.bestGoodTimeStr ?? '-'}
              {summary.bestGoodYear !== null && (
                <span className="ml-0.5 text-[9px] font-medium text-slate-400">
                  ({String(summary.bestGoodYear).slice(-2)})
                </span>
              )}
            </div>
          </div>
          <div className="rounded-xl bg-white/90 px-2 py-1.5 ring-1 ring-slate-200/80 dark:bg-slate-950/70 dark:ring-slate-800">
            <div className="text-[9px] font-medium text-slate-500 dark:text-slate-400">
              勝馬脚質(前:後)
            </div>
            <div className="mt-0.5 text-xs font-bold text-sky-700 tabular-nums dark:text-sky-300">
              逃先{summary.frontWins} : 差追{summary.backWins}
            </div>
          </div>
        </div>
      </section>

      {/* 各年のコンパクト年表カード */}
      <div className="space-y-2">
        {editions.map((ed) => {
          const isUpsetWin =
            ed.first?.popularity !== null &&
            ed.first?.popularity !== undefined &&
            ed.first.popularity >= 6;

          return (
            <article
              key={ed.raceId}
              className="rounded-2xl border border-slate-200 bg-white p-3 shadow-2xs dark:border-slate-800 dark:bg-slate-900/80 dark:shadow-none"
            >
              {/* 上段：開催年・馬場・コース・勝ち時計・最速上がり */}
              <div className="flex flex-wrap items-center justify-between gap-1.5 border-b border-slate-100 pb-2 dark:border-slate-800/80">
                <div className="flex items-center gap-1.5">
                  <span className="rounded-lg bg-slate-900 px-2 py-0.5 text-xs font-black text-white tabular-nums dark:bg-slate-100 dark:text-slate-950">
                    {ed.raceYear}
                  </span>
                  <span
                    className={`rounded border px-1.5 py-0.5 text-[10px] font-bold ${getTrackConditionClass(ed.trackCondition)}`}
                  >
                    {ed.trackCondition}
                  </span>
                  <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                    {ed.place} {ed.surface}
                    {ed.distance}m
                  </span>
                </div>

                <div className="flex items-center gap-2 text-[11px] tabular-nums">
                  <span className="text-slate-500 dark:text-slate-400">
                    時計{' '}
                    <strong className="font-bold text-slate-900 dark:text-slate-100">
                      {ed.winTimeStr ?? '-'}
                    </strong>
                  </span>
                  <span className="text-slate-500 dark:text-slate-400">
                    最速3F{' '}
                    <strong className="font-bold text-emerald-700 dark:text-emerald-300">
                      {ed.fastestLast3f !== null
                        ? ed.fastestLast3f.toFixed(1)
                        : '-'}
                    </strong>
                  </span>
                </div>
              </div>

              {/* 1着馬（人気・脚質・騎手） */}
              {ed.first && (
                <div className="mt-2 flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <span className="inline-flex h-5 w-7 shrink-0 items-center justify-center rounded-md bg-amber-100 text-[10px] font-black text-amber-800 ring-1 ring-amber-300/80 dark:bg-amber-500/20 dark:text-amber-200 dark:ring-amber-400/40">
                      1着
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onOpenProfile({
                          type: 'horse',
                          name: ed.first!.horseName,
                        })
                      }
                      className="truncate text-left text-xs font-bold text-slate-900 underline decoration-slate-300 decoration-dotted underline-offset-2 hover:text-emerald-700 dark:text-white dark:decoration-slate-700 dark:hover:text-emerald-300"
                    >
                      {ed.first.horseName}
                    </button>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center justify-end gap-1 text-[10px] tabular-nums">
                    {ed.first.popularity !== null && (
                      <span
                        className={`rounded-full px-1.5 py-0.5 font-bold ${
                          isUpsetWin
                            ? 'bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-300'
                            : ed.first.popularity === 1
                              ? 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-200'
                              : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                        }`}
                      >
                        {ed.first.popularity}人気
                      </span>
                    )}
                    {ed.first.runningStyle && (
                      <span className="rounded bg-emerald-50 px-1.5 py-0.5 font-semibold text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300">
                        {ed.first.runningStyle}
                      </span>
                    )}
                    {ed.first.jockey && (
                      <button
                        type="button"
                        onClick={() =>
                          onOpenProfile({
                            type: 'jockey',
                            name: ed.first!.jockey!,
                          })
                        }
                        className="font-semibold text-sky-700 hover:underline dark:text-sky-300"
                      >
                        {ed.first.jockey}
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* 2着・3着馬（コンパクト表示） */}
              {(ed.second || ed.third) && (
                <div className="mt-1.5 grid grid-cols-1 gap-1 border-t border-slate-100 pt-1.5 text-[11px] dark:border-slate-800/70">
                  {ed.second && (
                    <div className="flex min-w-0 items-center justify-between gap-1.5 rounded-lg bg-slate-50 px-2 py-1 dark:bg-slate-950/60">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <span className="shrink-0 rounded bg-slate-200 px-1 py-0.2 text-[9px] font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                          2着
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            onOpenProfile({
                              type: 'horse',
                              name: ed.second!.horseName,
                            })
                          }
                          className="truncate text-left font-semibold text-slate-800 hover:text-emerald-700 dark:text-slate-200 dark:hover:text-emerald-300"
                        >
                          {ed.second.horseName}
                        </button>
                      </div>
                      {ed.second.popularity !== null && (
                        <span
                          className={`shrink-0 text-[10px] font-semibold tabular-nums ${
                            ed.second.popularity >= 6
                              ? 'text-rose-700 dark:text-rose-300'
                              : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {ed.second.popularity}人気
                        </span>
                      )}
                    </div>
                  )}

                  {ed.third && (
                    <div className="flex min-w-0 items-center justify-between gap-1.5 rounded-lg bg-slate-50 px-2 py-1 dark:bg-slate-950/60">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <span className="shrink-0 rounded bg-orange-100 px-1 py-0.2 text-[9px] font-bold text-orange-800 dark:bg-orange-500/20 dark:text-orange-300">
                          3着
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            onOpenProfile({
                              type: 'horse',
                              name: ed.third!.horseName,
                            })
                          }
                          className="truncate text-left font-semibold text-slate-800 hover:text-emerald-700 dark:text-slate-200 dark:hover:text-emerald-300"
                        >
                          {ed.third.horseName}
                        </button>
                      </div>
                      {ed.third.popularity !== null && (
                        <span
                          className={`shrink-0 text-[10px] font-semibold tabular-nums ${
                            ed.third.popularity >= 6
                              ? 'text-rose-700 dark:text-rose-300'
                              : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {ed.third.popularity}人気
                        </span>
                      )}
                    </div>
                  )}
                </div>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
}

function TrendTableCard({
  title,
  rows,
  showFrameBadge = false,
  onRowLabelClick,
  headerRight,
}: {
  title: string;
  rows: TrendBucketRow[];
  showFrameBadge?: boolean;
  onRowLabelClick?: (label: string) => void;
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
                        {onRowLabelClick ? (
                          <button
                            type="button"
                            onClick={() => onRowLabelClick(row.label)}
                            title={`${row.label}のプロフィール・通算成績を見る`}
                            className="inline-flex items-center gap-1 text-left font-bold text-sky-700 underline decoration-sky-300 decoration-dotted underline-offset-2 transition hover:text-sky-600 dark:text-sky-300 dark:decoration-sky-500/50 dark:hover:text-sky-200"
                          >
                            <span>{row.label}</span>
                          </button>
                        ) : (
                          <span>{row.label}</span>
                        )}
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
