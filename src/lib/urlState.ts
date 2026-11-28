import type {
  DbMetadata,
  DistanceBand,
  FilterState,
  FrameBand,
  PopularityBand,
  RunningStyle,
  SearchChip,
  SortKey,
  SurfaceFilter,
  YearFilter,
} from '../types/keiba';
import type { AnalyzeSubView } from '../components/AnalyzeTab';
import { DEFAULT_FILTER_STATE } from './db';
import { RUNNING_STYLE_LABELS, RUNNING_STYLE_TO_CODE } from './codes';

const VALID_DISTANCE_BANDS = new Set<DistanceBand>([
  'sprint',
  'mile',
  'middle',
  'long',
]);
const VALID_FRAME_BANDS = new Set<FrameBand>(['inner', 'middle', 'outer']);
const VALID_POP_BANDS = new Set<PopularityBand>(['fav', 'mid', 'long']);
const VALID_SORT_KEYS = new Set<SortKey>([
  'year_finish',
  'finish_asc',
  'upset_top3',
  'time_asc',
  'last3f_asc',
  'popularity_asc',
  'odds_desc',
  'frame_horse_asc',
]);

function encodeYearFilter(year: YearFilter): string | null {
  if (year.type === 'all') return null;
  if (
    year.type === 'recent3' ||
    year.type === 'recent5' ||
    year.type === 'recent10'
  ) {
    return year.type;
  }
  if (year.type === 'range') {
    if (year.from === null && year.to === null) return null;
    return `r:${year.from ?? ''}-${year.to ?? ''}`;
  }
  if (year.type === 'years' && year.years.length > 0) {
    return `y:${year.years.join(',')}`;
  }
  return null;
}

function decodeYearFilter(raw: string | null): YearFilter {
  if (!raw) return { type: 'all' };
  if (raw === 'recent3' || raw === 'recent5' || raw === 'recent10') {
    return { type: raw };
  }
  if (raw.startsWith('r:')) {
    const [fromRaw, toRaw] = raw.slice(2).split('-');
    const from = fromRaw ? Number(fromRaw) : null;
    const to = toRaw ? Number(toRaw) : null;
    const validFrom = from !== null && Number.isFinite(from) ? from : null;
    const validTo = to !== null && Number.isFinite(to) ? to : null;
    if (validFrom !== null || validTo !== null) {
      return { type: 'range', from: validFrom, to: validTo };
    }
    return { type: 'all' };
  }
  if (raw.startsWith('y:')) {
    const years = raw
      .slice(2)
      .split(',')
      .map((s) => Number(s))
      .filter((n) => Number.isInteger(n) && n >= 1980 && n <= 2100);
    if (years.length > 0) {
      return {
        type: 'years',
        years: Array.from(new Set(years)).sort((a, b) => b - a),
      };
    }
  }
  return { type: 'all' };
}

/**
 * 現在のフィルタ状態・レース選択・表示タブを URL ハッシュ文字列（`#...` または空文字）へエンコード
 * 既存の `#race=...` 形式と完全後方互換を維持する
 */
export function encodeFiltersToHash(
  filters: FilterState,
  subView: AnalyzeSubView,
  metadata: DbMetadata | null,
): string {
  const params = new URLSearchParams();

  if (filters.raceNameId !== null && metadata) {
    const race = metadata.raceStats.find(
      (r) => r.raceNameId === filters.raceNameId,
    );
    if (race) {
      params.set('race', race.raceName);
    }
  }

  if (subView === 'trends') {
    params.set('view', 'trends');
  }

  if (filters.grades.length > 0) {
    params.set('g', filters.grades.join(','));
  }
  if (filters.places.length > 0) {
    params.set('p', filters.places.join(','));
  }
  if (filters.surfaces.length > 0) {
    params.set('sf', filters.surfaces.join(','));
  }
  if (filters.distanceBands.length > 0) {
    params.set('d', filters.distanceBands.join(','));
  }

  const yearStr = encodeYearFilter(filters.year);
  if (yearStr) {
    params.set('y', yearStr);
  }

  if (filters.frameBands.length > 0) {
    params.set('fr', filters.frameBands.join(','));
  }
  if (filters.runningStyles.length > 0) {
    const codes = filters.runningStyles
      .map((s) => RUNNING_STYLE_TO_CODE[s])
      .filter((c): c is number => typeof c === 'number');
    if (codes.length > 0) {
      params.set('rs', codes.join(','));
    }
  }
  if (filters.trackConditions.length > 0) {
    params.set('tc', filters.trackConditions.join(','));
  }
  if (filters.popularityBands.length > 0) {
    params.set('pop', filters.popularityBands.join(','));
  }
  if (filters.sortBy !== DEFAULT_FILTER_STATE.sortBy) {
    params.set('s', filters.sortBy);
  }

  for (const chip of filters.searchChips) {
    if (chip.kind === 'jockey') {
      params.append('j', chip.label);
    } else if (chip.kind === 'horse') {
      params.append('h', chip.label);
    } else if (chip.kind === 'keyword') {
      params.append('k', chip.label);
    }
  }

  const encoded = params.toString();
  return encoded ? `#${encoded}` : '';
}

export interface DecodedUrlState {
  filters: FilterState;
  subView: AnalyzeSubView;
  hasParams: boolean;
}

/**
 * URLハッシュ（`#race=...&p=5,6&rs=1,3...`）からフィルタ状態・サブビューを復元する
 */
export function decodeFiltersFromHash(
  rawHash: string,
  metadata: DbMetadata,
): DecodedUrlState {
  const cleaned = rawHash.replace(/^#/, '').trim();
  if (!cleaned) {
    return {
      filters: { ...DEFAULT_FILTER_STATE },
      subView: 'list',
      hasParams: false,
    };
  }

  const params = new URLSearchParams(cleaned);
  const next: FilterState = {
    ...DEFAULT_FILTER_STATE,
    searchChips: [],
    grades: [],
    places: [],
    surfaces: [],
    distanceBands: [],
    frameBands: [],
    runningStyles: [],
    trackConditions: [],
    popularityBands: [],
  };

  let recognized = false;

  const raceParam = params.get('race');
  if (raceParam) {
    const matched = metadata.raceStats.find((r) => r.raceName === raceParam);
    if (matched) {
      next.raceNameId = matched.raceNameId;
      recognized = true;
    }
  }

  const viewParam = params.get('view');
  const subView: AnalyzeSubView = viewParam === 'trends' ? 'trends' : 'list';
  if (viewParam === 'trends') recognized = true;

  const parseIntList = (key: string): number[] => {
    const raw = params.get(key);
    if (!raw) return [];
    recognized = true;
    return Array.from(
      new Set(
        raw
          .split(',')
          .map((s) => Number(s.trim()))
          .filter((n) => Number.isInteger(n)),
      ),
    );
  };

  next.grades = parseIntList('g').filter((g) => g >= 1 && g <= 9);
  next.places = parseIntList('p').filter((p) => p >= 1 && p <= 10);
  next.surfaces = parseIntList('sf').filter(
    (sf): sf is SurfaceFilter => sf === 1 || sf === 2,
  );
  next.trackConditions = parseIntList('tc').filter((tc) => tc >= 1 && tc <= 4);

  const distRaw = params.get('d');
  if (distRaw) {
    recognized = true;
    next.distanceBands = Array.from(
      new Set(
        distRaw
          .split(',')
          .map((s) => s.trim() as DistanceBand)
          .filter((v) => VALID_DISTANCE_BANDS.has(v)),
      ),
    );
  }

  const yearRaw = params.get('y');
  if (yearRaw) {
    recognized = true;
    next.year = decodeYearFilter(yearRaw);
  }

  const frameRaw = params.get('fr');
  if (frameRaw) {
    recognized = true;
    next.frameBands = Array.from(
      new Set(
        frameRaw
          .split(',')
          .map((s) => s.trim() as FrameBand)
          .filter((v) => VALID_FRAME_BANDS.has(v)),
      ),
    );
  }

  const rsRaw = params.get('rs');
  if (rsRaw) {
    recognized = true;
    next.runningStyles = Array.from(
      new Set(
        rsRaw
          .split(',')
          .map((s) => RUNNING_STYLE_LABELS[Number(s.trim())])
          .filter((v): v is RunningStyle => Boolean(v)),
      ),
    );
  }

  const popRaw = params.get('pop');
  if (popRaw) {
    recognized = true;
    next.popularityBands = Array.from(
      new Set(
        popRaw
          .split(',')
          .map((s) => s.trim() as PopularityBand)
          .filter((v) => VALID_POP_BANDS.has(v)),
      ),
    );
  }

  const sortRaw = params.get('s') as SortKey | null;
  if (sortRaw && VALID_SORT_KEYS.has(sortRaw)) {
    recognized = true;
    next.sortBy = sortRaw;
  }

  const chips: SearchChip[] = [];
  const seenJockeys = new Set<number>();
  const seenHorses = new Set<number>();
  const seenKeywords = new Set<string>();

  for (const jName of params.getAll('j')) {
    const trimmed = jName.trim();
    if (!trimmed) continue;
    recognized = true;
    const entity = metadata.jockeyEntities.find((e) => e.name === trimmed);
    if (entity) {
      if (!seenJockeys.has(entity.id)) {
        seenJockeys.add(entity.id);
        chips.push({ kind: 'jockey', id: entity.id, label: entity.name });
      }
    } else if (!seenKeywords.has(trimmed)) {
      seenKeywords.add(trimmed);
      chips.push({ kind: 'keyword', label: trimmed });
    }
  }

  for (const hName of params.getAll('h')) {
    const trimmed = hName.trim();
    if (!trimmed) continue;
    recognized = true;
    const entity = metadata.horseEntities.find((e) => e.name === trimmed);
    if (entity) {
      if (!seenHorses.has(entity.id)) {
        seenHorses.add(entity.id);
        chips.push({ kind: 'horse', id: entity.id, label: entity.name });
      }
    } else if (!seenKeywords.has(trimmed)) {
      seenKeywords.add(trimmed);
      chips.push({ kind: 'keyword', label: trimmed });
    }
  }

  for (const kw of params.getAll('k')) {
    const trimmed = kw.trim();
    if (!trimmed || seenKeywords.has(trimmed)) continue;
    recognized = true;
    seenKeywords.add(trimmed);
    chips.push({ kind: 'keyword', label: trimmed });
  }

  next.searchChips = chips;

  return {
    filters: next,
    subView,
    hasParams: recognized,
  };
}
