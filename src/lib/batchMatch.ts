import type { SearchEntity } from '../types/keiba';
import { JOCKEY_READINGS, normalizeForSearch } from './searchNormalize';

export interface BatchMatchResult {
  matchedHorses: SearchEntity[];
  matchedJockeys: SearchEntity[];
  nonEmptyLineCount: number;
}

export const SAMPLE_RACECARD_TEXT = `1	1	ドウデュース	牡5	58.0	武 豊	友道 康夫	508(+2)
2	2	ジャスティンパレス	牡5	58.0	C.ルメール	杉山 晴紀	468(-4)
3	3	シンエンペラー	牡3	56.0	坂井 瑠星	矢作 芳人	486(+4)
4	4	チェルヴィニア	牝3	54.0	ルメール	木村 哲也	488(+2)
5	5	ソールオリエンス	牡4	58.0	横山 武史	手塚 貴久	466(0)
6	6	スターズオンアース	牝5	56.0	川田 将雅	高柳 瑞樹	496(+4)`;

const TOKEN_SPLIT_RE = /[\s\u3000\t,、，・/／|｜()（）[\]［］【】「」『』:：;；]+/;

function stripHorseMarkers(token: string): string {
  // JRA/netkeiba出馬表の馬名先頭記号（(外) [地] Bブリンカー等）を除去
  return token
    .replace(/^(?:[外地市抽父]|マルチ|マル外)+/, '')
    .replace(/^B(?=[ァ-ヶー]{2,})/, '');
}

/**
 * JRA公式・netkeiba出馬表テキストや手入力リストから
 * マスタ辞書内の該当馬・該当騎手を出現順に名寄せ抽出する
 */
export function matchRacecardText(
  rawText: string,
  horseEntities: SearchEntity[],
  jockeyEntities: SearchEntity[],
): BatchMatchResult {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length === 0) {
    return { matchedHorses: [], matchedJockeys: [], nonEmptyLineCount: 0 };
  }

  // 1. 馬名インデックス構築（完全トークン一致 + 長い馬名優先の部分一致）
  const horseByExact = new Map<string, SearchEntity>();
  const horseSubEntries: Array<{ norm: string; entity: SearchEntity }> = [];
  for (const h of horseEntities) {
    const norm = normalizeForSearch(h.name);
    if (!norm) continue;
    horseByExact.set(norm, h);
    if (norm.length >= 3) {
      horseSubEntries.push({ norm, entity: h });
    }
  }
  horseSubEntries.sort((a, b) => b.norm.length - a.norm.length);

  // 2. 騎手インデックス構築（正式名・イニシャル除去・JRA/netkeiba略称・英語スペル）
  const jockeyByExact = new Map<string, SearchEntity>();
  const jockeyFullSubEntries: Array<{ norm: string; entity: SearchEntity }> = [];

  // 一意な短縮名（姓のみ2〜3文字、外国人姓のみ等）を安全に判定するための集計
  const aliasCandidates = new Map<string, SearchEntity[]>();
  const addAliasCandidate = (key: string, entity: SearchEntity) => {
    if (!key || key.length < 2) return;
    const list = aliasCandidates.get(key) ?? [];
    if (!list.some((e) => e.id === entity.id)) {
      list.push(entity);
      aliasCandidates.set(key, list);
    }
  };

  for (const j of jockeyEntities) {
    const norm = normalizeForSearch(j.name);
    if (!norm) continue;
    jockeyByExact.set(norm, j);

    // 正式名での行内スキャン（2文字以上、例: 武豊 / 川田将雅 / C.ルメール）
    if (norm.length >= 2) {
      jockeyFullSubEntries.push({ norm, entity: j });
    }

    // 外国人騎手のイニシャル除去（例: "C.ルメール" -> "るめーる"）
    const noInitial = j.name.replace(/^[A-Za-zＡ-Ｚ]\s*[.．・]\s*/, '');
    if (noInitial !== j.name) {
      const noInitNorm = normalizeForSearch(noInitial);
      if (noInitNorm.length >= 2) {
        addAliasCandidate(noInitNorm, j);
      }
      // 4文字切り詰め略称（例: "デットーリ" -> "でっとー"）
      if (noInitNorm.length >= 4) {
        addAliasCandidate(noInitNorm.slice(0, 4), j);
      }
    }

    // 日本人騎手のnetkeiba3文字略称・2文字姓略称（例: "横山武史"->"横山武", "川田将雅"->"川田"）
    const isKanjiName = /^[\u4e00-\u9faf]+$/.test(j.name);
    if (isKanjiName) {
      if (j.name.length >= 4) {
        addAliasCandidate(normalizeForSearch(j.name.slice(0, 3)), j);
      }
      if (j.name.length >= 3) {
        addAliasCandidate(normalizeForSearch(j.name.slice(0, 2)), j);
      }
    }

    // 読み辞書（英語スペル・かな読み等）
    const readings = JOCKEY_READINGS[j.name];
    if (readings) {
      for (const r of readings) {
        const rn = normalizeForSearch(r);
        if (rn.length >= 3) {
          addAliasCandidate(rn, j);
        }
      }
    }
  }

  jockeyFullSubEntries.sort((a, b) => b.norm.length - a.norm.length);

  // 一意エイリアスのみ採用（外国人姓で重複する場合は最多騎乗者をフォールバック登録）
  const uniqueJockeyAlias = new Map<string, SearchEntity>();
  const foreignSurnameSubEntries: Array<{ norm: string; entity: SearchEntity }> =
    [];
  for (const [key, list] of aliasCandidates.entries()) {
    if (jockeyByExact.has(key)) continue;
    // 馬名と完全衝突するエイリアスは誤爆防止のため除外
    if (horseByExact.has(key)) continue;
    if (list.length === 1) {
      uniqueJockeyAlias.set(key, list[0]);
      // カタカナ（ひらがな化後）3文字以上の外国人姓（例: るめーる / もれいら / むーあ）は行内スキャンも許可
      if (/^[ぁ-んー]{3,}$/.test(key)) {
        foreignSurnameSubEntries.push({ norm: key, entity: list[0] });
      }
    } else if (/^[ぁ-んー]{3,}$/.test(key)) {
      // デムーロ等（M.デムーロ / C.デムーロ）はトークン単独指定時のみ最多騎乗者へフォールバック
      const sorted = [...list].sort((a, b) => b.count - a.count);
      uniqueJockeyAlias.set(key, sorted[0]);
    }
  }
  foreignSurnameSubEntries.sort((a, b) => b.norm.length - a.norm.length);

  const matchedHorseIds = new Set<number>();
  const matchedHorses: SearchEntity[] = [];
  const matchedJockeyIds = new Set<number>();
  const matchedJockeys: SearchEntity[] = [];

  const pushHorse = (h: SearchEntity) => {
    if (matchedHorseIds.has(h.id)) return;
    matchedHorseIds.add(h.id);
    matchedHorses.push(h);
  };
  const pushJockey = (j: SearchEntity) => {
    if (matchedJockeyIds.has(j.id)) return;
    matchedJockeyIds.add(j.id);
    matchedJockeys.push(j);
  };

  for (const rawLine of lines) {
    const rawTokens = rawLine
      .split(TOKEN_SPLIT_RE)
      .map((t) => t.trim())
      .filter(Boolean);

    // 隣接2トークン結合（「武」「豊」→「武豊」、「C.」「ルメール」→「C.ルメール」、「坂井」「瑠星」→「坂井瑠星」）
    const expandedTokens: string[] = [];
    for (let i = 0; i < rawTokens.length; i += 1) {
      expandedTokens.push(rawTokens[i]);
      if (i + 1 < rawTokens.length) {
        expandedTokens.push(`${rawTokens[i]}${rawTokens[i + 1]}`);
      }
    }

    // Step A: トークン単位の完全一致
    let lineMatchedJockey = false;
    for (const tok of expandedTokens) {
      const cleaned = stripHorseMarkers(tok);
      const norm = normalizeForSearch(cleaned);
      if (!norm) continue;

      const exactHorse = horseByExact.get(norm);
      if (exactHorse) {
        pushHorse(exactHorse);
      }

      const exactJockey = jockeyByExact.get(norm);
      if (exactJockey) {
        pushJockey(exactJockey);
        lineMatchedJockey = true;
      }
    }

    // エイリアス（3文字略称・一意2文字姓・外国人姓・英語スペル）のトークン一致
    for (const tok of rawTokens) {
      const norm = normalizeForSearch(tok);
      if (!norm) continue;
      const aliasJockey = uniqueJockeyAlias.get(norm);
      if (aliasJockey) {
        pushJockey(aliasJockey);
        lineMatchedJockey = true;
      }
    }

    // Step B: 行全体の正規化文字列に対する部分一致（空白なし連結コピペ対応）
    const lineNorm = normalizeForSearch(rawLine);
    if (lineNorm.length >= 2) {
      let maskedLine = lineNorm;
      for (const entry of horseSubEntries) {
        if (maskedLine.includes(entry.norm)) {
          pushHorse(entry.entity);
          // 既に馬名として消費した箇所は騎手誤爆防止のためマスク
          maskedLine = maskedLine.replace(entry.norm, ' ');
        }
      }

      for (const entry of jockeyFullSubEntries) {
        if (maskedLine.includes(entry.norm)) {
          pushJockey(entry.entity);
          maskedLine = maskedLine.replace(entry.norm, ' ');
          lineMatchedJockey = true;
        }
      }

      if (!lineMatchedJockey) {
        for (const entry of foreignSurnameSubEntries) {
          if (maskedLine.includes(entry.norm)) {
            pushJockey(entry.entity);
            maskedLine = maskedLine.replace(entry.norm, ' ');
          }
        }
      }
    }
  }

  return {
    matchedHorses,
    matchedJockeys,
    nonEmptyLineCount: lines.length,
  };
}
