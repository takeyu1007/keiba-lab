import { resolveAssetUrl } from './db';

export interface PwaRuntimeStatus {
  supported: boolean;
  registered: boolean;
  offlineReady: boolean;
  updateAvailable: boolean;
  online: boolean;
}

let activeRegistration: ServiceWorkerRegistration | null = null;
let reloadingForSwUpdate = false;

export function getInitialPwaStatus(): PwaRuntimeStatus {
  const supported =
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    import.meta.env.PROD;
  return {
    supported,
    registered: false,
    offlineReady: false,
    updateAvailable: false,
    online: typeof navigator !== 'undefined' ? navigator.onLine : true,
  };
}

/**
 * Service Worker を登録し、オフライン準備完了・新バージョン待機・オンライン/オフライン状態を購読する
 */
export function subscribePwaLifecycle(
  onStatusChange: (updater: (prev: PwaRuntimeStatus) => PwaRuntimeStatus) => void,
): () => void {
  const handleOnline = () => {
    onStatusChange((prev) => ({ ...prev, online: true }));
    void activeRegistration?.update().catch(() => {});
  };
  const handleOffline = () => {
    onStatusChange((prev) => ({ ...prev, online: false }));
  };

  window.addEventListener('online', handleOnline);
  window.addEventListener('offline', handleOffline);

  const handleControllerChange = () => {
    if (reloadingForSwUpdate) return;
    reloadingForSwUpdate = true;
    window.location.reload();
  };

  let mounted = true;
  if ('serviceWorker' in navigator && import.meta.env.PROD) {
    navigator.serviceWorker.addEventListener(
      'controllerchange',
      handleControllerChange,
    );

    const swUrl = resolveAssetUrl('sw.js');
    navigator.serviceWorker
      .register(swUrl)
      .then((reg) => {
        if (!mounted) return;
        activeRegistration = reg;
        onStatusChange((prev) => ({
          ...prev,
          supported: true,
          registered: true,
          offlineReady: Boolean(reg.active),
          updateAvailable: Boolean(reg.waiting),
        }));

        const trackInstalling = (worker: ServiceWorker | null) => {
          if (!worker) return;
          worker.addEventListener('statechange', () => {
            if (!mounted) return;
            if (worker.state === 'installed') {
              if (navigator.serviceWorker.controller) {
                // 既存のSWがある状態で新しいSWがインストール完了 → 更新通知
                onStatusChange((prev) => ({
                  ...prev,
                  updateAvailable: true,
                }));
              } else {
                // 初回インストール完了 → オフライン起動準備OK
                onStatusChange((prev) => ({
                  ...prev,
                  offlineReady: true,
                }));
              }
            } else if (worker.state === 'activated') {
              onStatusChange((prev) => ({
                ...prev,
                offlineReady: true,
              }));
            }
          });
        };

        if (reg.installing) {
          trackInstalling(reg.installing);
        }
        reg.addEventListener('updatefound', () => {
          trackInstalling(reg.installing);
        });
      })
      .catch(() => {
        if (!mounted) return;
        onStatusChange((prev) => ({ ...prev, registered: false }));
      });
  }

  return () => {
    mounted = false;
    window.removeEventListener('online', handleOnline);
    window.removeEventListener('offline', handleOffline);
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.removeEventListener(
        'controllerchange',
        handleControllerChange,
      );
    }
  };
}

/**
 * 待機中の新しい Service Worker を即時有効化してリロードする
 */
export function applyPwaUpdate(): void {
  const waiting = activeRegistration?.waiting;
  if (waiting) {
    waiting.postMessage({ type: 'SKIP_WAITING' });
    return;
  }
  window.location.reload();
}

/**
 * 新しいアプリ更新がないか手動チェックする
 */
export async function checkPwaUpdate(): Promise<'update-found' | 'up-to-date' | 'unsupported'> {
  if (!activeRegistration) return 'unsupported';
  try {
    await activeRegistration.update();
    if (activeRegistration.waiting || activeRegistration.installing) {
      return 'update-found';
    }
    return 'up-to-date';
  } catch {
    return 'up-to-date';
  }
}
