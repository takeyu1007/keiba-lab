#!/usr/bin/env python3
"""
Keiba Lab - 中間CSV -> 軽量SQLite（master.sqlite + chunks/*.sqlite）& manifest.json ビルドスクリプト

仕様書「4. データベース設計」に従い、以下の軽量化変換を行います：
  1. id を8バイト整数（INTEGER PRIMARY KEY）へ変換
  2. 固定カテゴリ列（grade, place, surface, turn, track_condition, weather, running_style, sex）を1バイト整数コードへ変換
  3. 重複文字列（race_name, horse_name, jockey）を master.sqlite へ分離し、race_results は数値カラムのみで構成
  4. 通過順位（passing_order）をビットパック整数へ変換し、レース内上がり3F順位（last_3f_rank）を事前計算
  5. 各SQLiteの末尾で PRAGMA journal_mode = OFF; PRAGMA page_size = 4096; VACUUM; を実行
  6. 配信用マニフェスト public/data/manifest.json を出力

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


def parse_id_int(raw_id: str, line_no: int, path: Path) -> int:
    digits = re.sub(r"[^0-9]", "", raw_id.strip())
    if not digits:
        raise ValueError(f"{path}:{line_no} id から整数を生成できません: {raw_id!r}")
    return int(digits)


def parse_date_int(raw_date: str, line_no: int, path: Path) -> int:
    digits = re.sub(r"[^0-9]", "", raw_date.strip())
    if len(digits) != 8:
        raise ValueError(f"{path}:{line_no} race_date が YYYY-MM-DD 形式ではありません: {raw_date!r}")
    return int(digits)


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
        raise ValueError(f"{path}:{line_no} 未知の '{col}' 値: {val!r} (許可: {list(mapping.keys())})")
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


def slugify_chunk_id(stem: str) -> str:
    slug = re.sub(r"[^a-zA-Z0-9]+", "_", stem.lower()).strip("_")
    return slug or "chunk"


def build_master_db(
    output_path: Path,
    race_names: dict[str, int],
    horses: dict[str, int],
    jockeys: dict[str, int],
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
                id, race_date, race_year, race_name_id, grade, place, surface, distance,
                turn, track_condition, weather, frame_no, horse_no, horse_id,
                sex, age, jockey_id, weight_carried, horse_weight, weight_diff,
                finish_order, finish_time, last_3f, last_3f_rank,
                passing_order_code, running_style, popularity, odds
            ) VALUES (
                ?, ?, ?, ?, ?, ?, ?, ?,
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
            CREATE INDEX idx_race_year ON race_results(race_year DESC, finish_order ASC);
            CREATE INDEX idx_race_name_id ON race_results(race_name_id);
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
    """各レース（race_date + place + race_name_id）ごとの上がり3F順位（同タイム同順位）を事前算出する。"""
    groups: dict[tuple[int, int, int], list[dict]] = defaultdict(list)
    for rec in parsed_records:
        groups[(rec["race_date"], rec["place"], rec["race_name_id"])].append(rec)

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


def main() -> None:
    project_root = Path(__file__).resolve().parent.parent
    csv_dir = project_root / "data" / "csv"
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

    race_names: dict[str, int] = {}
    horses: dict[str, int] = {}
    jockeys: dict[str, int] = {}

    def get_or_add(table: dict[str, int], raw: str | None) -> int | None:
        val = (raw or "").strip()
        if not val:
            return None
        if val not in table:
            table[val] = len(table) + 1
        return table[val]

    seen_ids: set[int] = set()
    chunk_entries: list[dict] = []
    hasher = hashlib.sha256()

    # 古いチャンクファイルを掃除
    for stale in chunks_dir.glob("*.sqlite"):
        stale.unlink()

    for idx, csv_path in enumerate(csv_paths):
        if not csv_path.exists():
            raise FileNotFoundError(f"CSVファイルが見つかりません: {csv_path}")

        hasher.update(csv_path.read_bytes())
        parsed_records: list[dict] = []
        race_name_set: set[str] = set()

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
                if record_id in seen_ids:
                    raise ValueError(f"{csv_path}:{line_no} 重複IDが検出されました: {record_id}")
                seen_ids.add(record_id)

                race_name_str = (raw["race_name"] or "").strip()
                race_name_id = get_or_add(race_names, race_name_str)
                if race_name_id is None:
                    raise ValueError(f"{csv_path}:{line_no} race_name が空です")
                race_name_set.add(race_name_str)

                horse_id = get_or_add(horses, raw["horse_name"])
                if horse_id is None:
                    raise ValueError(f"{csv_path}:{line_no} horse_name が空です")

                jockey_id = get_or_add(jockeys, raw.get("jockey"))
                sex_code, age_val = parse_sex_age(raw.get("sex_age"))

                parsed_records.append(
                    {
                        "id": record_id,
                        "race_date": parse_date_int(raw["race_date"], line_no, csv_path),
                        "race_year": parse_req_int(raw["race_year"], "race_year", line_no, csv_path),
                        "race_name_id": race_name_id,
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
                )

        if not parsed_records:
            continue

        compute_last_3f_ranks(parsed_records)
        years = [r["race_year"] for r in parsed_records]
        year_from, year_to = min(years), max(years)

        base_slug = slugify_chunk_id(csv_path.stem)
        chunk_id = f"{base_slug}_{year_from}_{year_to}"
        chunk_filename = f"{chunk_id}.sqlite"
        chunk_path = chunks_dir / chunk_filename

        tuples = [
            (
                r["id"],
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

        label_prefix = (
            next(iter(race_name_set))
            if len(race_name_set) == 1
            else csv_path.stem
        )
        chunk_entries.append(
            {
                "id": chunk_id,
                "label": f"{label_prefix}（{year_from}〜{year_to}）",
                "file": f"data/chunks/{chunk_filename}",
                "yearFrom": year_from,
                "yearTo": year_to,
                "records": len(parsed_records),
                "sizeBytes": chunk_size,
                "defaultLoad": idx == 0 or len(csv_paths) <= 2,
            }
        )

    master_path = out_data_dir / "master.sqlite"
    master_size = build_master_db(master_path, race_names, horses, jockeys)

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
    print(f"Built version: {version}")
    print(f"Master DB: {master_path} ({master_size:,} bytes) "
          f"[races={len(race_names)}, horses={len(horses)}, jockeys={len(jockeys)}]")
    for c in chunk_entries:
        print(f"Chunk DB:  {c['file']} ({c['sizeBytes']:,} bytes, {c['records']} records)")
    print(f"Manifest:  {manifest_path}")
    print(f"Total:     {total_records} records / {total_bytes:,} bytes combined SQLite")


if __name__ == "__main__":
    main()
