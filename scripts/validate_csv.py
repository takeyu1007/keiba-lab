#!/usr/bin/env python3
"""
Keiba Lab - 標準中間CSV（data/csv/*.csv）の自動バリデーションスクリプト。

フォーマット・ID整合性・馬番重複・着順整合性・数値レンジ・欠損値・開催網羅性を検査する。

使い方:
  python3 scripts/validate_csv.py
  python3 scripts/validate_csv.py data/csv/g1_2016_2025.csv
"""

from __future__ import annotations

import csv
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path

REQUIRED_COLUMNS = [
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

VALID_GRADES = {"G1", "G2", "G3", "OP", "3勝", "2勝", "1勝", "未勝利", "新馬"}
VALID_PLACES = {"札幌", "函館", "福島", "新潟", "東京", "中山", "中京", "京都", "阪神", "小倉"}
VALID_SURFACES = {"芝", "ダート", "障害"}
VALID_TURNS = {"", "左", "右", "直線"}
VALID_TRACKS = {"良", "稍重", "重", "不良"}
VALID_WEATHERS = {"", "晴", "曇", "小雨", "雨", "雪"}
VALID_STYLES = {"", "逃げ", "先行", "差し", "追込"}


def validate_file(path: Path) -> list[str]:
    errors: list[str] = []
    warnings: list[str] = []
    seen_ids: set[str] = set()
    by_race: dict[str, list[tuple[int, dict]]] = defaultdict(list)
    year_races: dict[str, set[str]] = defaultdict(set)
    race_name_counts: Counter[str] = Counter()

    with path.open("r", encoding="utf-8-sig", newline="") as f:
        reader = csv.DictReader(f)
        if not reader.fieldnames:
            return [f"{path}: ヘッダーが空です"]
        missing_cols = [c for c in REQUIRED_COLUMNS if c not in reader.fieldnames]
        if missing_cols:
            return [f"{path}: 必須カラム不足 {missing_cols}"]

        total_rows = 0
        for line_no, row in enumerate(reader, start=2):
            total_rows += 1
            rid_full = row["id"].strip()
            if not re.match(r"^\d{14}$", rid_full):
                errors.append(f"{path}:{line_no} idが14桁整数ではありません: {rid_full!r}")
                continue
            if rid_full in seen_ids:
                errors.append(f"{path}:{line_no} id重複: {rid_full}")
            seen_ids.add(rid_full)

            rdate = row["race_date"].strip()
            if not re.match(r"^\d{4}-\d{2}-\d{2}$", rdate):
                errors.append(f"{path}:{line_no} race_date不正: {rdate!r}")
            elif rid_full[:8] != rdate.replace("-", ""):
                errors.append(f"{path}:{line_no} id日付({rid_full[:8]}) != race_date({rdate})")

            if row["race_year"].strip() != rdate[:4]:
                errors.append(f"{path}:{line_no} race_year不一致: {row['race_year']} vs {rdate}")

            if row["grade"].strip() not in VALID_GRADES:
                errors.append(f"{path}:{line_no} 未知のgrade: {row['grade']!r}")
            if row["place"].strip() not in VALID_PLACES:
                errors.append(f"{path}:{line_no} 未知のplace: {row['place']!r}")
            if row["surface"].strip() not in VALID_SURFACES:
                errors.append(f"{path}:{line_no} 未知のsurface: {row['surface']!r}")
            if row["turn"].strip() not in VALID_TURNS:
                errors.append(f"{path}:{line_no} 未知のturn: {row['turn']!r}")
            if row["track_condition"].strip() not in VALID_TRACKS:
                errors.append(f"{path}:{line_no} 未知のtrack_condition: {row['track_condition']!r}")
            if row["weather"].strip() not in VALID_WEATHERS:
                errors.append(f"{path}:{line_no} 未知のweather: {row['weather']!r}")
            if row["running_style"].strip() not in VALID_STYLES:
                errors.append(f"{path}:{line_no} 未知のrunning_style: {row['running_style']!r}")

            if not row["race_name"].strip():
                errors.append(f"{path}:{line_no} race_nameが空")
            if not row["horse_name"].strip():
                errors.append(f"{path}:{line_no} horse_nameが空")

            try:
                dist = int(row["distance"])
                if not (800 <= dist <= 4500):
                    errors.append(f"{path}:{line_no} distance範囲外: {dist}")
            except ValueError:
                errors.append(f"{path}:{line_no} distance数値不正: {row['distance']!r}")

            try:
                frame_no = int(row["frame_no"])
                horse_no = int(row["horse_no"])
                if not (1 <= frame_no <= 8):
                    errors.append(f"{path}:{line_no} frame_no範囲外: {frame_no}")
                if not (1 <= horse_no <= 18):
                    errors.append(f"{path}:{line_no} horse_no範囲外: {horse_no}")
                if rid_full[-2:] != f"{horse_no:02d}":
                    errors.append(f"{path}:{line_no} id末尾馬番不一致: {rid_full} vs {horse_no}")
            except ValueError:
                errors.append(f"{path}:{line_no} frame_no/horse_no不正")
                continue

            try:
                fin = int(row["finish_order"])
                if fin != 99 and not (1 <= fin <= 18):
                    errors.append(f"{path}:{line_no} finish_order範囲外: {fin}")
            except ValueError:
                errors.append(f"{path}:{line_no} finish_order不正: {row['finish_order']!r}")
                continue

            # 任意数値レンジチェック
            if row["finish_time"].strip():
                ft = float(row["finish_time"])
                if not (50.0 <= ft <= 260.0):
                    errors.append(f"{path}:{line_no} finish_time範囲外: {ft}")
            elif fin < 99:
                errors.append(f"{path}:{line_no} 完走馬なのにfinish_timeが空")

            if row["last_3f"].strip():
                l3 = float(row["last_3f"])
                if not (30.0 <= l3 <= 50.0):
                    warnings.append(f"{path}:{line_no} last_3f外れ値: {l3} ({row['horse_name']})")

            if row["odds"].strip():
                od = float(row["odds"])
                if od < 1.0:
                    errors.append(f"{path}:{line_no} odds不正: {od}")

            if row["horse_weight"].strip():
                hw = int(row["horse_weight"])
                if not (340 <= hw <= 660):
                    errors.append(f"{path}:{line_no} horse_weight範囲外: {hw}")

            race_key = rid_full[:-2]
            by_race[race_key].append((line_no, row))
            year_races[row["race_year"].strip()].add(race_key)

    # レース単位の整合性チェック（馬番重複・着順連続性）
    for race_key, entries in sorted(by_race.items()):
        race_name = entries[0][1]["race_name"]
        race_name_counts[race_name] += 1
        horse_nos = [int(r["horse_no"]) for _, r in entries]
        if len(horse_nos) != len(set(horse_nos)):
            errors.append(f"{path} race={race_key}({race_name}): 馬番重複あり")
        if sorted(horse_nos) != list(range(1, len(horse_nos) + 1)):
            warnings.append(f"{path} race={race_key}({race_name}): 馬番が1..N連番でない ({len(horse_nos)}頭)")

        fins = sorted(int(r["finish_order"]) for _, r in entries if int(r["finish_order"]) < 99)
        if not fins or fins[0] != 1:
            errors.append(f"{path} race={race_key}({race_name}): 1着が存在しません")
        else:
            # 同着（例: 1, 2, 2, 4）を許容しつつ順位飛びを検出
            expected = 1
            idx = 0
            while idx < len(fins):
                val = fins[idx]
                if val != expected:
                    errors.append(f"{path} race={race_key}({race_name}): 着順不整合 {fins}")
                    break
                tie_count = 1
                while idx + tie_count < len(fins) and fins[idx + tie_count] == val:
                    tie_count += 1
                expected += tie_count
                idx += tie_count

    print(f"=== Validate: {path} ===")
    print(f"  Total rows:  {total_rows:,}")
    print(f"  Total races: {len(by_race)} ({len(race_name_counts)} unique titles)")
    print("  Races per year:", {y: len(rs) for y, rs in sorted(year_races.items())})
    print(f"  Errors: {len(errors)} / Warnings: {len(warnings)}")
    for w in warnings[:10]:
        print(f"  [WARN] {w}")
    for e in errors[:20]:
        print(f"  [ERR]  {e}")

    return errors


def main() -> None:
    root = Path(__file__).resolve().parent.parent
    if len(sys.argv) > 1:
        paths = [Path(arg).resolve() for arg in sys.argv[1:]]
    else:
        paths = sorted((root / "data" / "csv").glob("*.csv"))

    all_errors: list[str] = []
    for p in paths:
        all_errors.extend(validate_file(p))

    if all_errors:
        sys.exit(1)
    print("ALL VALIDATION CHECKS PASSED!")


if __name__ == "__main__":
    main()
