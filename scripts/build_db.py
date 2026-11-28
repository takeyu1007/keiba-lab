#!/usr/bin/env python3
"""
Keiba Lab - 中間CSV -> 軽量SQLite（master.sqlite + chunks/*.sqlite）& manifest.json ビルドスクリプト

仕様書「4. データベース設計」に従い、以下の軽量化変換・スケーラビリティ対策を行います：
  1. id を14桁整数（INTEGER PRIMARY KEY）へ変換し、race_id = id // 100（12桁整数）をレース一意キーとして付与
  2. 固定カテゴリ列（grade, place, surface, turn, track_condition, weather, running_style, sex）を1バイト整数コードへ変換
  3. 重複文字列（race_name, horse_name, jockey）を master.sqlite へ分離し、data/master_dict.json でIDを永続化（過去チャンクの不変性を維持）
  4. 複数CSV間の重複IDは「後から読み込んだCSV優先（後勝ち）」で自動重複排除し、上書き件数をログ出力
  5. 通過順位（passing_order）をビットパック整数へ変換し、race_id 単位で上がり3F順位（last_3f_rank）を厳密に事前計算
  6. master.sqlite に事前集計テーブル master_race_stats を出力し、起動・チャンク切替時の全件スキャンを廃止
  7. 各チャンクDBに検索・レース切替用の複合インデックスを付与し、末尾で PRAGMA journal_mode = OFF; PRAGMA page_size = 4096; VACUUM; を実行
  8. manifest.json に master / 各チャンク個別の SHA-256 短縮ハッシュ（hash）とメタ情報を出力（ファイル単位の差分IndexedDBキャッシュ対応）

使い方:
  python3 scripts/build_db.py
  python3 scripts/build_db.py data/csv/Japancup.csv [more.csv ...]
"""

from __future__ import annotations

import csv
import datetime
import hashlib
import json
import os
import re
import sqlite3
import sys
from collections import defaultdict
from pathlib import Path

GRADE_MAP = {
    "G1": 1,
    "GI": 1,
    "G2": 2,
    "GII": 2,
    "G3": 3,
    "GIII": 3,
    "OP": 4,
    "L": 4,
    "3勝": 5,
    "2勝": 6,
    "1勝": 7,
    "未勝利": 8,
    "新馬": 9,
}

PLACE_MAP = {
    "札幌": 1,
    "函館": 2,
    "福島": 3,
    "新潟": 4,
    "東京": 5,
    "中山": 6,
    "中京": 7,
    "京都": 8,
    "阪神": 9,
    "小倉": 10,
}

SURFACE_MAP = {
    "芝": 1,
    "ダート": 2,
    "ダ": 2,
    "障害": 3,
}

TURN_MAP = {
    "左": 1,
    "右": 2,
    "直線": 3,
    "直": 3,
}

TRACK_CONDITION_MAP = {
    "良": 1,
    "稍重": 2,
    "稍": 2,
    "重": 3,
    "不良": 4,
    "不": 4,
}

WEATHER_MAP = {
    "晴": 1,
    "曇": 2,
    "小雨": 3,
    "雨": 4,
    "雪": 5,
    "小雪": 5,
}

RUNNING_STYLE_MAP = {
    "逃げ": 1,
    "先行": 2,
    "差し": 3,
    "追込": 4,
}

SEX_MAP = {
    "牡": 1,
    "牝": 2,
    "セ": 3,
    "騙": 3,
}

REQUIRED_CSV_COLUMNS = [
    "id",
    "race_date",
    "race_year",
    "race_name",
    "grade",
    "place",
    "surface",
    "distance",
    "turn",
    "track_condition",
    "weather",
    "frame_no",
    "horse_no",
    "horse_name",
    "sex_age",
    "jockey",
    "weight_carried",
    "horse_weight",
    "weight_diff",
    "finish_order",
    "finish_time",
    "last_3f",
    "passing_order",
    "running_style",
    "popularity",
    "odds",
]

# ファイル名（stem）がこれらのプレフィックス／キーワードに該当する大容量チャンクは初期OFF（オプトイン）とする
OPT_IN_CHUNK_PREFIXES = ("flat_", "all_", "archive_")


def resolve_default_load(stem: str) -> bool:
    """ファイル名ルールに基づき、初期ロード対象（defaultLoad）を明示決定する。"""
    lower = stem.lower()
    if lower.startswith(OPT_IN_CHUNK_PREFIXES) or "_flat" in lower:
        return False
    return True


def parse_id_int(raw_id: str, line_no: int, path: Path) -> int:
    digits = re.sub(r"[^0-9]", "", raw_id.strip())
    if not digits:
        raise ValueError(f"{path}:{line_no} id から整数を生成できません: {raw_id!r}")
    return int(digits)


def parse_date_int(raw_date: str, line_no: int, path: Path) -> int:
    digits = re.sub(r"[^0-9]", "", raw_date.strip())
    if len(digits) != 8:
        raise ValueError(
            f"{path}:{line_no} race_date が YYYY-MM-DD 形式ではありません: {raw_date!r}"
        )
    return int(digits)


def decode_date_str(date_int: int) -> str:
    s = f"{date_int:08d}"
    return f"{s[:4]}-{s[4:6]}-{s[6:8]}"


def parse_enum(
    mapping: dict[str, int],
    raw: str | None,
    col: str,
    required: bool,
    line_no: int,
    path: Path,
) -> int | None:
    val = (raw or "").strip()
    if val == "":
        if required:
            raise ValueError(f"{path}:{line_no} 必須カテゴリ列 '{col}' が空です")
        return None
    if val not in mapping:
        raise ValueError(
            f"{path}:{line_no} 未知の '{col}' 値: {val!r} (許可: {list(mapping.keys())})"
        )
    return mapping[val]


def parse_sex_age(raw: str | None) -> tuple[int | None, int | None]:
    val = (raw or "").strip()
    if not val:
        return None, None
    m = re.match(r"^([牡牝セ騙])(\d+)$", val)
    if not m:
        return None, None
    return SEX_MAP.get(m.group(1)), int(m.group(2))


def encode_passing_order(raw: str | None) -> int | None:
    val = (raw or "").strip()
    if not val:
        return None
    parts = [p.strip() for p in val.split("-") if p.strip()]
    if not parts:
        return None
    packed = 0
    for idx, part in enumerate(parts[:4]):
        num = int(part)
        if not (0 <= num <= 255):
            raise ValueError(f"通過順位が範囲外です: {val!r}")
        packed |= num << (idx * 8)
    return packed


def parse_opt_int(raw: str | None) -> int | None:
    val = (raw or "").strip()
    return None if val == "" else int(val)


def parse_opt_float(raw: str | None) -> float | None:
    val = (raw or "").strip()
    return None if val == "" else float(val)


def parse_req_int(raw: str | None, col: str, line_no: int, path: Path) -> int:
    val = (raw or "").strip()
    if val == "":
        raise ValueError(f"{path}:{line_no} 必須数値列 '{col}' が空です")
    return int(val)


def optimize_sqlite(conn: sqlite3.Connection) -> None:
    conn.commit()
    conn.execute("PRAGMA journal_mode = OFF;")
    conn.execute("PRAGMA page_size = 4096;")
    conn.execute("VACUUM;")
    conn.commit()


def sha256_short(path: Path, length: int = 12) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()[:length]


def slugify_chunk_id(stem: str) -> str:
    slug = re.sub(r"[^a-zA-Z0-9]+", "_", stem.lower()).strip("_")
    return slug or "chunk"


def load_master_dict(dict_path: Path) -> tuple[dict[str, int], dict[str, int], dict[str, int]]:
    """永続化されたマスタID辞書（data/master_dict.json）を読み込む。"""
    if not dict_path.exists():
        return {}, {}, {}
    raw = json.loads(dict_path.read_text(encoding="utf-8"))
    race_names = {str(k): int(v) for k, v in raw.get("race_names", {}).items()}
    horses = {str(k): int(v) for k, v in raw.get("horses", {}).items()}
    jockeys = {str(k): int(v) for k, v in raw.get("jockeys", {}).items()}
    return race_names, horses, jockeys


def save_master_dict(
    dict_path: Path,
    race_names: dict[str, int],
    horses: dict[str, int],
    jockeys: dict[str, int],
) -> None:
    """マスタID辞書をID順で安定出力し、再ビルド時の過去チャンクID不変性を担保する。"""
    dict_path.parent.mkdir(parents=True, exist_ok=True)
    payload = {
        "race_names": dict(sorted(race_names.items(), key=lambda x: x[1])),
        "horses": dict(sorted(horses.items(), key=lambda x: x[1])),
        "jockeys": dict(sorted(jockeys.items(), key=lambda x: x[1])),
    }
    dict_path.write_text(
        json.dumps(payload, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )


def build_master_db(
    output_path: Path,
    race_names: dict[str, int],
    horses: dict[str, int],
    jockeys: dict[str, int],
    race_stats_rows: list[tuple],
) -> int:
    if output_path.exists():
        output_path.unlink()

    conn = sqlite3.connect(output_path)
    try:
        conn.executescript(
            """
            CREATE TABLE master_races (
                race_name_id INTEGER PRIMARY KEY,
                race_name TEXT NOT NULL UNIQUE
            );
            CREATE TABLE master_horses (
                horse_id INTEGER PRIMARY KEY,
                horse_name TEXT NOT NULL UNIQUE
            );
            CREATE TABLE master_jockeys (
                jockey_id INTEGER PRIMARY KEY,
                jockey_name TEXT NOT NULL UNIQUE
            );
            CREATE TABLE master_race_stats (
                chunk_id TEXT NOT NULL,
                race_name_id INTEGER NOT NULL,
                grade INTEGER NOT NULL,
                place INTEGER NOT NULL,
                race_count INTEGER NOT NULL,
                record_count INTEGER NOT NULL,
                min_year INTEGER NOT NULL,
                max_year INTEGER NOT NULL,
                min_date INTEGER NOT NULL,
                max_date INTEGER NOT NULL,
                PRIMARY KEY (chunk_id, race_name_id, grade, place)
            );
            CREATE INDEX idx_master_race_stats_chunk ON master_race_stats(chunk_id);
            CREATE INDEX idx_master_race_stats_grade ON master_race_stats(grade, race_name_id);
            """
        )
        conn.executemany(
            "INSERT INTO master_races (race_name_id, race_name) VALUES (?, ?);",
            [(idx, name) for name, idx in sorted(race_names.items(), key=lambda x: x[1])],
        )
        conn.executemany(
            "INSERT INTO master_horses (horse_id, horse_name) VALUES (?, ?);",
            [(idx, name) for name, idx in sorted(horses.items(), key=lambda x: x[1])],
        )
        conn.executemany(
            "INSERT INTO master_jockeys (jockey_id, jockey_name) VALUES (?, ?);",
            [(idx, name) for name, idx in sorted(jockeys.items(), key=lambda x: x[1])],
        )
        conn.executemany(
            """
            INSERT INTO master_race_stats (
                chunk_id, race_name_id, grade, place,
                race_count, record_count, min_year, max_year, min_date, max_date
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?);
            """,
            race_stats_rows,
        )
        optimize_sqlite(conn)
    finally:
        conn.close()

    return os.path.getsize(output_path)


def build_chunk_db(output_path: Path, rows: list[tuple]) -> int:
    output_path.parent.mkdir(parents=True, exist_ok=True)
    if output_path.exists():
        output_path.unlink()

    conn = sqlite3.connect(output_path)
    try:
        conn.executescript(
            """
            CREATE TABLE race_results (
                id INTEGER PRIMARY KEY,
                race_id INTEGER NOT NULL,
                race_date INTEGER NOT NULL,
                race_year INTEGER NOT NULL,
                race_name_id INTEGER NOT NULL,
                grade INTEGER NOT NULL,
                place INTEGER NOT NULL,
                surface INTEGER NOT NULL,
                distance INTEGER NOT NULL,
                turn INTEGER,
                track_condition INTEGER NOT NULL,
                weather INTEGER,
                frame_no INTEGER NOT NULL,
                horse_no INTEGER NOT NULL,
                horse_id INTEGER NOT NULL,
                sex INTEGER,
                age INTEGER,
                jockey_id INTEGER,
                weight_carried REAL,
                horse_weight INTEGER,
                weight_diff INTEGER,
                finish_order INTEGER NOT NULL,
                finish_time REAL,
                last_3f REAL,
                last_3f_rank INTEGER,
                passing_order_code INTEGER,
                running_style INTEGER,
                popularity INTEGER,
                odds REAL
            );
            """
        )
        conn.executemany(
            """
            INSERT INTO race_results (
                id, race_id, race_date, race_year, race_name_id, grade, place, surface, distance,
                turn, track_condition, weather, frame_no, horse_no, horse_id,
                sex, age, jockey_id, weight_carried, horse_weight, weight_diff,
                finish_order, finish_time, last_3f, last_3f_rank,
                passing_order_code, running_style, popularity, odds
            ) VALUES (
                ?, ?, ?, ?, ?, ?, ?, ?, ?,
                ?, ?, ?, ?, ?, ?,
                ?, ?, ?, ?, ?, ?,
                ?, ?, ?, ?,
                ?, ?, ?, ?
            );
            """,
            rows,
        )
        conn.executescript(
            """
            CREATE INDEX idx_race_id ON race_results(race_id);
            CREATE INDEX idx_race_year ON race_results(race_year DESC, finish_order ASC);
            CREATE INDEX idx_race_name_year_finish ON race_results(race_name_id, race_year DESC, finish_order ASC);
            CREATE INDEX idx_grade_year ON race_results(grade, race_year DESC);
            CREATE INDEX idx_horse_id ON race_results(horse_id);
            CREATE INDEX idx_jockey_id ON race_results(jockey_id);
            CREATE INDEX idx_conditions ON race_results(place, surface, distance, track_condition);
            """
        )
        optimize_sqlite(conn)
    finally:
        conn.close()

    return os.path.getsize(output_path)


def compute_last_3f_ranks(parsed_records: list[dict]) -> None:
    """各レース一意キー（race_id = id // 100）ごとの上がり3F順位（同タイム同順位）を事前算出する。"""
    groups: dict[int, list[dict]] = defaultdict(list)
    for rec in parsed_records:
        groups[rec["race_id"]].append(rec)

    for recs in groups.values():
        valid = sorted(
            [r for r in recs if r["last_3f"] is not None],
            key=lambda r: r["last_3f"],
        )
        prev_val: float | None = None
        current_rank = 0
        for idx, rec in enumerate(valid, start=1):
            if prev_val is None or rec["last_3f"] != prev_val:
                current_rank = idx
                prev_val = rec["last_3f"]
            rec["last_3f_rank"] = current_rank


def collect_chunk_race_stats(chunk_id: str, records: list[dict]) -> list[tuple]:
    """チャンク内の事前集計（race_name_id × grade × place 単位）を生成する。"""
    grouped: dict[tuple[int, int, int], dict] = {}
    for rec in records:
        key = (rec["race_name_id"], rec["grade"], rec["place"])
        bucket = grouped.get(key)
        if bucket is None:
            bucket = {
                "race_ids": set(),
                "record_count": 0,
                "min_year": rec["race_year"],
                "max_year": rec["race_year"],
                "min_date": rec["race_date"],
                "max_date": rec["race_date"],
            }
            grouped[key] = bucket

        bucket["race_ids"].add(rec["race_id"])
        bucket["record_count"] += 1
        if rec["race_year"] < bucket["min_year"]:
            bucket["min_year"] = rec["race_year"]
        if rec["race_year"] > bucket["max_year"]:
            bucket["max_year"] = rec["race_year"]
        if rec["race_date"] < bucket["min_date"]:
            bucket["min_date"] = rec["race_date"]
        if rec["race_date"] > bucket["max_date"]:
            bucket["max_date"] = rec["race_date"]

    rows: list[tuple] = []
    for (race_name_id, grade, place), b in sorted(grouped.items()):
        rows.append(
            (
                chunk_id,
                race_name_id,
                grade,
                place,
                len(b["race_ids"]),
                b["record_count"],
                b["min_year"],
                b["max_year"],
                b["min_date"],
                b["max_date"],
            )
        )
    return rows


def main() -> None:
    project_root = Path(__file__).resolve().parent.parent
    csv_dir = project_root / "data" / "csv"
    master_dict_path = project_root / "data" / "master_dict.json"
    out_data_dir = project_root / "public" / "data"
    chunks_dir = out_data_dir / "chunks"
    out_data_dir.mkdir(parents=True, exist_ok=True)
    chunks_dir.mkdir(parents=True, exist_ok=True)

    if len(sys.argv) > 1:
        csv_paths = [Path(arg).resolve() for arg in sys.argv[1:]]
    else:
        csv_paths = sorted(csv_dir.glob("*.csv"))
        if not csv_paths:
            raise FileNotFoundError(
                f"CSVファイルが見つかりません: {csv_dir}\n"
                "先に data/csv/ へCSVを配置するか、scripts/generate_sample_csv.py を実行してください。"
            )

    # 永続化されたマスタID辞書を読み込み、新規名称のみ末尾に採番する
    race_names, horses, jockeys = load_master_dict(master_dict_path)
    next_ids = {
        "race_names": max(race_names.values(), default=0) + 1,
        "horses": max(horses.values(), default=0) + 1,
        "jockeys": max(jockeys.values(), default=0) + 1,
    }

    def get_or_add(
        table: dict[str, int],
        counter_key: str,
        raw: str | None,
    ) -> int | None:
        val = (raw or "").strip()
        if not val:
            return None
        if val not in table:
            table[val] = next_ids[counter_key]
            next_ids[counter_key] += 1
        return table[val]

    # 重複IDポリシー: 後から読み込んだCSV優先（後勝ち）で重複排除する
    # id -> (source_index, parsed_record)
    records_by_id: dict[int, tuple[int, dict]] = {}
    overwritten_same_file = 0
    overwritten_cross_file = 0
    source_race_names: dict[int, set[str]] = defaultdict(set)
    hasher = hashlib.sha256()

    for src_idx, csv_path in enumerate(csv_paths):
        if not csv_path.exists():
            raise FileNotFoundError(f"CSVファイルが見つかりません: {csv_path}")

        hasher.update(csv_path.read_bytes())

        with csv_path.open("r", encoding="utf-8-sig", newline="") as f:
            reader = csv.DictReader(f)
            if reader.fieldnames is None:
                raise ValueError(f"CSVヘッダーが空です: {csv_path}")
            missing = [c for c in REQUIRED_CSV_COLUMNS if c not in reader.fieldnames]
            if missing:
                raise ValueError(f"{csv_path} に必須カラムが不足しています: {missing}")

            for line_no, raw in enumerate(reader, start=2):
                if all((v or "").strip() == "" for v in raw.values()):
                    continue

                record_id = parse_id_int(raw["id"], line_no, csv_path)
                race_id = record_id // 100

                race_name_str = (raw["race_name"] or "").strip()
                race_name_id = get_or_add(race_names, "race_names", race_name_str)
                if race_name_id is None:
                    raise ValueError(f"{csv_path}:{line_no} race_name が空です")

                horse_id = get_or_add(horses, "horses", raw["horse_name"])
                if horse_id is None:
                    raise ValueError(f"{csv_path}:{line_no} horse_name が空です")

                jockey_id = get_or_add(jockeys, "jockeys", raw.get("jockey"))
                sex_code, age_val = parse_sex_age(raw.get("sex_age"))

                parsed = {
                    "id": record_id,
                    "race_id": race_id,
                    "race_date": parse_date_int(raw["race_date"], line_no, csv_path),
                    "race_year": parse_req_int(raw["race_year"], "race_year", line_no, csv_path),
                    "race_name_id": race_name_id,
                    "race_name_str": race_name_str,
                    "grade": parse_enum(GRADE_MAP, raw["grade"], "grade", True, line_no, csv_path),
                    "place": parse_enum(PLACE_MAP, raw["place"], "place", True, line_no, csv_path),
                    "surface": parse_enum(SURFACE_MAP, raw["surface"], "surface", True, line_no, csv_path),
                    "distance": parse_req_int(raw["distance"], "distance", line_no, csv_path),
                    "turn": parse_enum(TURN_MAP, raw.get("turn"), "turn", False, line_no, csv_path),
                    "track_condition": parse_enum(
                        TRACK_CONDITION_MAP,
                        raw["track_condition"],
                        "track_condition",
                        True,
                        line_no,
                        csv_path,
                    ),
                    "weather": parse_enum(WEATHER_MAP, raw.get("weather"), "weather", False, line_no, csv_path),
                    "frame_no": parse_req_int(raw["frame_no"], "frame_no", line_no, csv_path),
                    "horse_no": parse_req_int(raw["horse_no"], "horse_no", line_no, csv_path),
                    "horse_id": horse_id,
                    "sex": sex_code,
                    "age": age_val,
                    "jockey_id": jockey_id,
                    "weight_carried": parse_opt_float(raw.get("weight_carried")),
                    "horse_weight": parse_opt_int(raw.get("horse_weight")),
                    "weight_diff": parse_opt_int(raw.get("weight_diff")),
                    "finish_order": parse_req_int(raw["finish_order"], "finish_order", line_no, csv_path),
                    "finish_time": parse_opt_float(raw.get("finish_time")),
                    "last_3f": parse_opt_float(raw.get("last_3f")),
                    "last_3f_rank": None,
                    "passing_order_code": encode_passing_order(raw.get("passing_order")),
                    "running_style": parse_enum(
                        RUNNING_STYLE_MAP,
                        raw.get("running_style"),
                        "running_style",
                        False,
                        line_no,
                        csv_path,
                    ),
                    "popularity": parse_opt_int(raw.get("popularity")),
                    "odds": parse_opt_float(raw.get("odds")),
                }

                prev = records_by_id.get(record_id)
                if prev is not None:
                    if prev[0] == src_idx:
                        overwritten_same_file += 1
                    else:
                        overwritten_cross_file += 1
                records_by_id[record_id] = (src_idx, parsed)

    # 全レコード横断で race_id 単位に上がり3F順位を厳密計算（複数CSV分割時も正確）
    all_records = [rec for _, rec in records_by_id.values()]
    compute_last_3f_ranks(all_records)

    # 重複排除後のレコードをソースCSV（チャンク）単位に再分配
    records_by_source: dict[int, list[dict]] = defaultdict(list)
    for src_idx, rec in records_by_id.values():
        records_by_source[src_idx].append(rec)
        source_race_names[src_idx].add(rec["race_name_str"])

    # 古いチャンクファイルを掃除
    for stale in chunks_dir.glob("*.sqlite"):
        stale.unlink()

    chunk_entries: list[dict] = []
    all_race_stats_rows: list[tuple] = []

    for src_idx, csv_path in enumerate(csv_paths):
        parsed_records = records_by_source.get(src_idx, [])
        if not parsed_records:
            continue

        # バイナリの決定論性を保つため ID 昇順で格納
        parsed_records.sort(key=lambda r: r["id"])

        years_sorted = sorted({r["race_year"] for r in parsed_records}, reverse=True)
        year_from, year_to = years_sorted[-1], years_sorted[0]
        dates = [r["race_date"] for r in parsed_records]
        min_date_str = decode_date_str(min(dates))
        max_date_str = decode_date_str(max(dates))
        race_count = len({r["race_id"] for r in parsed_records})

        base_slug = slugify_chunk_id(csv_path.stem)
        year_suffix = f"_{year_from}_{year_to}"
        chunk_id = base_slug if base_slug.endswith(year_suffix) else f"{base_slug}{year_suffix}"
        chunk_filename = f"{chunk_id}.sqlite"
        chunk_path = chunks_dir / chunk_filename

        tuples = [
            (
                r["id"],
                r["race_id"],
                r["race_date"],
                r["race_year"],
                r["race_name_id"],
                r["grade"],
                r["place"],
                r["surface"],
                r["distance"],
                r["turn"],
                r["track_condition"],
                r["weather"],
                r["frame_no"],
                r["horse_no"],
                r["horse_id"],
                r["sex"],
                r["age"],
                r["jockey_id"],
                r["weight_carried"],
                r["horse_weight"],
                r["weight_diff"],
                r["finish_order"],
                r["finish_time"],
                r["last_3f"],
                r["last_3f_rank"],
                r["passing_order_code"],
                r["running_style"],
                r["popularity"],
                r["odds"],
            )
            for r in parsed_records
        ]
        chunk_size = build_chunk_db(chunk_path, tuples)
        chunk_hash = sha256_short(chunk_path)

        all_race_stats_rows.extend(collect_chunk_race_stats(chunk_id, parsed_records))

        race_name_set = source_race_names[src_idx]
        grade_set = {r["grade"] for r in parsed_records}
        if len(race_name_set) == 1:
            label_prefix = next(iter(race_name_set))
        elif grade_set == {1}:
            label_prefix = "JRA 平地G1"
        else:
            label_prefix = csv_path.stem
        chunk_entries.append(
            {
                "id": chunk_id,
                "label": f"{label_prefix}（{year_from}〜{year_to}）",
                "file": f"data/chunks/{chunk_filename}",
                "hash": chunk_hash,
                "yearFrom": year_from,
                "yearTo": year_to,
                "years": years_sorted,
                "minDate": min_date_str,
                "maxDate": max_date_str,
                "raceCount": race_count,
                "records": len(parsed_records),
                "sizeBytes": chunk_size,
                "defaultLoad": resolve_default_load(csv_path.stem),
            }
        )

    save_master_dict(master_dict_path, race_names, horses, jockeys)

    master_path = out_data_dir / "master.sqlite"
    master_size = build_master_db(
        master_path, race_names, horses, jockeys, all_race_stats_rows
    )
    master_hash = sha256_short(master_path)

    content_hash = hasher.hexdigest()[:8]
    max_year_all = max((c["yearTo"] for c in chunk_entries), default=0)
    version = f"{max_year_all}-{content_hash}"

    manifest = {
        "version": version,
        "generatedAt": datetime.datetime.now(datetime.timezone.utc).strftime(
            "%Y-%m-%dT%H:%M:%SZ"
        ),
        "master": {
            "file": "data/master.sqlite",
            "hash": master_hash,
            "sizeBytes": master_size,
            "counts": {
                "races": len(race_names),
                "horses": len(horses),
                "jockeys": len(jockeys),
            },
        },
        "chunks": chunk_entries,
    }

    manifest_path = out_data_dir / "manifest.json"
    manifest_path.write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )

    total_records = sum(c["records"] for c in chunk_entries)
    total_bytes = master_size + sum(c["sizeBytes"] for c in chunk_entries)
    total_overwritten = overwritten_same_file + overwritten_cross_file
    print(f"Built version: {version}")
    if total_overwritten > 0:
        print(
            f"Duplicate IDs overwritten (last-write-wins): {total_overwritten} "
            f"(same-file={overwritten_same_file}, cross-file={overwritten_cross_file})"
        )
    print(f"Master Dict: {master_dict_path}")
    print(
        f"Master DB:   {master_path} ({master_size:,} bytes, hash={master_hash}) "
        f"[races={len(race_names)}, horses={len(horses)}, jockeys={len(jockeys)}, "
        f"stats_rows={len(all_race_stats_rows)}]"
    )
    for c in chunk_entries:
        print(
            f"Chunk DB:    {c['file']} ({c['sizeBytes']:,} bytes, hash={c['hash']}, "
            f"{c['records']} records, {c['raceCount']} races, defaultLoad={c['defaultLoad']})"
        )
    print(f"Manifest:    {manifest_path}")
    print(f"Total:       {total_records} records / {total_bytes:,} bytes combined SQLite")


if __name__ == "__main__":
    main()
