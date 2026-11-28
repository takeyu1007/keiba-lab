import type { SearchEntity } from '../types/keiba';
import type { PredictionBoardEntry } from './userStore';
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
    // スマホnetkeibaのコピペで馬名と騎手名の間に挟まる「のデータベース」を空白へ置換
    const sanitizedLine = rawLine.replace(/のデータベース/g, ' ');
    const rawTokens = sanitizedLine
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
    const lineNorm = normalizeForSearch(sanitizedLine);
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

const NOISE_KATAKANA_TOKENS = new Set([
  'データベース',
  'タイム指数',
  'スピード指数',
  'スコア',
  'チェック',
  'オッズ',
  'ニュース',
  'コラム',
  'コメント',
  'コピー',
  'ブリンカー',
  'レース',
  'ジャパン',
  'カップ',
  'ステークス',
  '記念',
  'ダービー',
  'オークス',
  'スプリント',
  'マイル',
  'チャンピオンシップ',
]);

function extractWeightCarried(text: string): number | null {
  const normalized = text.normalize('NFKC');
  const m = normalized.match(/(?:^|[\s\u3000\t])(4[89]|5[0-9]|6[0-2])\.([05])(?=$|[\s\u3000\t])/);
  if (!m) return null;
  return Number(`${m[1]}.${m[2]}`);
}

function extractOdds(text: string, weightCarried: number | null): number | null {
  const normalized = text.normalize('NFKC');
  // 明示的に「倍」付きオッズがあれば最優先
  const explicit = normalized.match(/(\d{1,3}\.\d)\s*倍/);
  if (explicit) return Number(explicit[1]);

  // 小数点1桁の数値候補から斤量以外を抽出（netkeibaスマホは「36.4\n9人気」、PCは末尾側に出現）
  const matches = Array.from(normalized.matchAll(/(?:^|[\s\u3000\t])(\d{1,3}\.\d)(?=$|[\s\u3000\t])/g));
  const candidates = matches
    .map((m) => Number(m[1]))
    .filter((n) => {
      if (!Number.isFinite(n) || n < 1.0 || n > 999.9) return false;
      if (weightCarried !== null && Math.abs(n - weightCarried) < 0.01) return false;
      // 斤量帯（48.0〜62.0 の .0/.5）が単独で出た場合、他にオッズ候補があれば除外
      return true;
    });
  if (candidates.length === 0) return null;
  // 最後に出現した小数（オッズは斤量より後ろに出ることが多い）を優先
  return candidates[candidates.length - 1];
}

function extractFallbackKatakanaHorseName(
  rawLine: string,
  jockeyNormSet: Set<string>,
): string | null {
  const cleanedLine = rawLine
    .replace(/のデータベース.*/g, '')
    .replace(/[牡牝セ]\d+/g, ' ')
    .replace(/\d+人気/g, ' ');
  const tokens = cleanedLine.split(TOKEN_SPLIT_RE).filter(Boolean);
  for (const tok of tokens) {
    const stripped = stripHorseMarkers(tok).trim();
    if (!/^[ァ-ヶーヴ]{3,10}$/.test(stripped)) continue;
    if (NOISE_KATAKANA_TOKENS.has(stripped)) continue;
    const norm = normalizeForSearch(stripped);
    if (jockeyNormSet.has(norm)) continue;
    return stripped;
  }
  return null;
}

/**
 * 週末予想ボード用：JRA・netkeiba 出馬表コピペ（単一行・スマホ複数行両対応）から
 * 枠番・馬番・馬名（G1初出走馬含む）・騎手名・斤量・当日単勝オッズを行単位で構造化抽出する
 */
export function parseRacecardEntries(
  rawText: string,
  horseEntities: SearchEntity[],
  jockeyEntities: SearchEntity[],
): PredictionBoardEntry[] {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  if (lines.length === 0) return [];

  // 馬名・騎手名の高速ルックアップ準備
  const horseByExact = new Map<string, SearchEntity>();
  const horseSubEntries: Array<{ norm: string; entity: SearchEntity }> = [];
  for (const h of horseEntities) {
    const norm = normalizeForSearch(h.name);
    if (!norm) continue;
    horseByExact.set(norm, h);
    if (norm.length >= 3) horseSubEntries.push({ norm, entity: h });
  }
  horseSubEntries.sort((a, b) => b.norm.length - a.norm.length);

  const jockeyNormSet = new Set<string>();
  for (const j of jockeyEntities) {
    jockeyNormSet.add(normalizeForSearch(j.name));
    const noInit = j.name.replace(/^[A-Za-zＡ-Ｚ]\s*[.．・]\s*/, '');
    if (noInit) jockeyNormSet.add(normalizeForSearch(noInit));
  }

  // 単一行形式かスマホ複数行形式かを自動判定してブロック化
  // （「1」「ヘデントール」「牡5 ...」「36.4」「9人気」のような複数行も自然に1頭へ束ねる）
  interface RawBlock {
    frameNo: number | null;
    horseNo: number | null;
    horseName: string;
    horseId: number | null;
    lines: string[];
  }

  const blocks: RawBlock[] = [];
  let pendingHorseNo: number | null = null;
  let pendingFrameNo: number | null = null;

  const findHorseInLine = (
    line: string,
  ): { name: string; id: number | null } | null => {
    // 1) DB既存馬（完全トークン一致 → 長い順部分一致）
    const cleanedLine = line.replace(/のデータベース/g, ' ');
    const tokens = cleanedLine.split(TOKEN_SPLIT_RE).filter(Boolean);
    for (const tok of tokens) {
      const stripped = stripHorseMarkers(tok);
      const norm = normalizeForSearch(stripped);
      const exact = horseByExact.get(norm);
      if (exact) return { name: exact.name, id: exact.id };
    }
    const lineNorm = normalizeForSearch(cleanedLine);
    for (const entry of horseSubEntries) {
      if (lineNorm.includes(entry.norm)) {
        return { name: entry.entity.name, id: entry.entity.id };
      }
    }
    // 2) DB未登録の新規G1出走馬（カタカナ馬名フォールバック）
    const fallback = extractFallbackKatakanaHorseName(line, jockeyNormSet);
    if (fallback) return { name: fallback, id: null };
    return null;
  };

  for (const rawLine of lines) {
    const nfkc = rawLine.normalize('NFKC').trim();

    // 単独の整数行（スマホnetkeibaの馬番「1」〜「18」）
    if (/^\d{1,2}$/.test(nfkc)) {
      const num = Number(nfkc);
      if (num >= 1 && num <= 18) {
        pendingHorseNo = num;
        continue;
      }
    }

    // 行頭に「枠番 馬番」または「馬番」がある行（例: "1 1 ドウデュース ..."）
    const leadTwo = nfkc.match(/^([1-8])[\s\t]+(\d{1,2})[\s\t]+(.+)$/);
    const leadOne = !leadTwo ? nfkc.match(/^(\d{1,2})[\s\t]+(.+)$/) : null;
    let bodyLine = rawLine;
    let lineFrame: number | null = null;
    let lineHorseNo: number | null = null;
    if (leadTwo) {
      const f = Number(leadTwo[1]);
      const hn = Number(leadTwo[2]);
      if (hn >= 1 && hn <= 18) {
        lineFrame = f;
        lineHorseNo = hn;
        bodyLine = leadTwo[3];
      }
    } else if (leadOne) {
      const hn = Number(leadOne[1]);
      if (hn >= 1 && hn <= 18) {
        lineHorseNo = hn;
        bodyLine = leadOne[2];
      }
    }

    // スマホnetkeibaの「牡5 ヘデントールのデータベースマーカンド 58.0」行は直前馬の付帯情報
    const isDetailContinuation =
      /^[牡牝セ]\d+/.test(nfkc) ||
      /^\d{1,3}\.\d$/.test(nfkc) ||
      /^\d{1,2}人気/.test(nfkc);

    if (isDetailContinuation && blocks.length > 0 && lineHorseNo === null) {
      blocks[blocks.length - 1].lines.push(rawLine);
      continue;
    }

    const foundHorse = findHorseInLine(bodyLine);
    if (foundHorse) {
      const horseKey = normalizeForSearch(foundHorse.name);
      const prev = blocks[blocks.length - 1];
      if (prev && normalizeForSearch(prev.horseName) === horseKey && lineHorseNo === null) {
        prev.lines.push(rawLine);
        continue;
      }
      blocks.push({
        frameNo: lineFrame ?? pendingFrameNo,
        horseNo: lineHorseNo ?? pendingHorseNo,
        horseName: foundHorse.name,
        horseId: foundHorse.id,
        lines: [bodyLine],
      });
      pendingHorseNo = null;
      pendingFrameNo = null;
    } else if (blocks.length > 0) {
      blocks[blocks.length - 1].lines.push(rawLine);
    }
  }

  // 重複排除しながら各ブロックから騎手・斤量・オッズを抽出
  const seenKeys = new Set<string>();
  const results: PredictionBoardEntry[] = [];

  for (const blk of blocks) {
    const horseKey = normalizeForSearch(blk.horseName);
    if (!horseKey || seenKeys.has(horseKey)) continue;
    seenKeys.add(horseKey);

    const joinedText = blk.lines.join(' ');
    const matched = matchRacecardText(joinedText, [], jockeyEntities);
    const jockey = matched.matchedJockeys[0] ?? null;
    const weightCarried = extractWeightCarried(joinedText);
    const odds = extractOdds(joinedText, weightCarried);

    results.push({
      horseKey,
      horseName: blk.horseName,
      horseId: blk.horseId,
      jockeyName: jockey?.name ?? null,
      jockeyId: jockey?.id ?? null,
      frameNo: blk.frameNo,
      horseNo: blk.horseNo,
      weightCarried,
      odds,
      mark: '',
      raceMemo: '',
      winProbPct: null,
    });
  }

  return results;
}
