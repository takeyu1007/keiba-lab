/**
 * Keiba Lab リリースノート定義
 *
 * 【main ブランチへマージ・リリースする際の更新手順】
 * 1. APP_VERSION を新しいバージョン番号へ更新（例: 'v0.4.2'）
 * 2. RELEASE_NOTES の先頭に新しいエントリを追記（status: 'stable'、date はリリース日）
 * 3. 開発中ブランチの段階で追加した場合は status: 'beta' としておき、main マージ時に 'stable' へ切替
 */

export type ReleaseChangeTag = '新機能' | '改善' | 'データ' | '修正';

export interface ReleaseNoteItem {
  tag: ReleaseChangeTag;
  text: string;
}

export interface ReleaseNoteEntry {
  version: string;
  date: string;
  phase: string;
  title: string;
  status: 'stable' | 'beta';
  highlights: readonly ReleaseNoteItem[];
}

export const APP_VERSION = 'v0.4.2-beta';

export const RELEASE_NOTES: readonly ReleaseNoteEntry[] = [
  {
    version: 'v0.4.2-beta',
    date: '2026-11-28',
    phase: 'Phase 4-B',
    title: '馬・騎手プロフィール ＆ 完全オフラインPWA・リリースノート',
    status: 'beta',
    highlights: [
      {
        tag: '新機能',
        text: '馬・騎手プロフィールモーダルを追加。馬一覧・騎手TOP10・比較表・週末予想ボードのどこからでも通算G1成績、条件別適性（競馬場・距離・馬場・脚質・枠順）、全出走履歴を一望できます。',
      },
      {
        tag: '新機能',
        text: '馬プロフィール内で永続「馬メモ」の閲覧・編集や比較トレイ追加、検索フィルタへの1タップ適用に対応しました。',
      },
      {
        tag: '新機能',
        text: 'Service Worker による完全オフラインPWAに対応。アプリ本体（HTML/JS/CSS/WASM/画像ガイド）をキャッシュし、競馬場の弱電波環境や機内モードでも起動・検索・予想ボードを利用できます。',
      },
      {
        tag: '新機能',
        text: '設定タブに「リリースノート」タブを追加。今後のアップデート履歴をアプリ内からいつでも確認できます。',
      },
      {
        tag: '改善',
        text: '主要モーダルを遅延読み込み（コード分割）して初回ロードを軽量化し、GAS同期スクリプトの未使用コードも整理しました。',
      },
    ],
  },
  {
    version: 'v0.4.1',
    date: '2026-11-28',
    phase: 'Phase 4-A 改善',
    title: 'バックアップ復元UX・合言葉表示切替・ダークモード視認性改善',
    status: 'stable',
    highlights: [
      {
        tag: '改善',
        text: 'バックアップ復元時の選択肢を「残して追加（おすすめ）／すべて入れ替え（上書き）」のわかりやすい説明付き2択へ刷新し、上書き時の確認ダイアログを追加しました。',
      },
      {
        tag: '改善',
        text: 'クラウド同期の合言葉入力を初期表示で文字が見える仕様にし、「•••で隠す / 文字を表示」を任意で切り替えられるようにしました。',
      },
      {
        tag: '修正',
        text: 'ダークモード時に合言葉・馬メモ・予想ボードの入力欄が白飛びする不具合を解消しました。',
      },
    ],
  },
  {
    version: 'v0.4.0',
    date: '2026-11-28',
    phase: 'Phase 4-A',
    title: '馬メモ・検索履歴/プリセット・週末予想ボード・ゼロ知識暗号化同期',
    status: 'stable',
    highlights: [
      {
        tag: '新機能',
        text: '馬ごとの永続メモ＆タグ機能を追加（馬一覧・比較表・予想ボード・設定一覧から即編集可能）。',
      },
      {
        tag: '新機能',
        text: '直近8件の検索履歴自動保存と、名前付きピン留めプリセット機能を追加。',
      },
      {
        tag: '新機能',
        text: '出馬表コピペから枠・馬番・斤量・当日オッズを自動抽出し、印（◎○▲△☆消）・予想メモ・期待値EVを計算・自動保存できる「週末予想ボード」を搭載。',
      },
      {
        tag: '新機能',
        text: 'JSONファイル保存／復元に加え、合言葉から端末内で AES-256-GCM 暗号化する「ゼロ知識クラウド同期」とホーム画面用の馬シルエットアイコンを追加。',
      },
    ],
  },
  {
    version: 'v0.3.2',
    date: '2026-11-28',
    phase: 'Phase 3-C',
    title: '出馬表一括照合・フル条件URL共有・無料枠安心ガイド',
    status: 'stable',
    highlights: [
      {
        tag: '新機能',
        text: 'JRA・netkeiba 出馬表コピペから過去G1出走馬＆騎手成績を一括照合する機能とスマホ・PC向け図解ガイドを追加。',
      },
      {
        tag: '新機能',
        text: '検索チップ・全フィルタ・並び替え・サブビューを含めたフル条件URLコピー共有に対応。',
      },
      {
        tag: '改善',
        text: 'Gemini API 設定に「無料枠で安心・勝手に課金されない根拠」と実際の画面例（全11画面ガイド）を追加。',
      },
    ],
  },
  {
    version: 'v0.3.1',
    date: '2026-11-28',
    phase: 'Phase 3-A / 3-B',
    title: '傾向8軸クロス集計・開催年表・AI傾向言語化・サイトマップ',
    status: 'stable',
    highlights: [
      {
        tag: '新機能',
        text: '基本4軸（枠・脚質・人気・馬場）＋詳細4軸（性齢・馬体重増減・上がり3F順位・騎手TOP10）のリアルタイム傾向集計と個別レース開催年表を追加。',
      },
      {
        tag: '新機能',
        text: '傾向集計サマリーを Gemini API で4ブロック構造化言語化する機能と、全体サイトマップ＆各画面「？」ヘルプを実装。',
      },
      {
        tag: 'データ',
        text: '2016〜2026年11月までの平地G1全24レース（256開催・4,288件）を収録・全件検証完了。',
      },
    ],
  },
  {
    version: 'v0.1.0',
    date: '2026-11-26',
    phase: 'Phase 1 / 2',
    title: '初回ベータ公開（クライアント完結 SQLite 分析＆比較AI）',
    status: 'stable',
    highlights: [
      {
        tag: '新機能',
        text: 'ブラウザ内 SQLite WASM ＋ IndexedDB キャッシュによる高速G1検索、揺れ吸収マルチ選択フィルタ、最大5頭横並び比較＆BYOK Gemini ファクト整理を公開。',
      },
    ],
  },
];
