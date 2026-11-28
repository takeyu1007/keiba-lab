import type { CacheStats } from '../types/keiba';

const DB_NAME = 'keibalab-sqlite-cache';
const DB_VERSION = 1;
const STORE_NAME = 'binaries';

interface CachedBinaryRecord {
  key: string;
  version: string;
  data: ArrayBuffer;
  cachedAt: number;
}

function isIndexedDbAvailable(): boolean {
  return typeof indexedDB !== 'undefined';
}

function openCacheDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB open failed'));
  });
}

export async function getCachedBinary(
  key: string,
  expectedVersion: string,
): Promise<Uint8Array | null> {
  if (!isIndexedDbAvailable()) return null;
  try {
    const db = await openCacheDb();
    try {
      const record = await new Promise<CachedBinaryRecord | undefined>(
        (resolve, reject) => {
          const tx = db.transaction(STORE_NAME, 'readonly');
          const store = tx.objectStore(STORE_NAME);
          const req = store.get(key);
          req.onsuccess = () =>
            resolve(req.result as CachedBinaryRecord | undefined);
          req.onerror = () => reject(req.error);
        },
      );

      if (!record || record.version !== expectedVersion || !record.data) {
        return null;
      }
      return new Uint8Array(record.data);
    } finally {
      db.close();
    }
  } catch {
    return null;
  }
}

export async function putCachedBinary(
  key: string,
  version: string,
  bytes: Uint8Array,
): Promise<void> {
  if (!isIndexedDbAvailable()) return;
  try {
    const db = await openCacheDb();
    try {
      // 安全な独立 ArrayBuffer コピーを保存
      const bufferCopy = bytes.slice().buffer;
      const record: CachedBinaryRecord = {
        key,
        version,
        data: bufferCopy,
        cachedAt: Date.now(),
      };
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        store.put(record);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } finally {
      db.close();
    }
  } catch {
    // キャッシュ保存失敗時はアプリ動作を止めない
  }
}

export async function clearBinaryCache(): Promise<void> {
  if (!isIndexedDbAvailable()) return;
  try {
    const db = await openCacheDb();
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).clear();
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } finally {
      db.close();
    }
  } catch {
    // ignore
  }
}

export async function getCacheStats(): Promise<CacheStats> {
  if (!isIndexedDbAvailable()) {
    return {
      supported: false,
      entryCount: 0,
      totalBytes: 0,
      versions: [],
    };
  }
  try {
    const db = await openCacheDb();
    try {
      const records = await new Promise<CachedBinaryRecord[]>(
        (resolve, reject) => {
          const tx = db.transaction(STORE_NAME, 'readonly');
          const req = tx.objectStore(STORE_NAME).getAll();
          req.onsuccess = () =>
            resolve((req.result as CachedBinaryRecord[]) ?? []);
          req.onerror = () => reject(req.error);
        },
      );

      let totalBytes = 0;
      const versionSet = new Set<string>();
      for (const rec of records) {
        totalBytes += rec.data?.byteLength ?? 0;
        if (rec.version) versionSet.add(rec.version);
      }

      return {
        supported: true,
        entryCount: records.length,
        totalBytes,
        versions: Array.from(versionSet),
      };
    } finally {
      db.close();
    }
  } catch {
    return {
      supported: false,
      entryCount: 0,
      totalBytes: 0,
      versions: [],
    };
  }
}
