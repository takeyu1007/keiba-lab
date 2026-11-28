# Keiba Lab

AIに勝ち馬を予想させるのではなく、「人間が論理的に予想を組み立てるためのデータ分析基盤」を提供するモバイルファースト競馬データ分析Webアプリです。

* **公開URL:** https://takeyu1007.github.io/keiba-lab/
* **詳細仕様書:** [spec.md](./spec.md)

## 主な特徴

* **完全クライアント完結（サーバーレス）:** `sql.js`（WASM SQLite）＋ `ATTACH DATABASE` ＋ IndexedDB バイナリキャッシュにより、ブラウザ単体で高速な検索・集計・ページングを実行。
* **リアルタイムSQL集計＆絞り込み:** 母数・勝率・連対率・複勝率・単勝回収率・着度数（`1着-2着-3着-4着以下`）を即時算出。ヘッダーのレース切替ピッカー（全レース横断／個別レース・季節別グループ・URLハッシュ連動）、漢字/かな/ローマ字の揺れ吸収オートコンプリート＆複数選択（騎手同士/馬同士はOR・騎手×馬はAND）、開催年レンジ/複数選択、グレード・競馬場・芝/ダート・距離帯・枠順・脚質・馬場・人気帯の同一行OR複数選択＆異行ANDフィルタ、8種類の並び替えに対応。
* **マクロ傾向分析（8軸クロス集計・開催年表＆AI言語化）:** 選択中のレース・フィルタ条件に対して、「基本4軸（枠順帯/1〜8枠・脚質・人気帯・馬場）」と「詳細4軸（性齢・馬体重増減帯・上がり3F順位・騎手TOP10[タップ絞込]）」の SQLite `GROUP BY` 集計表を即時表示し、集計結果の軽量JSONだけを Gemini API へ渡して「買い材料・割引材料・穴条件・注意点」を言語化。さらに個別レース選択時は過去10年の勝ち時計・最速上がり・1〜3着馬を俯瞰できる**開催年表ビュー**にも対応。
* **出馬表バッチ照合＆URL条件フル共有:** JRA公式やnetkeibaの出馬表テキストをコピペするだけで、過去G1出走馬と該当騎手の成績（選択レース・コース条件）を一括抽出し、ワンタップで分析フィルタ適用または比較トレイ（最大5頭）へ投入可能。さらに全フィルタ条件をURLハッシュへ自動同期し、「この条件のURLをコピー」で友人へそのまま共有できます。
* **比較トレイ＆BYOK Gemini AI整理（無料枠前提・誤課金ゼロ設計）:** 最大5頭の横並び比較テーブルと、ユーザー自身の Gemini API キー（Free Tier 無料枠・クレカ登録不要・上限超過時は一時停止のみで自動課金ゼロ・毎日17:00頃リセット）による直接通信で、4〜5観点の構造化ファクト整理（予想禁止・仮説重視）を実行。設定画面・全11画面画像ガイド（実際の無料枠確認スクショ付き）・サイトマップ内に Google 公式の料金表／レート制限ドキュメントリンクを明記。
* **アプリ内サイトマップ＆機能別ヘルプ・フィードバック連携:** 単一定義（`src/lib/helpGuide.ts`）によるインタラクティブな全体サイトマップ（該当タブへ1タップジャンプ・用語/計算式集）と各機能の `?` ポップアップガイドを完備。またログイン不要・匿名可の要望フォームから Google Apps Script（GAS）経由でスプレッドシート記録＆通知に対応。

## 収録データ・データソースとライセンス表記

現在、**JRA 平地 G1 全24レース（2016年〜2026年11月22日・256開催・4,288件）**を収録しています（2016年は大阪杯・ホープフルS昇格前の22レース、2017〜2025年は毎年全24レース完全収録、2026年は11月22日マイルCSまでの開催済み18レースを収録）。

本アプリで配信するデータは、以下の公開データセットおよび公開事実情報を加工・統合して生成しています。

| 対象期間 | データソース | ライセンス | 備考 |
| --- | --- | --- | --- |
| 2016年1月〜2021年7月 | [takamotoki / JRA日本中央競馬会 Horse Racing Dataset](https://www.kaggle.com/datasets/takamotoki/jra-horse-racing-dataset) (Kaggle) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | 標準26列CSVへの正規化・騎手正式名統一・脚質算出・SQLite軽量化等の改変を実施 |
| 2021年8月〜2025年12月21日 | Japan Horse Racing Data 2010-2025 (Kaggle) | [CC0 1.0 (Public Domain)](https://creativecommons.org/publicdomain/zero/1.0/) | 公開G1開催スケジュールマスター（`data/master/g1_schedule_2021_2025.csv`）と結合して正規化・SQLite軽量化を実施 |
| 2025年12月27日〜2026年11月22日 | 公開公式レース結果（事実データ） | 事実データ | `scripts/import_latest_g1_csv.py` にて標準26列CSV（`data/csv/g1_2025late_2026.csv`）へ整形し、ローカル検算で全項目差分0を確認 |

* **検算専用ルール:** ローカル検証環境において JRA-VAN Data Lab 由来データを `work/公開禁止/`（`.gitignore` 対象）に配置して突合検算（`scripts/verify_against_local_gt.py`）を行うことがありますが、二次配布禁止規定を厳守し、リポジトリ・中間CSV・配信SQLiteへの混入・転用は一切行いません。

## 開発・ビルド手順

```bash
# 依存パッケージのインストールと sql.js WASM の同期
npm install
npm run sync:wasm

# 開発サーバー起動
npm run dev

# 中間CSVのバリデーション・本番SQLiteビルド
python3 scripts/validate_csv.py
npm run build:db

# 本番ビルド（TypeScript型チェック + Vite）
npm run build
```

### Kaggle ソースからの G1 CSV 再生成（ローカル `work/` 配置時）

```bash
python3 scripts/build_g1_from_kaggle.py
python3 scripts/validate_csv.py
python3 scripts/verify_against_local_gt.py
python3 scripts/build_db.py
```
