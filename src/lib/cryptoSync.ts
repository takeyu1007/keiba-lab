import { getFeedbackEndpoint } from './feedback';
import {
  validateUserBackupPayload,
  type UserBackupPayload,
} from './userStore';

const SLOT_SALT_SUFFIX = ':keibalab_slot_v1';
const BLOB_PREFIX = 'v1.';
const PBKDF2_ITERATIONS = 100_000;
const SALT_BYTES = 16;
const IV_BYTES = 12;
const SYNC_TIMEOUT_MS = 12_000;
export const MAX_ENCRYPTED_BLOB_CHARS = 45_000;

function getSubtleCrypto(): SubtleCrypto {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error(
      'このブラウザ環境では Web Crypto API（暗号化機能）が利用できません（HTTPS 接続が必要です）。',
    );
  }
  return subtle;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function bytesToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  if (typeof Buffer !== 'undefined') {
    return new Uint8Array(Buffer.from(b64, 'base64'));
  }
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

/**
 * 合言葉から不可逆なスロットID（SHA-256 64文字hex）を生成する
 * 合言葉そのものは一切サーバーへ送信しない
 */
export async function deriveSyncSlotId(passphrase: string): Promise<string> {
  const trimmed = passphrase.trim();
  if (trimmed.length < 4) {
    throw new Error('合言葉は4文字以上で入力してください。');
  }
  const subtle = getSubtleCrypto();
  const data = new TextEncoder().encode(`${trimmed}${SLOT_SALT_SUFFIX}`);
  const hashBuf = await subtle.digest('SHA-256', data);
  return bytesToHex(new Uint8Array(hashBuf));
}

async function deriveAesKey(
  passphrase: string,
  salt: Uint8Array,
): Promise<CryptoKey> {
  const subtle = getSubtleCrypto();
  const keyMaterial = await subtle.importKey(
    'raw',
    new TextEncoder().encode(passphrase.trim()),
    { name: 'PBKDF2' },
    false,
    ['deriveKey'],
  );
  return subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

/**
 * 全ユーザーデータJSONをブラウザ内で AES-256-GCM 暗号化する（ゼロ知識設計）
 */
export async function encryptUserBackup(
  payload: UserBackupPayload,
  passphrase: string,
): Promise<string> {
  const trimmed = passphrase.trim();
  if (trimmed.length < 4) {
    throw new Error('合言葉は4文字以上で入力してください。');
  }
  const subtle = getSubtleCrypto();
  const salt = globalThis.crypto.getRandomValues(new Uint8Array(SALT_BYTES));
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const key = await deriveAesKey(trimmed, salt);
  const plaintext = new TextEncoder().encode(JSON.stringify(payload));
  const cipherBuf = await subtle.encrypt(
    { name: 'AES-GCM', iv: iv as BufferSource },
    key,
    plaintext,
  );
  const cipherBytes = new Uint8Array(cipherBuf);

  const combined = new Uint8Array(SALT_BYTES + IV_BYTES + cipherBytes.length);
  combined.set(salt, 0);
  combined.set(iv, SALT_BYTES);
  combined.set(cipherBytes, SALT_BYTES + IV_BYTES);

  return `${BLOB_PREFIX}${bytesToBase64(combined)}`;
}

/**
 * 暗号化ブロブをブラウザ内で復号してバックアップJSONを復元する
 */
export async function decryptUserBackup(
  encryptedBlob: string,
  passphrase: string,
): Promise<UserBackupPayload> {
  const trimmedPass = passphrase.trim();
  if (trimmedPass.length < 4) {
    throw new Error('合言葉は4文字以上で入力してください。');
  }
  const trimmedBlob = encryptedBlob.trim();
  if (!trimmedBlob.startsWith(BLOB_PREFIX)) {
    throw new Error('暗号化データの形式が対応外です。');
  }

  let combined: Uint8Array;
  try {
    combined = base64ToBytes(trimmedBlob.slice(BLOB_PREFIX.length));
  } catch {
    throw new Error('暗号化データのデコードに失敗しました。');
  }
  if (combined.length <= SALT_BYTES + IV_BYTES + 16) {
    throw new Error('暗号化データが破損しています。');
  }

  const salt = combined.slice(0, SALT_BYTES);
  const iv = combined.slice(SALT_BYTES, SALT_BYTES + IV_BYTES);
  const cipherBytes = combined.slice(SALT_BYTES + IV_BYTES);

  const subtle = getSubtleCrypto();
  const key = await deriveAesKey(trimmedPass, salt);

  let plainBuf: ArrayBuffer;
  try {
    plainBuf = await subtle.decrypt(
      { name: 'AES-GCM', iv: iv as BufferSource },
      key,
      cipherBytes,
    );
  } catch {
    throw new Error(
      '復号に失敗しました。合言葉が違うか、バックアップデータが破損しています。',
    );
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(new TextDecoder().decode(plainBuf));
  } catch {
    throw new Error('復号後のJSON解析に失敗しました。');
  }
  return validateUserBackupPayload(parsed);
}

interface GasSyncResponse {
  ok?: boolean;
  found?: boolean;
  encrypted_blob?: string;
  updatedAt?: string;
  error?: string;
}

async function postGasSync(body: Record<string, unknown>): Promise<GasSyncResponse> {
  const endpoint = getFeedbackEndpoint();
  if (!endpoint) {
    throw new Error(
      'クラウド同期先（GASエンドポイント）が未設定です。ローカルJSON保存をご利用ください。',
    );
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), SYNC_TIMEOUT_MS);
  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`クラウド通信に失敗しました (${res.status})`);
    }
    const data = (await res.json()) as GasSyncResponse;
    if (!data?.ok) {
      throw new Error(
        data?.error ||
          'クラウド同期に失敗しました（GAS側が最新バージョンに更新されているか確認してください）。',
      );
    }
    return data;
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('通信がタイムアウトしました。再度お試しください。');
    }
    if (err instanceof Error) throw err;
    throw new Error('クラウド同期中にエラーが発生しました。');
  } finally {
    window.clearTimeout(timer);
  }
}

export async function saveEncryptedCloudBackup(
  payload: UserBackupPayload,
  passphrase: string,
): Promise<{ updatedAt: string; sizeChars: number }> {
  const [syncId, encryptedBlob] = await Promise.all([
    deriveSyncSlotId(passphrase),
    encryptUserBackup(payload, passphrase),
  ]);

  if (encryptedBlob.length > MAX_ENCRYPTED_BLOB_CHARS) {
    throw new Error(
      `データ容量がクラウド同期上限（約${Math.floor(MAX_ENCRYPTED_BLOB_CHARS / 1000)}KB）を超えています。不要な予想ボードを削除するか、JSONファイル保存をご利用ください。`,
    );
  }

  const res = await postGasSync({
    action: 'sync_save',
    sync_id: syncId,
    encrypted_blob: encryptedBlob,
  });

  return {
    updatedAt: res.updatedAt ?? new Date().toISOString(),
    sizeChars: encryptedBlob.length,
  };
}

export async function loadEncryptedCloudBackup(
  passphrase: string,
): Promise<{ payload: UserBackupPayload; updatedAt: string } | null> {
  const syncId = await deriveSyncSlotId(passphrase);
  const res = await postGasSync({
    action: 'sync_load',
    sync_id: syncId,
  });

  if (!res.found || !res.encrypted_blob) {
    return null;
  }

  const payload = await decryptUserBackup(res.encrypted_blob, passphrase);
  return {
    payload,
    updatedAt: res.updatedAt ?? payload.exportedAt,
  };
}
