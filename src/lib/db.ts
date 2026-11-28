import initSqlJs, {
  type Database,
  type SqlJsStatic,
  type SqlValue,
} from 'sql.js';
import type {
  AggregateStats,
  CacheLoadSource,
  DataManifest,
  DbMetadata,
  FilterState,
  ManifestChunkInfo,
  RaceResult,
} from '../types/keiba';
import {
  clearBinaryCache,
  getCachedBinary,
  getCacheStats,
  putCachedBinary,
} from './cache';
import {
  decodeFinishTime,
  decodePassingOrder,
  decodeRaceDate,
  decodeSexAge,
  GRADE_LABELS,
  PLACE_LABELS,
  RUNNING_STYLE_LABELS,
  RUNNING_STYLE_TO_CODE,
  SURFACE_LABELS,
  TRACK_CONDITION_LABELS,
  TURN_LABELS,
  WEATHER_LABELS,
} from './codes';

export const PAGE_SIZE = 50;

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

interface AttachedChunk {
  info: ManifestChunkInfo;
  alias: string;
  handle: Database;
  source: CacheLoadSource;
  sizeBytes: number;
}

type DatabaseWithFilename = Database & { filename: string };

const EMPTY_RESULTS_VIEW_SQL = `
  CREATE TEMP VIEW all_race_results AS
  SELECT
    NULL AS id,
    NULL AS race_date,
    NULL AS race_year,
    NULL AS race_name_id,
    NULL AS grade,
    NULL AS place,
    NULL AS surface,
    NULL AS distance,
    NULL AS turn,
    NULL AS track_condition,
    NULL AS weather,
    NULL AS frame_no,
    NULL AS horse_no,
    NULL AS horse_id,
    NULL AS sex,
    NULL AS age,
    NULL AS jockey_id,
    NULL AS weight_carried,
    NULL AS horse_weight,
    NULL AS weight_diff,
    NULL AS finish_order,
    NULL AS finish_time,
    NULL AS last_3f,
    NULL AS last_3f_rank,
    NULL AS passing_order_code,
    NULL AS running_style,
    NULL AS popularity,
    NULL AS odds
  WHERE 0;
`;

export class KeibaDatabaseEngine {
  private sql: SqlJsStatic;
  private mainDb: Database;
  private manifest: DataManifest;
  private masterHandle: DatabaseWithFilename;
  private masterSource: CacheLoadSource;
  private masterSizeBytes: number;
  private attachedChunks = new Map<string, AttachedChunk>();
  private aliasSeq = 0;

  private constructor(
    sql: SqlJsStatic,
    manifest: DataManifest,
    masterHandle: DatabaseWithFilename,
    masterSource: CacheLoadSource,
    masterSizeBytes: number,
  ) {
    this.sql = sql;
    this.manifest = manifest;
    this.masterHandle = masterHandle;
    this.masterSource = masterSource;
    this.masterSizeBytes = masterSizeBytes;
    this.mainDb = new sql.Database();
    this.mainDb.run(`ATTACH DATABASE '${masterHandle.filename}' AS master;`);
    this.rebuildUnionView();
  }

  static async create(options?: {
    bypassCache?: boolean;
  }): Promise<KeibaDatabaseEngine> {
    const bypassCache = options?.bypassCache ?? false;
    const wasmUrl = resolveAssetUrl('sql-wasm.wasm');
    const manifestUrl = resolveAssetUrl('data/manifest.json');

    // 起動時は軽量の manifest.json と WASM のみ取得
    const [sql, manifestRes] = await Promise.all([
      initSqlJs({ locateFile: () => wasmUrl }),
      fetch(manifestUrl, { cache: 'no-cache' }),
    ]);

    if (!manifestRes.ok) {
      throw new Error(
        `マニフェストの読み込みに失敗しました (${manifestRes.status}): ${manifestUrl}`,
      );
    }

    const manifest = (await manifestRes.json()) as DataManifest;
    if (!manifest.master?.file || !Array.isArray(manifest.chunks)) {
      throw new Error('manifest.json の形式が不正です');
    }

    const masterLoaded = await loadBinaryWithCache(
      manifest.master.file,
      manifest.version,
      bypassCache,
    );
    const masterHandle = new sql.Database(
      masterLoaded.bytes,
    ) as DatabaseWithFilename;

    const engine = new KeibaDatabaseEngine(
      sql,
      manifest,
      masterHandle,
      masterLoaded.source,
      masterLoaded.bytes.byteLength,
    );

    const defaultChunks = manifest.chunks.filter((c) => c.defaultLoad);
    const initialChunks =
      defaultChunks.length > 0 ? defaultChunks : manifest.chunks.slice(0, 1);

    for (const chunk of initialChunks) {
      await engine.attachChunk(chunk, bypassCache);
    }

    return engine;
  }

  private rebuildUnionView(): void {
    this.mainDb.run('DROP VIEW IF EXISTS temp.all_race_results;');
    const attached = Array.from(this.attachedChunks.values());
    if (attached.length === 0) {
      this.mainDb.run(EMPTY_RESULTS_VIEW_SQL);
      return;
    }

    const unionSql = attached
      .map((entry) => `SELECT * FROM ${entry.alias}.race_results`)
      .join(' UNION ALL ');
    this.mainDb.run(`CREATE TEMP VIEW all_race_results AS ${unionSql};`);
  }

  async attachChunk(
    chunkInfo: ManifestChunkInfo,
    bypassCache = false,
  ): Promise<void> {
    if (this.attachedChunks.has(chunkInfo.id)) return;

    const loaded = await loadBinaryWithCache(
      chunkInfo.file,
      this.manifest.version,
      bypassCache,
    );
    const handle = new this.sql.Database(loaded.bytes) as DatabaseWithFilename;
    const alias = `chunk_${this.aliasSeq++}`;

    this.mainDb.run(`ATTACH DATABASE '${handle.filename}' AS ${alias};`);
    this.attachedChunks.set(chunkInfo.id, {
      info: chunkInfo,
      alias,
      handle,
      source: loaded.source,
      sizeBytes: loaded.bytes.byteLength,
    });
    this.rebuildUnionView();
  }

  detachChunk(chunkId: string): void {
    const entry = this.attachedChunks.get(chunkId);
    if (!entry) return;

    this.attachedChunks.delete(chunkId);
    this.rebuildUnionView();
    this.mainDb.run(`DETACH DATABASE ${entry.alias};`);
    entry.handle.close();
  }

  async setChunkEnabled(chunkId: string, enabled: boolean): Promise<void> {
    const info = this.manifest.chunks.find((c) => c.id === chunkId);
    if (!info) return;
    if (enabled) {
      await this.attachChunk(info, false);
    } else {
      this.detachChunk(chunkId);
    }
  }

  async getMetadata(): Promise<DbMetadata> {
    const summaryRes = this.mainDb.exec(`
      SELECT
        COUNT(*) AS total_records,
        COUNT(DISTINCT race_date || '_' || place || '_' || race_name_id) AS edition_count,
        MIN(race_year) AS min_year,
        MAX(race_year) AS max_year,
        MIN(race_date) AS min_date,
        MAX(race_date) AS max_date
      FROM all_race_results;
    `);
    const row = summaryRes[0]?.values[0] ?? [0, 0, 0, 0, null, null];

    const yearsRes = this.mainDb.exec(
      'SELECT DISTINCT race_year FROM all_race_results ORDER BY race_year DESC;',
    );
    const years = (yearsRes[0]?.values ?? []).map((v) => Number(v[0]));

    const raceNamesRes = this.mainDb.exec(`
      SELECT DISTINCT mr.race_name
      FROM all_race_results r
      JOIN master.master_races mr ON r.race_name_id = mr.race_name_id
      ORDER BY mr.race_name ASC;
    `);
    const raceNames = (raceNamesRes[0]?.values ?? []).map((v) => String(v[0]));

    const chunks = this.manifest.chunks.map((info) => {
      const attached = this.attachedChunks.get(info.id);
      return {
        info,
        loaded: Boolean(attached),
        source: attached?.source ?? null,
      };
    });

    const totalLoadedBytes =
      this.masterSizeBytes +
      Array.from(this.attachedChunks.values()).reduce(
        (sum, c) => sum + c.sizeBytes,
        0,
      );

    const cacheStats = await getCacheStats();

    return {
      version: this.manifest.version,
      generatedAt: this.manifest.generatedAt,
      masterFile: this.manifest.master.file,
      masterSource: this.masterSource,
      masterSizeBytes: this.masterSizeBytes,
      totalLoadedBytes,
      totalRecords: Number(row[0] ?? 0),
      editionCount: Number(row[1] ?? 0),
      minYear: Number(row[2] ?? 0),
      maxYear: Number(row[3] ?? 0),
      minDate: row[4] ? decodeRaceDate(Number(row[4])) : '',
      maxDate: row[5] ? decodeRaceDate(Number(row[5])) : '',
      years,
      raceNames,
      chunks,
      cacheStats,
    };
  }

  /**
   * サマリー集計はJS配列へ全件展開せず、必ずSQLの1行集約クエリで完結させる
   */
  queryAggregateStats(filters: FilterState, maxYear: number): AggregateStats {
    const { whereSql, params, needsTextJoin } = buildWhereClause(
      filters,
      maxYear,
    );

    const joinSql = needsTextJoin
      ? `
        JOIN master.master_horses mh ON r.horse_id = mh.horse_id
        LEFT JOIN master.master_jockeys mj ON r.jockey_id = mj.jockey_id
      `
      : '';

    const sql = `
      SELECT
        COUNT(*) AS total,
        SUM(CASE WHEN r.finish_order = 1 THEN 1 ELSE 0 END) AS wins,
        SUM(CASE WHEN r.finish_order = 2 THEN 1 ELSE 0 END) AS seconds,
        SUM(CASE WHEN r.finish_order = 3 THEN 1 ELSE 0 END) AS thirds,
        SUM(CASE WHEN r.finish_order >= 4 THEN 1 ELSE 0 END) AS others,
        SUM(CASE WHEN r.finish_order <= 2 THEN 1 ELSE 0 END) AS places2,
        SUM(CASE WHEN r.finish_order <= 3 THEN 1 ELSE 0 END) AS shows3,
        SUM(CASE WHEN r.finish_order = 1 THEN COALESCE(r.odds, 0) ELSE 0 END) AS win_odds_sum
      FROM all_race_results r
      ${joinSql}
      ${whereSql};
    `;

    const stmt = this.mainDb.prepare(sql);
    try {
      stmt.bind(params);
      if (stmt.step()) {
        const obj = stmt.getAsObject();
        const total = Number(obj.total ?? 0);
        const wins = Number(obj.wins ?? 0);
        const seconds = Number(obj.seconds ?? 0);
        const thirds = Number(obj.thirds ?? 0);
        const others = Number(obj.others ?? 0);
        const places2 = Number(obj.places2 ?? 0);
        const shows3 = Number(obj.shows3 ?? 0);
        const winOddsSum = Number(obj.win_odds_sum ?? 0);

        if (total > 0) {
          return {
            total,
            wins,
            seconds,
            thirds,
            others,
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
      stmt.free();
    }

    return {
      total: 0,
      wins: 0,
      seconds: 0,
      thirds: 0,
      others: 0,
      places2: 0,
      shows3: 0,
      winRate: 0,
      placeRate: 0,
      showRate: 0,
      winRoi: 0,
    };
  }

  /**
   * 一覧カード取得は必ず LIMIT 50 OFFSET ? でページング取得する
   */
  queryRacePage(
    filters: FilterState,
    maxYear: number,
    limit = PAGE_SIZE,
    offset = 0,
  ): RaceResult[] {
    const { whereSql, params } = buildWhereClause(filters, maxYear);
    const orderBySql = buildOrderByClause(filters.sortBy);

    const sql = `
      SELECT
        r.id,
        r.race_date,
        r.race_year,
        mr.race_name,
        r.grade,
        r.place,
        r.surface,
        r.distance,
        r.turn,
        r.track_condition,
        r.weather,
        r.frame_no,
        r.horse_no,
        mh.horse_name,
        r.sex,
        r.age,
        mj.jockey_name,
        r.weight_carried,
        r.horse_weight,
        r.weight_diff,
        r.finish_order,
        r.finish_time,
        r.last_3f,
        r.last_3f_rank,
        r.passing_order_code,
        r.running_style,
        r.popularity,
        r.odds
      FROM all_race_results r
      JOIN master.master_races mr ON r.race_name_id = mr.race_name_id
      JOIN master.master_horses mh ON r.horse_id = mh.horse_id
      LEFT JOIN master.master_jockeys mj ON r.jockey_id = mj.jockey_id
      ${whereSql}
      ${orderBySql}
      LIMIT ? OFFSET ?;
    `;

    const rows: RaceResult[] = [];
    const stmt = this.mainDb.prepare(sql);
    try {
      stmt.bind([...params, limit, offset]);
      while (stmt.step()) {
        rows.push(mapRowToRaceResult(stmt.getAsObject()));
      }
    } finally {
      stmt.free();
    }
    return rows;
  }

  getRaceResultsByIds(ids: number[]): RaceResult[] {
    if (ids.length === 0) return [];
    const placeholders = ids.map(() => '?').join(', ');
    const sql = `
      SELECT
        r.id,
        r.race_date,
        r.race_year,
        mr.race_name,
        r.grade,
        r.place,
        r.surface,
        r.distance,
        r.turn,
        r.track_condition,
        r.weather,
        r.frame_no,
        r.horse_no,
        mh.horse_name,
        r.sex,
        r.age,
        mj.jockey_name,
        r.weight_carried,
        r.horse_weight,
        r.weight_diff,
        r.finish_order,
        r.finish_time,
        r.last_3f,
        r.last_3f_rank,
        r.passing_order_code,
        r.running_style,
        r.popularity,
        r.odds
      FROM all_race_results r
      JOIN master.master_races mr ON r.race_name_id = mr.race_name_id
      JOIN master.master_horses mh ON r.horse_id = mh.horse_id
      LEFT JOIN master.master_jockeys mj ON r.jockey_id = mj.jockey_id
      WHERE r.id IN (${placeholders});
    `;

    const byId = new Map<number, RaceResult>();
    const stmt = this.mainDb.prepare(sql);
    try {
      stmt.bind(ids);
      while (stmt.step()) {
        const item = mapRowToRaceResult(stmt.getAsObject());
        byId.set(item.id, item);
      }
    } finally {
      stmt.free();
    }

    return ids
      .map((id) => byId.get(id))
      .filter((item): item is RaceResult => Boolean(item));
  }

  close(): void {
    try {
      this.mainDb.close();
    } catch {
      // ignore
    }
    for (const entry of this.attachedChunks.values()) {
      try {
        entry.handle.close();
      } catch {
        // ignore
      }
    }
    this.attachedChunks.clear();
    try {
      this.masterHandle.close();
    } catch {
      // ignore
    }
  }
}

export async function clearSqliteCache(): Promise<void> {
  await clearBinaryCache();
}

async function loadBinaryWithCache(
  relativeFile: string,
  version: string,
  bypassCache: boolean,
): Promise<{ bytes: Uint8Array; source: CacheLoadSource }> {
  if (!bypassCache) {
    const cached = await getCachedBinary(relativeFile, version);
    if (cached) {
      return { bytes: cached, source: 'indexeddb' };
    }
  }

  const url = resolveAssetUrl(relativeFile);
  const res = await fetch(url, { cache: 'no-cache' });
  if (!res.ok) {
    throw new Error(
      `SQLiteファイルの読み込みに失敗しました (${res.status} ${res.statusText}): ${url}`,
    );
  }
  const bytes = new Uint8Array(await res.arrayBuffer());
  await putCachedBinary(relativeFile, version, bytes);
  return { bytes, source: 'network' };
}

function buildWhereClause(
  filters: FilterState,
  maxYear: number,
): { whereSql: string; params: SqlValue[]; needsTextJoin: boolean } {
  const conditions: string[] = [];
  const params: SqlValue[] = [];
  let needsTextJoin = false;

  const trimmed = filters.query.trim();
  if (trimmed.length > 0) {
    needsTextJoin = true;
    const tokens = trimmed.split(/[\s\u3000]+/).filter(Boolean);
    for (const token of tokens) {
      conditions.push(
        "(mh.horse_name LIKE ? OR COALESCE(mj.jockey_name, '') LIKE ?)",
      );
      const pattern = `%${token}%`;
      params.push(pattern, pattern);
    }
  }

  if (filters.year.type === 'recent3' && maxYear > 0) {
    conditions.push('r.race_year >= ?');
    params.push(maxYear - 2);
  } else if (filters.year.type === 'recent5' && maxYear > 0) {
    conditions.push('r.race_year >= ?');
    params.push(maxYear - 4);
  } else if (filters.year.type === 'recent10' && maxYear > 0) {
    conditions.push('r.race_year >= ?');
    params.push(maxYear - 9);
  } else if (filters.year.type === 'range') {
    const { from, to } = filters.year;
    if (from !== null && to !== null) {
      const low = Math.min(from, to);
      const high = Math.max(from, to);
      conditions.push('r.race_year BETWEEN ? AND ?');
      params.push(low, high);
    } else if (from !== null) {
      conditions.push('r.race_year >= ?');
      params.push(from);
    } else if (to !== null) {
      conditions.push('r.race_year <= ?');
      params.push(to);
    }
  } else if (filters.year.type === 'years' && filters.year.years.length > 0) {
    const placeholders = filters.year.years.map(() => '?').join(', ');
    conditions.push(`r.race_year IN (${placeholders})`);
    params.push(...filters.year.years);
  }

  if (filters.frameBand === 'inner') {
    conditions.push('r.frame_no BETWEEN 1 AND 3');
  } else if (filters.frameBand === 'middle') {
    conditions.push('r.frame_no BETWEEN 4 AND 6');
  } else if (filters.frameBand === 'outer') {
    conditions.push('r.frame_no BETWEEN 7 AND 8');
  }

  if (filters.runningStyle) {
    conditions.push('r.running_style = ?');
    params.push(RUNNING_STYLE_TO_CODE[filters.runningStyle]);
  }

  if (filters.track === 'good') {
    conditions.push('r.track_condition = 1');
  } else if (filters.track === 'soft') {
    conditions.push('r.track_condition IN (2, 3, 4)');
  }

  if (filters.popularityBand === 'fav') {
    conditions.push('r.popularity BETWEEN 1 AND 3');
  } else if (filters.popularityBand === 'mid') {
    conditions.push('r.popularity BETWEEN 4 AND 9');
  } else if (filters.popularityBand === 'long') {
    conditions.push('r.popularity >= 10');
  }

  const whereSql =
    conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  return { whereSql, params, needsTextJoin };
}

function buildOrderByClause(sortBy: FilterState['sortBy']): string {
  switch (sortBy) {
    case 'finish_asc':
      return 'ORDER BY r.finish_order ASC, r.race_year DESC, r.horse_no ASC';
    case 'upset_top3':
      return 'ORDER BY CASE WHEN r.finish_order <= 3 THEN 0 ELSE 1 END ASC, CASE WHEN r.odds IS NULL THEN 1 ELSE 0 END ASC, r.odds DESC, r.finish_order ASC, r.race_year DESC';
    case 'time_asc':
      return 'ORDER BY CASE WHEN r.finish_time IS NULL THEN 1 ELSE 0 END ASC, r.finish_time ASC, r.race_year DESC';
    case 'last3f_asc':
      return 'ORDER BY CASE WHEN r.last_3f IS NULL THEN 1 ELSE 0 END ASC, r.last_3f ASC, r.finish_order ASC';
    case 'popularity_asc':
      return 'ORDER BY CASE WHEN r.popularity IS NULL THEN 1 ELSE 0 END ASC, r.popularity ASC, r.race_year DESC';
    case 'odds_desc':
      return 'ORDER BY CASE WHEN r.odds IS NULL THEN 1 ELSE 0 END ASC, r.odds DESC, r.finish_order ASC, r.race_year DESC';
    case 'frame_horse_asc':
      return 'ORDER BY r.frame_no ASC, r.horse_no ASC, r.race_year DESC';
    case 'year_finish':
    default:
      return 'ORDER BY r.race_year DESC, r.finish_order ASC, r.horse_no ASC';
  }
}

function mapRowToRaceResult(row: Record<string, SqlValue>): RaceResult {
  const numOrNull = (val: SqlValue): number | null =>
    val === null || val === undefined ? null : Number(val);
  const strOrNull = (val: SqlValue): string | null =>
    val === null || val === undefined ? null : String(val);

  const finishTime = numOrNull(row.finish_time);
  const gradeCode = Number(row.grade);
  const placeCode = Number(row.place);
  const surfaceCode = Number(row.surface);
  const turnCode = numOrNull(row.turn);
  const trackCode = Number(row.track_condition);
  const weatherCode = numOrNull(row.weather);
  const styleCode = numOrNull(row.running_style);

  return {
    id: Number(row.id),
    race_date: decodeRaceDate(Number(row.race_date)),
    race_year: Number(row.race_year),
    race_name: String(row.race_name),
    grade: GRADE_LABELS[gradeCode] ?? String(gradeCode),
    place: PLACE_LABELS[placeCode] ?? String(placeCode),
    surface: SURFACE_LABELS[surfaceCode] ?? String(surfaceCode),
    distance: Number(row.distance),
    turn: turnCode !== null ? (TURN_LABELS[turnCode] ?? null) : null,
    track_condition: TRACK_CONDITION_LABELS[trackCode] ?? String(trackCode),
    weather: weatherCode !== null ? (WEATHER_LABELS[weatherCode] ?? null) : null,
    frame_no: Number(row.frame_no),
    horse_no: Number(row.horse_no),
    horse_name: String(row.horse_name),
    sex_age: decodeSexAge(numOrNull(row.sex), numOrNull(row.age)),
    jockey: strOrNull(row.jockey_name),
    weight_carried: numOrNull(row.weight_carried),
    horse_weight: numOrNull(row.horse_weight),
    weight_diff: numOrNull(row.weight_diff),
    finish_order: Number(row.finish_order),
    finish_time: finishTime,
    finish_time_str: decodeFinishTime(finishTime),
    last_3f: numOrNull(row.last_3f),
    last_3f_rank: numOrNull(row.last_3f_rank),
    passing_order: decodePassingOrder(numOrNull(row.passing_order_code)),
    running_style:
      styleCode !== null ? (RUNNING_STYLE_LABELS[styleCode] ?? null) : null,
    popularity: numOrNull(row.popularity),
    odds: numOrNull(row.odds),
  };
}
