/**
 * ============================================================================
 * Keiba Lab - アプリ内フィードバック受信 Google Apps Script (GAS)
 * ============================================================================
 *
 * 【設置手順（所要時間：約3分）】
 * 1. Google ドライブで新規スプレッドシートを作成（例：ファイル名「Keiba Lab フィードバック」）
 * 2. メニューの「拡張機能」→「Apps Script」を開く
 * 3. デフォルトのコードをすべて削除し、このファイルの内容を丸ごと貼り付けて保存（Ctrl+S）
 *    ※必要に応じて下の NOTIFY_EMAIL や ENABLE_EMAIL_NOTIFY を調整してください
 * 4. 右上の「デプロイ」→「新しいデプロイ」をクリック
 * 5. 種類の選択（歯車アイコン）から「ウェブアプリ」を選び、以下を設定：
 *    - 説明：Keiba Lab Feedback Receiver v1
 *    - 次のユーザーとして実行：「自分」
 *    - アクセスできるユーザー：「全員」
 * 6.「デプロイ」をクリック → 初回のみ権限承認画面が出るため、
 *    「アクセスを承認」→ 自分のGoogleアカウント選択 →「詳細」→「（安全ではないページ）に移動」→「許可」
 * 7. 表示された「ウェブアプリのURL（https://script.google.com/macros/s/.../exec）」をコピー
 * 8. GitHub リポジトリの Settings → Secrets and variables → Actions → Variables タブで
 *    新規変数 `VITE_FEEDBACK_ENDPOINT` を作成し、コピーしたURLを登録して再デプロイ
 *    （ローカル開発時は `.env.local` に `VITE_FEEDBACK_ENDPOINT=...` を記載）
 *
 * 【スクリプトを更新したときの手順】
 * ※コードを保存しただけでは公開中のウェブアプリに反映されません！
 * 1. 右上の「デプロイ」→「デプロイを管理」をクリック
 * 2. 対象デプロイ右上の鉛筆アイコン（編集）をクリック
 * 3. バージョンを「新バージョン」に変更して「デプロイ」をクリック（URLは変わりません）
 * ============================================================================
 */

// ====== 設定定数 ======
const SHEET_NAME = 'フィードバック';
const SYNC_SHEET_NAME = '暗号化同期';
const ENABLE_EMAIL_NOTIFY = true;
// 空文字 '' の場合はスクリプト実行者（自分）のメールアドレスへ自動送信
const NOTIFY_EMAIL = '';

// スパム・不正対策の制限値
const MAX_MESSAGE_LENGTH = 2000;
const MAX_NAME_LENGTH = 30;
const MAX_SYNC_BLOB_LENGTH = 45000;
const CLIENT_COOLDOWN_SECONDS = 25;
const GLOBAL_MAX_PER_MINUTE = 30;
const SYNC_MAX_PER_MINUTE = 40;

const ALLOWED_CATEGORIES = [
  '追加してほしいレース',
  '機能のご要望',
  '使いにくい・不具合',
  'その他・感想',
];

const HEADER_ROW = [
  '受信日時',
  '種類',
  '内容',
  'お名前',
  'DBバージョン',
  'テーマ',
  '画面幅',
  'アプリ状態',
  '端末情報',
  'ステータス',
];

/**
 * 疎通確認用（ブラウザでURLを開いたときに稼働中か確認できます）
 */
function doGet() {
  return jsonResponse({
    ok: true,
    service: 'Keiba Lab Feedback Receiver',
  });
}

/**
 * Keiba Lab からのフィードバック受信（Content-Type: text/plain の JSON 文字列を受け取る）
 */
function doPost(e) {
  const payload = JSON.parse(e.postData.contents);

  if (payload.action === 'sync_save') return handleMemoSyncSave(payload);
  if (payload.action === 'sync_load') return handleMemoSyncLoad(payload);

  try {
    if (!e || !e.postData || !e.postData.contents) {
      return jsonResponse({ ok: false, error: 'リクエスト本文が空です' });
    }

    let payload;
    try {
      payload = JSON.parse(e.postData.contents);
    } catch (_err) {
      return jsonResponse({ ok: false, error: 'JSONの解析に失敗しました' });
    }

    if (!payload || typeof payload !== 'object') {
      return jsonResponse({ ok: false, error: '不正なデータ形式です' });
    }

    // 0. ゼロ知識・暗号化クラウド同期アクション（sync_save / sync_load）
    if (payload.action === 'sync_save') {
      return handleSyncSave(payload);
    }
    if (payload.action === 'sync_load') {
      return handleSyncLoad(payload);
    }

    // 1. ハニーポット検査（ボットが隠しフィールドを埋めた場合は記録せず成功を返す）
    if (typeof payload.website === 'string' && payload.website.trim() !== '') {
      return jsonResponse({ ok: true });
    }

    // 2. 入力バリデーション
    const rawMessage =
      typeof payload.message === 'string' ? payload.message.trim() : '';
    if (!rawMessage) {
      return jsonResponse({ ok: false, error: '内容を入力してください' });
    }
    if (rawMessage.length > MAX_MESSAGE_LENGTH) {
      return jsonResponse({
        ok: false,
        error: '内容は' + MAX_MESSAGE_LENGTH + '文字以内で入力してください',
      });
    }

    const rawCategory =
      typeof payload.category === 'string' ? payload.category.trim() : '';
    const category =
      ALLOWED_CATEGORIES.indexOf(rawCategory) >= 0
        ? rawCategory
        : 'その他・感想';

    const rawName =
      typeof payload.name === 'string' ? payload.name.trim() : '';
    const name = rawName
      ? rawName.slice(0, MAX_NAME_LENGTH)
      : '匿名';

    // 3. CacheService による簡易連投制限
    const rateCheck = checkRateLimit(payload.clientId);
    if (!rateCheck.allowed) {
      return jsonResponse({ ok: false, error: rateCheck.reason });
    }

    // 4. メタデータ整形（スプレッドシートのセル数式インジェクション対策込み）
    const receivedAt = Utilities.formatDate(
      new Date(),
      'Asia/Tokyo',
      'yyyy/MM/dd HH:mm:ss',
    );
    const dbVersion = safeCellText(payload.dbVersion, 64);
    const theme = safeCellText(payload.theme, 32);
    const viewport = safeCellText(payload.viewport, 32);
    const appState = safeCellText(
      typeof payload.appState === 'string'
        ? payload.appState
        : JSON.stringify(payload.appState || {}),
      400,
    );
    const userAgent = safeCellText(payload.userAgent, 160);

    // 5. スプレッドシートへ自動追記
    const sheet = getOrCreateFeedbackSheet();
    sheet.appendRow([
      receivedAt,
      category,
      preventFormulaInjection(rawMessage),
      preventFormulaInjection(name),
      dbVersion,
      theme,
      viewport,
      appState,
      userAgent,
      '未対応',
    ]);

    // 6. Gmail 通知（通知エラーでも記録自体は成功扱いとする）
    if (ENABLE_EMAIL_NOTIFY) {
      sendNotificationEmail({
        receivedAt: receivedAt,
        category: category,
        message: rawMessage,
        name: name,
        dbVersion: dbVersion,
        theme: theme,
        viewport: viewport,
        appState: appState,
        userAgent: userAgent,
      });
    }

    return jsonResponse({ ok: true });
  } catch (err) {
    return jsonResponse({
      ok: false,
      error: 'サーバー処理中にエラーが発生しました: ' + String(err),
    });
  }
}

function getOrCreateFeedbackSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME);
  }

  // 1行目が空の場合はヘッダー行を自動生成
  const firstRow = sheet.getRange(1, 1, 1, HEADER_ROW.length).getValues()[0];
  const isFirstRowEmpty = firstRow.every(function (v) {
    return String(v || '').trim() === '';
  });
  if (isFirstRowEmpty) {
    sheet.getRange(1, 1, 1, HEADER_ROW.length).setValues([HEADER_ROW]);
    sheet.getRange(1, 1, 1, HEADER_ROW.length).setFontWeight('bold');
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function checkRateLimit(rawClientId) {
  const cache = CacheService.getScriptCache();

  // 同一端末の短時間連投ガード
  const clientId =
    typeof rawClientId === 'string'
      ? rawClientId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48)
      : '';
  if (clientId) {
    const clientKey = 'fb_cd_' + clientId;
    if (cache.get(clientKey)) {
      return {
        allowed: false,
        reason: '連続送信を制限しています。少し時間を置いてから再送信してください。',
      };
    }
    cache.put(clientKey, '1', CLIENT_COOLDOWN_SECONDS);
  }

  // 全体の1分間バースト制限
  const globalKey = 'fb_global_min';
  const currentCount = Number(cache.get(globalKey) || '0');
  if (currentCount >= GLOBAL_MAX_PER_MINUTE) {
    return {
      allowed: false,
      reason: '現在アクセスが集中しています。1分ほど置いてから再送信してください。',
    };
  }
  cache.put(globalKey, String(currentCount + 1), 60);

  return { allowed: true };
}

function sendNotificationEmail(info) {
  try {
    const recipient = (NOTIFY_EMAIL || '').trim() || Session.getActiveUser().getEmail();
    if (!recipient) return;

    const subject = '[Keiba Lab 要望] ' + info.category + '（' + info.name + '）';
    const body = [
      'Keiba Lab から新しいフィードバックが届きました。',
      '',
      '■ 種類: ' + info.category,
      '■ お名前: ' + info.name,
      '■ 受信日時: ' + info.receivedAt,
      '',
      '■ 内容:',
      info.message,
      '',
      '--- 環境情報 ---',
      'DBバージョン: ' + info.dbVersion,
      'テーマ: ' + info.theme,
      '画面幅: ' + info.viewport,
      'アプリ状態: ' + info.appState,
      '端末情報: ' + info.userAgent,
    ].join('\n');

    MailApp.sendEmail(recipient, subject, body);
  } catch (_err) {
    // メール送信制限や権限エラーでもスプレッドシート記録を優先する
  }
}

function preventFormulaInjection(text) {
  const str = String(text || '');
  if (/^[=+\-@\t\r]/.test(str)) {
    return "'" + str;
  }
  return str;
}

function safeCellText(val, maxLen) {
  const str = String(val === undefined || val === null ? '' : val).trim();
  return preventFormulaInjection(str.slice(0, maxLen));
}

function jsonResponse(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON,
  );
}

// === 既存の doPost(e) の先頭（JSONパース直後）に以下の分岐を追加 ===
// const payload = JSON.parse(e.postData.contents);
// if (payload.action === 'sync_save') return handleMemoSyncSave(payload);
// if (payload.action === 'sync_load') return handleMemoSyncLoad(payload);

// === 以下をファイル末尾に追記 ===
function getOrCreateSyncSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName('memo_sync');
  if (!sheet) {
    sheet = ss.insertSheet('memo_sync');
    sheet.appendRow(['sync_id', 'updated_at', 'encrypted_blob']);
  }
  return sheet;
}

function handleMemoSyncSave(payload) {
  const syncId = String(payload.sync_id || '').trim();
  const blob = String(payload.encrypted_blob || '');
  if (!syncId || !blob || blob.length > 48000) {
    return ContentService.createTextOutput(
      JSON.stringify({ ok: false, error: 'invalid_payload_or_size' })
    ).setMimeType(ContentService.MimeType.JSON);
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sheet = getOrCreateSyncSheet_();
    const data = sheet.getDataRange().getValues();
    const now = new Date().toISOString();
    let updated = false;

    for (let i = 1; i < data.length; i++) {
      if (String(data[i][0]) === syncId) {
        sheet.getRange(i + 1, 2, 1, 2).setValues([[now, blob]]);
        updated = true;
        break;
      }
    }
    if (!updated) {
      sheet.appendRow([syncId, now, blob]);
    }
    return ContentService.createTextOutput(
      JSON.stringify({ ok: true, updated_at: now })
    ).setMimeType(ContentService.MimeType.JSON);
  } finally {
    lock.releaseLock();
  }
}

function handleMemoSyncLoad(payload) {
  const syncId = String(payload.sync_id || '').trim();
  if (!syncId) {
    return ContentService.createTextOutput(
      JSON.stringify({ ok: false, error: 'missing_sync_id' })
    ).setMimeType(ContentService.MimeType.JSON);
  }

  const sheet = getOrCreateSyncSheet_();
  const data = sheet.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    if (String(data[i][0]) === syncId) {
      return ContentService.createTextOutput(
        JSON.stringify({
          ok: true,
          found: true,
          updated_at: data[i][1],
          encrypted_blob: data[i][2],
        })
      ).setMimeType(ContentService.MimeType.JSON);
    }
  }
  return ContentService.createTextOutput(
    JSON.stringify({ ok: true, found: false })
  ).setMimeType(ContentService.MimeType.JSON);
}

// ============================================================================
// ゼロ知識・暗号化クラウド同期（合言葉は送られず sync_id と暗号文のみ保存）
// ============================================================================

const SYNC_HEADER_ROW = ['sync_id', 'updated_at', 'encrypted_blob'];

function isValidSyncId(val) {
  return typeof val === 'string' && /^[0-9a-f]{64}$/.test(val);
}

function checkSyncRateLimit() {
  const cache = CacheService.getScriptCache();
  const key = 'sync_global_min';
  const count = Number(cache.get(key) || '0');
  if (count >= SYNC_MAX_PER_MINUTE) {
    return false;
  }
  cache.put(key, String(count + 1), 60);
  return true;
}

function getOrCreateSyncSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(SYNC_SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(SYNC_SHEET_NAME);
  }
  const firstRow = sheet.getRange(1, 1, 1, SYNC_HEADER_ROW.length).getValues()[0];
  const isEmpty = firstRow.every(function (v) {
    return String(v || '').trim() === '';
  });
  if (isEmpty) {
    sheet.getRange(1, 1, 1, SYNC_HEADER_ROW.length).setValues([SYNC_HEADER_ROW]);
    sheet.getRange(1, 1, 1, SYNC_HEADER_ROW.length).setFontWeight('bold');
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function handleSyncSave(payload) {
  if (!checkSyncRateLimit()) {
    return jsonResponse({
      ok: false,
      error: '同期リクエストが集中しています。1分ほど置いてお試しください。',
    });
  }
  const syncId = payload.sync_id;
  const blob = typeof payload.encrypted_blob === 'string' ? payload.encrypted_blob.trim() : '';
  if (!isValidSyncId(syncId)) {
    return jsonResponse({ ok: false, error: 'sync_id の形式が不正です' });
  }
  if (!blob || blob.length > MAX_SYNC_BLOB_LENGTH) {
    return jsonResponse({
      ok: false,
      error: '暗号化データが空か、サイズ上限（45KB）を超えています',
    });
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(8000);
  try {
    const sheet = getOrCreateSyncSheet();
    const lastRow = sheet.getLastRow();
    const updatedAt = Utilities.formatDate(
      new Date(),
      'Asia/Tokyo',
      "yyyy-MM-dd'T'HH:mm:ss+09:00",
    );

    let targetRow = -1;
    if (lastRow >= 2) {
      const ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
      for (let i = 0; i < ids.length; i++) {
        if (String(ids[i][0]) === syncId) {
          targetRow = i + 2;
          break;
        }
      }
    }

    if (targetRow > 0) {
      sheet.getRange(targetRow, 2, 1, 2).setValues([[updatedAt, blob]]);
    } else {
      sheet.appendRow([syncId, updatedAt, blob]);
    }

    return jsonResponse({ ok: true, updatedAt: updatedAt });
  } finally {
    lock.releaseLock();
  }
}

function handleSyncLoad(payload) {
  if (!checkSyncRateLimit()) {
    return jsonResponse({
      ok: false,
      error: '同期リクエストが集中しています。1分ほど置いてお試しください。',
    });
  }
  const syncId = payload.sync_id;
  if (!isValidSyncId(syncId)) {
    return jsonResponse({ ok: false, error: 'sync_id の形式が不正です' });
  }

  const sheet = getOrCreateSyncSheet();
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) {
    return jsonResponse({ ok: true, found: false });
  }

  const values = sheet.getRange(2, 1, lastRow - 1, 3).getValues();
  for (let i = 0; i < values.length; i++) {
    if (String(values[i][0]) === syncId) {
      return jsonResponse({
        ok: true,
        found: true,
        updatedAt: String(values[i][1] || ''),
        encrypted_blob: String(values[i][2] || ''),
      });
    }
  }
  return jsonResponse({ ok: true, found: false });
}