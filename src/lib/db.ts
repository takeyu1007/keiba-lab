import initSqlJs, { type Database, type SqlValue } from 'sql.js';
import type {
  AggregateStats,
  DbMetadata,
  FilterState,
  RaceResult,
} from '../types/keiba';

export const DEFAULT_FILTER_STATE: FilterState = {
  query: '',
  year: { type: 'all' },
  frameBand: null,
  runningStyle: null,
  track: null,
  popularityBand: null,
  sortBy: 'year_finish',
};

/**
 * GitHub Pages サブディレクトリ配信に対応したアセットURL解決
 * 必ず import.meta.env.BASE_URL を基準に組み立てる
 */
export function resolveAssetUrl(relativePath: string): string {
  const base = import.meta.env.BASE_URL || './';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  const normalizedPath = relativePath.replace(/^\/+/, '');
  return `${normalizedBase}${normalizedPath}`;
}

export interface LoadedDatabase {
  db: Database;
  metadata: DbMetadata;
}

export async function loadKeibaDatabase(): Promise<LoadedDatabase> {
  const wasmUrl = resolveAssetUrl('sql-wasm.wasm');
  const dbUrl = resolveAssetUrl('data/keiba.sqlite');

  const [SQL, response] = await Promise.all([
    initSqlJs({
      locateFile: () => wasmUrl,
    }),
    fetch(dbUrl, { cache: 'no-cache' }),
  ]);

  if (!response.ok) {
    throw new Error(
      `SQLiteファイルの読み込みに失敗しました (${response.status} ${response.statusText}): ${dbUrl}`,
    );
  }

  const lastModified = response.headers.get('last-modified');
  const buffer = await response.arrayBuffer();
  const db = new SQL.Database(new Uint8Array(buffer));
  const metadata = readDbMetadata(db, buffer.byteLength, lastModified, dbUrl);

  return { db, metadata };
}

function readDbMetadata(
  db: Database,
  fileSizeBytes: number,
  lastModified: string | null,
  sourceUrl: string,
): DbMetadata {
  const summaryRes = db.exec(`
    SELECT
      COUNT(*) AS total_records,
      COUNT(DISTINCT race_year || '_' || race_name) AS edition_count,
      MIN(race_year) AS min_year,
      MAX(race_year) AS max_year,
      MIN(race_date) AS min_date,
      MAX(race_date) AS max_date
    FROM race_results;
  `);

  const row = summaryRes[0]?.values[0] ?? [0, 0, 0, 0, '', ''];

  const yearsRes = db.exec(
    'SELECT DISTINCT race_year FROM race_results ORDER BY race_year DESC;',
  );
  const years = (yearsRes[0]?.values ?? []).map((v) => Number(v[0]));

  const raceNamesRes = db.exec(
    'SELECT DISTINCT race_name FROM race_results ORDER BY race_name ASC;',
  );
  const raceNames = (raceNamesRes[0]?.values ?? []).map((v) => String(v[0]));

  return {
    totalRecords: Number(row[0] ?? 0),
    editionCount: Number(row[1] ?? 0),
    minYear: Number(row[2] ?? 0),
    maxYear: Number(row[3] ?? 0),
    minDate: String(row[4] ?? ''),
    maxDate: String(row[5] ?? ''),
    years,
    raceNames,
    fileSizeBytes,
    lastModified,
    sourceUrl,
  };
}

function buildWhereClause(
  filters: FilterState,
  maxYear: number,
): { whereSql: string; params: SqlValue[] } {
  const conditions: string[] = [];
  const params: SqlValue[] = [];

  // 馬名・騎手名の部分一致インクリメンタルサーチ（スペース区切りAND対応）
  const trimmed = filters.query.trim();
  if (trimmed.length > 0) {
    const tokens = trimmed.split(/[\s\u3000]+/).filter(Boolean);
    for (const token of tokens) {
      conditions.push('(horse_name LIKE ? OR COALESCE(jockey, \'\') LIKE ?)');
      const pattern = `%${token}%`;
      params.push(pattern, pattern);
    }
  }

  // 開催年
  if (filters.year.type === 'recent3' && maxYear > 0) {
    conditions.push('race_year >= ?');
    params.push(maxYear - 2);
  } else if (filters.year.type === 'recent5' && maxYear > 0) {
    conditions.push('race_year >= ?');
    params.push(maxYear - 4);
  } else if (filters.year.type === 'year') {
    conditions.push('race_year = ?');
    params.push(filters.year.year);
  }

  // 枠順帯
  if (filters.frameBand === 'inner') {
    conditions.push('frame_no BETWEEN 1 AND 3');
  } else if (filters.frameBand === 'middle') {
    conditions.push('frame_no BETWEEN 4 AND 6');
  } else if (filters.frameBand === 'outer') {
    conditions.push('frame_no BETWEEN 7 AND 8');
  }

  // 脚質
  if (filters.runningStyle) {
    conditions.push('running_style = ?');
    params.push(filters.runningStyle);
  }

  // 馬場状態
  if (filters.track === 'good') {
    conditions.push("track_condition = '良'");
  } else if (filters.track === 'soft') {
    conditions.push("track_condition IN ('稍重', '重', '不良')");
  }

  // 人気帯
  if (filters.popularityBand === 'fav') {
    conditions.push('popularity BETWEEN 1 AND 3');
  } else if (filters.popularityBand === 'mid') {
    conditions.push('popularity BETWEEN 4 AND 9');
  } else if (filters.popularityBand === 'long') {
    conditions.push('popularity >= 10');
  }

  const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  return { whereSql, params };
}

function buildOrderByClause(sortBy: FilterState['sortBy']): string {
  switch (sortBy) {
    case 'time_asc':
      return 'ORDER BY CASE WHEN finish_time IS NULL THEN 1 ELSE 0 END ASC, finish_time ASC, race_year DESC';
    case 'last3f_asc':
      return 'ORDER BY CASE WHEN last_3f IS NULL THEN 1 ELSE 0 END ASC, last_3f ASC, finish_order ASC';
    case 'popularity_asc':
      return 'ORDER BY CASE WHEN popularity IS NULL THEN 1 ELSE 0 END ASC, popularity ASC, race_year DESC';
    case 'year_finish':
    default:
      return 'ORDER BY race_year DESC, finish_order ASC, horse_no ASC';
  }
}

function mapRowToRaceResult(row: Record<string, SqlValue>): RaceResult {
  const numOrNull = (val: SqlValue): number | null =>
    val === null || val === undefined ? null : Number(val);
  const strOrNull = (val: SqlValue): string | null =>
    val === null || val === undefined ? null : String(val);

  return {
    id: String(row.id),
    race_date: String(row.race_date),
    race_year: Number(row.race_year),
    race_name: String(row.race_name),
    grade: String(row.grade),
    place: String(row.place),
    surface: String(row.surface),
    distance: Number(row.distance),
    turn: strOrNull(row.turn),
    track_condition: String(row.track_condition),
    weather: strOrNull(row.weather),
    frame_no: Number(row.frame_no),
    horse_no: Number(row.horse_no),
    horse_name: String(row.horse_name),
    sex_age: strOrNull(row.sex_age),
    jockey: strOrNull(row.jockey),
    weight_carried: numOrNull(row.weight_carried),
    horse_weight: numOrNull(row.horse_weight),
    weight_diff: numOrNull(row.weight_diff),
    finish_order: Number(row.finish_order),
    finish_time: numOrNull(row.finish_time),
    finish_time_str: strOrNull(row.finish_time_str),
    last_3f: numOrNull(row.last_3f),
    last_3f_rank: numOrNull(row.last_3f_rank),
    passing_order: strOrNull(row.passing_order),
    running_style: strOrNull(row.running_style),
    popularity: numOrNull(row.popularity),
    odds: numOrNull(row.odds),
  };
}

export interface QueryResponse {
  rows: RaceResult[];
  stats: AggregateStats;
}

export function queryRaceResults(
  db: Database,
  filters: FilterState,
  maxYear: number,
): QueryResponse {
  const { whereSql, params } = buildWhereClause(filters, maxYear);
  const orderBySql = buildOrderByClause(filters.sortBy);

  // 各レース内の上がり3F順位をCTEで算出した上で絞り込む
  const selectSql = `
    WITH ranked AS (
      SELECT
        r.*,
        CASE
          WHEN r.last_3f IS NULL THEN NULL
          ELSE RANK() OVER (
            PARTITION BY r.race_year, r.race_name
            ORDER BY CASE WHEN r.last_3f IS NULL THEN 1 ELSE 0 END ASC, r.last_3f ASC
          )
        END AS last_3f_rank
      FROM race_results r
    )
    SELECT *
    FROM ranked
    ${whereSql}
    ${orderBySql};
  `;

  const rows: RaceResult[] = [];
  const stmt = db.prepare(selectSql);
  try {
    stmt.bind(params);
    while (stmt.step()) {
      rows.push(mapRowToRaceResult(stmt.getAsObject()));
    }
  } finally {
    stmt.free();
  }

  // リアルタイム集計をSQL側でも厳密に計算
  const statsSql = `
    SELECT
      COUNT(*) AS total,
      SUM(CASE WHEN finish_order = 1 THEN 1 ELSE 0 END) AS wins,
      SUM(CASE WHEN finish_order <= 2 THEN 1 ELSE 0 END) AS places2,
      SUM(CASE WHEN finish_order <= 3 THEN 1 ELSE 0 END) AS shows3,
      SUM(CASE WHEN finish_order = 1 THEN COALESCE(odds, 0) ELSE 0 END) AS win_odds_sum
    FROM race_results
    ${whereSql};
  `;

  const statsStmt = db.prepare(statsSql);
  let stats: AggregateStats = {
    total: 0,
    wins: 0,
    places2: 0,
    shows3: 0,
    winRate: 0,
    placeRate: 0,
    showRate: 0,
    winRoi: 0,
  };

  try {
    statsStmt.bind(params);
    if (statsStmt.step()) {
      const obj = statsStmt.getAsObject();
      const total = Number(obj.total ?? 0);
      const wins = Number(obj.wins ?? 0);
      const places2 = Number(obj.places2 ?? 0);
      const shows3 = Number(obj.shows3 ?? 0);
      const winOddsSum = Number(obj.win_odds_sum ?? 0);

      if (total > 0) {
        stats = {
          total,
          wins,
          places2,
          shows3,
          winRate: (wins / total) * 100,
          placeRate: (places2 / total) * 100,
          showRate: (shows3 / total) * 100,
          winRoi: (winOddsSum / total) * 100,
        };
      }
    }
  } finally {
    statsStmt.free();
  }

  return { rows, stats };
}

export function getRaceResultsByIds(db: Database, ids: string[]): RaceResult[] {
  if (ids.length === 0) return [];
  const placeholders = ids.map(() => '?').join(', ');
  const sql = `
    WITH ranked AS (
      SELECT
        r.*,
        CASE
          WHEN r.last_3f IS NULL THEN NULL
          ELSE RANK() OVER (
            PARTITION BY r.race_year, r.race_name
            ORDER BY CASE WHEN r.last_3f IS NULL THEN 1 ELSE 0 END ASC, r.last_3f ASC
          )
        END AS last_3f_rank
      FROM race_results r
    )
    SELECT *
    FROM ranked
    WHERE id IN (${placeholders});
  `;

  const byId = new Map<string, RaceResult>();
  const stmt = db.prepare(sql);
  try {
    stmt.bind(ids);
    while (stmt.step()) {
      const item = mapRowToRaceResult(stmt.getAsObject());
      byId.set(item.id, item);
    }
  } finally {
    stmt.free();
  }

  // ピン留めした順序を保持して返す
  return ids.map((id) => byId.get(id)).filter((item): item is RaceResult => Boolean(item));
}
