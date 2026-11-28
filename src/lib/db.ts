import initSqlJs, {
  type Database,
  type SqlJsStatic,
  type SqlValue,
} from 'sql.js';
import type {
  AggregateStats,
  BatchHorseSummary,
  BatchJockeySummary,
  CacheLoadSource,
  DataManifest,
  DbMetadata,
  EntityProfileData,
  FilterState,
  GradeRaceCount,
  MacroTrendData,
  ManifestChunkInfo,
  RaceResult,
  RaceStatSummary,
  RaceTimelineEdition,
  SearchEntity,
  TimelinePodiumHorse,
  TrendBucketRow,
  YearFilter,
} from '../types/keiba';
import {
  buildSearchIndex,
  resolveKeywordMatches,
  type IndexedSearchEntity,
} from './searchNormalize';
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
  searchChips: [],
  raceNameId: null,
  grades: [],
  places: [],
  surfaces: [],
  distanceBands: [],
  year: { type: 'all' },
  frameBands: [],
  runningStyles: [],
  trackConditions: [],
  popularityBands: [],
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
    NULL AS race_id,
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

const CACHED_MANIFEST_KEY = 'keibalab_v1_cached_manifest';

function loadFallbackManifest(): DataManifest | null {
  try {
    const raw = window.localStorage.getItem(CACHED_MANIFEST_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as DataManifest;
    if (parsed?.master?.file && Array.isArray(parsed?.chunks)) {
      return parsed;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function saveFallbackManifest(manifest: DataManifest): void {
  try {
    window.localStorage.setItem(CACHED_MANIFEST_KEY, JSON.stringify(manifest));
  } catch {
    // ignore storage quota errors
  }
}

async function fetchManifestWithOfflineFallback(
  manifestUrl: string,
): Promise<DataManifest> {
  try {
    const res = await fetch(manifestUrl, { cache: 'no-cache' });
    if (!res.ok) {
      throw new Error(
        `マニフェストの読み込みに失敗しました (${res.status}): ${manifestUrl}`,
      );
    }
    const manifest = (await res.json()) as DataManifest;
    if (!manifest.master?.file || !Array.isArray(manifest.chunks)) {
      throw new Error('manifest.json の形式が不正です');
    }
    saveFallbackManifest(manifest);
    return manifest;
  } catch (err) {
    const fallback = loadFallbackManifest();
    if (fallback) {
      return fallback;
    }
    throw err;
  }
}

export class KeibaDatabaseEngine {
  private sql: SqlJsStatic;
  private mainDb: Database;
  private manifest: DataManifest;
  private masterHandle: DatabaseWithFilename;
  private masterSource: CacheLoadSource;
  private masterSizeBytes: number;
  private attachedChunks = new Map<string, AttachedChunk>();
  private aliasSeq = 0;
  private searchIndex: IndexedSearchEntity[] = [];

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

    // 起動時は軽量の manifest.json と WASM のみ取得（オフライン時はキャッシュへ自動フォールバック）
    const [sql, manifest] = await Promise.all([
      initSqlJs({ locateFile: () => wasmUrl }),
      fetchManifestWithOfflineFallback(manifestUrl),
    ]);

    const masterCacheKeyVersion = manifest.master.hash || manifest.version;
    const masterLoaded = await loadBinaryWithCache(
      manifest.master.file,
      masterCacheKeyVersion,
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

    const chunkCacheKeyVersion = chunkInfo.hash || this.manifest.version;
    const loaded = await loadBinaryWithCache(
      chunkInfo.file,
      chunkCacheKeyVersion,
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

  private queryLoadedEntities(): {
    jockeyEntities: SearchEntity[];
    horseEntities: SearchEntity[];
  } {
    const jockeyRes = this.mainDb.exec(`
      SELECT r.jockey_id AS id, mj.jockey_name AS name, COUNT(*) AS cnt
      FROM all_race_results r
      JOIN master.master_jockeys mj ON r.jockey_id = mj.jockey_id
      WHERE r.jockey_id IS NOT NULL
      GROUP BY r.jockey_id
      ORDER BY cnt DESC, mj.jockey_name ASC;
    `);
    const jockeyEntities: SearchEntity[] = (jockeyRes[0]?.values ?? []).map(
      (v) => ({
        type: 'jockey',
        id: Number(v[0]),
        name: String(v[1]),
        count: Number(v[2]),
      }),
    );

    const horseRes = this.mainDb.exec(`
      SELECT r.horse_id AS id, mh.horse_name AS name, COUNT(*) AS cnt
      FROM all_race_results r
      JOIN master.master_horses mh ON r.horse_id = mh.horse_id
      GROUP BY r.horse_id
      ORDER BY cnt DESC, mh.horse_name ASC;
    `);
    const horseEntities: SearchEntity[] = (horseRes[0]?.values ?? []).map(
      (v) => ({
        type: 'horse',
        id: Number(v[0]),
        name: String(v[1]),
        count: Number(v[2]),
      }),
    );

    this.searchIndex = buildSearchIndex(jockeyEntities, horseEntities);
    return { jockeyEntities, horseEntities };
  }

  private hasMasterRaceStatsTable(): boolean {
    try {
      const res = this.mainDb.exec(
        "SELECT 1 FROM master.sqlite_master WHERE type = 'table' AND name = 'master_race_stats' LIMIT 1;",
      );
      return (res[0]?.values.length ?? 0) > 0;
    } catch {
      return false;
    }
  }

  async getMetadata(): Promise<DbMetadata> {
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
    const loadedEntries = Array.from(this.attachedChunks.values());

    if (loadedEntries.length === 0) {
      this.searchIndex = [];
      return {
        version: this.manifest.version,
        generatedAt: this.manifest.generatedAt,
        masterFile: this.manifest.master.file,
        masterSource: this.masterSource,
        masterSizeBytes: this.masterSizeBytes,
        totalLoadedBytes,
        totalRecords: 0,
        editionCount: 0,
        minYear: 0,
        maxYear: 0,
        minDate: '',
        maxDate: '',
        years: [],
        raceNames: [],
        gradeSummaries: [],
        raceStats: [],
        availableGrades: [],
        availablePlaces: [],
        jockeyEntities: [],
        horseEntities: [],
        chunks,
        cacheStats,
      };
    }

    const { jockeyEntities, horseEntities } = this.queryLoadedEntities();

    // 事前集計テーブル master_race_stats が存在する場合は全件スキャンせず O(レース種別数) で高速取得
    if (this.hasMasterRaceStatsTable()) {
      const chunkIds = loadedEntries.map((e) => e.info.id);
      const placeholders = chunkIds.map(() => '?').join(', ');

      const statsSql = `
        SELECT
          mrs.race_name_id,
          mr.race_name,
          mrs.grade,
          GROUP_CONCAT(DISTINCT mrs.place) AS place_codes,
          SUM(mrs.race_count) AS edition_count,
          SUM(mrs.record_count) AS record_count,
          MIN(mrs.min_year) AS min_year,
          MAX(mrs.max_year) AS max_year,
          MIN(mrs.min_date) AS min_date,
          MAX(mrs.max_date) AS max_date
        FROM master.master_race_stats mrs
        JOIN master.master_races mr ON mrs.race_name_id = mr.race_name_id
        WHERE mrs.chunk_id IN (${placeholders})
        GROUP BY mrs.race_name_id, mrs.grade
        ORDER BY mrs.grade ASC, mr.race_name ASC;
      `;

      const raceStats: RaceStatSummary[] = [];
      const gradeMap = new Map<
        number,
        { raceNameIds: Set<number>; editionCount: number; recordCount: number }
      >();
      const placeSet = new Set<number>();
      let totalRecords = 0;
      let editionCount = 0;
      let minYear = Number.POSITIVE_INFINITY;
      let maxYear = 0;
      let minDateInt = Number.POSITIVE_INFINITY;
      let maxDateInt = 0;

      const stmt = this.mainDb.prepare(statsSql);
      try {
        stmt.bind(chunkIds);
        while (stmt.step()) {
          const obj = stmt.getAsObject();
          const raceNameId = Number(obj.race_name_id);
          const raceName = String(obj.race_name);
          const gradeCode = Number(obj.grade);
          const editions = Number(obj.edition_count ?? 0);
          const records = Number(obj.record_count ?? 0);
          const rMinYear = Number(obj.min_year ?? 0);
          const rMaxYear = Number(obj.max_year ?? 0);
          const rMinDate = Number(obj.min_date ?? 0);
          const rMaxDate = Number(obj.max_date ?? 0);
          const typicalMonth =
            rMaxDate > 0 ? Math.floor((rMaxDate % 10000) / 100) : 0;

          const rawPlaceCodes = String(obj.place_codes ?? '')
            .split(',')
            .map((s) => Number(s.trim()))
            .filter((n) => Number.isFinite(n) && n > 0)
            .sort((a, b) => a - b);
          for (const pc of rawPlaceCodes) placeSet.add(pc);
          const places = rawPlaceCodes.map(
            (pc) => PLACE_LABELS[pc] ?? String(pc),
          );

          raceStats.push({
            raceNameId,
            raceName,
            gradeCode,
            gradeLabel: GRADE_LABELS[gradeCode] ?? String(gradeCode),
            editionCount: editions,
            recordCount: records,
            minYear: rMinYear,
            maxYear: rMaxYear,
            typicalMonth,
            places,
          });

          totalRecords += records;
          editionCount += editions;
          if (rMinYear > 0 && rMinYear < minYear) minYear = rMinYear;
          if (rMaxYear > maxYear) maxYear = rMaxYear;
          if (rMinDate > 0 && rMinDate < minDateInt) minDateInt = rMinDate;
          if (rMaxDate > maxDateInt) maxDateInt = rMaxDate;

          let g = gradeMap.get(gradeCode);
          if (!g) {
            g = { raceNameIds: new Set<number>(), editionCount: 0, recordCount: 0 };
            gradeMap.set(gradeCode, g);
          }
          g.raceNameIds.add(raceNameId);
          g.editionCount += editions;
          g.recordCount += records;
        }
      } finally {
        stmt.free();
      }

      const gradeSummaries: GradeRaceCount[] = Array.from(gradeMap.entries())
        .sort((a, b) => a[0] - b[0])
        .map(([gradeCode, g]) => ({
          gradeCode,
          gradeLabel: GRADE_LABELS[gradeCode] ?? String(gradeCode),
          raceNameCount: g.raceNameIds.size,
          editionCount: g.editionCount,
          recordCount: g.recordCount,
        }));

      const raceNames = Array.from(new Set(raceStats.map((r) => r.raceName)));

      // 開催年一覧もマニフェストのチャンクメタから組み立て（全件スキャン回避）
      const yearSet = new Set<number>();
      let allChunksHaveYears = true;
      for (const entry of loadedEntries) {
        if (Array.isArray(entry.info.years) && entry.info.years.length > 0) {
          for (const y of entry.info.years) yearSet.add(y);
        } else {
          allChunksHaveYears = false;
        }
      }
      let years: number[];
      if (allChunksHaveYears && yearSet.size > 0) {
        years = Array.from(yearSet).sort((a, b) => b - a);
      } else {
        const yearsRes = this.mainDb.exec(
          'SELECT DISTINCT race_year FROM all_race_results ORDER BY race_year DESC;',
        );
        years = (yearsRes[0]?.values ?? []).map((v) => Number(v[0]));
      }

      const availableGrades = gradeSummaries.map((g) => g.gradeCode);
      const availablePlaces = Array.from(placeSet).sort((a, b) => a - b);

      return {
        version: this.manifest.version,
        generatedAt: this.manifest.generatedAt,
        masterFile: this.manifest.master.file,
        masterSource: this.masterSource,
        masterSizeBytes: this.masterSizeBytes,
        totalLoadedBytes,
        totalRecords,
        editionCount,
        minYear: Number.isFinite(minYear) ? minYear : 0,
        maxYear,
        minDate: Number.isFinite(minDateInt) ? decodeRaceDate(minDateInt) : '',
        maxDate: maxDateInt > 0 ? decodeRaceDate(maxDateInt) : '',
        years,
        raceNames,
        gradeSummaries,
        raceStats,
        availableGrades,
        availablePlaces,
        jockeyEntities,
        horseEntities,
        chunks,
        cacheStats,
      };
    }

    // 後方互換フォールバック（古い master.sqlite のみ）
    const summaryRes = this.mainDb.exec(`
      SELECT
        COUNT(*) AS total_records,
        COUNT(DISTINCT CAST(id / 100 AS INTEGER)) AS edition_count,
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
      gradeSummaries: [],
      raceStats: [],
      availableGrades: [],
      availablePlaces: [],
      jockeyEntities,
      horseEntities,
      chunks,
      cacheStats,
    };
  }

  /**
   * サマリー集計はJS配列へ全件展開せず、必ずSQLの1行集約クエリで完結させる
   * （テキスト検索もマスタ先絞り込みサブクエリで行うため不要なクロスDB JOINは発生しない）
   */
  queryAggregateStats(filters: FilterState, maxYear: number): AggregateStats {
    const { whereSql, params } = buildWhereClause(
      filters,
      maxYear,
      this.searchIndex,
    );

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
   * 現在のフィルタ条件（WHERE句）を引き継ぎ、4つの切り口（枠順・脚質・人気帯・馬場）の
   * GROUP BY クロス集計を数値カラムのみで高速実行する
   */
  queryMacroTrends(filters: FilterState, maxYear: number): MacroTrendData {
    const { whereSql, params } = buildWhereClause(
      filters,
      maxYear,
      this.searchIndex,
    );

    const runGroupQuery = (
      groupExpr: string,
      extraCond?: string,
    ): Map<
      number,
      {
        total: number;
        wins: number;
        seconds: number;
        thirds: number;
        others: number;
        winOddsSum: number;
      }
    > => {
      const combinedWhere = extraCond
        ? whereSql
          ? `${whereSql} AND (${extraCond})`
          : `WHERE ${extraCond}`
        : whereSql;

      const sql = `
        SELECT
          ${groupExpr} AS grp,
          COUNT(*) AS total,
          SUM(CASE WHEN r.finish_order = 1 THEN 1 ELSE 0 END) AS wins,
          SUM(CASE WHEN r.finish_order = 2 THEN 1 ELSE 0 END) AS seconds,
          SUM(CASE WHEN r.finish_order = 3 THEN 1 ELSE 0 END) AS thirds,
          SUM(CASE WHEN r.finish_order >= 4 THEN 1 ELSE 0 END) AS others,
          SUM(CASE WHEN r.finish_order = 1 THEN COALESCE(r.odds, 0) ELSE 0 END) AS win_odds_sum
        FROM all_race_results r
        ${combinedWhere}
        GROUP BY grp;
      `;

      const map = new Map<
        number,
        {
          total: number;
          wins: number;
          seconds: number;
          thirds: number;
          others: number;
          winOddsSum: number;
        }
      >();

      const stmt = this.mainDb.prepare(sql);
      try {
        stmt.bind(params);
        while (stmt.step()) {
          const obj = stmt.getAsObject();
          if (obj.grp === null || obj.grp === undefined) continue;
          const grp = Number(obj.grp);
          map.set(grp, {
            total: Number(obj.total ?? 0),
            wins: Number(obj.wins ?? 0),
            seconds: Number(obj.seconds ?? 0),
            thirds: Number(obj.thirds ?? 0),
            others: Number(obj.others ?? 0),
            winOddsSum: Number(obj.win_odds_sum ?? 0),
          });
        }
      } finally {
        stmt.free();
      }
      return map;
    };

    const toRow = (
      key: string,
      label: string,
      acc: {
        total: number;
        wins: number;
        seconds: number;
        thirds: number;
        others: number;
        winOddsSum: number;
      },
    ): TrendBucketRow => {
      const places2 = acc.wins + acc.seconds;
      const shows3 = places2 + acc.thirds;
      return {
        key,
        label,
        total: acc.total,
        wins: acc.wins,
        seconds: acc.seconds,
        thirds: acc.thirds,
        others: acc.others,
        winRate: acc.total > 0 ? (acc.wins / acc.total) * 100 : 0,
        placeRate: acc.total > 0 ? (places2 / acc.total) * 100 : 0,
        showRate: acc.total > 0 ? (shows3 / acc.total) * 100 : 0,
        winRoi: acc.total > 0 ? (acc.winOddsSum / acc.total) * 100 : 0,
      };
    };

    const mergeAcc = (
      items: Array<{
        total: number;
        wins: number;
        seconds: number;
        thirds: number;
        others: number;
        winOddsSum: number;
      }>,
    ) =>
      items.reduce(
        (sum, x) => ({
          total: sum.total + x.total,
          wins: sum.wins + x.wins,
          seconds: sum.seconds + x.seconds,
          thirds: sum.thirds + x.thirds,
          others: sum.others + x.others,
          winOddsSum: sum.winOddsSum + x.winOddsSum,
        }),
        { total: 0, wins: 0, seconds: 0, thirds: 0, others: 0, winOddsSum: 0 },
      );

    // ① 枠順（1〜8枠を1クエリで集計し、帯別と1〜8枠別の両方を生成）
    const frameMap = runGroupQuery('r.frame_no', 'r.frame_no BETWEEN 1 AND 8');
    const frames: TrendBucketRow[] = [];
    for (let f = 1; f <= 8; f += 1) {
      const acc = frameMap.get(f);
      if (acc && acc.total > 0) {
        frames.push(toRow(`frame_${f}`, `${f}枠`, acc));
      }
    }

    const frameBandDefs: Array<{ key: string; label: string; list: number[] }> = [
      { key: 'inner', label: '内枠 1〜2枠', list: [1, 2] },
      { key: 'middle', label: '中枠 3〜6枠', list: [3, 4, 5, 6] },
      { key: 'outer', label: '外枠 7〜8枠', list: [7, 8] },
    ];
    const frameBands: TrendBucketRow[] = [];
    for (const def of frameBandDefs) {
      const acc = mergeAcc(
        def.list
          .map((n) => frameMap.get(n))
          .filter((v): v is NonNullable<typeof v> => Boolean(v)),
      );
      if (acc.total > 0) {
        frameBands.push(toRow(def.key, def.label, acc));
      }
    }

    // ② 脚質別
    const styleMap = runGroupQuery(
      'r.running_style',
      'r.running_style IS NOT NULL',
    );
    const runningStyles: TrendBucketRow[] = [];
    for (const code of [1, 2, 3, 4]) {
      const acc = styleMap.get(code);
      if (acc && acc.total > 0) {
        runningStyles.push(
          toRow(`style_${code}`, RUNNING_STYLE_LABELS[code] ?? String(code), acc),
        );
      }
    }

    // ③ 人気帯別（1人気 / 2〜3人気 / 4〜6人気 / 7〜9人気 / 10人気以下）
    const popExpr = `
      CASE
        WHEN r.popularity = 1 THEN 1
        WHEN r.popularity BETWEEN 2 AND 3 THEN 2
        WHEN r.popularity BETWEEN 4 AND 6 THEN 3
        WHEN r.popularity BETWEEN 7 AND 9 THEN 4
        ELSE 5
      END
    `;
    const popMap = runGroupQuery(popExpr, 'r.popularity IS NOT NULL');
    const popDefs: Array<[number, string, string]> = [
      [1, 'pop_1', '1番人気'],
      [2, 'pop_2_3', '2〜3人気'],
      [3, 'pop_4_6', '4〜6人気'],
      [4, 'pop_7_9', '7〜9人気'],
      [5, 'pop_10p', '10人気以下'],
    ];
    const popularityBands: TrendBucketRow[] = [];
    for (const [code, key, label] of popDefs) {
      const acc = popMap.get(code);
      if (acc && acc.total > 0) {
        popularityBands.push(toRow(key, label, acc));
      }
    }

    // ④ 馬場状態別
    const trackMap = runGroupQuery(
      'r.track_condition',
      'r.track_condition BETWEEN 1 AND 4',
    );
    const trackConditions: TrendBucketRow[] = [];
    for (const code of [1, 2, 3, 4]) {
      const acc = trackMap.get(code);
      if (acc && acc.total > 0) {
        trackConditions.push(
          toRow(
            `track_${code}`,
            TRACK_CONDITION_LABELS[code] ?? String(code),
            acc,
          ),
        );
      }
    }

    // ⑤-A 年齢帯別（2歳 / 3歳 / 4歳 / 5歳 / 6歳以上）
    const ageExpr = `
      CASE
        WHEN r.age = 2 THEN 2
        WHEN r.age = 3 THEN 3
        WHEN r.age = 4 THEN 4
        WHEN r.age = 5 THEN 5
        ELSE 6
      END
    `;
    const ageMap = runGroupQuery(ageExpr, 'r.age IS NOT NULL AND r.age >= 2');
    const ageDefs: Array<[number, string, string]> = [
      [2, 'age_2', '2歳'],
      [3, 'age_3', '3歳'],
      [4, 'age_4', '4歳'],
      [5, 'age_5', '5歳'],
      [6, 'age_6p', '6歳以上'],
    ];
    const ageBands: TrendBucketRow[] = [];
    for (const [code, key, label] of ageDefs) {
      const acc = ageMap.get(code);
      if (acc && acc.total > 0) {
        ageBands.push(toRow(key, label, acc));
      }
    }

    // ⑤-B 性別（牡・セ / 牝）
    const sexExpr = `
      CASE
        WHEN r.sex IN (1, 3) THEN 1
        WHEN r.sex = 2 THEN 2
      END
    `;
    const sexMap = runGroupQuery(sexExpr, 'r.sex IN (1, 2, 3)');
    const sexDefs: Array<[number, string, string]> = [
      [1, 'sex_male', '牡・セ'],
      [2, 'sex_female', '牝'],
    ];
    const sexBands: TrendBucketRow[] = [];
    for (const [code, key, label] of sexDefs) {
      const acc = sexMap.get(code);
      if (acc && acc.total > 0) {
        sexBands.push(toRow(key, label, acc));
      }
    }

    // ⑥ 馬体重増減帯別（計測なし除外）
    const wDiffExpr = `
      CASE
        WHEN r.weight_diff <= -10 THEN 1
        WHEN r.weight_diff BETWEEN -9 AND -4 THEN 2
        WHEN r.weight_diff BETWEEN -3 AND 3 THEN 3
        WHEN r.weight_diff BETWEEN 4 AND 9 THEN 4
        ELSE 5
      END
    `;
    const wDiffMap = runGroupQuery(wDiffExpr, 'r.weight_diff IS NOT NULL');
    const wDiffDefs: Array<[number, string, string]> = [
      [1, 'wdiff_m10', '-10kg以下'],
      [2, 'wdiff_m9_m4', '-9〜-4kg'],
      [3, 'wdiff_m3_p3', '-3〜+3kg'],
      [4, 'wdiff_p4_p9', '+4〜+9kg'],
      [5, 'wdiff_p10', '+10kg以上'],
    ];
    const weightDiffBands: TrendBucketRow[] = [];
    for (const [code, key, label] of wDiffDefs) {
      const acc = wDiffMap.get(code);
      if (acc && acc.total > 0) {
        weightDiffBands.push(toRow(key, label, acc));
      }
    }

    // ⑦ 上がり3F順位別
    const l3fExpr = `
      CASE
        WHEN r.last_3f_rank = 1 THEN 1
        WHEN r.last_3f_rank BETWEEN 2 AND 3 THEN 2
        WHEN r.last_3f_rank BETWEEN 4 AND 5 THEN 3
        ELSE 4
      END
    `;
    const l3fMap = runGroupQuery(
      l3fExpr,
      'r.last_3f_rank IS NOT NULL AND r.last_3f_rank >= 1',
    );
    const l3fDefs: Array<[number, string, string]> = [
      [1, 'l3f_1', '上がり1位'],
      [2, 'l3f_2_3', '上がり2〜3位'],
      [3, 'l3f_4_5', '上がり4〜5位'],
      [4, 'l3f_6p', '上がり6位以下'],
    ];
    const last3fRankBands: TrendBucketRow[] = [];
    for (const [code, key, label] of l3fDefs) {
      const acc = l3fMap.get(code);
      if (acc && acc.total > 0) {
        last3fRankBands.push(toRow(key, label, acc));
      }
    }

    // ⑧ 騎手別成績 TOP10（複勝数→勝利数→2着数→出走数降順、上位10名のみマスタJOIN）
    const jockeyWhere = whereSql
      ? `${whereSql} AND r.jockey_id IS NOT NULL`
      : 'WHERE r.jockey_id IS NOT NULL';
    const jockeySql = `
      SELECT
        p.jockey_id,
        mj.jockey_name,
        p.total,
        p.wins,
        p.seconds,
        p.thirds,
        p.others,
        p.win_odds_sum
      FROM (
        SELECT
          r.jockey_id,
          COUNT(*) AS total,
          SUM(CASE WHEN r.finish_order = 1 THEN 1 ELSE 0 END) AS wins,
          SUM(CASE WHEN r.finish_order = 2 THEN 1 ELSE 0 END) AS seconds,
          SUM(CASE WHEN r.finish_order = 3 THEN 1 ELSE 0 END) AS thirds,
          SUM(CASE WHEN r.finish_order >= 4 THEN 1 ELSE 0 END) AS others,
          SUM(CASE WHEN r.finish_order <= 3 THEN 1 ELSE 0 END) AS shows3,
          SUM(CASE WHEN r.finish_order = 1 THEN COALESCE(r.odds, 0) ELSE 0 END) AS win_odds_sum
        FROM all_race_results r
        ${jockeyWhere}
        GROUP BY r.jockey_id
        ORDER BY shows3 DESC, wins DESC, seconds DESC, total DESC
        LIMIT 10
      ) p
      JOIN master.master_jockeys mj ON p.jockey_id = mj.jockey_id
      ORDER BY p.shows3 DESC, p.wins DESC, p.seconds DESC, p.total DESC;
    `;
    const topJockeys: TrendBucketRow[] = [];
    const jStmt = this.mainDb.prepare(jockeySql);
    try {
      jStmt.bind(params);
      while (jStmt.step()) {
        const obj = jStmt.getAsObject();
        topJockeys.push(
          toRow(`jockey_${Number(obj.jockey_id)}`, String(obj.jockey_name), {
            total: Number(obj.total ?? 0),
            wins: Number(obj.wins ?? 0),
            seconds: Number(obj.seconds ?? 0),
            thirds: Number(obj.thirds ?? 0),
            others: Number(obj.others ?? 0),
            winOddsSum: Number(obj.win_odds_sum ?? 0),
          }),
        );
      }
    } finally {
      jStmt.free();
    }

    return {
      frameBands,
      frames,
      runningStyles,
      popularityBands,
      trackConditions,
      ageBands,
      sexBands,
      weightDiffBands,
      last3fRankBands,
      topJockeys,
    };
  }

  /**
   * 個別レース選択時の「開催年表（過去10年トレンド）」をレース単位で高速集計する
   * （馬別の絞り込み条件に影響されず、そのレースの1〜3着・勝ち時計・最速上がりを正しく再現）
   */
  queryRaceTimeline(
    raceNameId: number,
    yearFilter: YearFilter,
    maxYear: number,
  ): RaceTimelineEdition[] {
    const conds: string[] = ['r.race_name_id = ?'];
    const params: SqlValue[] = [raceNameId];
    appendYearConditions(yearFilter, maxYear, conds, params);
    const whereClause = `WHERE ${conds.join(' AND ')}`;

    const editionsSql = `
      SELECT
        r.race_id,
        r.race_year,
        MIN(r.race_date) AS race_date,
        MIN(r.place) AS place,
        MIN(r.surface) AS surface,
        MIN(r.distance) AS distance,
        MIN(r.track_condition) AS track_condition,
        COUNT(*) AS head_count,
        MIN(CASE WHEN r.finish_order = 1 THEN r.finish_time END) AS win_time,
        MIN(r.last_3f) AS fastest_last_3f
      FROM all_race_results r
      ${whereClause}
      GROUP BY r.race_id, r.race_year
      ORDER BY r.race_year DESC, race_date DESC;
    `;

    const editionMap = new Map<number, RaceTimelineEdition>();
    const editions: RaceTimelineEdition[] = [];

    const edStmt = this.mainDb.prepare(editionsSql);
    try {
      edStmt.bind(params);
      while (edStmt.step()) {
        const obj = edStmt.getAsObject();
        const raceId = Number(obj.race_id);
        const winTime =
          obj.win_time === null || obj.win_time === undefined
            ? null
            : Number(obj.win_time);
        const fastestLast3f =
          obj.fastest_last_3f === null || obj.fastest_last_3f === undefined
            ? null
            : Number(obj.fastest_last_3f);
        const placeCode = Number(obj.place);
        const surfaceCode = Number(obj.surface);
        const trackCode = Number(obj.track_condition);

        const edition: RaceTimelineEdition = {
          raceId,
          raceYear: Number(obj.race_year),
          raceDate: decodeRaceDate(Number(obj.race_date)),
          place: PLACE_LABELS[placeCode] ?? String(placeCode),
          surface: SURFACE_LABELS[surfaceCode] ?? String(surfaceCode),
          distance: Number(obj.distance),
          trackCondition: TRACK_CONDITION_LABELS[trackCode] ?? String(trackCode),
          headCount: Number(obj.head_count ?? 0),
          winTime,
          winTimeStr: decodeFinishTime(winTime),
          fastestLast3f,
          first: null,
          second: null,
          third: null,
        };
        editionMap.set(raceId, edition);
        editions.push(edition);
      }
    } finally {
      edStmt.free();
    }

    if (editions.length === 0) return [];

    const podiumSql = `
      SELECT
        r.race_id,
        r.id,
        r.finish_order,
        r.frame_no,
        r.popularity,
        r.odds,
        r.running_style,
        mh.horse_name,
        mj.jockey_name
      FROM all_race_results r
      JOIN master.master_horses mh ON r.horse_id = mh.horse_id
      LEFT JOIN master.master_jockeys mj ON r.jockey_id = mj.jockey_id
      ${whereClause} AND r.finish_order IN (1, 2, 3)
      ORDER BY r.race_year DESC, r.finish_order ASC, r.horse_no ASC;
    `;

    const podStmt = this.mainDb.prepare(podiumSql);
    try {
      podStmt.bind(params);
      while (podStmt.step()) {
        const obj = podStmt.getAsObject();
        const edition = editionMap.get(Number(obj.race_id));
        if (!edition) continue;

        const styleCode =
          obj.running_style === null || obj.running_style === undefined
            ? null
            : Number(obj.running_style);
        const horse: TimelinePodiumHorse = {
          id: Number(obj.id),
          horseName: String(obj.horse_name),
          popularity:
            obj.popularity === null || obj.popularity === undefined
              ? null
              : Number(obj.popularity),
          odds:
            obj.odds === null || obj.odds === undefined
              ? null
              : Number(obj.odds),
          runningStyle:
            styleCode !== null ? (RUNNING_STYLE_LABELS[styleCode] ?? null) : null,
          jockey:
            obj.jockey_name === null || obj.jockey_name === undefined
              ? null
              : String(obj.jockey_name),
          frameNo: Number(obj.frame_no),
        };

        const fin = Number(obj.finish_order);
        if (fin === 1 && !edition.first) edition.first = horse;
        else if (fin === 2 && !edition.second) edition.second = horse;
        else if (fin === 3 && !edition.third) edition.third = horse;
      }
    } finally {
      podStmt.free();
    }

    return editions;
  }

  /**
   * 一覧カード取得は必ず数値カラムのみで LIMIT 50 OFFSET ? に絞り込んでから
   * 外側で master_* を JOIN する（10万行規模でも JOIN 回数を50回に抑制）
   */
  queryRacePage(
    filters: FilterState,
    maxYear: number,
    limit = PAGE_SIZE,
    offset = 0,
  ): RaceResult[] {
    const { whereSql, params } = buildWhereClause(
      filters,
      maxYear,
      this.searchIndex,
    );
    const orderByInner = buildOrderByClause(filters.sortBy, 'r');
    const orderByOuter = buildOrderByClause(filters.sortBy, 'p');

    const sql = `
      SELECT
        p.id,
        p.race_id,
        p.race_date,
        p.race_year,
        mr.race_name,
        p.grade,
        p.place,
        p.surface,
        p.distance,
        p.turn,
        p.track_condition,
        p.weather,
        p.frame_no,
        p.horse_no,
        mh.horse_name,
        p.sex,
        p.age,
        mj.jockey_name,
        p.weight_carried,
        p.horse_weight,
        p.weight_diff,
        p.finish_order,
        p.finish_time,
        p.last_3f,
        p.last_3f_rank,
        p.passing_order_code,
        p.running_style,
        p.popularity,
        p.odds
      FROM (
        SELECT
          r.id,
          r.race_id,
          r.race_date,
          r.race_year,
          r.race_name_id,
          r.grade,
          r.place,
          r.surface,
          r.distance,
          r.turn,
          r.track_condition,
          r.weather,
          r.frame_no,
          r.horse_no,
          r.horse_id,
          r.sex,
          r.age,
          r.jockey_id,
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
        ${whereSql}
        ${orderByInner}
        LIMIT ? OFFSET ?
      ) p
      JOIN master.master_races mr ON p.race_name_id = mr.race_name_id
      JOIN master.master_horses mh ON p.horse_id = mh.horse_id
      LEFT JOIN master.master_jockeys mj ON p.jockey_id = mj.jockey_id
      ${orderByOuter};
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
        r.race_id,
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

  /**
   * 出馬表バッチ照合用：該当馬IDごとの過去G1通算成績と最新G1レコードを一括取得
   */
  queryBatchHorseSummaries(horseIds: number[]): BatchHorseSummary[] {
    if (horseIds.length === 0) return [];
    const ph = horseIds.map(() => '?').join(', ');

    const statsSql = `
      SELECT
        r.horse_id,
        mh.horse_name,
        COUNT(*) AS total,
        SUM(CASE WHEN r.finish_order = 1 THEN 1 ELSE 0 END) AS wins,
        SUM(CASE WHEN r.finish_order = 2 THEN 1 ELSE 0 END) AS seconds,
        SUM(CASE WHEN r.finish_order = 3 THEN 1 ELSE 0 END) AS thirds,
        SUM(CASE WHEN r.finish_order >= 4 THEN 1 ELSE 0 END) AS others,
        MIN(r.finish_order) AS best_finish
      FROM all_race_results r
      JOIN master.master_horses mh ON r.horse_id = mh.horse_id
      WHERE r.horse_id IN (${ph})
      GROUP BY r.horse_id;
    `;

    const latestSql = `
      SELECT
        r.horse_id,
        r.id,
        r.race_date,
        r.race_year,
        mr.race_name,
        r.finish_order,
        r.track_condition,
        r.finish_time,
        mj.jockey_name
      FROM all_race_results r
      JOIN master.master_races mr ON r.race_name_id = mr.race_name_id
      LEFT JOIN master.master_jockeys mj ON r.jockey_id = mj.jockey_id
      WHERE r.horse_id IN (${ph})
      ORDER BY r.race_date DESC, r.id DESC;
    `;

    const latestByHorse = new Map<
      number,
      {
        id: number;
        year: number;
        raceName: string;
        finish: number;
        track: string;
        timeStr: string | null;
        jockey: string | null;
      }
    >();

    const lStmt = this.mainDb.prepare(latestSql);
    try {
      lStmt.bind(horseIds);
      while (lStmt.step()) {
        const obj = lStmt.getAsObject();
        const hid = Number(obj.horse_id);
        if (latestByHorse.has(hid)) continue;
        const tc = Number(obj.track_condition);
        const ft =
          obj.finish_time === null || obj.finish_time === undefined
            ? null
            : Number(obj.finish_time);
        latestByHorse.set(hid, {
          id: Number(obj.id),
          year: Number(obj.race_year),
          raceName: String(obj.race_name),
          finish: Number(obj.finish_order),
          track: TRACK_CONDITION_LABELS[tc] ?? String(tc),
          timeStr: decodeFinishTime(ft),
          jockey:
            obj.jockey_name === null || obj.jockey_name === undefined
              ? null
              : String(obj.jockey_name),
        });
      }
    } finally {
      lStmt.free();
    }

    const byHorse = new Map<number, BatchHorseSummary>();
    const sStmt = this.mainDb.prepare(statsSql);
    try {
      sStmt.bind(horseIds);
      while (sStmt.step()) {
        const obj = sStmt.getAsObject();
        const hid = Number(obj.horse_id);
        const latest = latestByHorse.get(hid);
        if (!latest) continue;
        byHorse.set(hid, {
          horseId: hid,
          horseName: String(obj.horse_name),
          total: Number(obj.total ?? 0),
          wins: Number(obj.wins ?? 0),
          seconds: Number(obj.seconds ?? 0),
          thirds: Number(obj.thirds ?? 0),
          others: Number(obj.others ?? 0),
          bestFinish: Number(obj.best_finish ?? 99),
          latestResultId: latest.id,
          latestYear: latest.year,
          latestRaceName: latest.raceName,
          latestFinish: latest.finish,
          latestTrack: latest.track,
          latestTimeStr: latest.timeStr,
          latestJockey: latest.jockey,
        });
      }
    } finally {
      sStmt.free();
    }

    return horseIds
      .map((hid) => byHorse.get(hid))
      .filter((item): item is BatchHorseSummary => Boolean(item));
  }

  /**
   * 出馬表バッチ照合用：該当騎手IDごとの「現在選択レース・コース条件」成績と全G1通算成績を一括取得
   */
  queryBatchJockeySummaries(
    jockeyIds: number[],
    filters: FilterState,
    maxYear: number,
  ): BatchJockeySummary[] {
    if (jockeyIds.length === 0) return [];
    const ph = jockeyIds.map(() => '?').join(', ');

    // スコープ条件（レース・グレード・競馬場・コース・距離帯・年・馬場）を引き継ぎ、検索チップや馬個別属性は除外
    const scopeFilters: FilterState = {
      ...DEFAULT_FILTER_STATE,
      raceNameId: filters.raceNameId,
      grades: filters.grades,
      places: filters.places,
      surfaces: filters.surfaces,
      distanceBands: filters.distanceBands,
      year: filters.year,
      trackConditions: filters.trackConditions,
    };
    const { whereSql, params: scopeParams } = buildWhereClause(
      scopeFilters,
      maxYear,
      this.searchIndex,
    );
    const scopeWhere = whereSql
      ? `${whereSql} AND r.jockey_id IN (${ph})`
      : `WHERE r.jockey_id IN (${ph})`;

    const scopeSql = `
      SELECT
        r.jockey_id,
        COUNT(*) AS total,
        SUM(CASE WHEN r.finish_order = 1 THEN 1 ELSE 0 END) AS wins,
        SUM(CASE WHEN r.finish_order = 2 THEN 1 ELSE 0 END) AS seconds,
        SUM(CASE WHEN r.finish_order = 3 THEN 1 ELSE 0 END) AS thirds,
        SUM(CASE WHEN r.finish_order >= 4 THEN 1 ELSE 0 END) AS others,
        SUM(CASE WHEN r.finish_order = 1 THEN COALESCE(r.odds, 0) ELSE 0 END) AS win_odds_sum
      FROM all_race_results r
      ${scopeWhere}
      GROUP BY r.jockey_id;
    `;

    const allSql = `
      SELECT
        r.jockey_id,
        mj.jockey_name,
        COUNT(*) AS total,
        SUM(CASE WHEN r.finish_order = 1 THEN 1 ELSE 0 END) AS wins,
        SUM(CASE WHEN r.finish_order <= 3 THEN 1 ELSE 0 END) AS shows3
      FROM all_race_results r
      JOIN master.master_jockeys mj ON r.jockey_id = mj.jockey_id
      WHERE r.jockey_id IN (${ph})
      GROUP BY r.jockey_id;
    `;

    const scopeMap = new Map<
      number,
      {
        total: number;
        wins: number;
        seconds: number;
        thirds: number;
        others: number;
        winOddsSum: number;
      }
    >();

    const scStmt = this.mainDb.prepare(scopeSql);
    try {
      scStmt.bind([...scopeParams, ...jockeyIds]);
      while (scStmt.step()) {
        const obj = scStmt.getAsObject();
        scopeMap.set(Number(obj.jockey_id), {
          total: Number(obj.total ?? 0),
          wins: Number(obj.wins ?? 0),
          seconds: Number(obj.seconds ?? 0),
          thirds: Number(obj.thirds ?? 0),
          others: Number(obj.others ?? 0),
          winOddsSum: Number(obj.win_odds_sum ?? 0),
        });
      }
    } finally {
      scStmt.free();
    }

    const byJockey = new Map<number, BatchJockeySummary>();
    const allStmt = this.mainDb.prepare(allSql);
    try {
      allStmt.bind(jockeyIds);
      while (allStmt.step()) {
        const obj = allStmt.getAsObject();
        const jid = Number(obj.jockey_id);
        const sc = scopeMap.get(jid) ?? {
          total: 0,
          wins: 0,
          seconds: 0,
          thirds: 0,
          others: 0,
          winOddsSum: 0,
        };
        const shows = sc.wins + sc.seconds + sc.thirds;
        byJockey.set(jid, {
          jockeyId: jid,
          jockeyName: String(obj.jockey_name),
          scopeTotal: sc.total,
          scopeWins: sc.wins,
          scopeSeconds: sc.seconds,
          scopeThirds: sc.thirds,
          scopeOthers: sc.others,
          scopeWinRate: sc.total > 0 ? (sc.wins / sc.total) * 100 : 0,
          scopeShowRate: sc.total > 0 ? (shows / sc.total) * 100 : 0,
          scopeWinRoi: sc.total > 0 ? (sc.winOddsSum / sc.total) * 100 : 0,
          allTotal: Number(obj.total ?? 0),
          allWins: Number(obj.wins ?? 0),
          allShows3: Number(obj.shows3 ?? 0),
        });
      }
    } finally {
      allStmt.free();
    }

    return jockeyIds
      .map((jid) => byJockey.get(jid))
      .filter((item): item is BatchJockeySummary => Boolean(item));
  }

  /**
   * 馬・騎手プロフィールモーダル用：収録DB内の通算成績・条件別適性・全出走履歴を一括取得
   */
  queryEntityProfile(
    type: 'horse' | 'jockey',
    name: string,
    id?: number,
  ): EntityProfileData {
    let resolvedId: number | null = typeof id === 'number' ? id : null;
    let resolvedName = name.trim();

    if (resolvedId === null && resolvedName) {
      const lookupSql =
        type === 'horse'
          ? 'SELECT horse_id AS id, horse_name AS name FROM master.master_horses WHERE horse_name = ? LIMIT 1;'
          : 'SELECT jockey_id AS id, jockey_name AS name FROM master.master_jockeys WHERE jockey_name = ? LIMIT 1;';
      const stmt = this.mainDb.prepare(lookupSql);
      try {
        stmt.bind([resolvedName]);
        if (stmt.step()) {
          const obj = stmt.getAsObject();
          resolvedId = Number(obj.id);
          resolvedName = String(obj.name);
        }
      } finally {
        stmt.free();
      }
    }

    const history: RaceResult[] = [];
    if (resolvedId !== null) {
      const col = type === 'horse' ? 'r.horse_id' : 'r.jockey_id';
      const sql = `
        SELECT
          r.id,
          r.race_id,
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
        WHERE ${col} = ?
        ORDER BY r.race_date DESC, r.id DESC;
      `;

      const stmt = this.mainDb.prepare(sql);
      try {
        stmt.bind([resolvedId]);
        while (stmt.step()) {
          history.push(mapRowToRaceResult(stmt.getAsObject()));
        }
      } finally {
        stmt.free();
      }
    }

    type Acc = {
      total: number;
      wins: number;
      seconds: number;
      thirds: number;
      others: number;
      winOddsSum: number;
    };
    const emptyAcc = (): Acc => ({
      total: 0,
      wins: 0,
      seconds: 0,
      thirds: 0,
      others: 0,
      winOddsSum: 0,
    });
    const addToAcc = (acc: Acc, r: RaceResult) => {
      acc.total += 1;
      if (r.finish_order === 1) {
        acc.wins += 1;
        acc.winOddsSum += r.odds ?? 0;
      } else if (r.finish_order === 2) {
        acc.seconds += 1;
      } else if (r.finish_order === 3) {
        acc.thirds += 1;
      } else {
        acc.others += 1;
      }
    };
    const accToBucket = (key: string, label: string, acc: Acc): TrendBucketRow => {
      const places2 = acc.wins + acc.seconds;
      const shows3 = places2 + acc.thirds;
      return {
        key,
        label,
        total: acc.total,
        wins: acc.wins,
        seconds: acc.seconds,
        thirds: acc.thirds,
        others: acc.others,
        winRate: acc.total > 0 ? (acc.wins / acc.total) * 100 : 0,
        placeRate: acc.total > 0 ? (places2 / acc.total) * 100 : 0,
        showRate: acc.total > 0 ? (shows3 / acc.total) * 100 : 0,
        winRoi: acc.total > 0 ? (acc.winOddsSum / acc.total) * 100 : 0,
      };
    };

    const overall = emptyAcc();
    let bestFinish: number | null = null;
    const placeMap = new Map<string, Acc>();
    const distMap = new Map<string, Acc>();
    const trackMap = new Map<string, Acc>();
    const styleMap = new Map<string, Acc>();
    const frameMap = new Map<string, Acc>();

    const bump = (map: Map<string, Acc>, key: string, r: RaceResult) => {
      let acc = map.get(key);
      if (!acc) {
        acc = emptyAcc();
        map.set(key, acc);
      }
      addToAcc(acc, r);
    };

    for (const r of history) {
      addToAcc(overall, r);
      if (r.finish_order < 99) {
        if (bestFinish === null || r.finish_order < bestFinish) {
          bestFinish = r.finish_order;
        }
      }
      if (r.place) bump(placeMap, r.place, r);

      const distKey =
        r.distance <= 1400
          ? 'sprint'
          : r.distance <= 1800
            ? 'mile'
            : r.distance <= 2200
              ? 'middle'
              : 'long';
      bump(distMap, distKey, r);

      if (r.track_condition) bump(trackMap, r.track_condition, r);
      if (r.running_style) bump(styleMap, r.running_style, r);

      if (r.frame_no >= 1 && r.frame_no <= 8) {
        const fKey =
          r.frame_no <= 3 ? 'inner' : r.frame_no <= 6 ? 'middle' : 'outer';
        bump(frameMap, fKey, r);
      }
    }

    const byPlace: TrendBucketRow[] = Array.from(placeMap.entries())
      .sort((a, b) => b[1].total - a[1].total || b[1].wins - a[1].wins)
      .map(([place, acc]) => accToBucket(`place_${place}`, place, acc));

    const distOrder: Array<[string, string]> = [
      ['sprint', '短距離(〜1400m)'],
      ['mile', 'マイル(1401〜1800m)'],
      ['middle', '中距離(1801〜2200m)'],
      ['long', '長距離(2201m〜)'],
    ];
    const byDistanceBand: TrendBucketRow[] = distOrder
      .filter(([k]) => distMap.has(k))
      .map(([k, label]) => accToBucket(k, label, distMap.get(k)!));

    const trackOrder = ['良', '稍重', '重', '不良'];
    const byTrackCondition: TrendBucketRow[] = trackOrder
      .filter((k) => trackMap.has(k))
      .map((k) => accToBucket(`track_${k}`, k, trackMap.get(k)!));

    const styleOrder = ['逃げ', '先行', '差し', '追込'];
    const byRunningStyle: TrendBucketRow[] = styleOrder
      .filter((k) => styleMap.has(k))
      .map((k) => accToBucket(`style_${k}`, k, styleMap.get(k)!));

    const frameOrder: Array<[string, string]> = [
      ['inner', '内枠 1〜3'],
      ['middle', '中枠 4〜6'],
      ['outer', '外枠 7〜8'],
    ];
    const byFrameBand: TrendBucketRow[] = frameOrder
      .filter(([k]) => frameMap.has(k))
      .map(([k, label]) => accToBucket(`frame_${k}`, label, frameMap.get(k)!));

    const places2 = overall.wins + overall.seconds;
    const shows3 = places2 + overall.thirds;

    return {
      type,
      id: resolvedId,
      name: resolvedName,
      summary: {
        total: overall.total,
        wins: overall.wins,
        seconds: overall.seconds,
        thirds: overall.thirds,
        others: overall.others,
        places2,
        shows3,
        winRate: overall.total > 0 ? (overall.wins / overall.total) * 100 : 0,
        placeRate: overall.total > 0 ? (places2 / overall.total) * 100 : 0,
        showRate: overall.total > 0 ? (shows3 / overall.total) * 100 : 0,
        winRoi:
          overall.total > 0 ? (overall.winOddsSum / overall.total) * 100 : 0,
        bestFinish,
      },
      byPlace,
      byDistanceBand,
      byTrackCondition,
      byRunningStyle,
      byFrameBand,
      history,
    };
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
  searchIndex: IndexedSearchEntity[],
): { whereSql: string; params: SqlValue[] } {
  const conditions: string[] = [];
  const params: SqlValue[] = [];

  if (filters.raceNameId !== null) {
    conditions.push('r.race_name_id = ?');
    params.push(filters.raceNameId);
  }

  if (filters.grades.length > 0) {
    const ph = filters.grades.map(() => '?').join(', ');
    conditions.push(`r.grade IN (${ph})`);
    params.push(...filters.grades);
  }

  if (filters.places.length > 0) {
    const ph = filters.places.map(() => '?').join(', ');
    conditions.push(`r.place IN (${ph})`);
    params.push(...filters.places);
  }

  if (filters.surfaces.length > 0) {
    const ph = filters.surfaces.map(() => '?').join(', ');
    conditions.push(`r.surface IN (${ph})`);
    params.push(...filters.surfaces);
  }

  if (filters.distanceBands.length > 0) {
    const distOr: string[] = [];
    for (const band of filters.distanceBands) {
      if (band === 'sprint') distOr.push('r.distance <= 1400');
      else if (band === 'mile') distOr.push('r.distance BETWEEN 1401 AND 1800');
      else if (band === 'middle') distOr.push('r.distance BETWEEN 1801 AND 2200');
      else if (band === 'long') distOr.push('r.distance >= 2201');
    }
    if (distOr.length > 0) {
      conditions.push(`(${distOr.join(' OR ')})`);
    }
  }

  // 複数選択検索チップ:
  // - 同種（騎手同士 / 馬同士）は IN (...) で OR 結合（例: ルメール + 武豊 -> 2人の騎乗データ）
  // - 異種（騎手 × 馬）は AND 結合（例: 武豊 + ドウデュース -> その組み合わせのみ）
  const selectedJockeyIds = filters.searchChips
    .filter(
      (c): c is Extract<(typeof filters.searchChips)[number], { kind: 'jockey' }> =>
        c.kind === 'jockey',
    )
    .map((c) => c.id);

  if (selectedJockeyIds.length > 0) {
    const ph = selectedJockeyIds.map(() => '?').join(', ');
    conditions.push(`r.jockey_id IN (${ph})`);
    params.push(...selectedJockeyIds);
  }

  const selectedHorseIds = filters.searchChips
    .filter(
      (c): c is Extract<(typeof filters.searchChips)[number], { kind: 'horse' }> =>
        c.kind === 'horse',
    )
    .map((c) => c.id);

  if (selectedHorseIds.length > 0) {
    const ph = selectedHorseIds.map(() => '?').join(', ');
    conditions.push(`r.horse_id IN (${ph})`);
    params.push(...selectedHorseIds);
  }

  // 自由キーワードチップ（候補選択せず「決定」した場合）も読み・ローマ字解決でヒット
  const keywordChips = filters.searchChips.filter(
    (c): c is Extract<(typeof filters.searchChips)[number], { kind: 'keyword' }> =>
      c.kind === 'keyword',
  );
  for (const chip of keywordChips) {
    const tokens = chip.label.trim().split(/[\s\u3000]+/).filter(Boolean);
    for (const token of tokens) {
      const { horseIds, jockeyIds } = resolveKeywordMatches(token, searchIndex);
      const orParts: string[] = [];
      if (horseIds.length > 0) {
        orParts.push(`r.horse_id IN (${horseIds.map(() => '?').join(', ')})`);
        params.push(...horseIds);
      }
      if (jockeyIds.length > 0) {
        orParts.push(`r.jockey_id IN (${jockeyIds.map(() => '?').join(', ')})`);
        params.push(...jockeyIds);
      }
      if (orParts.length > 0) {
        conditions.push(`(${orParts.join(' OR ')})`);
      } else {
        // インデックス外文字へのフォールバック
        conditions.push(
          `(r.horse_id IN (SELECT horse_id FROM master.master_horses WHERE horse_name LIKE ?) OR r.jockey_id IN (SELECT jockey_id FROM master.master_jockeys WHERE jockey_name LIKE ?))`,
        );
        const pattern = `%${token}%`;
        params.push(pattern, pattern);
      }
    }
  }

  appendYearConditions(filters.year, maxYear, conditions, params);

  if (filters.frameBands.length > 0) {
    const frameOr: string[] = [];
    for (const band of filters.frameBands) {
      if (band === 'inner') frameOr.push('r.frame_no BETWEEN 1 AND 3');
      else if (band === 'middle') frameOr.push('r.frame_no BETWEEN 4 AND 6');
      else if (band === 'outer') frameOr.push('r.frame_no BETWEEN 7 AND 8');
    }
    if (frameOr.length > 0) {
      conditions.push(`(${frameOr.join(' OR ')})`);
    }
  }

  if (filters.runningStyles.length > 0) {
    const codes = filters.runningStyles
      .map((s) => RUNNING_STYLE_TO_CODE[s])
      .filter((c): c is number => typeof c === 'number');
    if (codes.length > 0) {
      const ph = codes.map(() => '?').join(', ');
      conditions.push(`r.running_style IN (${ph})`);
      params.push(...codes);
    }
  }

  if (filters.trackConditions.length > 0) {
    const ph = filters.trackConditions.map(() => '?').join(', ');
    conditions.push(`r.track_condition IN (${ph})`);
    params.push(...filters.trackConditions);
  }

  if (filters.popularityBands.length > 0) {
    const popOr: string[] = [];
    for (const band of filters.popularityBands) {
      if (band === 'fav') popOr.push('r.popularity BETWEEN 1 AND 3');
      else if (band === 'mid') popOr.push('r.popularity BETWEEN 4 AND 9');
      else if (band === 'long') popOr.push('r.popularity >= 10');
    }
    if (popOr.length > 0) {
      conditions.push(`(${popOr.join(' OR ')})`);
    }
  }

  const whereSql =
    conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  return { whereSql, params };
}

function appendYearConditions(
  yearFilter: YearFilter,
  maxYear: number,
  conditions: string[],
  params: SqlValue[],
): void {
  if (yearFilter.type === 'recent3' && maxYear > 0) {
    conditions.push('r.race_year >= ?');
    params.push(maxYear - 2);
  } else if (yearFilter.type === 'recent5' && maxYear > 0) {
    conditions.push('r.race_year >= ?');
    params.push(maxYear - 4);
  } else if (yearFilter.type === 'recent10' && maxYear > 0) {
    conditions.push('r.race_year >= ?');
    params.push(maxYear - 9);
  } else if (yearFilter.type === 'range') {
    const { from, to } = yearFilter;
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
  } else if (yearFilter.type === 'years' && yearFilter.years.length > 0) {
    const placeholders = yearFilter.years.map(() => '?').join(', ');
    conditions.push(`r.race_year IN (${placeholders})`);
    params.push(...yearFilter.years);
  }
}

function buildOrderByClause(
  sortBy: FilterState['sortBy'],
  alias: 'r' | 'p' = 'r',
): string {
  const a = alias;
  switch (sortBy) {
    case 'finish_asc':
      return `ORDER BY ${a}.finish_order ASC, ${a}.race_year DESC, ${a}.horse_no ASC`;
    case 'upset_top3':
      return `ORDER BY CASE WHEN ${a}.finish_order <= 3 THEN 0 ELSE 1 END ASC, CASE WHEN ${a}.odds IS NULL THEN 1 ELSE 0 END ASC, ${a}.odds DESC, ${a}.finish_order ASC, ${a}.race_year DESC`;
    case 'time_asc':
      return `ORDER BY CASE WHEN ${a}.finish_time IS NULL THEN 1 ELSE 0 END ASC, ${a}.finish_time ASC, ${a}.race_year DESC`;
    case 'last3f_asc':
      return `ORDER BY CASE WHEN ${a}.last_3f IS NULL THEN 1 ELSE 0 END ASC, ${a}.last_3f ASC, ${a}.finish_order ASC`;
    case 'popularity_asc':
      return `ORDER BY CASE WHEN ${a}.popularity IS NULL THEN 1 ELSE 0 END ASC, ${a}.popularity ASC, ${a}.race_year DESC`;
    case 'odds_desc':
      return `ORDER BY CASE WHEN ${a}.odds IS NULL THEN 1 ELSE 0 END ASC, ${a}.odds DESC, ${a}.finish_order ASC, ${a}.race_year DESC`;
    case 'frame_horse_asc':
      return `ORDER BY ${a}.frame_no ASC, ${a}.horse_no ASC, ${a}.race_year DESC`;
    case 'year_finish':
    default:
      return `ORDER BY ${a}.race_year DESC, ${a}.finish_order ASC, ${a}.horse_no ASC`;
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

  const idNum = Number(row.id);
  const raceIdNum =
    row.race_id !== null && row.race_id !== undefined
      ? Number(row.race_id)
      : Math.floor(idNum / 100);

  return {
    id: idNum,
    race_id: raceIdNum,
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
