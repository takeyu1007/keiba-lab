import type { SearchEntity } from '../types/keiba';

/**
 * 収録騎手（漢字・略称・外国人騎手）の読み仮名＆英語スペル揺れ辞書
 * - ひらがな読みを先頭に置き、外国人騎手は原語スペル（lemaire, demuro 等）も併記
 */
export const JOCKEY_READINGS: Record<string, readonly string[]> = {
  // 日本人トップ・主要騎手
  武豊: ['たけゆたか', 'takeyutaka'],
  武幸四郎: ['たけこうしろう'],
  武士沢友: ['ぶしざわともはる', 'ぶしざわ'],
  武士沢友治: ['ぶしざわともはる'],
  武藤雅: ['むとうみやび'],
  福永祐一: ['ふくながゆういち'],
  川田将雅: ['かわだゆうが'],
  戸崎圭太: ['とさきけいた'],
  松山弘平: ['まつやまこうへい'],
  池添謙一: ['いけぞえけんいち'],
  岩田康誠: ['いわたやすなり'],
  岩田望来: ['いわたみらい'],
  横山典弘: ['よこやまのりひろ'],
  横山武史: ['よこやまたけし'],
  横山和生: ['よこやまかずお'],
  横山琉人: ['よこやまりゅうと'],
  田辺裕信: ['たなべひろのぶ'],
  和田竜二: ['わだりゅうじ'],
  藤岡佑介: ['ふじおかゆうすけ'],
  藤岡康太: ['ふじおかこうた'],
  幸英明: ['みゆきひであき'],
  坂井瑠星: ['さかいりゅうせい'],
  浜中俊: ['はまなかすぐる'],
  北村友一: ['きたむらゆういち'],
  北村宏司: ['きたむらひろし'],
  三浦皇成: ['みうらこうせい'],
  内田博幸: ['うちだひろゆき'],
  吉田隼人: ['よしだはやと'],
  吉田豊: ['よしだゆたか'],
  石橋脩: ['いしばししゅう'],
  鮫島克駿: ['さめしまかつま'],
  鮫島良太: ['さめしまりょうた'],
  大野拓弥: ['おおのたくや'],
  津村明秀: ['つむらあきひで'],
  松若風馬: ['まつわかふうま'],
  西村淳也: ['にしむらあつや'],
  松岡正海: ['まつおかまさみ'],
  蛯名正義: ['えびなまさよし'],
  菅原明良: ['すがわらあきら'],
  丹内祐次: ['たんないゆうじ'],
  佐々木大: ['ささきだいすけ', 'ささき'],
  佐々木大輔: ['ささきだいすけ'],
  石川裕紀: ['いしかわゆきと', 'いしかわ'],
  石川裕紀人: ['いしかわゆきと'],
  菱田裕二: ['ひしだゆうじ'],
  丸田恭介: ['まるたきょうすけ'],
  丸山元気: ['まるやまげんき'],
  団野大成: ['だんのたいせい'],
  柴田善臣: ['しばたよしとみ'],
  柴田大知: ['しばただいち'],
  柴山雄一: ['しばやまゆういち'],
  勝浦正樹: ['かつうらまさき'],
  秋山真一: ['あきやましんいち'],
  秋山稔樹: ['あきやまとしき'],
  酒井学: ['さかいまなぶ'],
  四位洋文: ['しいひろふみ'],
  太宰啓介: ['だざいけいすけ'],
  小牧太: ['こまきふとし'],
  高倉稜: ['たかくらりょう'],
  国分優作: ['こくぶんゆうさく'],
  国分恭介: ['こくぶんきょうすけ'],
  黛弘人: ['まゆずみひろと'],
  藤田菜七: ['ふじたななこ', 'ふじた'],
  藤田菜七子: ['ふじたななこ'],
  荻野極: ['おぎのきわむ'],
  荻野琢真: ['おぎのたくま'],
  杉原誠人: ['すぎはらまこと'],
  中井裕二: ['なかいゆうじ'],
  松田大作: ['まつだだいさく'],
  古川吉洋: ['ふるかわよしひろ'],
  江田照男: ['えだてるお'],
  川須栄彦: ['かわすはるひこ'],
  川島信二: ['かわしましんじ'],
  田中勝春: ['たなかかつはる'],
  田中健: ['たなかけん'],
  城戸義政: ['きどよしまさ'],
  嘉藤貴行: ['かとうたかゆき'],
  木幡初也: ['こわたはつや', 'こばたはつや'],
  木幡巧也: ['こわたたくや', 'こばたたくや'],
  木幡育也: ['こわたいくや', 'こばたいくや'],
  中谷雄太: ['なかたにゆうた'],
  森一馬: ['もりかずま'],
  西田雄一: ['にしだゆういち'],
  小林徹弥: ['こばやしてつや'],
  加藤祥太: ['かとうしょうた'],
  真島大輔: ['ましまだいすけ'],
  宮崎北斗: ['みやざきほくと'],
  川又賢治: ['かわまたけんじ'],
  竹之下智: ['たけのしたともあき', 'たけのした'],
  竹之下智昭: ['たけのしたともあき'],
  藤井勘一: ['ふじいかんいちろう', 'ふじい'],
  藤井勘一郎: ['ふじいかんいちろう'],
  岩崎翼: ['いわさきつばさ'],
  原田和真: ['はらだかずま'],
  斎藤新: ['さいとうあらた'],
  長岡禎仁: ['ながおかよしひと'],
  繁田健一: ['はんだけんいち'],
  御神本訓: ['みかもとのりふみ', 'みかもと'],
  御神本訓史: ['みかもとのりふみ'],
  岡田祥嗣: ['おかだよしつぐ'],
  伊藤工真: ['いとうたくま'],
  富田暁: ['とみたあかつき'],
  亀田温心: ['かめだはーと'],
  山田敬士: ['やまだけいし'],
  嶋田純次: ['しまだじゅんじ'],
  藤懸貴志: ['ふじかけたかし'],
  小崎綾也: ['こざきりょうや'],
  泉谷楓真: ['いずみやふうま'],
  菊沢一樹: ['きくざわかずき'],
  小沢大仁: ['おざわだいと'],
  野中悠太: ['のなかゆうた'],
  原優介: ['はらゆうすけ'],
  角田大河: ['つのだたいが'],
  今村聖奈: ['いまむらせいな'],
  松本大輝: ['まつもとひろき'],
  永野猛蔵: ['ながのたけぞう'],
  永島まな: ['ながしままなみ', 'ながしま'],
  永島まなみ: ['ながしままなみ'],
  田口貫太: ['たぐちかんた'],
  田山旺佑: ['たやまおうすけ'],
  矢野貴之: ['やのたかゆき'],
  吉村智洋: ['よしむらともひろ'],
  吉村誠之: ['よしむらせいのすけ', 'よしむら'],
  吉村誠之助: ['よしむらせいのすけ'],
  服部茂史: ['はっとりたかふみ'],
  高杉吏麒: ['たかすぎりき'],
  西塚洸二: ['にしづかこうじ', 'にしずかこうじ'],

  // 外国人騎手（カタカナ＋英語スペル揺れ対応）
  ルメール: ['るめーる', 'lemaire', 'claire', 'c.lemaire', 'rume'],
  'C.ルメール': ['るめーる', 'lemaire', 'c.lemaire'],
  'M.デム': ['でむーろ', 'えむでむーろ', 'demuro', 'mdemuro', 'm.demuro'],
  'M.デムーロ': ['でむーろ', 'demuro', 'mdemuro'],
  'C.デム': ['でむーろ', 'しーでむーろ', 'demuro', 'cdemuro', 'c.demuro'],
  'C.デムーロ': ['でむーろ', 'demuro', 'cdemuro'],
  ムーア: ['むーあ', 'moore', 'rmoore'],
  'R.ムーア': ['むーあ', 'moore', 'rmoore'],
  モレイラ: ['もれいら', 'moreira', 'jmoreira'],
  'J.モレイラ': ['もれいら', 'moreira', 'jmoreira'],
  レーン: ['れーん', 'lane', 'dlane'],
  'D.レーン': ['れーん', 'lane', 'dlane'],
  ボウマン: ['ぼうまん', 'bowman', 'hbowman'],
  'H.ボウマン': ['ぼうまん', 'bowman', 'hbowman'],
  スミヨン: ['すみよん', 'soumillon', 'csoumillon'],
  'C.スミヨン': ['すみよん', 'soumillon', 'csoumillon'],
  デットー: ['でっとーり', 'dettori', 'ldettori'],
  'L.デットーリ': ['でっとーり', 'dettori', 'ldettori'],
  ビュイッ: ['びゅいっく', 'buick', 'wbuick'],
  'W.ビュイック': ['びゅいっく', 'buick', 'wbuick'],
  マーフィ: ['まーふぃー', 'murphy', 'omurphy'],
  'O.マーフィー': ['まーふぃー', 'murphy', 'omurphy'],
  マーカン: ['まーかんど', 'marquand', 'tmarquand'],
  'T.マーカンド': ['まーかんど', 'marquand', 'tmarquand'],
  ドイル: ['どいる', 'doyle', 'hdoyle'],
  'H.ドイル': ['どいる', 'doyle', 'hdoyle'],
  ムルザバ: ['むるざばえふ', 'murzabayev', 'bmurzabayev'],
  'B.ムルザバエフ': ['むるざばえふ', 'murzabayev'],
  シュタル: ['しゅたるけ', 'starke', 'astarke'],
  'A.シュタルケ': ['しゅたるけ', 'starke'],
  バルザロ: ['ばるざろーな', 'barzalona', 'mbarzalona'],
  'M.バルザローナ': ['ばるざろーな', 'barzalona'],
  ギュイヨ: ['ぎゅいよん', 'guyon', 'mguyon'],
  'M.ギュイヨン': ['ぎゅいよん', 'guyon'],
  ブノワ: ['ぶのわ', 'benoist', 'gbenoist'],
  'G.ブノワ': ['ぶのわ', 'benoist'],
  キング: ['きんぐ', 'king', 'rking'],
  'R.キング': ['きんぐ', 'king', 'rking'],
  マクドナ: ['まくどなるど', 'mcdonald', 'jmcdonald'],
  'J.マクドナルド': ['まくどなるど', 'mcdonald', 'jmcdonald'],
  ピーヒュ: ['ぴーひゅれく', 'piechulek', 'rpiechulek'],
  'R.ピーヒュレク': ['ぴーひゅれく', 'piechulek'],
  プーシャ: ['ぷーしゃん', 'pouchin', 'apouchin'],
  'A.プーシャン': ['ぷーしゃん', 'pouchin'],
  'F.ゴンサルベス': ['ごんさるべす', 'goncalves', 'fgoncalves'],
  ヴェロン: ['ゔぇろん', 'べろん', 'velon', 'mvelon'],
  'M.ヴェロン': ['ゔぇろん', 'べろん', 'velon'],
  ベリー: ['べりー', 'berry', 'tberry', 'fberry'],
  'F.ベリー': ['べりー', 'berry'],
  ブドー: ['ぶどー', 'boudot', 'pboudot'],
  'P.ブドー': ['ぶどー', 'boudot'],
  アッゼニ: ['あっぜに', 'atzeni'],
  ミナリク: ['みなりく', 'minarik'],
  'F.ミナリク': ['みなりく', 'minarik'],
  パートン: ['ぱーとん', 'purton', 'zpurton'],
  モッセ: ['もっせ', 'mosse'],
  プレブル: ['ぷれぶる', 'prebble'],
  イーガン: ['いーがん', 'egan'],
  バシュロ: ['ばしゅろ', 'bachelot'],
  モリス: ['もりす', 'morris'],
  リョン: ['りょん', 'leung'],
  ディー: ['でぃー', 'dee', 'mdee'],
  'M.ディー': ['でぃー', 'dee', 'mdee'],
  ザーラ: ['ざーら', 'zahra', 'mzahra'],
  'M.ザーラ': ['ざーら', 'zahra', 'mzahra'],
  ジェルー: ['じぇるー', 'geroux', 'fgeroux'],
  'F.ジェルー': ['じぇるー', 'geroux', 'fgeroux'],
  バルジュ: ['ばるじゅ', 'barge'],
  ファーガ: ['ふぁーがそん', 'ferguson'],
  'I.ファーガソン': ['ふぁーがそん', 'ferguson'],
  シュミノ: ['しゅみのー', 'cheminaud'],
  パリッシ: ['ぱりっしゅ', 'parish'],
  'C.パリッシュ': ['ぱりっしゅ', 'parish'],
  ポルク: ['ぽるく', 'porcu'],
  'D.ポルク': ['ぽるく', 'porcu'],
  ティータ: ['てぃーたん', 'teetan'],
  クリッパ: ['くりっぱーとん', 'clipperton'],
  オドノヒ: ['おどのひゅー', 'odonoghue'],
  グティエ: ['ぐてぃえれす', 'gutierrez'],
  アヴドゥ: ['あゔどぅら', 'あぶどぅら', 'avdulla'],
  フォーリ: ['ふぉーりー', 'fourie'],
  ヒューイ: ['ひゅーいっとそん', 'hewitson'],
};

const HIRA_DIGRAPHS: Record<string, string> = {
  きゃ: 'kya', きゅ: 'kyu', きょ: 'kyo',
  しゃ: 'sha', しゅ: 'shu', しょ: 'sho',
  ちゃ: 'cha', ちゅ: 'chu', ちょ: 'cho',
  にゃ: 'nya', にゅ: 'nyu', にょ: 'nyo',
  ひゃ: 'hya', ひゅ: 'hyu', ひょ: 'hyo',
  みゃ: 'mya', みゅ: 'myu', みょ: 'myo',
  りゃ: 'rya', りゅ: 'ryu', りょ: 'ryo',
  ぎゃ: 'gya', ぎゅ: 'gyu', ぎょ: 'gyo',
  じゃ: 'ja', じゅ: 'ju', じょ: 'jo',
  びゃ: 'bya', びゅ: 'byu', びょ: 'byo',
  ぴゃ: 'pya', ぴゅ: 'pyu', ぴょ: 'pyo',
  ふぁ: 'fa', ふぃ: 'fi', ふぇ: 'fe', ふぉ: 'fo',
  てぃ: 'ti', でぃ: 'di', でゅ: 'dyu',
  うぃ: 'wi', うぇ: 'we', うぉ: 'wo',
  ゔぁ: 'va', ゔぃ: 'vi', ゔぇ: 've', ゔぉ: 'vo',
  しぇ: 'she', ちぇ: 'che', じぇ: 'je',
};

const HIRA_SINGLE: Record<string, string> = {
  あ: 'a', い: 'i', う: 'u', え: 'e', お: 'o',
  か: 'ka', き: 'ki', く: 'ku', け: 'ke', こ: 'ko',
  さ: 'sa', し: 'shi', す: 'su', せ: 'se', そ: 'so',
  た: 'ta', ち: 'chi', つ: 'tsu', て: 'te', と: 'to',
  な: 'na', に: 'ni', ぬ: 'nu', ね: 'ne', の: 'no',
  は: 'ha', ひ: 'hi', ふ: 'fu', へ: 'he', ほ: 'ho',
  ま: 'ma', み: 'mi', む: 'mu', め: 'me', も: 'mo',
  や: 'ya', ゆ: 'yu', よ: 'yo',
  ら: 'ra', り: 'ri', る: 'ru', れ: 're', ろ: 'ro',
  わ: 'wa', を: 'wo', ん: 'n',
  が: 'ga', ぎ: 'gi', ぐ: 'gu', げ: 'ge', ご: 'go',
  ざ: 'za', じ: 'ji', ず: 'zu', ぜ: 'ze', ぞ: 'zo',
  だ: 'da', ぢ: 'ji', づ: 'zu', で: 'de', ど: 'do',
  ば: 'ba', び: 'bi', ぶ: 'bu', べ: 'be', ぼ: 'bo',
  ぱ: 'pa', ぴ: 'pi', ぷ: 'pu', ぺ: 'pe', ぽ: 'po',
  ゔ: 'vu',
  ぁ: 'a', ぃ: 'i', ぅ: 'u', ぇ: 'e', ぉ: 'o',
  ゃ: 'ya', ゅ: 'yu', ょ: 'yo',
};

export function katakanaToHiragana(input: string): string {
  let out = '';
  for (let i = 0; i < input.length; i += 1) {
    const code = input.charCodeAt(i);
    if (code >= 0x30a1 && code <= 0x30f6) {
      out += String.fromCharCode(code - 0x60);
    } else {
      out += input[i];
    }
  }
  return out;
}

/**
 * 比較用の基本正規化（NFKC・小文字・ひらがな統一・記号/空白除去）
 */
export function normalizeForSearch(input: string): string {
  return katakanaToHiragana(input.normalize('NFKC').toLowerCase()).replace(
    /[\s\u3000・.．,，\-‐―ー_]/g,
    '',
  );
}

/**
 * ひらがな文字列を複数パターンのローマ字へ展開（ヘボン式 ＋ 訓令式・l/r揺れ吸収）
 */
export function hiraganaToRomajiVariants(hiraRaw: string): string[] {
  const hira = katakanaToHiragana(hiraRaw.normalize('NFKC').toLowerCase()).replace(
    /[\s\u3000・.．ー]/g,
    '',
  );
  let hepburn = '';
  for (let i = 0; i < hira.length; i += 1) {
    const ch = hira[i];
    if (ch === 'っ') {
      const nextPair = hira.slice(i + 1, i + 3);
      const nextRom =
        HIRA_DIGRAPHS[nextPair] ?? HIRA_SINGLE[hira[i + 1] ?? ''] ?? '';
      if (nextRom) hepburn += nextRom[0];
      continue;
    }
    const pair = hira.slice(i, i + 2);
    if (HIRA_DIGRAPHS[pair]) {
      hepburn += HIRA_DIGRAPHS[pair];
      i += 1;
      continue;
    }
    hepburn += HIRA_SINGLE[ch] ?? ch;
  }

  const variants = new Set<string>();
  if (hepburn) {
    variants.add(hepburn);
    // 訓令式・入力揺れ（si/ti/tu/hu/zi/du/l）も同時カバー
    const kunrei = hepburn
      .replace(/shi/g, 'si')
      .replace(/chi/g, 'ti')
      .replace(/tsu/g, 'tu')
      .replace(/fu/g, 'hu')
      .replace(/ji/g, 'zi')
      .replace(/dyu/g, 'deyu')
      .replace(/sha/g, 'sya')
      .replace(/shu/g, 'syu')
      .replace(/sho/g, 'syo')
      .replace(/cha/g, 'tya')
      .replace(/chu/g, 'tyu')
      .replace(/cho/g, 'tyo')
      .replace(/ja/g, 'zya')
      .replace(/ju/g, 'zyu')
      .replace(/jo/g, 'zyo');
    variants.add(kunrei);
    if (hepburn.includes('r')) {
      variants.add(hepburn.replace(/r/g, 'l'));
    }
  }
  return Array.from(variants);
}

export interface IndexedSearchEntity extends SearchEntity {
  normalizedName: string;
  searchKeys: string[];
}

export function buildSearchIndex(
  jockeys: SearchEntity[],
  horses: SearchEntity[],
): IndexedSearchEntity[] {
  const index: IndexedSearchEntity[] = [];

  const pushEntity = (entity: SearchEntity) => {
    const keys = new Set<string>();
    const normName = normalizeForSearch(entity.name);
    if (normName) keys.add(normName);

    // 名前自体にかな/カナが含まれる場合（馬名・外国人騎手）はローマ字展開も自動生成
    for (const rom of hiraganaToRomajiVariants(entity.name)) {
      keys.add(rom);
    }

    let primaryReading = entity.reading;
    if (entity.type === 'jockey') {
      const readings = JOCKEY_READINGS[entity.name];
      if (readings && readings.length > 0) {
        primaryReading = readings[0];
        for (const alias of readings) {
          const normAlias = normalizeForSearch(alias);
          if (normAlias) keys.add(normAlias);
          for (const rom of hiraganaToRomajiVariants(alias)) {
            keys.add(rom);
          }
        }
      }
    }

    index.push({
      ...entity,
      reading: primaryReading,
      normalizedName: normName,
      searchKeys: Array.from(keys),
    });
  };

  for (const j of jockeys) pushEntity(j);
  for (const h of horses) pushEntity(h);
  return index;
}

/**
 * 入力文字列（漢字・ひらがな・カタカナ・ローマ字）に対する揺れ吸収候補検索
 */
export function searchEntities(
  rawQuery: string,
  index: IndexedSearchEntity[],
  limit = 10,
): IndexedSearchEntity[] {
  const qNorm = normalizeForSearch(rawQuery);
  if (!qNorm) return [];

  // l -> r の入力揺れ（例: lume -> rume）もクエリ側で許容
  const qAlts = new Set<string>([qNorm]);
  if (/[a-z]/.test(qNorm)) {
    qAlts.add(qNorm.replace(/l/g, 'r'));
    qAlts.add(
      qNorm
        .replace(/si/g, 'shi')
        .replace(/ti/g, 'chi')
        .replace(/tu/g, 'tsu')
        .replace(/hu/g, 'fu')
        .replace(/zi/g, 'ji'),
    );
  }
  const queryCandidates = Array.from(qAlts);

  const scored: Array<{ entity: IndexedSearchEntity; score: number }> = [];

  for (const entity of index) {
    let bestRank = 99;

    for (const q of queryCandidates) {
      if (entity.normalizedName === q) {
        bestRank = Math.min(bestRank, 0);
        break;
      }
      if (entity.normalizedName.startsWith(q)) {
        bestRank = Math.min(bestRank, 1);
        continue;
      }
      for (const key of entity.searchKeys) {
        if (key === q) {
          bestRank = Math.min(bestRank, 0);
          break;
        }
        if (key.startsWith(q)) {
          bestRank = Math.min(bestRank, 2);
        } else if (key.includes(q)) {
          bestRank = Math.min(bestRank, 3);
        }
      }
    }

    if (bestRank < 99) {
      scored.push({ entity, score: bestRank });
    }
  }

  scored.sort((a, b) => {
    if (a.score !== b.score) return a.score - b.score;
    // 同ランク内は騎手・出現数の多い順を優先して探しやすくする
    if (a.entity.count !== b.entity.count) return b.entity.count - a.entity.count;
    return a.entity.name.localeCompare(b.entity.name, 'ja');
  });

  return scored.slice(0, limit).map((s) => s.entity);
}

/**
 * 自由キーワードチップ（例: "yoko", "横山", "ルメール"）に一致する全 horseId / jockeyId を解決
 */
export function resolveKeywordMatches(
  rawKeyword: string,
  index: IndexedSearchEntity[],
): { horseIds: number[]; jockeyIds: number[] } {
  const matched = searchEntities(rawKeyword, index, 500);
  const horseIds: number[] = [];
  const jockeyIds: number[] = [];
  for (const m of matched) {
    if (m.type === 'horse') horseIds.push(m.id);
    else jockeyIds.push(m.id);
  }
  return { horseIds, jockeyIds };
}
