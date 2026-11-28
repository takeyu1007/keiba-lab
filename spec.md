# 競馬データ分析Webアプリ（仮称：Keiba Lab）開発仕様書

## 1. プロジェクト概要・コンセプト

* **目的:** AIに勝ち馬を予想させるのではなく、「人間が論理的に予想を組み立てるためのデータ分析基盤」を提供するモバイルファーストWebアプリ。
* **ターゲット・配布形態:** 個人および数人の友人向け。GitHub Pagesで静的ホスティングし、URL共有のみでスマホ（PWA）から完結して利用できる構成とする。
* **基本方針:**
  * バックエンドサーバーは持たず、ブラウザ単体（静的ファイル ＋ WebAssembly版SQLite ＋ IndexedDBキャッシュ ＋ クライアント直接Gemini API呼び出し）で完結させる。
  * リアルタイムオッズ・レース映像・パドック・予想家情報は自前で持たず、外部サイト（netkeiba / JRA）へのディープリンクで補完する。
  * **データ管理の分離:** 人間・AIが作成／編集する中間原本データ（日本語CSV）は `data/csv/` で管理し、アプリ配信用の `public/data/` にはPythonビルドパイプラインで軽量化変換した `manifest.json` および `.sqlite` バイナリのみを配置する。
  * 将来的に最大数十万レコード・100MB級へ拡大してもスマホ上で快適に動作するよう、整数コード化・マスタ分離・チャンク分割（`ATTACH DATABASE`）・IndexedDBバイナリキャッシュ・SQL完結集計・`LIMIT 50` ページングをPhase 1から組み込む。

---

## 2. 技術スタック・アーキテクチャ

* **フロントエンド:** React (Vite) + TypeScript + Tailwind CSS
* **UIデザイン:** モバイルファースト（スマホ縦画面での親指操作を最優先、PC閲覧時はスマホ幅中央寄せ）
* **データベースエンジン:** `sql.js`（WebAssembly版SQLite）
  * `public/data/manifest.json` を読み込み、`master.sqlite` と選択されたチャンクDB（`chunks/*.sqlite`）を `ATTACH DATABASE` ＋ `TEMP VIEW`（`UNION ALL`）で結合して横断クエリを実行する。
* **ローカルキャッシュ:** ブラウザ標準 **IndexedDB**
  * 起動時は軽量の `manifest.json` のみをネットワーク取得する。
  * IndexedDB に同一 `version` の `.sqlite` バイナリ（`Uint8Array`）がキャッシュされていれば通信なしで即座にメモリ展開し、`version` 更新時のみ再ダウンロードする。
* **AI連携:** Google Gemini API (`gemini-2.5-flash`) REST API直接呼び出し
  * APIキーはソースコードに含めず、アプリ内の設定画面から各ユーザーが自身のキーを入力し `localStorage` に保存する。
* **ホスティング:** GitHub Pages（`vite.config.ts` の `base` 設定、`import.meta.env.BASE_URL` による相対パス解決、PWA用 `manifest.webmanifest` 対応）

---

## 3. 段階リリース計画（マイルストーン）

### Phase 1（今回の実装スコープ：MVP・垂直立ち上げ）

* **対象データ:** ジャパンカップ過去10年分（約160〜180レコード）のCSVを軽量化ビルドした `master.sqlite` ＋ 単一チャンクDB（`chunks/jc_2016_2025.sqlite`）＋ `manifest.json`。
* **Step 1-A（UI・スケーラブルDB基盤の先行動作確認）:**
  * 整数コード化・マスタ分離・`VACUUM` による軽量SQLite＋`manifest.json`生成スクリプト（`scripts/build_db.py`）とサンプルCSV生成スクリプト（`scripts/generate_sample_csv.py`）を作成。
  * IndexedDBキャッシュ＋`manifest.json`駆動の `ATTACH DATABASE` ローダーを実装。
  * SQL完結型のリアルタイム集計バー（勝率・連対率・複勝率・単勝回収率）、馬名・騎手インクリメンタルサーチ、基本条件のAND絞り込み、`LIMIT 50 OFFSET ?` による段階ページング一覧を実装。
  * 気になる馬をピン留めする「比較トレイ（最大5頭）」、netkeiba / JRA検索への外部リンク、設定画面（DBバージョン・チャンク状態・キャッシュ管理）を実装。
* **Step 1-B（AI連携の追加）:**
  * 設定画面（Gemini APIキーの保存・テスト機能）を実装。
  * 比較トレイ内の馬データのみをGeminiへ渡し、「予想禁止・数値上の好走/凡走傾向の事実抽出」を行うモーダルを実装。

### Phase 2（G1全レース拡大）

* `data/csv/` に過去10年分のG1全レースCSV（約4,000レコード）を追加して `build_db.py` を再実行。
* レース名・開催場での絞り込みUIを追加。

### Phase 3（検索タグ拡張・カスタム指数・自然言語フィルタ）

* 芝/ダート、距離帯、馬場状態、馬体重増減などの詳細タグフィルタをUIに展開。
* スライダーで重み付け（走破タイム・上がり3F・馬場補正）を調整できる「カスタム基準タイム指数」を実装。
* Gemini APIで自然言語の検索条件をフィルタ状態JSONへ変換する検索バーを追加。

### Phase 4（対象レース拡大・多チャンク動的ロード・予想メモ）

* 年別・グレード別チャンク（例: `chunks/2025.sqlite`, `chunks/2024.sqlite` ...）を追加し、設定画面でユーザーがONにしたチャンクだけを動的 `fetch` ＆ `ATTACH DATABASE` して横断分析。
* 各馬への印（◎○▲△）入力・想定勝率からの期待値計算メモ機能（`localStorage`保存）を追加。

---

## 4. データベース設計（軽量化・スケーラビリティ対応）

### 4.1 中間CSV（原本フォーマット：`data/csv/*.csv`）

人間やAIが編集・確認しやすいよう、中間CSVは日本語文字列のまま管理する。

カラム：`id, race_date, race_year, race_name, grade, place, surface, distance, turn, track_condition, weather, frame_no, horse_no, horse_name, sex_age, jockey, weight_carried, horse_weight, weight_diff, finish_order, finish_time, finish_time_str, last_3f, passing_order, running_style, popularity, odds`

### 4.2 本番SQLiteの軽量化設計（`scripts/build_db.py` 出力）

データ容量とWASMメモリ消費を最小化するため、以下の2種類のSQLiteファイルに分離する。全SQLiteファイルの生成末尾で必ず以下を実行してサイズを最小化する。

```sql
PRAGMA journal_mode = OFF;
PRAGMA page_size = 4096;
VACUUM;
```

#### ① マスタDB（`public/data/master.sqlite`）

重複の多い文字列を正規化して整数IDを付与する。

```sql
CREATE TABLE master_races (
  race_name_id INTEGER PRIMARY KEY,
  race_name TEXT NOT NULL UNIQUE
);

CREATE TABLE master_horses (
  horse_id INTEGER PRIMARY KEY,
  horse_name TEXT NOT NULL UNIQUE
);

CREATE TABLE master_jockeys (
  jockey_id INTEGER PRIMARY KEY,
  jockey_name TEXT NOT NULL UNIQUE
);
```

#### ② チャンクDB（`public/data/chunks/*.sqlite`）— テーブル名: `race_results`

`race_results` には**数値カラム（`INTEGER` / `REAL`）のみ**を格納する。固定カテゴリ列は1バイト整数Enumコードに変換し、フロントエンド定数マップ（`src/lib/codes.ts`）で表示時に日本語へ復元する。

| カラム名 | 型 | NULL | 説明・エンコード規約 |
| --- | --- | --- | --- |
| `id` | `INTEGER` | PK | 8バイト整数ID（例: `20251130051208` = `YYYYMMDD` + 場コード2桁 + R2桁 + 馬番2桁） |
| `race_date` | `INTEGER` | NOT NULL | 開催日整数（`YYYYMMDD`、例: `20251130`） |
| `race_year` | `INTEGER` | NOT NULL | 開催年（例: `2025`） |
| `race_name_id` | `INTEGER` | NOT NULL | `master_races.race_name_id` 参照 |
| `grade` | `INTEGER` | NOT NULL | `1:G1, 2:G2, 3:G3, 4:OP, 5:3勝, 6:2勝, 7:1勝, 8:未勝利, 9:新馬` |
| `place` | `INTEGER` | NOT NULL | JRA場コード（`1:札幌, 2:函館, 3:福島, 4:新潟, 5:東京, 6:中山, 7:中京, 8:京都, 9:阪神, 10:小倉`） |
| `surface` | `INTEGER` | NOT NULL | `1:芝, 2:ダート, 3:障害` |
| `distance` | `INTEGER` | NOT NULL | 距離（メートル、例: `2400`） |
| `turn` | `INTEGER` |  | `1:左, 2:右, 3:直線` |
| `track_condition` | `INTEGER` | NOT NULL | `1:良, 2:稍重, 3:重, 4:不良` |
| `weather` | `INTEGER` |  | `1:晴, 2:曇, 3:小雨, 4:雨, 5:雪` |
| `frame_no` | `INTEGER` | NOT NULL | 枠番（1〜8） |
| `horse_no` | `INTEGER` | NOT NULL | 馬番（1〜18） |
| `horse_id` | `INTEGER` | NOT NULL | `master_horses.horse_id` 参照 |
| `sex` | `INTEGER` |  | `1:牡, 2:牝, 3:セ` |
| `age` | `INTEGER` |  | 馬齢（例: `4`） |
| `jockey_id` | `INTEGER` |  | `master_jockeys.jockey_id` 参照 |
| `weight_carried` | `REAL` |  | 斤量（例: `58.0`） |
| `horse_weight` | `INTEGER` |  | 馬体重（例: `492`） |
| `weight_diff` | `INTEGER` |  | 馬体重増減（例: `4`, `-2`, `0`） |
| `finish_order` | `INTEGER` | NOT NULL | 確定着順（中止・除外・取消は `99`） |
| `finish_time` | `REAL` |  | 走破タイム秒換算（例: `140.3`、表示文字列はフロントで生成） |
| `last_3f` | `REAL` |  | 上がり3Fタイム（例: `33.2`） |
| `last_3f_rank` | `INTEGER` |  | レース内上がり3F順位（ビルド時事前計算、1=最速） |
| `passing_order_code` | `INTEGER` |  | 通過順位ビットパック整数（各コーナー1バイト: `c1 \| (c2<<8) \| (c3<<16) \| (c4<<24)`） |
| `running_style` | `INTEGER` |  | `1:逃げ, 2:先行, 3:差し, 4:追込` |
| `popularity` | `INTEGER` |  | 単勝人気（出走取消時は `NULL`） |
| `odds` | `REAL` |  | 単勝オッズ |

#### インデックス設計（各チャンクDB）

```sql
CREATE INDEX idx_race_year ON race_results(race_year DESC, finish_order ASC);
CREATE INDEX idx_race_name_id ON race_results(race_name_id);
CREATE INDEX idx_horse_id ON race_results(horse_id);
CREATE INDEX idx_jockey_id ON race_results(jockey_id);
CREATE INDEX idx_conditions ON race_results(place, surface, distance, track_condition);
```

### 4.3 マニフェスト設計（`public/data/manifest.json`）

```json
{
  "version": "2025.11.30-r1",
  "generatedAt": "2026-11-28T00:00:00Z",
  "master": {
    "file": "data/master.sqlite",
    "sizeBytes": 16384
  },
  "chunks": [
    {
      "id": "jc_2016_2025",
      "label": "ジャパンカップ（2016〜2025）",
      "file": "data/chunks/jc_2016_2025.sqlite",
      "yearFrom": 2016,
      "yearTo": 2025,
      "records": 164,
      "sizeBytes": 28672,
      "defaultLoad": true
    }
  ]
}
```

### 4.4 動的ロード・IndexedDBキャッシュ・SQLスケーラビリティ規約

1. **IndexedDB バイナリキャッシュ:**
   * DB名 `keibalab-sqlite-cache`、キーをファイルパス（例: `data/master.sqlite`）とし、`{ key, version, data: Uint8Array, cachedAt }` を保存する。
   * 起動時は `manifest.json`（`cache: 'no-cache'`）のみ取得し、キャッシュの `version` と一致すれば IndexedDB から即座にバイナリを復元する。不一致または未キャッシュ時のみ `fetch` してキャッシュを更新する。
2. **`ATTACH DATABASE` による横断クエリ:**
   * `master.sqlite` を `master` としてアタッチし、選択中の各チャンクDBを `chunk_0`, `chunk_1`, ... としてアタッチした上で、統合ビュー `CREATE TEMP VIEW all_race_results AS SELECT * FROM chunk_0.race_results [UNION ALL ...];` を生成する。
   * これによりチャンクが増えてもアプリ側の検索・集計SQLを変更せずに横断分析できる。
3. **集計のSQL完結:**
   * 勝率・連対率・複勝率・単勝回収率はJS配列に全件展開せず、必ずSQLの `COUNT(*)` / `SUM(CASE WHEN ...)` クエリで1行だけを取得する。
4. **ページング描画:**
   * 一覧取得SQLには必ず `LIMIT 50 OFFSET ?` を付与し、「さらに読み込む」ボタンで50件ずつ段階描画する。

---

## 5. 画面・機能仕様（Phase 1 詳細）

### 画面レイアウト（下部ナビゲーションバー 3タブ構成）

#### タブ1: 「分析・検索」（メイン画面）

1. **リアルタイム集計サマリーバー（画面上部固定）**
   * SQL集約クエリ（1行返却）により以下を即時表示する。
   * **母数（該当件数） / 勝率（1着率） / 連対率（2着以内率） / 複勝率（3着以内率） / 単勝回収率（1着時のオッズ合計 ÷ 該当件数 × 100）**
2. **検索・条件チップエリア**
   * テキスト検索：馬名・騎手名の部分一致インクリメンタルサーチ（マスタJOINで検索）。
   * クイックフィルタチップ（タップでON/OFF、複数カテゴリはAND条件）：
     * 開催年（全期間 / 直近3年 / 直近5年 / 個別年）
     * 枠順帯（内枠 1〜3枠 / 中枠 4〜6枠 / 外枠 7〜8枠）
     * 脚質（逃げ / 先行 / 差し / 追込）
     * 馬場状態（良 / 稍重・重・不良）
     * 人気帯（1〜3番人気 / 4〜9番人気 / 10番人気以下）
3. **スマホ最適化レース結果カードリスト（`LIMIT 50` ページング）**
   * 横スクロール不要で1頭の重要情報が1カードに収まるレイアウト。
   * 初期表示は最大50件とし、残件がある場合は下部に「さらに読み込む（残りN件）」ボタンを表示する。
   * 表示項目：開催年、着順バッジ（1〜3着強調、中止/取消区別）、枠番（JRA枠色）・馬番、馬名、性齢・斤量・騎手、走破タイム、上がり3F（レース内上位強調）、通過順、馬体重（増減）、人気・オッズ。
   * アクションボタン：「比較に追加」トグルボタン、「netkeiba検索」外部リンクアイコン。

#### タブ2: 「比較トレイ・AI整理」

1. **比較カードビュー（最大5頭）**
   * ピン留めした馬の成績・タイム・上がり3F・通過順・馬場適性を横並び比較できるテーブル。個別削除・一括クリアボタン付き。
2. **AIファクト整理ボタン（Step 1-Bで実装）**
   * 比較トレイ内のレコードJSONのみをGemini API (`gemini-2.5-flash`) に送信し、客観的な傾向を3〜5点の箇条書きで表示する。
   * **システムプロンプト規定（厳守）:**
     > 「あなたは競馬データ分析アシスタントです。勝ち馬の予想、推奨、優劣の断定は絶対に行わないでください。提供された過去データの数値のみを根拠に、各馬または対象群の『好走時と凡走時の条件差』『馬場状態・枠順・脚質に関する数値上の偏り』『注目すべき客観的事実』のみを簡潔な箇条書きで整理してください。」
   * トークン消費ガード：API送信対象は最大5件（または選択馬の過去走最大20レコードまで）に制限する。

#### タブ3: 「設定・データ管理」

1. **DBステータス・チャンク管理・キャッシュ状態**
   * `manifest.json` のバージョン、読み込み済みレコード件数、総サイズ、読み込み経路（IndexedDBキャッシュヒット／ネットワーク取得）を表示。
   * チャンク一覧のチェック切り替え（`ATTACH DATABASE` / `DETACH DATABASE` 動的ロード対応）と「IndexedDBキャッシュを削除して再取得」ボタンを配置。
2. **Gemini APIキー設定（Step 1-Bで実装）**
   * APIキー入力フォーム、`localStorage` 保存・削除・疎通テストボタン。
3. **外部リンク集**
   * JRA公式サイト / netkeibaトップ / 競走馬データベース等へのクイックリンク。

---

## 6. 初期実装の進め方（エージェントへの指示）

1. **Phase 1 / Step 1-A** として、中間CSV（`data/csv/*.csv`）から整数コード化・マスタ分離・`VACUUM` を行い、`public/data/master.sqlite`・`public/data/chunks/*.sqlite`・`public/data/manifest.json` を生成する Python ビルドスクリプト（`scripts/build_db.py`）とサンプルCSV生成スクリプト（`scripts/generate_sample_csv.py`）を実装・実行する。
2. Vite + React + TypeScript + Tailwind CSS 上で、`sql.js` ＋ IndexedDBキャッシュ ＋ `manifest.json` 駆動の `ATTACH DATABASE` ローダーを実装し、SQL完結集計・`LIMIT 50` ページング・3タブUIが動作する状態まで仕上げる。
3. GitHub Pagesへのデプロイを見据え、アセット・`manifest.json`・`.sqlite` のパス解決は必ず `import.meta.env.BASE_URL` を使用する。
