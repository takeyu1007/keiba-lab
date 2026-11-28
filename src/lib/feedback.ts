export const FEEDBACK_CATEGORIES = [
  '追加してほしいレース',
  '機能のご要望',
  '使いにくい・不具合',
  'その他・感想',
] as const;

export type FeedbackCategory = (typeof FEEDBACK_CATEGORIES)[number];

export const MAX_FEEDBACK_MESSAGE_LENGTH = 2000;
export const MAX_FEEDBACK_NAME_LENGTH = 30;
export const FEEDBACK_COOLDOWN_MS = 30_000;
export const FEEDBACK_TIMEOUT_MS = 10_000;

const CLIENT_ID_STORAGE_KEY = 'keibalab.feedbackClientId.v1';

export interface FeedbackAppStateSummary {
  tab: string;
  activeFilterCount: number;
  hasSearchQuery: boolean;
  compareCount: number;
  hasGeminiApiKey: boolean;
}

export interface FeedbackSubmitInput {
  category: FeedbackCategory;
  message: string;
  name: string;
  website: string; // 隠しハニーポット
  dbVersion: string;
  theme: 'light' | 'dark';
  appState: FeedbackAppStateSummary;
}

export function getFeedbackEndpoint(): string {
  return (import.meta.env.VITE_FEEDBACK_ENDPOINT ?? '').trim();
}

function getOrCreateClientId(): string {
  try {
    const existing = window.localStorage.getItem(CLIENT_ID_STORAGE_KEY);
    if (existing && existing.length >= 8) return existing;
    const next =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID().replace(/-/g, '')
        : `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    window.localStorage.setItem(CLIENT_ID_STORAGE_KEY, next);
    return next;
  } catch {
    return `anon_${Date.now().toString(36)}`;
  }
}

export function getSimpleUserAgent(): string {
  if (typeof navigator === 'undefined') return 'Unknown';
  const ua = navigator.userAgent || '';

  let os = 'Other OS';
  if (/iPhone|iPad|iPod/i.test(ua)) os = 'iOS';
  else if (/Android/i.test(ua)) os = 'Android';
  else if (/Windows/i.test(ua)) os = 'Windows';
  else if (/Macintosh|Mac OS X/i.test(ua)) os = 'macOS';
  else if (/Linux/i.test(ua)) os = 'Linux';

  let browser = 'Other Browser';
  if (/Edg\//i.test(ua)) browser = 'Edge';
  else if (/CriOS|Chrome\//i.test(ua)) browser = 'Chrome';
  else if (/FxiOS|Firefox\//i.test(ua)) browser = 'Firefox';
  else if (/Safari\//i.test(ua)) browser = 'Safari';

  const standalone =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(display-mode: standalone)').matches;

  return `${os} / ${browser}${standalone ? ' (PWA)' : ''}`;
}

export function getViewportString(): string {
  if (typeof window === 'undefined') return 'unknown';
  return `${window.innerWidth}x${window.innerHeight}`;
}

interface GasFeedbackResponse {
  ok?: boolean;
  error?: string;
}

export async function submitFeedback(
  input: FeedbackSubmitInput,
): Promise<void> {
  const endpoint = getFeedbackEndpoint();
  if (!endpoint) {
    throw new Error('現在フィードバック受付を停止しています（管理者設定待ち）');
  }

  const trimmedMessage = input.message.trim();
  if (!trimmedMessage) {
    throw new Error('ご意見・要望の内容を入力してください。');
  }
  if (trimmedMessage.length > MAX_FEEDBACK_MESSAGE_LENGTH) {
    throw new Error(
      `内容は${MAX_FEEDBACK_MESSAGE_LENGTH.toLocaleString()}文字以内で入力してください。`,
    );
  }

  const trimmedName = input.name.trim().slice(0, MAX_FEEDBACK_NAME_LENGTH);

  const payload = {
    category: input.category,
    message: trimmedMessage,
    name: trimmedName || '匿名',
    website: input.website,
    clientId: getOrCreateClientId(),
    dbVersion: input.dbVersion,
    theme: input.theme,
    viewport: getViewportString(),
    appState: [
      `tab:${input.appState.tab}`,
      `filters:${input.appState.activeFilterCount}`,
      `query:${input.appState.hasSearchQuery}`,
      `compare:${input.appState.compareCount}`,
      `apiKey:${input.appState.hasGeminiApiKey}`,
    ].join(', '),
    userAgent: getSimpleUserAgent(),
  };

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), FEEDBACK_TIMEOUT_MS);

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    if (!res.ok) {
      throw new Error(
        '送信に失敗しました。電波状況を確認して再度お試しください。',
      );
    }

    let data: GasFeedbackResponse | null = null;
    try {
      data = (await res.json()) as GasFeedbackResponse;
    } catch {
      // GASがJSON以外を返した場合は失敗扱い
      throw new Error(
        '送信に失敗しました。電波状況を確認して再度お試しください。',
      );
    }

    if (!data?.ok) {
      throw new Error(
        data?.error ||
          '送信に失敗しました。電波状況を確認して再度お試しください。',
      );
    }
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error(
        '送信がタイムアウトしました。電波状況を確認して再度お試しください。',
      );
    }
    if (err instanceof TypeError) {
      throw new Error(
        '送信に失敗しました。電波状況を確認して再度お試しください。',
      );
    }
    if (err instanceof Error) {
      throw err;
    }
    throw new Error(
      '送信に失敗しました。電波状況を確認して再度お試しください。',
    );
  } finally {
    window.clearTimeout(timer);
  }
}
