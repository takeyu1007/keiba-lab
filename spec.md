# 競馬データ分析Webアプリ（仮称：Keiba Lab）開発仕様書

## 1. プロジェクト概要・コンセプト

* **目的:** AIに勝ち馬を予想させるのではなく、「人間が論理的に予想を組み立てるためのデータ分析基盤」を提供するモバイルファーストWebアプリ。
* **ターゲット・配布形態:** 個人および数人の友人向け。GitHub Pagesで静的ホスティングし、URL共有のみでスマホ（PWA）から完結して利用できる構成とする。
* **基本方針:**
  * 常駐バックエンドサーバーは持たず、分析・検索・AI整理はブラウザ単体（静的ファイル ＋ WebAssembly版SQLite ＋ IndexedDBキャッシュ ＋ クライアント直接Gemini API呼び出し）で完結させる。
  * アプリ内フィードバック受信のみ、無料の Google Apps Script（GAS）ウェブアプリへ直接送信するサーバーレス構成とする。
  * リアルタイムオッズ・レース映像・パドック・予想家情報は自前で持たず、外部サイト（netkeiba / JRA）へのディープリンクで補完する。
  * **データ管理の分離:** 人間・AIが作成／編集する中間原本データ（日本語CSV）は `data/csv/` で管理し、アプリ配信用の `public/data/` にはPythonビルドパイプラインで軽量化変換した `manifest.json` および `.sqlite` バイナリのみを配置する（一時作業ディレクトリ `work/` は `.gitignore` で除外しリポジトリに含めない）。
  * 将来的に最大数十万レコード・100MB級へ拡大してもスマホ上で快適に動作するよう、整数コード化・マスタ分離・チャンク分割（`ATTACH DATABASE`）・IndexedDBバイナリキャッシュ・SQL完結集計・`LIMIT 50` ページングをPhase 1から組み込む。

---

## 2. 技術スタック・アーキテクチャ

* **フロントエンド:** React 19 (Vite 6) + TypeScript + Tailwind CSS v4（`@custom-variant dark` による手動ダーク切替対応）
* **UIデザイン:** モバイルファースト（スマホ縦画面での親指操作を最優先、PC閲覧時はスマホ幅 `max-w-[440px]` 中央寄せ）。屋外での視認性を考慮した**ライトモード／ダークモード両対応**（OS設定自動追従 ＋ 手動切替、初期描画FOUC防止スクリプト付き）。
* **データベースエンジン:** `sql.js`（WebAssembly版SQLite）
  * `public/data/manifest.json` を読み込み、`master.sqlite` と選択されたチャンクDB（`chunks/*.sqlite`）を `ATTACH DATABASE` ＋ `TEMP VIEW`（`UNION ALL`）で結合して横断クエリを実行する。
* **ローカルキャッシュ:** ブラウザ標準 **IndexedDB**
  * 起動時は軽量の `manifest.json`（`cache: 'no-cache'`）と WASM のみを取得する。
  * IndexedDB に同一 `version` の `.sqlite` バイナリ（`ArrayBuffer`）がキャッシュされていれば通信なしで即座にメモリ展開し、`version` 更新時のみ再ダウンロードする。
* **AI連携:** Google Gemini REST API 直接呼び出し（BYOK・モデル可変構成）
  * モデルのハードコーディングは行わず、デフォルトを軽量・高速な **`gemini-3.5-flash-lite`** とし、設定画面では非エンジニアでも迷わない2択タブ（`標準・速い [おすすめ]` / `じっくり高精度`）を表に出しつつ、折りたたみの「上級者向け設定」内から `models.list` API で実在する利用可能モデル一覧を取得して選択できる構成とする。
  * APIキーおよび選択モデルはソースコードに含めず、各ユーザーが設定画面から入力して `localStorage` に保存する。
  * **BYOKのUI要件:** ユーザーが誤って有料枠（Tier 1）のまま利用してしまう事故を防ぐため、設定画面内に「無料枠での利用方法と請求階層（Tier 1）の誤設定防止ガイド」および全10画面の画像付きステップガイドを明記する。
* **アプリ内フィードバック受信:** Google Apps Script（GAS）ウェブアプリ連携（`scripts/gas/feedback_receiver.gs`）
  * ビルド時環境変数 `VITE_FEEDBACK_ENDPOINT`（GitHub Actions Variables `vars.VITE_FEEDBACK_ENDPOINT`）から受信URLを注入し、未設定時は受付停止ガードを表示する。
  * ブラウザから `Content-Type: text/plain;charset=utf-8`（CORSプリフライト回避）で JSON 送信し、GAS 側でスパム対策（隠しハニーポット・2,000文字上限・`CacheService` による連投制限・スプレッドシート数式インジェクション対策）を行った上で、スプレッドシート「フィードバック」へ自動追記＋Gmail通知を行う。
* **ホスティング:** GitHub Pages（`vite.config.ts` の `base` 設定、`import.meta.env.BASE_URL` による相対パス解決、PWA用 `manifest.webmanifest`、`.github/workflows/deploy.yml` による自動デプロイ対応）

---

## 3. 段階リリース計画（マイルストーン）

### Phase 1（MVP・垂直立ち上げ：完了）

* **対象データ:** ジャパンカップ過去10年分（2016〜2025年、164レコード）のCSV（`data/csv/Japancup.csv`）を軽量化ビルドした `master.sqlite` ＋ 単一チャンクDB（`chunks/japancup_2016_2025.sqlite`）＋ `manifest.json`。
* **Step 1-A（UI・スケーラブルDB基盤：完了）:**
  * 整数コード化・マスタ分離・`VACUUM` による軽量SQLite＋`manifest.json`生成スクリプト（`scripts/build_db.py`）とサンプルCSV生成スクリプト（`scripts/generate_sample_csv.py`）を作成。
  * IndexedDBキャッシュ＋`manifest.json`駆動の `ATTACH DATABASE` ローダーを実装。
  * SQL完結型のリアルタイム集計バー（勝率・連対率・複勝率・単勝回収率・着度数表記）、馬名・騎手インクリメンタルサーチ（カード内タップ検索含む）、スケーラブルな開催年フィルタ（クイックボタン＋期間レンジ指定＋個別年チェックボックス）を含むAND絞り込み、並び替え（4種）、`LIMIT 50 OFFSET ?` ページング一覧、ライト／ダークテーマ切替を実装。
  * 気になる馬をピン留めする「比較トレイ（最大5頭・トップ値ハイライト付き）」、netkeiba / JRA検索への外部リンク、設定画面（テーマ・DBバージョン・チャンク状態・キャッシュ管理）を実装。
* **Step 1-B（AI連携・画像付きガイド：完了）:**
  * 設定画面に Gemini API キー管理（未設定時フォーム／設定済み時自動折りたたみ・平文非表示・上書き変更・削除）、モデル選択（デフォルト `gemini-3.5-flash-lite`、プリセット選択・カスタム入力）、最小トークンによる接続テスト（応答時間ms・具体的エラー理由表示）、全10画面の画像付きステップガイドモーダル（`public/images/api-guide/step01.webp`〜`step10.webp`）＋誤課金（Tier 1）防止注意書きを実装。
  * 比較トレイ内の選択馬データ（最大5件・軽量JSON）のみを Gemini REST API へ送信し、JSON構造化出力による固定4観点（好走の共通条件／波乱・凡走のサイン／問われる適性・展開の仮説／次に検証すべき視点）＋ユーザー指定時の動的5観点目を出力するAIファクト整理機能を本実装（タブ切替時の結果保持・比較対象変更検知バッジ・コピー・再生成・未設定時ガード付き）。
* **Step 1-C（4タブ再構成・アプリ内フィードバック連携：完了）:**
  * 下部ナビゲーションを4タブ化（`分析・検索` / `比較・AI` / `リンク` / `設定・DB`）し、外部リンク集を専用タブへ分離。
  * 設定タブを折りたたみアコーディオン式へ再構成し、SQLite状態・チャンク管理・IndexedDBキャッシュを「データベース管理」1カードに統合。最上部に「ご意見・要望を送る」カードを常設。
  * 分析ヘッダーのレース表示を動的化し、右上に 💬 フィードバック導線を配置。GAS 受信スクリプト（`scripts/gas/feedback_receiver.gs`）とフロント送信モーダル（`FeedbackModal.tsx`）を実装。

### Phase 2（G1全レース拡大）

* `data/csv/` に過去10年分のG1全レースCSV（約4,000レコード）を追加して `build_db.py` を再実行（外部CSVの標準化前処理・複数CSVの重複排除マージ対応含む）。
* 分析ヘッダー左上のレーススコープ表示を「レース切替ピッカー（全レース横断／グレード別／個別レース）」へ拡張し、グレード・競馬場・芝/ダート・距離帯の絞り込みUIを追加。

### Phase 3（マクロ傾向分析・検索タグ拡張・カスタム指数・自然言語フィルタ）

* 分析・検索タブ上で SQLite の `GROUP BY` 集計表（枠・脚質・人気・馬場別）を生成し、集計結果のみをAIに渡してレース全体の傾向を言語化する「マクロ傾向分析」を追加。
* スライダーで重み付け（走破タイム・上がり3F・馬場補正）を調整できる「カスタム基準タイム指数」を実装。
* Gemini APIで自然言語の検索条件をフィルタ状態JSONへ変換する検索バーを追加。

### Phase 4（対象レース拡大・多チャンク動的ロード・予想メモ）

* 年別・グレード別チャンク（例: `chunks/2025.sqlite`, `chunks/2024.sqlite` ...）を追加し、設定画面でユーザーがONにしたチャンクだけを動的 `fetch` ＆ `ATTACH DATABASE` して横断分析。
* 馬プロフィールモーダル、URLクエリパラメータによる条件シェア、各馬への印（◎○▲△）入力・想定勝率からの期待値計算メモ機能（`localStorage`保存）を追加。

---

## 4. データベース設計（軽量化・スケーラビリティ対応）

### 4.1 中間CSV（原本フォーマット：`data/csv/*.csv`）

人間やAIが編集・確認しやすいよう、中間CSVは日本語文字列のまま管理する。

* **必須カラム（26列）：** `id, race_date, race_year, race_name, grade, place, surface, distance, turn, track_condition, weather, frame_no, horse_no, horse_name, sex_age, jockey, weight_carried, horse_weight, weight_diff, finish_order, finish_time, last_3f, passing_order, running_style, popularity, odds`
* **任意カラム：** `finish_time_str`（人間確認用。ビルド時は `finish_time` 秒数のみをSQLiteへ格納し、表示文字列はフロントエンドで生成する）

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
  "version": "2025-8965d407",
  "generatedAt": "2026-11-28T02:47:10Z",
  "master": {
    "file": "data/master.sqlite",
    "sizeBytes": 28672,
    "counts": {
      "races": 1,
      "horses": 120,
      "jockeys": 74
    }
  },
  "chunks": [
    {
      "id": "japancup_2016_2025",
      "label": "ジャパンカップ（2016〜2025）",
      "file": "data/chunks/japancup_2016_2025.sqlite",
      "yearFrom": 2016,
      "yearTo": 2025,
      "records": 164,
      "sizeBytes": 45056,
      "defaultLoad": true
    }
  ]
}
```

### 4.4 動的ロード・IndexedDBキャッシュ・SQLスケーラビリティ規約

1. **IndexedDB バイナリキャッシュ:**
   * DB名 `keibalab-sqlite-cache`、ストア名 `binaries`、キーをファイルパス（例: `data/master.sqlite`）とし、`{ key, version, data: ArrayBuffer, cachedAt }` を保存する。
   * 起動時は `manifest.json`（`cache: 'no-cache'`）のみ取得し、キャッシュの `version` と一致すれば IndexedDB から即座にバイナリを復元する。不一致または未キャッシュ時のみ `fetch` してキャッシュを更新する。
2. **`ATTACH DATABASE` による横断クエリ:**
   * `master.sqlite` を `master` としてアタッチし、選択中の各チャンクDBを動的エイリアス（`chunk_1`, `chunk_2`, ...）としてアタッチした上で、統合ビュー `CREATE TEMP VIEW all_race_results AS SELECT * FROM chunk_1.race_results [UNION ALL ...];` を生成する（全チャンクOFF時は0件ビューを生成）。
   * これによりチャンクが増えてもアプリ側の検索・集計SQLを変更せずに横断分析できる。
3. **集計のSQL完結:**
   * 勝率・連対率・複勝率・単勝回収率・着度数（`1着-2着-3着-4着以下`）はJS配列に全件展開せず、必ずSQLの `COUNT(*)` / `SUM(CASE WHEN ...)` クエリで1行だけを取得する。
4. **ページング描画:**
   * 一覧取得SQLには必ず `LIMIT 50 OFFSET ?` を付与し、「さらに読み込む」ボタンで50件ずつ段階描画する。

---

## 5. 画面・機能仕様（Phase 1 詳細）

### 画面レイアウト（下部ナビゲーションバー 4タブ構成）

`分析・検索` ／ `比較・AI` ／ `リンク` ／ `設定・DB` の4タブ構成とする。

#### タブ1: 「分析・検索」（メイン画面）

1. **リアルタイム集計サマリーバー（画面上部固定）**
   * ヘッダー左上に読み込み中DBから自動生成するレーススコープラベル（例：`ジャパンカップ`／複数レース時は `全Xレース`、将来はレース切替ピッカーへ拡張）を配置し、右上に条件適用時のリセットボタンおよび1タップでフィードバックモーダルを開ける 💬 アイコンを配置する。
   * SQL集約クエリ（1行返却）により以下を即時表示する。
   * **母数（該当件数） / 勝率（1着率） / 連対率（2着以内率） / 複勝率（3着以内率） / 単勝回収率（1着時のオッズ合計 ÷ 該当件数 × 100）**
   * サマリーバー下段に競馬の**着度数表記（`{1着}-{2着}-{3着}-{4着以下}`）**を表示する。
2. **検索・条件チップエリア**
   * テキスト検索：馬名・騎手名の部分一致インクリメンタルサーチ（マスタJOINで検索）。
   * 検索バー横に**「リセット」ボタン**（1つ以上条件選択時のみアクティブ化、検索文字と全チップを一括解除）と、適用件数バッジ付きの**「条件 (N)」開閉ボタン**を配置する。
   * クイックフィルタチップ（複数カテゴリはAND条件）：
     * **開催年（スケーラブル構成）：** 常時表示は `[全期間] [直近3年] [直近5年] [直近10年]` ＋ `[年度を詳しく指定]` トグル。詳細パネル内に**「開始年〜終了年の期間レンジ指定セレクトボックス」**と**「個別年の複数選択チェックボックス一覧」**を配置する。
     * **枠順帯：** 内枠 1〜3枠 / 中枠 4〜6枠 / 外枠 7〜8枠
     * **脚質：** 逃げ / 先行 / 差し / 追込
     * **馬場状態：** 良 / 稍重・重・不良
     * **人気帯：** 1〜3番人気 / 4〜9番人気 / 10番人気以下
3. **並び替え・スマホ最適化レース結果カードリスト（`LIMIT 50` ページング）**
   * リスト上部に表示件数（`表示: X / Y件`）と並び替えセレクト（8種：`開催年・着順` / `着順順（1着→）` / `馬券内の穴順（激走順）` / `走破タイム速い順` / `上がり3F速い順` / `人気順（1人気→）` / `単勝オッズ高い順` / `枠番・馬番順（内→外）`）を配置する。
   * 横スクロール不要で1頭の重要情報が1カードに収まるレイアウト。初期表示は最大50件とし、残件がある場合は下部に「さらに読み込む（残りN件）」ボタンを表示する。
   * 表示項目：開催年・馬場状態・**レース名（`race_name`）**、着順バッジ（1〜3着強調、中止/取消区別）、枠番（JRA枠色・ライト/ダーク両対応）・馬番、馬名（タップで即検索・視覚サイン付き）、性齢・斤量・騎手（タップで即検索）、馬体重（増減 `+` 暖色 / `-` 寒色ハイライト）、走破タイム、上がり3F（レース内上位強調）、通過順・脚質、人気・単勝（`4人気 / 6.2倍` 表記）。
   * アクションボタン：「比較に追加」トグルボタン、「netkeiba検索」外部リンクアイコン。
   * 検索結果0件時の空状態カード内に「欲しいレースの追加やご要望はこちら →」導線を配置し、タップでフィードバックモーダル（「追加してほしいレース」初期選択）を開く。

#### タブ2: 「比較トレイ・AI整理」

1. **比較カードビュー（最大5頭）**
   * ピン留めした馬の成績・タイム・上がり3F・通過順・馬場適性・馬体重増減を横並び比較できるテーブル（左端ラベル列 `66px` 最適化によりスマホ幅で1〜2頭目が見切れず表示）。比較対象内のトップ値（最高着順・最速タイム・最速上がり3F）は緑文字で強調表示する。各馬ヘッダーに開催年・馬場状態・**レース名（`race_name`）**を併記。個別削除・一括クリアボタン付き。
2. **AIファクト整理機能**
   * クライアントから直接 Google Gemini REST API（`https://generativelanguage.googleapis.com/v1beta/models/{selectedModel}:generateContent?key={apiKey}`）を呼び出す。
   * APIキー未設定時は「設定タブでAPIキーを登録してください」と案内し、1タップで設定タブの Gemini API 設定を展開・スクロール表示できるガードUIを表示する（エラーバナーの「API設定を確認」導線も同様）。
   * **タブ切替時の結果保持（状態リフトアップ）:** 生成結果・メタ情報（応答時間・トークン数）・実行時の比較対象IDリスト・追加観点入力を `App` コンポーネントで保持し、他タブを行き来しても結果を失わない。生成後に比較トレイ内の馬（IDの組み合わせ）が変更された場合のみ、結果カード上部に「※比較対象が変更されています（再生成で更新）」バッジを表示する。
   * トークン消費ガード：比較トレイ内の選択データ（最大5件）の必要カラムのみに絞った軽量JSONに整形して送信する。
   * **システムプロンプト制御（厳守）:** 挨拶・前置き文、比較表を見れば分かる単なる数値の羅列／範囲説明、および特定馬の推奨・本命の断定をすべて禁止し、データ同士の突き合わせから読み取れる「相関関係・因果の仮説・予想を組み立てる上での着眼点」のみを端的に言語化させる。
   * **JSON構造化出力（`responseMimeType: "application/json"` ＋ `responseSchema`）:**
     * 固定4観点：`winning_formula`（①好走の共通条件）、`upset_or_risk`（②波乱・凡走のサイン）、`course_pace_fit`（③問われる適性・展開の仮説）、`next_check_point`（④次に検証すべき視点）
     * 追加フォーカス指定時の動的5観点目：AI実行ボタン直前の「追加で深掘りしたい観点（任意）」（クイックチップ4種＋1行入力）が指定された場合のみ `user_focus_analysis`（⑤指定観点の分析）をスキーマへ追加して出力・表示する。
   * ローディング中のスケルトン/スピナー表示、APIエラー時の具体的な日本語メッセージ表示、再生成・Markdown整形コピーボタン（表示中の4〜5観点をコピー）を備える。

#### タブ3: 「リンク」（外部リンク集専用タブ）

* リアルタイムオッズ・馬場クッション値・パドック・血統などの補完先を2カテゴリ（「JRA 公式情報」：JRA公式トップ・馬場情報・レーシングカレンダー／「データベース・予想補完」：netkeibaトップ・競走馬DB・レース一覧）に分けて配置する。
* 今後のリンク拡充を見据えた専用タブ構成とし、下部に「追加してほしいサイト・リンクを要望する」導線（フィードバックモーダル起動）を配置する。

#### タブ4: 「設定・データ管理」

1. **ご意見・要望を送る（最上部・常設）**
   * ログイン不要・匿名可のフィードバックモーダルを開くカードを最上部に常設配置する（種類チップ4種・必須本文最大2,000文字・任意お名前最大30文字・隠しハニーポット・10秒タイムアウト・送信成功後30秒クールダウン・送信失敗時は入力内容を保持）。
   * 不具合調査・連投対策用に `dbVersion`, `theme`, `viewport`, `appState`（APIキー有無のみbool、キー本体や検索語等の機密・個人情報は送信しない）, `userAgent`（簡易OS/ブラウザ）, `clientId`（端末内ランダム匿名ID）を自動添付する。
2. **表示テーマ設定（折りたたみカード・デフォルト閉）**
   * ヘッダーに現在表示中テーマを要約表示。開くと `[ライト]` / `[ダーク]` の2択ボタンと **`☑ 端末のテーマ設定に合わせる`** チェックボックスを操作できる（`localStorage` 保存）。
3. **Gemini API 設定（折りたたみカード・未設定時または比較タブからの遷移時のみ自動展開）**
   * ヘッダーに設定状況と選択モデルを要約表示。
   * **APIキー管理（セキュリティ配慮）:** 未設定時のみ入力フォーム（パスワード入力・平文表示ボタンなし）と取得ガイドを表示。設定済み時は「✓ APIキー設定済み」ステータスと「キーを変更・削除」トグルに自動折りたたみし、変更時は新しいキーで上書き入力する。
   * **AIの動作モード選択（2択タブ ＋ 折りたたみ上級者設定）:** 表に出るのは非エンジニアにも分かりやすい2択タブ（`標準・速い [おすすめ]`：`gemini-3.5-flash-lite` ／ `じっくり高精度`：`gemini-3.8-flash`）のみとし、手入力枠は廃止。折りたたみの「上級者向け設定（別のモデルを選ぶ）」内から `GET /v1beta/models` でユーザーキーが実際に利用できる `generateContent` 対応 Gemini モデル一覧を取得してタップ選択でき、`localStorage` に保存する。
   * 最小トークンによる**「接続テスト」**ボタン（成功時は応答時間ms、失敗時はキー不正・モデル不在・クォータ超過等の具体的エラー理由を表示）。
   * 折りたたみアコーディオン**「APIキーの取得方法（無料・画像付きガイド）」**内に、**「画像付きステップガイドを見る（全10画面）」**モーダル起動ボタン（高さ固定モーダル・`1つずつ見る`／`全10手順を一覧` 切替・`public/images/api-guide/step01.webp`〜`step10.webp`）→ Google AI Studio リンク → 簡易手順 → 誤課金（Tier 1）防止注意書きを配置する。
4. **データベース管理（折りたたみカード・デフォルト閉・DB関連を1つに統合）**
   * ヘッダーに読み込み件数とキャッシュ経路を要約表示。開くと「SQLite状態（バージョン・件数・対象期間・容量・manifest再確認）」「データチャンク（分割DBの `ATTACH DATABASE` 切替）」「IndexedDBキャッシュ（読込経路・保存数・キャッシュ削除再取得）」を一覧管理できる。

---

## 6. 実装履歴・運用規約

1. **Phase 1 / Step 1-A（完了）:** 中間CSV（`data/csv/*.csv`）から軽量SQLite（`master.sqlite` + `chunks/*.sqlite`）と `manifest.json` を生成するパイプラインを構築し、IndexedDBキャッシュ・`ATTACH DATABASE`・SQL完結集計・`LIMIT 50` ページング・検索/比較UI・ライト/ダークテーマを実装。
2. **Phase 1 / Step 1-B（完了）:** 設定タブの Gemini API キー／モデル選択／接続テスト／画像付き10ステップ取得ガイド＆誤課金防止、および比較トレイの JSON 構造化 AI ファクト整理機能（4〜5観点・タブ切替保持）をクライアント直接 REST API 呼び出しで実装。
3. **Phase 1 / Step 1-C（完了）:** 4タブナビゲーション（外部リンク専用タブ新設）、設定タブの折りたたみ化＆DB管理1カード統合、分析ヘッダーの動的レース名表示＆💬導線、および GAS 連携アプリ内フィードバック機能を実装。
4. **デプロイ・パス解決規約:** GitHub Pages サブディレクトリ配信（`/keiba-lab/`）に対応するため、アセット・画像・`manifest.json`・`.sqlite`・WASM のパス解決は必ず `import.meta.env.BASE_URL`（`resolveAssetUrl()`）を使用する。また本番デプロイは `.github/workflows/deploy.yml` にて行い、フィードバック受信URLは GitHub Actions Repository Variables（`VITE_FEEDBACK_ENDPOINT`）から注入する。
