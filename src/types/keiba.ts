export type TrackCondition = '良' | '稍重' | '重' | '不良';
export type RunningStyle = '逃げ' | '先行' | '差し' | '追込';
export type CacheLoadSource = 'indexeddb' | 'network';

export interface RaceResult {
  id: number;
  race_id: number;
  race_date: string;
  race_year: number;
  race_name: string;
  grade: string;
  place: string;
  surface: string;
  distance: number;
  turn: string | null;
  track_condition: TrackCondition | string;
  weather: string | null;
  frame_no: number;
  horse_no: number;
  horse_name: string;
  sex_age: string | null;
  jockey: string | null;
  weight_carried: number | null;
  horse_weight: number | null;
  weight_diff: number | null;
  finish_order: number;
  finish_time: number | null;
  finish_time_str: string | null;
  last_3f: number | null;
  last_3f_rank: number | null;
  passing_order: string | null;
  running_style: RunningStyle | string | null;
  popularity: number | null;
  odds: number | null;
}

export type YearFilter =
  | { type: 'all' }
  | { type: 'recent3' }
  | { type: 'recent5' }
  | { type: 'recent10' }
  | { type: 'range'; from: number | null; to: number | null }
  | { type: 'years'; years: number[] };

export type FrameBand = 'inner' | 'middle' | 'outer';
export type PopularityBand = 'fav' | 'mid' | 'long';
export type SurfaceFilter = 1 | 2;
export type DistanceBand = 'sprint' | 'mile' | 'middle' | 'long';
export type SortKey =
  | 'year_finish'
  | 'finish_asc'
  | 'upset_top3'
  | 'time_asc'
  | 'last3f_asc'
  | 'popularity_asc'
  | 'odds_desc'
  | 'frame_horse_asc';

export type SearchEntityType = 'jockey' | 'horse';

export interface SearchEntity {
  type: SearchEntityType;
  id: number;
  name: string;
  count: number;
  reading?: string;
}

export type SearchChip =
  | { kind: 'jockey'; id: number; label: string }
  | { kind: 'horse'; id: number; label: string }
  | { kind: 'keyword'; label: string };

export interface FilterState {
  searchChips: SearchChip[];
  raceNameId: number | null;
  grades: number[];
  places: number[];
  surfaces: SurfaceFilter[];
  distanceBands: DistanceBand[];
  year: YearFilter;
  frameBands: FrameBand[];
  runningStyles: RunningStyle[];
  trackConditions: number[];
  popularityBands: PopularityBand[];
  sortBy: SortKey;
}

export interface AggregateStats {
  total: number;
  wins: number;
  seconds: number;
  thirds: number;
  others: number;
  places2: number;
  shows3: number;
  winRate: number;
  placeRate: number;
  showRate: number;
  winRoi: number;
}

export interface TrendBucketRow {
  key: string;
  label: string;
  total: number;
  wins: number;
  seconds: number;
  thirds: number;
  others: number;
  winRate: number;
  placeRate: number;
  showRate: number;
  winRoi: number;
}

export interface MacroTrendData {
  frameBands: TrendBucketRow[];
  frames: TrendBucketRow[];
  runningStyles: TrendBucketRow[];
  popularityBands: TrendBucketRow[];
  trackConditions: TrendBucketRow[];
  ageBands: TrendBucketRow[];
  sexBands: TrendBucketRow[];
  weightDiffBands: TrendBucketRow[];
  last3fRankBands: TrendBucketRow[];
  topJockeys: TrendBucketRow[];
}

export interface TimelinePodiumHorse {
  id: number;
  horseName: string;
  popularity: number | null;
  odds: number | null;
  runningStyle: string | null;
  jockey: string | null;
  frameNo: number;
}

export interface RaceTimelineEdition {
  raceId: number;
  raceYear: number;
  raceDate: string;
  place: string;
  surface: string;
  distance: number;
  trackCondition: string;
  headCount: number;
  winTime: number | null;
  winTimeStr: string | null;
  fastestLast3f: number | null;
  first: TimelinePodiumHorse | null;
  second: TimelinePodiumHorse | null;
  third: TimelinePodiumHorse | null;
}

export interface BatchHorseSummary {
  horseId: number;
  horseName: string;
  total: number;
  wins: number;
  seconds: number;
  thirds: number;
  others: number;
  bestFinish: number;
  latestResultId: number;
  latestYear: number;
  latestRaceName: string;
  latestFinish: number;
  latestTrack: string;
  latestTimeStr: string | null;
  latestJockey: string | null;
}

export interface BatchJockeySummary {
  jockeyId: number;
  jockeyName: string;
  scopeTotal: number;
  scopeWins: number;
  scopeSeconds: number;
  scopeThirds: number;
  scopeOthers: number;
  scopeWinRate: number;
  scopeShowRate: number;
  scopeWinRoi: number;
  allTotal: number;
  allWins: number;
  allShows3: number;
}

export interface EntityProfileTarget {
  type: 'horse' | 'jockey';
  name: string;
  id?: number;
}

export interface EntityProfileData {
  type: 'horse' | 'jockey';
  id: number | null;
  name: string;
  summary: AggregateStats & { bestFinish: number | null };
  byPlace: TrendBucketRow[];
  byDistanceBand: TrendBucketRow[];
  byTrackCondition: TrendBucketRow[];
  byRunningStyle: TrendBucketRow[];
  byFrameBand: TrendBucketRow[];
  history: RaceResult[];
}

export interface ManifestMasterInfo {
  file: string;
  hash?: string;
  sizeBytes: number;
  counts?: {
    races: number;
    horses: number;
    jockeys: number;
  };
}

export interface ManifestChunkInfo {
  id: string;
  label: string;
  file: string;
  hash?: string;
  yearFrom: number;
  yearTo: number;
  years?: number[];
  minDate?: string;
  maxDate?: string;
  raceCount?: number;
  records: number;
  sizeBytes: number;
  defaultLoad: boolean;
}

export interface GradeRaceCount {
  gradeCode: number;
  gradeLabel: string;
  raceNameCount: number;
  editionCount: number;
  recordCount: number;
}

export interface RaceStatSummary {
  raceNameId: number;
  raceName: string;
  gradeCode: number;
  gradeLabel: string;
  editionCount: number;
  recordCount: number;
  minYear: number;
  maxYear: number;
  typicalMonth: number;
  places: string[];
}

export interface DataManifest {
  version: string;
  generatedAt: string;
  master: ManifestMasterInfo;
  chunks: ManifestChunkInfo[];
}

export interface ChunkRuntimeStatus {
  info: ManifestChunkInfo;
  loaded: boolean;
  source: CacheLoadSource | null;
}

export interface CacheStats {
  supported: boolean;
  entryCount: number;
  totalBytes: number;
  versions: string[];
}

export interface DbMetadata {
  version: string;
  generatedAt: string;
  masterFile: string;
  masterSource: CacheLoadSource;
  masterSizeBytes: number;
  totalLoadedBytes: number;
  totalRecords: number;
  editionCount: number;
  raceNames: string[];
  gradeSummaries: GradeRaceCount[];
  raceStats: RaceStatSummary[];
  availableGrades: number[];
  availablePlaces: number[];
  jockeyEntities: SearchEntity[];
  horseEntities: SearchEntity[];
  minYear: number;
  maxYear: number;
  minDate: string;
  maxDate: string;
  years: number[];
  chunks: ChunkRuntimeStatus[];
  cacheStats: CacheStats;
}

export type ActiveTab = 'analyze' | 'compare' | 'links' | 'settings';
