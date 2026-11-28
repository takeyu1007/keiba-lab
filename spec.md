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

* **フロントエンド:** React (Vite) + TypeScript + Tailwind CSS v4
* **UIデザイン:** モバイルファースト（スマホ縦画面での親指操作を最優先、PC閲覧時はスマホ幅中央寄せ）。屋外での視認性を考慮した**ライトモード／ダークモード両対応**（OS設定自動追従 ＋ 手動切替）。
* **データベースエンジン:** `sql.js`（WebAssembly版SQLite）
  * `public/data/manifest.json` を読み込み、`master.sqlite` と選択されたチャンクDB（`chunks/*.sqlite`）を `ATTACH DATABASE` ＋ `TEMP VIEW`（`UNION ALL`）で結合して横断クエリを実行する。
* **ローカルキャッシュ:** ブラウザ標準 **IndexedDB**
  * 起動時は軽量の `manifest.json` のみをネットワーク取得する。
  * IndexedDB に同一 `version` の `.sqlite` バイナリ（`Uint8Array`）がキャッシュされていれば通信なしで即座にメモリ展開し、`version` 更新時のみ再ダウンロードする。
* **AI連携:** Google Gemini REST API 直接呼び出し（BYOK・モデル可変構成）
  * モデルのハードコーディングは行わず、デフォルトを軽量・高速な **`gemini-3.5-flash-lite`** とし、設定画面から候補モデル（`gemini-3.5-flash-lite` [推奨・低コスト] / `gemini-3.8-flash` [高精度]）または任意モデルIDのカスタム入力で切り替えられる構成とする。
  * APIキーおよび選択モデルはソースコードに含めず、各ユーザーが設定画面から入力して `localStorage` に保存する。
  * **BYOKのUI要件:** ユーザーが誤って有料枠（Tier 1）のまま利用してしまう事故を防ぐため、設定画面内に「無料枠での利用方法と請求階層（Tier 1）の誤設定防止ガイド」を明記する。
* **ホスティング:** GitHub Pages（`vite.config.ts` の `base` 設定、`import.meta.env.BASE_URL` による相対パス解決、PWA用 `manifest.webmanifest`、GitHub Actions 自動デプロイ対応）

---

## 3. 段階リリース計画（マイルストーン）

### Phase 1（MVP・垂直立ち上げ）

* **対象データ:** ジャパンカップ過去10年分（2016〜2025年、164レコード）のCSVを軽量化ビルドした `master.sqlite` ＋ 単一チャンクDB（`chunks/japancup_2016_2025.sqlite`）＋ `manifest.json`。
* **Step 1-A（UI・スケーラブルDB基盤：完了）:**
  * 整数コード化・マスタ分離・`VACUUM` による軽量SQLite＋`manifest.json`生成スクリプト（`scripts/build_db.py`）とサンプルCSV生成スクリプト（`scripts/generate_sample_csv.py`）を作成。
  * IndexedDBキャッシュ＋`manifest.json`駆動の `ATTACH DATABASE` ローダーを実装。
  * SQL完結型のリアルタイム集計バー（勝率・連対率・複勝率・単勝回収率・着度数表記）、馬名・騎手インクリメンタルサーチ（カード内タップ検索含む）、スケーラブルな開催年フィルタ（クイックボタン＋期間レンジ指定＋個別年チェックボックス）を含むAND絞り込み、`LIMIT 50 OFFSET ?` ページング一覧、ライト／ダークテーマ切替を実装。
  * 気になる馬をピン留めする「比較トレイ（最大5頭）」、netkeiba / JRA検索への外部リンク、設定画面（テーマ・DBバージョン・チャンク状態・キャッシュ管理）を実装。
* **Step 1-B（AI連携の追加：今回実装スコープ）:**
  * 設定画面に Gemini API キー管理（マスク表示・保存・削除）、モデル選択（デフォルト `gemini-3.5-flash-lite`、プリセット選択・カスタム入力）、最小トークンによる疎通テスト（応答時間ms・エラー理由表示）、友人配布用「APIキー取得ガイド（無料・3ステップ）」を実装。
  * 比較トレイ内の選択馬データ（最大5件・軽量JSON）のみを Gemini REST API へ送信し、「予想禁止・数値上の好走/凡走傾向の事実抽出（3〜5点の箇条書き）」を行うAIファクト整理機能を本実装（ローディング・エラー・コピー・再生成・未設定時ガード付き）。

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
  "version": "2025-8965d407",
  "generatedAt": "2026-11-28T02:47:10Z",
  "master": {
    "file": "data/master.sqlite",
    "sizeBytes": 28672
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
   * DB名 `keibalab-sqlite-cache`、キーをファイルパス（例: `data/master.sqlite`）とし、`{ key, version, data: ArrayBuffer, cachedAt }` を保存する。
   * 起動時は `manifest.json`（`cache: 'no-cache'`）のみ取得し、キャッシュの `version` と一致すれば IndexedDB から即座にバイナリを復元する。不一致または未キャッシュ時のみ `fetch` してキャッシュを更新する。
2. **`ATTACH DATABASE` による横断クエリ:**
   * `master.sqlite` を `master` としてアタッチし、選択中の各チャンクDBを `chunk_0`, `chunk_1`, ... としてアタッチした上で、統合ビュー `CREATE TEMP VIEW all_race_results AS SELECT * FROM chunk_0.race_results [UNION ALL ...];` を生成する。
   * これによりチャンクが増えてもアプリ側の検索・集計SQLを変更せずに横断分析できる。
3. **集計のSQL完結:**
   * 勝率・連対率・複勝率・単勝回収率・着度数（`1着-2着-3着-4着以下`）はJS配列に全件展開せず、必ずSQLの `COUNT(*)` / `SUM(CASE WHEN ...)` クエリで1行だけを取得する。
4. **ページング描画:**
   * 一覧取得SQLには必ず `LIMIT 50 OFFSET ?` を付与し、「さらに読み込む」ボタンで50件ずつ段階描画する。

---

## 5. 画面・機能仕様（Phase 1 詳細）

### 画面レイアウト（下部ナビゲーションバー 3タブ構成）

#### タブ1: 「分析・検索」（メイン画面）

1. **リアルタイム集計サマリーバー（画面上部固定）**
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
3. **スマホ最適化レース結果カードリスト（`LIMIT 50` ページング）**
   * 横スクロール不要で1頭の重要情報が1カードに収まるレイアウト。
   * 初期表示は最大50件とし、残件がある場合は下部に「さらに読み込む（残りN件）」ボタンを表示する。
   * 表示項目：開催年・馬場状態・**レース名（`race_name`）**、着順バッジ（1〜3着強調、中止/取消区別）、枠番（JRA枠色・ライト/ダーク両対応）・馬番、馬名（タップで即検索・視覚サイン付き）、性齢・斤量・騎手（タップで即検索）、馬体重（増減 `+` 暖色 / `-` 寒色ハイライト）、走破タイム、上がり3F（レース内上位強調）、通過順・脚質、人気・単勝（`4人気 / 6.2倍` 表記）。
   * アクションボタン：「比較に追加」トグルボタン、「netkeiba検索」外部リンクアイコン。

#### タブ2: 「比較トレイ・AI整理」

1. **比較カードビュー（最大5頭）**
   * ピン留めした馬の成績・タイム・上がり3F・通過順・馬場適性・馬体重増減を横並び比較できるテーブル（左端ラベル列 `66px` 最適化によりスマホ幅で1〜2頭目が見切れず表示）。各馬ヘッダーに開催年・馬場状態・**レース名（`race_name`）**を併記。個別削除・一括クリアボタン付き。
2. **AIファクト整理機能（Step 1-B 本実装）**
   * クライアントから直接 Google Gemini REST API（`https://generativelanguage.googleapis.com/v1beta/models/{selectedModel}:generateContent?key={apiKey}`）を呼び出す。
   * APIキー未設定時は「設定タブでAPIキーを登録してください」と案内し、1タップで設定タブへ遷移できるガードUIを表示する。
   * **タブ切替時の結果保持（状態リフトアップ）:** 生成結果・メタ情報（応答時間・トークン数）・実行時の比較対象IDリスト・追加観点入力を `App` コンポーネントで保持し、他タブを行き来しても結果を失わない。生成後に比較トレイ内の馬（IDの組み合わせ）が変更された場合のみ、結果カード上部に「※比較対象が変更されています（再生成で更新）」バッジを表示する。
   * トークン消費ガード：比較トレイ内の選択データ（最大5件）の必要カラムのみに絞った軽量JSONに整形して送信する。
   * **システムプロンプト制御（厳守）:** 挨拶・前置き文、比較表を見れば分かる単なる数値の羅列／範囲説明、および特定馬の推奨・本命の断定をすべて禁止し、データ同士の突き合わせから読み取れる「相関関係・因果の仮説・予想を組み立てる上での着眼点」のみを端的に言語化させる。
   * **JSON構造化出力（`responseMimeType: "application/json"` ＋ `responseSchema`）:**
     * 固定4観点：`winning_formula`（①好走の共通条件）、`upset_or_risk`（②波乱・凡走のサイン）、`course_pace_fit`（③問われる適性・展開の仮説）、`next_check_point`（④次に検証すべき視点）
     * 追加フォーカス指定時の動的5観点目：AI実行ボタン直前の「追加で深掘りしたい観点（任意）」（クイックチップ4種＋1行入力）が指定された場合のみ `user_focus_analysis`（⑤指定観点の分析）をスキーマへ追加して出力・表示する。
   * ローディング中のスケルトン/スピナー表示、APIエラー時の具体的な日本語メッセージ表示、再生成・Markdown整形コピーボタン（表示中の4〜5観点をコピー）を備える。

#### タブ3: 「設定・データ管理」

1. **表示テーマ設定（ライト／ダーク両対応）**
   * `[ライト]` / `[ダーク]` の2択ボタンと、**`☑ 端末のテーマ設定に合わせる`** チェックボックスを配置（`localStorage` 保存）。
   * チェックON時は `prefers-color-scheme` に自動追従し2択ボタンを半透明表示。チェックOFFまたは2択ボタン直接タップで手動テーマへ切替。
2. **Gemini API 設定（Step 1-B 本実装）**
   * **APIキー管理（セキュリティ配慮）:** 未設定時のみ入力フォーム（パスワード入力・平文表示ボタンなし）と取得ガイドを表示。設定済み時は「✓ APIキー設定済み」ステータスと「キーを変更・削除」トグルに自動折りたたみし、変更時は新しいキーで上書き入力する。
   * **使用モデル選択（縦並びラジオカードUI）:** ネイティブ `<select>` を使わず、ライト／ダーク両モードで視認性の高いラジオカードで `gemini-3.5-flash-lite`（推奨・高速・低コスト）／`gemini-3.8-flash`（高精度分析）／カスタムモデルID入力を切り替え、`localStorage` に保存する。
   * 最小トークンによる**「接続テスト」**ボタン（成功時は応答時間ms、失敗時はキー不正・モデル不在・クォータ超過等の具体的エラー理由を表示）。
   * 友人配布用の折りたたみアコーディオン**「APIキーの取得方法（無料・3ステップ）」**（APIキー未設定時・設定済み時の変更パネル内の両方から参照可能）および Google AI Studio（`https://aistudio.google.com/`）リンク。
   * **誤課金防止ガイド（BYOK UI要件）:** 取得ガイド内に「請求階層が『無料枠』であることの確認」「『お支払い情報を設定』を押さない旨の強調」「完全無料で使う場合の挙動（上限到達時はエラーのみで自動課金なし）」「既存Google Cloud課金設定による自動Tier 1化への注意」を明記する。
3. **DBステータス・チャンク管理・キャッシュ状態**
   * `manifest.json` のバージョン、読み込み済みレコード件数、総サイズ、読み込み経路（IndexedDBキャッシュヒット／ネットワーク取得）を表示。
   * チャンク一覧のチェック切り替え（`ATTACH DATABASE` / `DETACH DATABASE` 動的ロード対応）と「キャッシュを削除して最新DBを再取得」ボタンを配置。
4. **外部リンク集**
   * JRA公式サイト / netkeibaトップ / 競走馬データベース / JRAレーシングカレンダーへのクイックリンク。

---

## 6. 初期実装の進め方（履歴・方針）

1. **Phase 1 / Step 1-A（完了）:** 中間CSV（`data/csv/*.csv`）から軽量SQLite（`master.sqlite` + `chunks/*.sqlite`）と `manifest.json` を生成するパイプラインを構築し、IndexedDBキャッシュ・`ATTACH DATABASE`・SQL完結集計・`LIMIT 50` ページング・3タブUI・ライト/ダークテーマを実装。
2. **Phase 1 / Step 1-B（現在）:** 設定タブの Gemini API キー／モデル選択／疎通テスト／取得ガイド、および比較トレイの AI ファクト整理機能をクライアント直接 REST API 呼び出しで実装。
3. GitHub Pagesへのデプロイを見据え、アセット・`manifest.json`・`.sqlite` のパス解決は必ず `import.meta.env.BASE_URL` を使用する。
