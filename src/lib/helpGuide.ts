import type { ActiveTab } from '../types/keiba';

export type HelpTopicId =
  | 'overview'
  | 'summary'
  | 'search_filter'
  | 'profile'
  | 'batch_match'
  | 'user_data'
  | 'trends_ai'
  | 'compare_ai'
  | 'settings_db'
  | 'glossary';

export interface HelpJumpTarget {
  tab: ActiveTab;
  subView?: 'list' | 'trends';
  openBatchMatch?: boolean;
  openPredictionBoard?: boolean;
  openHistory?: boolean;
  openHorseMemos?: boolean;
  openBackupSettings?: boolean;
  openReleaseNotes?: boolean;
  label: string;
}

export interface HelpExternalLink {
  label: string;
  sublabel?: string;
  url: string;
}

export interface HelpGuideImage {
  src: string;
  alt: string;
  caption: string;
}

export interface HelpPoint {
  heading: string;
  body: string;
  example?: string;
  images?: readonly HelpGuideImage[];
  links?: readonly HelpExternalLink[];
}

export const GEMINI_OFFICIAL_LINKS: readonly HelpExternalLink[] = [
  {
    label: 'Google 公式：Gemini API 料金表（Free Tier の明記）',
    sublabel: 'ai.google.dev/gemini-api/docs/pricing',
    url: 'https://ai.google.dev/gemini-api/docs/pricing',
  },
  {
    label: 'Google 公式：無料枠のレート制限・リセット仕様',
    sublabel: 'ai.google.dev/gemini-api/docs/rate-limits',
    url: 'https://ai.google.dev/gemini-api/docs/rate-limits',
  },
  {
    label: 'Google AI Studio（自分の無料枠・Tier 確認画面）',
    sublabel: 'aistudio.google.com',
    url: 'https://aistudio.google.com/',
  },
];

export const FREE_TIER_ASSURANCE_POINTS: readonly {
  num: string;
  title: string;
  body: string;
}[] = [
  {
    num: '1',
    title: 'クレジットカード登録不要（自動課金ゼロの仕組み）',
    body: 'Google AI Studio で取得した初期状態の API キーは「Free Tier（無料枠）」として発行されます。ご自身で Google Cloud の請求先アカウント（クレジットカード）を紐づけない限り、構造上、料金が請求されることは一切ありません。',
  },
  {
    num: '2',
    title: '上限に達しても「一時停止（エラー表示）」になるだけ',
    body: '1分間（RPM）または1日（RPD）の無料リクエスト上限を超えた場合でも、自動で有料枠へ切り替わって課金されることはなく、一時的な制限エラー（429）が返るだけです。',
  },
  {
    num: '3',
    title: '時間経過で自動回復（週末の予想利用なら十分な枠）',
    body: '1分間の制限は約30〜60秒で回復し、1日の上限も毎日17:00頃（日本時間／米国太平洋時間 0:00）に自動リセットされます。Keiba Lab は生データではなく軽量な集計JSONのみを送信するため、無料枠（Flash-Lite / Flash 系）でも週末のG1予想には十分すぎる回数を利用できます。',
  },
];

export interface HelpTopic {
  id: HelpTopicId;
  shortTitle: string;
  title: string;
  subtitle: string;
  badge: string;
  jumpTarget?: HelpJumpTarget;
  points: HelpPoint[];
}

export interface SitemapFeatureItem {
  title: string;
  summary: string;
  helpTopic?: HelpTopicId;
  jumpTarget?: HelpJumpTarget;
}

export interface SitemapTabGroup {
  tab: ActiveTab;
  tabLabel: string;
  tagline: string;
  accent: 'emerald' | 'violet' | 'sky' | 'slate';
  features: SitemapFeatureItem[];
}

export const SITEMAP_GROUPS: readonly SitemapTabGroup[] = [
  {
    tab: 'analyze',
    tabLabel: 'タブ1：分析・検索',
    tagline: 'レース絞り込み・リアルタイム集計・傾向クロス集計＆AI言語化',
    accent: 'emerald',
    features: [
      {
        title: 'レース切替ピッカー＆集計サマリー',
        summary:
          '全24 G1 横断または個別レース1タップ切替。勝率・連対率・複勝率・単回収・着度数を即時集計。',
        helpTopic: 'summary',
        jumpTarget: { tab: 'analyze', subView: 'list', label: '分析を開く' },
      },
      {
        title: '揺れ吸収検索＆複数選択フィルタ',
        summary:
          '漢字・かな・ローマ字で候補表示。騎手/馬の複数選択や、枠順・脚質・馬場・人気帯のOR組み合わせに対応。',
        helpTopic: 'search_filter',
        jumpTarget: { tab: 'analyze', subView: 'list', label: '検索を開く' },
      },
      {
        title: '馬・騎手プロフィールモーダル',
        summary:
          '馬名・騎手名タップで通算G1成績、条件別適性（競馬場・距離・馬場・脚質・枠順）、全出走履歴・馬メモを1画面で深掘り。',
        helpTopic: 'profile',
        jumpTarget: { tab: 'analyze', subView: 'list', label: '馬一覧を開く' },
      },
      {
        title: '出馬表バッチ照合＆週末予想ボード',
        summary:
          'JRA・netkeiba の出馬表コピペから過去G1出走馬・騎手成績を一括照合。そのまま印（◎○▲△☆消）・予想メモ・期待値EV計算の週末ボードを作成・自動保存できます。',
        helpTopic: 'batch_match',
        jumpTarget: {
          tab: 'analyze',
          subView: 'list',
          openBatchMatch: true,
          label: '出馬表・ボードを開く',
        },
      },
      {
        title: '馬メモ ＆ 検索履歴・ピン留めプリセット',
        summary:
          '馬ごとの永続メモ・適性タグ（馬一覧・比較・予想ボード共通）と、直近8件の自動検索履歴＋名前付きピン留め条件を1タップ復元。',
        helpTopic: 'user_data',
        jumpTarget: {
          tab: 'analyze',
          subView: 'list',
          openHistory: true,
          label: '履歴・保存を開く',
        },
      },
      {
        title: '傾向集計・開催年表・AI 言語化',
        summary:
          '枠・脚質・人気・馬場・性齢・馬体重増減・上がり3F順位・騎手TOP10の8軸クロス集計と、個別レース開催年表、Gemini AI 4ブロックレポート。',
        helpTopic: 'trends_ai',
        jumpTarget: {
          tab: 'analyze',
          subView: 'trends',
          label: '傾向集計を開く',
        },
      },
    ],
  },
  {
    tab: 'compare',
    tabLabel: 'タブ2：比較・AI',
    tagline: 'ピン留めした最大5頭の横並び比較とAIファクト整理',
    accent: 'violet',
    features: [
      {
        title: '最大5頭の横並び比較テーブル',
        summary:
          '気になる馬をピン留めして着順・タイム・上がり3F・通過順・馬体重を一覧比較（トップ値は緑強調）。',
        helpTopic: 'compare_ai',
        jumpTarget: { tab: 'compare', label: '比較を開く' },
      },
      {
        title: 'AI ファクト整理（予想禁止・仮説重視）',
        summary:
          '比較トレイ内のデータ同士を突き合わせ、好走条件・リスク・適性仮説・検証視点を構造化整理。',
        helpTopic: 'compare_ai',
        jumpTarget: { tab: 'compare', label: '比較AIを開く' },
      },
    ],
  },
  {
    tab: 'links',
    tabLabel: 'タブ3：リンク',
    tagline: 'リアルタイムオッズ・馬場クッション値・血統などの外部補完',
    accent: 'sky',
    features: [
      {
        title: 'JRA公式・netkeiba 補完リンク集',
        summary:
          '当日の出馬表・馬場状態・パドック・血統など、過去DBにないリアルタイム情報へ1タップで遷移。',
        jumpTarget: { tab: 'links', label: 'リンクを開く' },
      },
    ],
  },
  {
    tab: 'settings',
    tabLabel: 'タブ4：設定・DB',
    tagline: '要望送信・テーマ切替・Gemini API設定・SQLiteチャンク管理',
    accent: 'slate',
    features: [
      {
        title: 'マイデータ・バックアップ＆ゼロ知識暗号化同期',
        summary:
          '保存した馬メモ・検索プリセット・週末予想ボードの横断管理、JSONファイル保存／復元、合言葉によるAES-256-GCM暗号化クラウド同期。',
        helpTopic: 'user_data',
        jumpTarget: {
          tab: 'settings',
          openBackupSettings: true,
          label: 'バックアップを開く',
        },
      },
      {
        title: 'ご意見・要望 / テーマ / Gemini API / オフラインPWA・DB',
        summary:
          '匿名フィードバック、ライト/ダーク切替、無料枠APIキー設定、完全オフラインPWA（Service Worker）とチャンク管理。',
        helpTopic: 'settings_db',
        jumpTarget: { tab: 'settings', label: '設定を開く' },
      },
      {
        title: 'リリースノート（更新履歴）',
        summary:
          '新機能・UI改善・収録データ更新などのアップデート履歴を設定タブ内から一覧で確認できます。',
        jumpTarget: {
          tab: 'settings',
          openReleaseNotes: true,
          label: '更新履歴を開く',
        },
      },
    ],
  },
];

export const HELP_TOPICS: Record<HelpTopicId, HelpTopic> = {
  overview: {
    id: 'overview',
    shortTitle: '全体マップ',
    title: 'Keiba Lab サイトマップ',
    subtitle: 'このアプリでできること・各画面への近道',
    badge: 'サイトマップ',
    points: [],
  },
  summary: {
    id: 'summary',
    shortTitle: '集計バー',
    title: '集計サマリーバーの見方',
    subtitle: '現在絞り込んでいる出走データ全体の成績を自動計算',
    badge: '分析・検索',
    jumpTarget: { tab: 'analyze', subView: 'list', label: '分析・検索を開く' },
    points: [
      {
        heading: '対象データ（母数・該当件数）',
        body: '画面左上の「レース選択」と下の「検索・フィルタ条件」に一致した出走レコードの合計です。未絞り込み時はロード済み全レースの全出走馬が対象になります。',
        example: '例：有馬記念 × 内枠1〜3 → 有馬記念で1〜3枠だった馬だけの成績を集計',
      },
      {
        heading: '勝率 / 連対率 / 複勝率',
        body: '勝率＝1着の割合、連対率＝2着以内の割合、複勝率＝3着以内の割合です（それぞれ該当件数で割った値）。',
      },
      {
        heading: '単回収（単勝回収率）',
        body: '該当するすべての馬の単勝を毎回100円ずつ買ったと仮定した回収率です。計算式は「1着になった馬の単勝オッズ合計 ÷ 該当件数 × 100」。100%を超えると緑色で強調されます。',
        example: '例：10頭該当し、そのうち単勝12.5倍の馬が1勝 → 12.5 ÷ 10 × 100 = 125.0%',
      },
      {
        heading: '着度数（1着-2着-3着-着外）',
        body: '競馬新聞でおなじみの表記です。左から「1着回数 - 2着回数 - 3着回数 - 4着以下（中止・取消含む）」を示します。',
      },
    ],
  },
  search_filter: {
    id: 'search_filter',
    shortTitle: '検索・条件',
    title: '検索＆フィルタの使い方',
    subtitle: '揺れ吸収オートコンプリートと複数選択の論理ルール',
    badge: '分析・検索',
    jumpTarget: { tab: 'analyze', subView: 'list', label: '検索画面を開く' },
    points: [
      {
        heading: '漢字・かな・ローマ字の揺れ吸収',
        body: '入力途中でも候補ドロップダウンが表示されます。外国人騎手の英語スペルや苗字の一部でもヒットします。',
        example: '例：「yoko」「横」→ 横山4騎手 ／ 「lema」「るめ」→ C.ルメール ／ 「dou」→ ドウデュース',
      },
      {
        heading: '「決定」ボタンと複数選択チップ（OR / AND）',
        body: '候補タップまたは「決定」で検索窓の下にチップが追加されます。同じ種類（騎手同士・馬同士）は OR（いずれか）、異なる種類（騎手×馬）は AND（その組み合わせ）で絞り込みます。',
        example: '例：「C.ルメール」＋「武豊」→ 2人の騎乗データ ／ 「武豊」＋「ドウデュース」→ コンビ時のみ',
      },
      {
        heading: 'フィルタチップの複数選択（各行 OR・行間 AND）',
        body: '競馬場・距離帯・枠順帯・脚質・馬場・人気帯は、同じ行の中で複数選べます。別の行と組み合わせると AND 条件になり、行内の全選択肢を選ぶと自動で「すべて」に戻ります。',
        example: '例：脚質「逃げ」＋「差し」× 人気帯「1〜3人気」＋「4〜9人気」',
      },
      {
        heading: 'レース切替ピッカーとプロフィール連携',
        body: 'ヘッダー左上の「全24レース ▾」から個別G1へ1タップ切替（URLの #race= にも連動）。カード内の馬名・騎手名タップでプロフィールを開き、そこから1タップで検索フィルタに追加できます。',
      },
    ],
  },
  profile: {
    id: 'profile',
    shortTitle: 'プロフィール',
    title: '馬・騎手プロフィールモーダルの見方',
    subtitle: '現在の検索条件や予想ボードを保ったまま通算実績を深掘り',
    badge: 'プロフィール',
    jumpTarget: { tab: 'analyze', subView: 'list', label: '馬一覧を開く' },
    points: [
      {
        heading: 'どこからでも1タップで開ける導線',
        body: '馬一覧カードの馬名・騎手名、傾向集計の「騎手別成績 TOP10」や開催年表、比較テーブル、週末予想ボードの各行からプロフィールを開けます。モーダルを閉じれば直前の検索状態や予想ボードへそのまま戻れます。',
      },
      {
        heading: '通算G1成績 ＆ 条件別適性ミニ集計',
        body: '収録DB内の通算着度数・勝率・連対率・複勝率・単勝回収率・最高着順に加え、競馬場別・距離帯別・馬場状態別・脚質別（騎手は枠順帯別も）の適性をタブ切替で確認できます（3戦以上かつ複勝率40%超または単勝回収率100%超を緑強調）。',
      },
      {
        heading: '全出走履歴からの馬⇔騎手クロス遷移',
        body: '開催日降順で過去の出走履歴を一覧表示します。各履歴に表示される騎手名（または騎乗馬名）をタップすると、そのまま相手のプロフィールへシームレスに移動できます。',
      },
      {
        heading: '馬メモ編集・比較追加・検索フィルタ適用',
        body: '馬プロフィールでは永続「馬メモ（タグ＋本文）」の閲覧・編集と最新G1レコードの「比較に追加」がその場で完結します。最下部ボタンから1タップでその馬・騎手を検索フィルタへ適用することも可能です。',
      },
    ],
  },
  batch_match: {
    id: 'batch_match',
    shortTitle: '出馬表・共有',
    title: '出馬表バッチ照合＆URL共有',
    subtitle: '週末の出馬表コピペから一括分析・絞り込みURLを即シェア',
    badge: '分析・検索',
    jumpTarget: {
      tab: 'analyze',
      subView: 'list',
      openBatchMatch: true,
      label: '出馬表照合を開く',
    },
    points: [
      {
        heading: 'スマホ・PC でのコピー＆貼り付け手順',
        body: '① JRA公式または netkeiba の出馬表ページを開く（リンクタブから開けます） ② 【スマホ】1番の馬名付近を長押し→ハンドルを最終番まで下にドラッグして「コピー」 ／ 【PC】1番〜最終番までマウスでドラッグしてコピー ③ この入力枠にそのまま貼り付ければ自動で抽出されます。',
        example:
          'コツ：枠番・性齢・斤量・オッズ・調教師名などは消さずにそのまま貼ってOK！ただしページ全体を「すべて選択」するとニュース欄の別の馬まで拾うため、出馬表の1番〜最終番の範囲だけ選ぶのがおすすめです。',
        images: [
          {
            src: 'images/batch-guide/step01-copy.webp',
            alt: '出馬表の1番から最終番まで選択して「コピー」をタップする手順',
            caption: '① 出馬表の1番〜最終番をドラッグ選択して「コピー」',
          },
          {
            src: 'images/batch-guide/step02-paste.webp',
            alt: 'Keiba Labの出馬表から一括照合へ貼り付けて自動抽出された結果画面',
            caption: '② そのまま貼り付けるだけで過去G1出走馬＆騎手を自動抽出',
          },
        ],
      },
      {
        heading: '手入力やサンプルでも利用可能',
        body: '気になる数頭だけを改行・スペース・カンマ区切りで手入力しても一括照合できます。初めて試すときはモーダル右上の「✨ サンプル」ボタンで動きを確認できます。',
        example: '例：ドウデュース, ジャスティンパレス、シンエンペラー',
      },
      {
        heading: '分析フィルタ適用 ＆ 比較トレイへ一括追加',
        body: 'マッチした馬にチェックを入れ、「分析フィルタに適用」で過去G1実績を一括表示、または「比較トレイへ追加（最大5頭）」で各馬の最新G1レコードをそのまま横並び比較＆AI整理へ送れます。',
      },
      {
        heading: '該当騎手の選択レース／同コース成績サマリー',
        body: '「該当騎手成績」タブでは、現在選択中のレース・競馬場・コース・距離帯・開催年条件における各騎手の成績（件数・着度数・複勝率・単回収）を一覧表示します。',
      },
      {
        heading: 'この条件のURLをコピー（フル条件共有）',
        body: '選択中のレース・馬/騎手チップ・開催年・競馬場・コース・距離・枠・脚質・馬場・人気・並び替え・表示タブをすべてURLハッシュへ反映します。コピーしたURLをLINEやDiscordで開くと同じ分析画面をそのまま再現できます。',
      },
    ],
  },
  user_data: {
    id: 'user_data',
    shortTitle: 'メモ・同期',
    title: '馬メモ・履歴・予想ボード・暗号化同期',
    subtitle: '端末内保存の仕組みと安全なバックアップ方法',
    badge: 'マイデータ',
    jumpTarget: {
      tab: 'settings',
      openBackupSettings: true,
      label: 'バックアップ設定を開く',
    },
    points: [
      {
        heading: '永続「馬メモ」とタグ管理',
        body: '馬一覧カード・比較テーブル・週末予想ボードのどこからでも馬ごとのメモやタグ（例：重馬場◎・東京向き）を保存できます。設定タブから全馬メモの検索・編集も可能です。',
      },
      {
        heading: '検索履歴（直近8件）＆ピン留めプリセット',
        body: '条件を変えて検索すると自動で直近8件を保存します。よく使う条件は「★ ピン留め」で名前を付けて固定保存でき、履歴に押し出されず1タップで復元できます。',
      },
      {
        heading: '週末予想ボード（印・メモ・期待値 EV 計算）',
        body: '出馬表コピペから枠・馬番・斤量・当日単勝オッズまで抽出し、各馬の印（◎○▲△☆消）・今回のメモ・想定勝率(%)を入力すると期待値 EV ＝（想定勝率 ÷ 100）× 単勝オッズ を自動算出（EV 1.0超を強調表示）。レース単位で自動保存されます。',
      },
      {
        heading: 'データ消失リスクとバックアップ（JSON／ゼロ知識暗号化同期）',
        body: 'データは端末のブラウザ（localStorage）に保存されます。Cookie/サイトデータ削除・シークレットモード・機種変更・iPhone Safariでホーム未追加のまま7日未アクセス時は消える可能性があります（DBキャッシュ削除やアプリ更新では消えません）。設定タブから「JSONファイル保存」または、合言葉でブラウザ内 AES-256-GCM 暗号化してから同期する「合言葉クラウド同期」で保全できます。合言葉自体は送信されないため運営者でも中身を見られません。',
      },
    ],
  },
  trends_ai: {
    id: 'trends_ai',
    shortTitle: '傾向・AI',
    title: '傾向集計・開催年表・AI の見方',
    subtitle: '8軸クロス集計・個別レース年表・AI傾向レポート',
    badge: '分析・検索',
    jumpTarget: {
      tab: 'analyze',
      subView: 'trends',
      label: '傾向集計・AIを開く',
    },
    points: [
      {
        heading: '基本4軸 ＋ 詳細4軸（計8切り口）',
        body: '現在選択中のレース・フィルタ条件を引き継ぎ、「基本4軸（枠順帯/1〜8枠・脚質・人気帯・馬場）」と「詳細4軸（性齢別・馬体重増減帯・上がり3F順位・騎手別TOP10）」をリアルタイム集計します。騎手TOP10は騎手名タップでフィルタに追加できます。',
      },
      {
        heading: '個別レース「開催年表」ビュー',
        body: 'ヘッダー左上から特定のレース（例：有馬記念・ジャパンカップ）を選ぶと、「開催年表」タブで過去10年（新→旧）の馬場・勝ち時計・最速上がり3F・1〜3着馬（人気・脚質・騎手）を一望できます。',
      },
      {
        heading: 'ハイライト（緑色強調）の基準',
        body: '母数が5件以上あり、かつ「複勝率 40%超」または「単勝回収率 100%超」の行を緑で強調表示します。単勝回収率 80〜99% は黄色で目安表示します。',
      },
      {
        heading: 'AI 傾向言語化の仕組みと4ブロック',
        body: '生データではなく8軸の集計サマリー（軽量JSON）と条件名だけを Gemini API へ送信します。「好走パターン」「苦戦パターン」「穴馬の激走条件」「データ上の注意点」の4枠で整理されます。',
      },
    ],
  },
  compare_ai: {
    id: 'compare_ai',
    shortTitle: '比較・AI',
    title: '比較トレイ・AIファクト整理',
    subtitle: '最大5頭の横並び比較と仮説づくりの支援',
    badge: '比較・AI',
    jumpTarget: { tab: 'compare', label: '比較・AIタブを開く' },
    points: [
      {
        heading: '最大5頭のピン留め比較',
        body: '「分析・検索」の各馬カードにある比較ボタンを押すとトレイに追加されます。比較表では最高着順・最速タイム・最速上がり3Fが緑文字で強調されます。',
      },
      {
        heading: 'AI ファクト整理（予想はしない方針）',
        body: '勝ち馬の断定や買い目推奨は禁止し、比較データ同士の突き合わせから「①好走の共通条件 ②波乱・凡走サイン ③問われる適性・展開 ④次の検証視点」を言語化します。',
      },
      {
        heading: '追加で深掘りしたい観点（任意・5観点目）',
        body: 'クイックチップや1行入力で気になる切り口を指定すると、通常の4観点に加えて⑤指定観点の分析ブロックが追加されます。',
      },
    ],
  },
  settings_db: {
    id: 'settings_db',
    shortTitle: '設定・DB',
    title: '設定・DB・APIキーの仕組み',
    subtitle: 'ブラウザ完結＆無料枠前提で安心・高速に動かす設計',
    badge: '設定・DB',
    jumpTarget: { tab: 'settings', label: '設定・DBタブを開く' },
    points: [
      {
        heading: '無料枠（Free Tier）で安心・勝手に課金されない根拠',
        body: '① クレジットカード登録不要で、ご自身で請求先を紐づけない限り構造上いっさい課金されません。② 上限超過時も自動で有料枠へ昇格せず、一時的な制限エラー（429）で止まるだけです。③ 1分制限は約30〜60秒、1日上限も毎日17:00頃（日本時間／米国太平洋時間0:00）に自動リセットされ、軽量JSON送信のため週末のG1予想には十分な回数を使えます。',
        links: GEMINI_OFFICIAL_LINKS,
      },
      {
        heading: 'Gemini APIキーの安全な保存（BYOK）',
        body: 'APIキーはあなたの端末ブラウザ内（localStorage）だけに保存され、Google Gemini API へ直接送信されます。設定タブ内に実際の無料枠確認画面を含む全11画面の画像付き取得ガイドを用意しています。',
      },
      {
        heading: '完全オフライン PWA（Service Worker）と SQLite キャッシュ',
        body: 'SQLite データは IndexedDB に、アプリ本体（HTML・JS・CSS・WASM・画像ガイド）は Service Worker にキャッシュされます。一度開いておけば、競馬場の弱電波や機内モードでもホーム画面から即起動して検索・プロフィール閲覧・予想ボード編集が可能です（新バージョン配信時は画面上部に更新案内が表示されます）。',
      },
      {
        heading: 'リリースノート（更新履歴）',
        body: '設定タブ上部の「リリースノート」タブから、機能追加・データ更新・不具合修正の履歴と現在のアプリ／DBバージョンを確認できます。',
      },
      {
        heading: 'ご意見・要望フォーム',
        body: 'ログイン不要・匿名で追加してほしいレースや不具合を送信できます。APIキーや検索語などの機密情報は送信されません。',
      },
    ],
  },
  glossary: {
    id: 'glossary',
    shortTitle: '用語・計算',
    title: '用語・計算式・判定ルール',
    subtitle: 'アプリ内で使われている指標の定義',
    badge: '用語集',
    points: [
      {
        heading: '脚質（逃げ / 先行 / 差し / 追込）の判定基準',
        body: '最終コーナー（4角など）または通過順位と出走頭数の比率から自動分類しています。先頭（1番手）通過は「逃げ」、概ね上位35%以内は「先行」、中団（〜70%）は「差し」、後方は「追込」です。',
      },
      {
        heading: '上がり3F と「最速 / 2位 / 3位」バッジ',
        body: 'ゴール前残り600m（3ハロン）のタイムです。同じレース内で上がり3Fが1〜3位だった馬には順位バッジが表示されます。',
      },
      {
        heading: '単勝回収率の算出方法',
        body: '単勝回収率(%) ＝（1着馬の単勝オッズ合計 ÷ 対象頭数）× 100。的中率だけでなく妙味（期待値）を測る指標で、100%超がプラス収支ラインです。',
      },
      {
        heading: '馬体重増減の色分け',
        body: '前走比の増減を「+（増加）」は暖色、「-（減少）」は寒色で表示しています。中止・除外・出走取消は着順99として集計上は着外扱いです。',
      },
    ],
  },
};

export const HELP_TOPIC_ORDER: readonly HelpTopicId[] = [
  'overview',
  'summary',
  'search_filter',
  'profile',
  'batch_match',
  'user_data',
  'trends_ai',
  'compare_ai',
  'settings_db',
  'glossary',
];
