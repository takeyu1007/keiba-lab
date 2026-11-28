#!/usr/bin/env python3
"""
Keiba Lab - 実データCSV -> SQLite 変換スクリプト

仕様書「4. データベース設計」のスキーマ（race_results テーブルおよびインデックス）に
完全準拠した public/data/keiba.sqlite を CSV ファイルから生成します。

使い方:
  python3 scripts/import_csv_to_db.py
  python3 scripts/import_csv_to_db.py public/data/Japancup.csv [other.csv ...]
"""

from __future__ import annotations

import csv
import os
import sqlite3
import sys
from pathlib import Path

COLUMNS = [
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
    "finish_time_str",
    "last_3f",
    "passing_order",
    "running_style",
    "popularity",
    "odds",
]

INT_COLS = {
    "race_year",
    "distance",
    "frame_no",
    "horse_no",
    "horse_weight",
    "weight_diff",
    "finish_order",
    "popularity",
}

FLOAT_COLS = {
    "weight_carried",
    "finish_time",
    "last_3f",
    "odds",
}

NOT_NULL_COLS = {
    "id",
    "race_date",
    "race_year",
    "race_name",
    "grade",
    "place",
    "surface",
    "distance",
    "track_condition",
    "frame_no",
    "horse_no",
    "horse_name",
    "finish_order",
}


def build_schema(conn: sqlite3.Connection) -> None:
    cur = conn.cursor()
    cur.execute("DROP TABLE IF EXISTS race_results;")
    cur.execute(
        """
        CREATE TABLE race_results (
            id TEXT PRIMARY KEY,
            race_date TEXT NOT NULL,
            race_year INTEGER NOT NULL,
            race_name TEXT NOT NULL,
            grade TEXT NOT NULL,
            place TEXT NOT NULL,
            surface TEXT NOT NULL,
            distance INTEGER NOT NULL,
            turn TEXT,
            track_condition TEXT NOT NULL,
            weather TEXT,
            frame_no INTEGER NOT NULL,
            horse_no INTEGER NOT NULL,
            horse_name TEXT NOT NULL,
            sex_age TEXT,
            jockey TEXT,
            weight_carried REAL,
            horse_weight INTEGER,
            weight_diff INTEGER,
            finish_order INTEGER NOT NULL,
            finish_time REAL,
            finish_time_str TEXT,
            last_3f REAL,
            passing_order TEXT,
            running_style TEXT,
            popularity INTEGER,
            odds REAL
        );
        """
    )
    cur.execute("CREATE INDEX idx_race_year ON race_results(race_year);")
    cur.execute("CREATE INDEX idx_race_name ON race_results(race_name);")
    cur.execute("CREATE INDEX idx_horse_name ON race_results(horse_name);")
    cur.execute(
        "CREATE INDEX idx_conditions ON race_results(place, surface, distance, track_condition);"
    )
    conn.commit()


def parse_value(col: str, raw: str | None, line_no: int, path: Path):
    val = (raw or "").strip()
    if val == "":
        if col in NOT_NULL_COLS:
            raise ValueError(f"{path}:{line_no} NOT NULL カラム '{col}' が空です")
        return None
    if col in INT_COLS:
        return int(val)
    if col in FLOAT_COLS:
        return float(val)
    return val


def load_csv_rows(csv_paths: list[Path]) -> list[tuple]:
    rows: list[tuple] = []
    seen_ids: set[str] = set()

    for path in csv_paths:
        if not path.exists():
            raise FileNotFoundError(f"CSVファイルが見つかりません: {path}")

        with path.open("r", encoding="utf-8-sig", newline="") as f:
            reader = csv.DictReader(f)
            if reader.fieldnames is None:
                raise ValueError(f"CSVヘッダーが空です: {path}")

            missing = [c for c in COLUMNS if c not in reader.fieldnames]
            if missing:
                raise ValueError(f"{path} に必須カラムが不足しています: {missing}")

            for line_no, raw_row in enumerate(reader, start=2):
                # 完全空行はスキップ
                if all((v or "").strip() == "" for v in raw_row.values()):
                    continue

                parsed = tuple(
                    parse_value(col, raw_row.get(col), line_no, path)
                    for col in COLUMNS
                )
                record_id = parsed[0]
                if record_id in seen_ids:
                    raise ValueError(
                        f"{path}:{line_no} 重複IDが検出されました: {record_id}"
                    )
                seen_ids.add(record_id)
                rows.append(parsed)

    return rows


def main() -> None:
    project_root = Path(__file__).resolve().parent.parent
    output_path = project_root / "public" / "data" / "keiba.sqlite"
    output_path.parent.mkdir(parents=True, exist_ok=True)

    if len(sys.argv) > 1:
        csv_paths = [Path(arg).resolve() for arg in sys.argv[1:]]
    else:
        csv_paths = [project_root / "public" / "data" / "Japancup.csv"]

    rows = load_csv_rows(csv_paths)

    if output_path.exists():
        output_path.unlink()

    conn = sqlite3.connect(output_path)
    try:
        build_schema(conn)
        placeholders = ", ".join("?" for _ in COLUMNS)
        col_list = ", ".join(COLUMNS)
        conn.executemany(
            f"INSERT INTO race_results ({col_list}) VALUES ({placeholders});",
            rows,
        )
        conn.commit()
        conn.execute("VACUUM;")
        conn.commit()

        cur = conn.cursor()
        summary = cur.execute(
            "SELECT COUNT(*), MIN(race_year), MAX(race_year), COUNT(DISTINCT race_year) FROM race_results"
        ).fetchone()
        tracks = cur.execute(
            "SELECT track_condition, COUNT(*) FROM race_results GROUP BY track_condition ORDER BY COUNT(*) DESC"
        ).fetchall()
        styles = cur.execute(
            "SELECT COALESCE(running_style, 'NULL'), COUNT(*) FROM race_results GROUP BY running_style ORDER BY COUNT(*) DESC"
        ).fetchall()
        winners = cur.execute(
            "SELECT race_year, horse_name, jockey, finish_time_str, popularity, odds FROM race_results WHERE finish_order = 1 ORDER BY race_year DESC"
        ).fetchall()
        roi = cur.execute(
            "SELECT ROUND(SUM(CASE WHEN finish_order = 1 THEN COALESCE(odds, 0) ELSE 0 END) * 100.0 / COUNT(*), 1) FROM race_results"
        ).fetchone()[0]

        print(f"Imported from: {[str(p) for p in csv_paths]}")
        print(f"Generated DB: {output_path} ({os.path.getsize(output_path):,} bytes)")
        print(f"Total records: {summary[0]} ({summary[1]}-{summary[2]}, {summary[3]} editions)")
        print(f"Track breakdown: {tracks}")
        print(f"Style breakdown: {styles}")
        print(f"Overall Win ROI: {roi}%")
        print("Winners:")
        for w in winners:
            print(f"  {w[0]} {w[1]} ({w[2]}) {w[3]} / {w[4]}人 {w[5]}倍")
    finally:
        conn.close()


if __name__ == "__main__":
    main()
