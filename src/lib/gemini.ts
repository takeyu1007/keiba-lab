import type {
  AggregateStats,
  MacroTrendData,
  RaceResult,
  TrendBucketRow,
} from '../types/keiba';

const GEMINI_API_KEY_STORAGE = 'keibalab.geminiApiKey.v1';
const GEMINI_MODEL_STORAGE = 'keibalab.geminiModel.v1';

export const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';

export interface GeminiModelPreset {
  id: string;
  label: string;
  tag: string;
  description: string;
}

export const GEMINI_MODEL_PRESETS: GeminiModelPreset[] = [
  {
    id: 'gemini-3.5-flash-lite',
    label: '標準・速い',
    tag: 'おすすめ',
    description: '軽量・高速。普段のデータ整理に最適',
  },
  {
    id: 'gemini-3.8-flash',
    label: 'じっくり高精度',
    tag: '高精度',
    description: 'より詳しい多角的な比較整理向け',
  },
];

export interface AvailableGeminiModel {
  id: string;
  displayName: string;
  description: string;
}

export const USER_FOCUS_QUICK_CHIPS: readonly string[] = [
  '騎手・乗り替わりの影響',
  '枠順・スタート位置取り',
  '馬場状態・時計への適性',
  'ローテ・馬体重の増減',
];

export interface StructuredFactReport {
  winning_formula: string;
  upset_or_risk: string;
  course_pace_fit: string;
  next_check_point: string;
  user_focus_analysis?: string;
}

export interface FactReportSectionDef {
  key: keyof StructuredFactReport;
  badge: string;
  title: string;
  subtitle: string;
}

export const BASE_FACT_REPORT_SECTIONS: ReadonlyArray<FactReportSectionDef> = [
  {
    key: 'winning_formula',
    badge: '①',
    title: '好走の共通条件',
    subtitle: '何が勝敗を分けているか',
  },
  {
    key: 'upset_or_risk',
    badge: '②',
    title: '波乱・凡走のサイン',
    subtitle: '穴パターン・危険な傾向',
  },
  {
    key: 'course_pace_fit',
    badge: '③',
    title: '問われる適性・展開の仮説',
    subtitle: '瞬発力か持続力か等の能力質',
  },
  {
    key: 'next_check_point',
    badge: '④',
    title: '次に検証すべき視点',
    subtitle: '予想のヒント・次アクション',
  },
];

export const USER_FOCUS_SECTION: FactReportSectionDef = {
  key: 'user_focus_analysis',
  badge: '⑤',
  title: '指定観点の分析',
  subtitle: '追加フォーカスの深掘り',
};

export const GEMINI_SYSTEM_PROMPT = [
  'あなたは論理的な競馬データ分析を支援する専門アナリストです。',
  '',
  '【絶対厳守の禁止事項】',
  '1. 特定の馬の推奨、本命の断定、勝ち馬の予想（「〇〇が勝ちそうです」「〇〇が有望・狙い目」等）は絶対に行わないでください。',
  '2. 挨拶や前置き文（「ご提示いただいたデータから〜」「分析結果は以下の通りです」等）は一切含めず、指定されたJSONオブジェクトのみを返してください。',
  '3. 比較表を見れば一目で分かる単なる数値の羅列や範囲説明（「タイムは2:20.3〜2:25.8の範囲にあります」「上がりは32.7〜34.7秒です」等）は禁止です。',
  '',
  '【出力方針】',
  '比較対象のデータ同士を突き合わせた結果から読み取れる「相関関係・因果の仮説・人間が予想を組み立てる上での着眼点」のみを、各キー1〜2文で端的に言語化してください。',
  '- winning_formula: 着順上位と下位を分けている決定的な条件差（脚質・上がり3F順位・通過順位などの相関）',
  '- upset_or_risk: 人気と着順の乖離、馬体重増減、枠順などから見える穴パターンや凡走リスクの傾向',
  '- course_pace_fit: 走破時計や通過順の並びから推測される、この条件で問われる能力の質（瞬発力勝負か持続力勝負か等）の仮説',
  '- next_check_point: 上記を踏まえ、ユーザーが検索フィルタや当日の馬場・オッズ確認で次に検証すべき具体的な条件の提案',
  '- user_focus_analysis（スキーマに含まれる場合のみ）: ユーザーが指定した観点に絞った数値相関・仮説・着眼点',
].join('\n');

function buildFactResponseSchema(includeUserFocus: boolean) {
  const properties: Record<string, { type: string; description: string }> = {
    winning_formula: {
      type: 'STRING',
      description:
        '① 好走の共通条件（何が勝敗を分けているか）：着順上位と下位を分けている決定的な数値差や相関を1〜2文で端的に記述。単なる数値羅列・予想は禁止。',
    },
    upset_or_risk: {
      type: 'STRING',
      description:
        '② 波乱・凡走のサイン（穴パターン・危険な傾向）：人気と着順の乖離、馬体重増減、枠順などから見える注意点を1〜2文で記述。特定馬の推奨は禁止。',
    },
    course_pace_fit: {
      type: 'STRING',
      description:
        '③ 問われる適性・展開の仮説：走破時計や通過順から推測される求められる能力の質（瞬発力勝負・持続力勝負など）の仮説を1〜2文で記述。',
    },
    next_check_point: {
      type: 'STRING',
      description:
        '④ 次に検証すべき視点（予想のヒント）：ユーザーが検索フィルタや当日の馬場・オッズ確認で次にチェックすべき具体的な条件提案を1〜2文で記述。',
    },
  };

  const required = [
    'winning_formula',
    'upset_or_risk',
    'course_pace_fit',
    'next_check_point',
  ];

  if (includeUserFocus) {
    properties.user_focus_analysis = {
      type: 'STRING',
      description:
        '⑤ 指定観点の分析：ユーザーが指定した追加フォーカス観点について、比較データ同士の突き合わせから読み取れる相関・仮説・着眼点を1〜2文で端的に記述。予想・推奨は禁止。',
    };
    required.push('user_focus_analysis');
  }

  return {
    type: 'OBJECT',
    properties,
    required,
  };
}

export interface GeminiConfig {
  apiKey: string;
  model: string;
}

export function loadGeminiConfig(): GeminiConfig {
  try {
    const apiKey = (
      window.localStorage.getItem(GEMINI_API_KEY_STORAGE) ?? ''
    ).trim();
    const savedModel = (
      window.localStorage.getItem(GEMINI_MODEL_STORAGE) ?? ''
    ).trim();
    return {
      apiKey,
      model: savedModel || DEFAULT_GEMINI_MODEL,
    };
  } catch {
    return {
      apiKey: '',
      model: DEFAULT_GEMINI_MODEL,
    };
  }
}

export function saveGeminiApiKey(apiKey: string): void {
  try {
    const trimmed = apiKey.trim();
    if (trimmed) {
      window.localStorage.setItem(GEMINI_API_KEY_STORAGE, trimmed);
    } else {
      window.localStorage.removeItem(GEMINI_API_KEY_STORAGE);
    }
  } catch {
    // ignore storage errors
  }
}

export function clearGeminiApiKey(): void {
  try {
    window.localStorage.removeItem(GEMINI_API_KEY_STORAGE);
  } catch {
    // ignore storage errors
  }
}

export function saveGeminiModel(model: string): void {
  try {
    const trimmed = model.trim() || DEFAULT_GEMINI_MODEL;
    window.localStorage.setItem(GEMINI_MODEL_STORAGE, trimmed);
  } catch {
    // ignore storage errors
  }
}

export class GeminiApiError extends Error {
  readonly status?: number;
  readonly rawMessage?: string;

  constructor(message: string, status?: number, rawMessage?: string) {
    super(message);
    this.name = 'GeminiApiError';
    this.status = status;
    this.rawMessage = rawMessage;
  }
}

interface GeminiGenerateResponse {
  candidates?: Array<{
    content?: {
      parts?: Array<{ text?: string }>;
    };
    finishReason?: string;
  }>;
  usageMetadata?: {
    promptTokenCount?: number;
    candidatesTokenCount?: number;
    totalTokenCount?: number;
  };
  error?: {
    code?: number;
    message?: string;
    status?: string;
  };
}

function buildEndpointUrl(model: string, apiKey: string): string {
  const cleanModel = model.trim() || DEFAULT_GEMINI_MODEL;
  return `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    cleanModel,
  )}:generateContent?key=${encodeURIComponent(apiKey.trim())}`;
}

function formatGeminiError(
  status: number,
  model: string,
  apiMessage?: string,
  apiStatus?: string,
): string {
  const lower = `${apiMessage ?? ''} ${apiStatus ?? ''}`.toLowerCase();

  if (
    status === 400 &&
    (lower.includes('api key not valid') ||
      lower.includes('api_key_invalid') ||
      lower.includes('invalid api key'))
  ) {
    return 'APIキーが不正です。Google AI Studio で発行したキーが正しく入力されているか確認してください。';
  }
  if (status === 401 || status === 403) {
    return '認証エラー（403）です。APIキーの権限設定・リファラ制限・有効化状態を確認してください。';
  }
  if (
    status === 404 ||
    lower.includes('not found') ||
    lower.includes('is not supported')
  ) {
    return `モデル「${model}」が利用できません（404）。モデル選択から別のモデルを選ぶか、モデルIDを確認してください。`;
  }
  if (
    status === 429 ||
    lower.includes('quota') ||
    lower.includes('resource_exhausted')
  ) {
    return 'APIの利用上限（クォータ超過・429）に達しました。少し時間を置くか、軽量モデルへ切り替えてお試しください。';
  }
  if (status >= 500) {
    return `Gemini API サーバー側で一時的なエラー（${status}）が発生しています。少し時間を置いて再試行してください。`;
  }
  return `Gemini API エラー（HTTP ${status}）: ${apiMessage || '応答の取得に失敗しました'}`;
}

async function callGeminiApi(
  apiKey: string,
  model: string,
  body: Record<string, unknown>,
): Promise<{ data: GeminiGenerateResponse; elapsedMs: number }> {
  const trimmedKey = apiKey.trim();
  const trimmedModel = model.trim() || DEFAULT_GEMINI_MODEL;

  if (!trimmedKey) {
    throw new GeminiApiError('Gemini APIキーが入力されていません。');
  }

  const start = performance.now();
  let res: Response;
  try {
    res = await fetch(buildEndpointUrl(trimmedModel, trimmedKey), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });
  } catch {
    throw new GeminiApiError(
      'ネットワーク接続に失敗しました。インターネット接続またはブラウザの通信制限を確認してください。',
    );
  }

  const elapsedMs = Math.max(1, Math.round(performance.now() - start));

  let data: GeminiGenerateResponse = {};
  try {
    data = (await res.json()) as GeminiGenerateResponse;
  } catch {
    // non-JSON response
  }

  if (!res.ok) {
    throw new GeminiApiError(
      formatGeminiError(
        res.status,
        trimmedModel,
        data.error?.message,
        data.error?.status,
      ),
      res.status,
      data.error?.message,
    );
  }

  return { data, elapsedMs };
}

export interface ConnectionTestResult {
  elapsedMs: number;
  model: string;
}

/**
 * 最小トークンで Gemini REST API の疎通テストを実行する
 */
export async function testGeminiConnection(
  apiKey: string,
  model: string,
): Promise<ConnectionTestResult> {
  const trimmedModel = model.trim() || DEFAULT_GEMINI_MODEL;
  const { elapsedMs } = await callGeminiApi(apiKey, trimmedModel, {
    contents: [
      {
        role: 'user',
        parts: [{ text: 'OK' }],
      },
    ],
    generationConfig: {
      maxOutputTokens: 8,
      temperature: 0,
    },
  });

  return { elapsedMs, model: trimmedModel };
}

/**
 * トークン消費ガード: 比較トレイ（最大5件）から分析に必要なカラムだけを抽出した軽量JSONへ整形
 */
export function buildCompactComparePayload(items: RaceResult[]) {
  return items.slice(0, 5).map((item) => ({
    year: item.race_year,
    race: item.race_name,
    place: item.place,
    surface: item.surface,
    distance: item.distance,
    track: item.track_condition,
    finish:
      item.finish_order >= 99
        ? item.popularity === null
          ? '取消'
          : '中止'
        : item.finish_order,
    frame: item.frame_no,
    horseNo: item.horse_no,
    horse: item.horse_name,
    sexAge: item.sex_age,
    weightCarried: item.weight_carried,
    jockey: item.jockey,
    horseWeight: item.horse_weight,
    weightDiff: item.weight_diff,
    time: item.finish_time_str,
    last3f: item.last_3f,
    last3fRank: item.last_3f_rank,
    passing: item.passing_order,
    style: item.running_style,
    popularity: item.popularity,
    odds: item.odds,
  }));
}

export interface FactAnalysisResult {
  report: StructuredFactReport;
  userFocus: string;
  model: string;
  elapsedMs: number;
  totalTokens: number | null;
}

export function parseStructuredFactReport(
  rawText: string,
  expectUserFocus: boolean,
): StructuredFactReport {
  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    throw new GeminiApiError(
      'AIからのJSON構造化応答の解析に失敗しました。再生成をお試しください。',
    );
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new GeminiApiError(
      'AIからの応答形式が不正です。再生成をお試しください。',
    );
  }

  const obj = parsed as Record<string, unknown>;
  const readField = (key: keyof StructuredFactReport): string => {
    const val = obj[key];
    if (typeof val === 'string' && val.trim().length > 0) {
      return val.trim();
    }
    return '該当データのみからは明確な相関・傾向を断定できませんでした。';
  };

  const report: StructuredFactReport = {
    winning_formula: readField('winning_formula'),
    upset_or_risk: readField('upset_or_risk'),
    course_pace_fit: readField('course_pace_fit'),
    next_check_point: readField('next_check_point'),
  };

  if (expectUserFocus) {
    report.user_focus_analysis = readField('user_focus_analysis');
  }

  return report;
}

export function formatFactReportMarkdown(
  report: StructuredFactReport,
  userFocus?: string,
): string {
  const lines = BASE_FACT_REPORT_SECTIONS.map(
    (sec) => `- **${sec.badge} ${sec.title}（${sec.subtitle}）:** ${report[sec.key]}`,
  );

  if (report.user_focus_analysis) {
    const focusLabel = userFocus?.trim()
      ? `（${userFocus.trim()}）`
      : '';
    lines.push(
      `- **${USER_FOCUS_SECTION.badge} ${USER_FOCUS_SECTION.title}${focusLabel}:** ${report.user_focus_analysis}`,
    );
  }

  return lines.join('\n');
}

/**
 * 比較トレイ内の選択データ（最大5件）を Gemini API に送信し、
 * 仮説・着眼点重視の固定4観点（＋ユーザー指定時は5観点目）JSON構造化出力で整理する
 */
export async function analyzeCompareItemsWithGemini(
  items: RaceResult[],
  apiKey: string,
  model: string,
  userFocus = '',
): Promise<FactAnalysisResult> {
  if (items.length === 0) {
    throw new GeminiApiError('比較トレイにデータがありません。');
  }

  const trimmedModel = model.trim() || DEFAULT_GEMINI_MODEL;
  const trimmedFocus = userFocus.trim();
  const hasUserFocus = trimmedFocus.length > 0;
  const compactRows = buildCompactComparePayload(items);

  const userPromptParts = [
    `比較対象データ（${compactRows.length}件）:`,
    JSON.stringify(compactRows),
  ];
  if (hasUserFocus) {
    userPromptParts.push(
      '',
      `【追加で深掘りしたいユーザー指定観点】: 「${trimmedFocus}」`,
      '上記の指定観点について、データ同士の突き合わせから読み取れる相関・仮説・着眼点を user_focus_analysis に記述してください。',
    );
  }

  const { data, elapsedMs } = await callGeminiApi(apiKey, trimmedModel, {
    systemInstruction: {
      parts: [{ text: GEMINI_SYSTEM_PROMPT }],
    },
    contents: [
      {
        role: 'user',
        parts: [{ text: userPromptParts.join('\n') }],
      },
    ],
    generationConfig: {
      temperature: 0.25,
      maxOutputTokens: 1200,
      responseMimeType: 'application/json',
      responseSchema: buildFactResponseSchema(hasUserFocus),
    },
  });

  const parts = data.candidates?.[0]?.content?.parts ?? [];
  const rawText = parts
    .map((p) => p.text ?? '')
    .join('')
    .trim();

  if (!rawText) {
    throw new GeminiApiError(
      'AIから有効な応答を取得できませんでした。再試行してください。',
    );
  }

  return {
    report: parseStructuredFactReport(rawText, hasUserFocus),
    userFocus: trimmedFocus,
    model: trimmedModel,
    elapsedMs,
    totalTokens: data.usageMetadata?.totalTokenCount ?? null,
  };
}

interface GeminiModelsListResponse {
  models?: Array<{
    name?: string;
    displayName?: string;
    description?: string;
    supportedGenerationMethods?: string[];
  }>;
  error?: {
    code?: number;
    message?: string;
    status?: string;
  };
}

const EXCLUDED_MODEL_KEYWORDS = [
  'embedding',
  'imagen',
  'veo',
  'tts',
  'audio',
  'robotics',
  'computer-use',
  'aqa',
  'bison',
  'gecko',
];

/**
 * ユーザーの API キーで利用可能な generateContent 対応 Gemini モデル一覧を取得する
 */
export async function listAvailableGeminiModels(
  apiKey: string,
): Promise<AvailableGeminiModel[]> {
  const trimmedKey = apiKey.trim();
  if (!trimmedKey) {
    throw new GeminiApiError(
      '先に Gemini APIキーを入力または保存してから一覧を取得してください。',
    );
  }

  const url = `https://generativelanguage.googleapis.com/v1beta/models?pageSize=100&key=${encodeURIComponent(
    trimmedKey,
  )}`;

  let res: Response;
  try {
    res = await fetch(url, { method: 'GET' });
  } catch {
    throw new GeminiApiError(
      'ネットワーク接続に失敗しました。インターネット接続を確認してください。',
    );
  }

  let data: GeminiModelsListResponse = {};
  try {
    data = (await res.json()) as GeminiModelsListResponse;
  } catch {
    // ignore non-JSON body
  }

  if (!res.ok) {
    throw new GeminiApiError(
      formatGeminiError(
        res.status,
        'models.list',
        data.error?.message,
        data.error?.status,
      ),
      res.status,
      data.error?.message,
    );
  }

  const rawModels = Array.isArray(data.models) ? data.models : [];
  const filtered: AvailableGeminiModel[] = [];

  for (const item of rawModels) {
    const rawName = item.name ?? '';
    if (!rawName.startsWith('models/gemini-')) continue;

    const methods = Array.isArray(item.supportedGenerationMethods)
      ? item.supportedGenerationMethods
      : [];
    if (!methods.includes('generateContent')) continue;

    const id = rawName.replace(/^models\//, '');
    const lowerId = id.toLowerCase();
    if (EXCLUDED_MODEL_KEYWORDS.some((kw) => lowerId.includes(kw))) continue;

    filtered.push({
      id,
      displayName: (item.displayName || id).trim(),
      description: (item.description || '').trim(),
    });
  }

  // 新しい世代・flash/pro を上に出やすく降順ソート
  filtered.sort((a, b) =>
    b.id.localeCompare(a.id, 'en', { numeric: true, sensitivity: 'base' }),
  );

  if (filtered.length === 0) {
    throw new GeminiApiError(
      '利用可能なテキスト生成モデルが見つかりませんでした。APIキーの権限をご確認ください。',
    );
  }

  return filtered;
}

// ============================================================================
// Phase 3-A: マクロ傾向分析（SQLite GROUP BY クロス集計結果の AI 言語化）
// ============================================================================

export interface StructuredMacroTrendReport {
  strong_patterns: string;
  weak_patterns: string;
  upset_conditions: string;
  data_caveats: string;
}

export interface MacroTrendSectionDef {
  key: keyof StructuredMacroTrendReport;
  badge: string;
  title: string;
  subtitle: string;
  tone: 'emerald' | 'rose' | 'amber' | 'slate';
}

export const MACRO_TREND_SECTIONS: ReadonlyArray<MacroTrendSectionDef> = [
  {
    key: 'strong_patterns',
    badge: '①',
    title: '好走パターン（買い材料）',
    subtitle: '数値が突出している枠・脚質・人気帯',
    tone: 'emerald',
  },
  {
    key: 'weak_patterns',
    badge: '②',
    title: '苦戦パターン（消し・割引材料）',
    subtitle: '好走率・回収率が極端に低いゾーン',
    tone: 'rose',
  },
  {
    key: 'upset_conditions',
    badge: '③',
    title: '穴馬の激走条件',
    subtitle: '人気薄が馬券内に絡む際の共通点',
    tone: 'amber',
  },
  {
    key: 'data_caveats',
    badge: '④',
    title: 'データ上の注意点',
    subtitle: '母数不足や偏りに関する客観的補足',
    tone: 'slate',
  },
];

export interface MacroTrendAnalysisResult {
  report: StructuredMacroTrendReport;
  conditionSummary: string;
  model: string;
  elapsedMs: number;
  totalTokens: number | null;
}

const GEMINI_MACRO_SYSTEM_PROMPT = [
  'あなたは論理的な競馬データ分析を支援する統計アナリストです。',
  '',
  '【絶対厳守の禁止事項】',
  '1. 特定の馬の予想・推奨や根拠のない断定は絶対に行わないでください。',
  '2. 挨拶や前置き文は一切含めず、指定された JSON オブジェクトのみを返してください。',
  '3. 全行の単なる読み上げではなく、全体ベースラインとの差や回収率の歪みなど、予想の組み立てに直結する特徴だけを各キー1〜2文で端的に言語化してください。',
  '',
  '【出力方針】',
  '- strong_patterns: 全体平均と比較して複勝率・勝率・単勝回収率が明確に高い枠順・脚質・人気帯・馬場・性齢・馬体重増減・上がり3F順位・相性の良い騎手の特徴',
  '- weak_patterns: 明らかに勝率・複勝率・単勝回収率が落ち込む割引ゾーンや危険パターン（枠・脚質・年齢・馬体重増減・上がり順位など）',
  '- upset_conditions: 4番人気以下（中穴〜大穴）や単勝回収率100%超ゾーンから読み取れる、波乱・穴馬激走の傾向や狙い目',
  '- data_caveats: 母数（出走数）が少ない条件、重/不良馬場や極端な馬体重増減のサンプル不足、特定条件への偏りなど判断時に注意すべき統計的補足',
].join('\n');

const MACRO_TREND_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    strong_patterns: {
      type: 'STRING',
      description:
        '① 好走パターン（買い材料）：数値が突出している枠・脚質・人気帯・馬場の特徴を1〜2文で端的に記述。',
    },
    weak_patterns: {
      type: 'STRING',
      description:
        '② 苦戦パターン（消し・割引材料）：極端に好走率・回収率が低いゾーンを1〜2文で端的に記述。',
    },
    upset_conditions: {
      type: 'STRING',
      description:
        '③ 穴馬の激走条件：人気薄が馬券内に絡む際の共通点・高回収率ゾーンを1〜2文で記述。',
    },
    data_caveats: {
      type: 'STRING',
      description:
        '④ データ上の注意点：母数不足やサンプル偏りに関する客観的補足を1〜2文で記述。',
    },
  },
  required: [
    'strong_patterns',
    'weak_patterns',
    'upset_conditions',
    'data_caveats',
  ],
};

function compactBuckets(rows: TrendBucketRow[]) {
  return rows.map((r) => ({
    label: r.label,
    n: r.total,
    record: `${r.wins}-${r.seconds}-${r.thirds}`,
    winPct: Number(r.winRate.toFixed(1)),
    placePct: Number(r.placeRate.toFixed(1)),
    showPct: Number(r.showRate.toFixed(1)),
    winRoi: Number(r.winRoi.toFixed(1)),
  }));
}

export function buildCompactMacroPayload(
  trends: MacroTrendData,
  overall: AggregateStats,
  conditionSummary: string,
) {
  return {
    condition: conditionSummary,
    overall: {
      n: overall.total,
      record: `${overall.wins}-${overall.seconds}-${overall.thirds}-${overall.others}`,
      winPct: Number(overall.winRate.toFixed(1)),
      placePct: Number(overall.placeRate.toFixed(1)),
      showPct: Number(overall.showRate.toFixed(1)),
      winRoi: Number(overall.winRoi.toFixed(1)),
    },
    byFrameBand: compactBuckets(trends.frameBands),
    byFrame: compactBuckets(trends.frames),
    byRunningStyle: compactBuckets(trends.runningStyles),
    byPopularity: compactBuckets(trends.popularityBands),
    byTrackCondition: compactBuckets(trends.trackConditions),
    byAge: compactBuckets(trends.ageBands),
    bySex: compactBuckets(trends.sexBands),
    byWeightDiff: compactBuckets(trends.weightDiffBands),
    byLast3fRank: compactBuckets(trends.last3fRankBands),
    topJockeys: compactBuckets(trends.topJockeys.slice(0, 6)),
  };
}

function parseStructuredMacroReport(rawText: string): StructuredMacroTrendReport {
  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    throw new GeminiApiError(
      'AIからのJSON構造化応答の解析に失敗しました。再生成をお試しください。',
    );
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new GeminiApiError(
      'AIの応答形式が想定と異なりました。再生成をお試しください。',
    );
  }

  const obj = parsed as Record<string, unknown>;
  const readField = (key: keyof StructuredMacroTrendReport): string => {
    const val = obj[key];
    return typeof val === 'string' ? val.trim() : '';
  };

  const report: StructuredMacroTrendReport = {
    strong_patterns: readField('strong_patterns'),
    weak_patterns: readField('weak_patterns'),
    upset_conditions: readField('upset_conditions'),
    data_caveats: readField('data_caveats'),
  };

  if (
    !report.strong_patterns &&
    !report.weak_patterns &&
    !report.upset_conditions &&
    !report.data_caveats
  ) {
    throw new GeminiApiError(
      'AIから有効な傾向レポートを取得できませんでした。再生成をお試しください。',
    );
  }

  return report;
}

export function formatMacroReportMarkdown(
  report: StructuredMacroTrendReport,
  conditionSummary: string,
): string {
  const lines: string[] = [
    `# マクロ傾向分析（${conditionSummary}）`,
    '',
  ];
  for (const sec of MACRO_TREND_SECTIONS) {
    const body = report[sec.key];
    if (body) {
      lines.push(`### ${sec.badge} ${sec.title}`, body, '');
    }
  }
  return lines.join('\n').trim();
}

/**
 * SQLite GROUP BY クロス集計結果（軽量JSONのみ）を Gemini API へ送信し、
 * マクロ傾向を4ブロックの構造化JSONで言語化する
 */
export async function analyzeMacroTrendWithGemini(
  trends: MacroTrendData,
  overall: AggregateStats,
  conditionSummary: string,
  apiKey: string,
  model: string,
): Promise<MacroTrendAnalysisResult> {
  if (overall.total === 0) {
    throw new GeminiApiError('該当データが0件のため傾向を分析できません。');
  }

  const trimmedModel = model.trim() || DEFAULT_GEMINI_MODEL;
  const compactPayload = buildCompactMacroPayload(
    trends,
    overall,
    conditionSummary,
  );

  const { data, elapsedMs } = await callGeminiApi(apiKey, trimmedModel, {
    systemInstruction: {
      parts: [{ text: GEMINI_MACRO_SYSTEM_PROMPT }],
    },
    contents: [
      {
        role: 'user',
        parts: [
          {
            text: `対象条件と条件別クロス集計データ:\n${JSON.stringify(compactPayload)}`,
          },
        ],
      },
    ],
    generationConfig: {
      temperature: 0.2,
      maxOutputTokens: 1200,
      responseMimeType: 'application/json',
      responseSchema: MACRO_TREND_RESPONSE_SCHEMA,
    },
  });

  const parts = data.candidates?.[0]?.content?.parts ?? [];
  const rawText = parts
    .map((p) => p.text ?? '')
    .join('')
    .trim();

  if (!rawText) {
    throw new GeminiApiError(
      'AIから有効な応答を取得できませんでした。再試行してください。',
    );
  }

  return {
    report: parseStructuredMacroReport(rawText),
    conditionSummary,
    model: trimmedModel,
    elapsedMs,
    totalTokens: data.usageMetadata?.totalTokenCount ?? null,
  };
}
