#!/usr/bin/env python3
"""
Keiba Lab - テスト用中間CSV生成スクリプト

実データCSVが手元にない環境でも scripts/build_db.py のパイプラインを動作確認できるよう、
ジャパンカップ過去10年分（約171レコード）の日本語CSVを生成します。

使い方:
  python3 scripts/generate_sample_csv.py [出力先CSVパス]
  # デフォルト出力: data/csv/sample_japancup.csv
"""

from __future__ import annotations

import csv
import random
import sys
from pathlib import Path

SEED = 20251124

CSV_HEADERS = [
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

RACE_EDITIONS = [
    {"year": 2016, "date": "2016-11-27", "track": "良", "weather": "晴", "runners": 17, "base_time": 145.8},
    {"year": 2017, "date": "2017-11-26", "track": "良", "weather": "晴", "runners": 17, "base_time": 143.7},
    {"year": 2018, "date": "2018-11-25", "track": "良", "weather": "晴", "runners": 16, "base_time": 141.2},
    {"year": 2019, "date": "2019-11-24", "track": "重", "weather": "雨", "runners": 16, "base_time": 146.9},
    {"year": 2020, "date": "2020-11-29", "track": "良", "weather": "晴", "runners": 16, "base_time": 143.0},
    {"year": 2021, "date": "2021-11-28", "track": "良", "weather": "晴", "runners": 18, "base_time": 144.7},
    {"year": 2022, "date": "2022-11-27", "track": "稍重", "weather": "曇", "runners": 18, "base_time": 144.4},
    {"year": 2023, "date": "2023-11-26", "track": "良", "weather": "曇", "runners": 18, "base_time": 141.8},
    {"year": 2024, "date": "2024-11-24", "track": "稍重", "weather": "小雨", "runners": 17, "base_time": 145.2},
    {"year": 2025, "date": "2025-11-30", "track": "良", "weather": "晴", "runners": 18, "base_time": 142.4},
]

HORSE_PREFIXES = [
    "アドマイヤ", "サトノ", "ダノン", "メイショウ", "トウカイ", "ディープ",
    "ロード", "ウイン", "レッド", "ブルー", "コスモ", "ヴェル", "オーロラ",
    "シャドウ", "ノーブル", "ロイヤル", "プラチナ", "ファントム", "ブレイブ",
    "ミラージュ", "クリスタル", "サンダー", "ストーム", "レジェンド", "ゴールデン",
]

HORSE_SUFFIXES = [
    "インパクト", "ブレイズ", "ソナー", "ジェイド", "リベルタ", "フォース",
    "ウィング", "シーカー", "メモリー", "クラウン", "スピリット", "アロー",
    "フラッシュ", "ランナー", "ダイヤ", "フレア", "グレイス", "ナイト",
    "エクリプス", "ハーツ", "ストライド", "オーブ", "コード", "ゼファー",
]

JOCKEYS = [
    "C.ルメール", "川田将雅", "武豊", "戸崎圭太", "横山武史", "坂井瑠星",
    "松山弘平", "鮫島克駿", "岩田望来", "M.デムーロ", "R.ムーア", "C.デムーロ",
    "福永祐一", "池添謙一", "田辺裕信", "横山典弘", "三浦皇成", "菅原明良",
    "北村友一", "西村淳也", "T.マーカンド", "J.モレイラ", "H.ドイル", "団野大成",
]

RUNNING_STYLES = ["逃げ", "先行", "差し", "追込"]


def assign_frames(num_runners: int) -> list[int]:
    counts = [1] * 8
    rem = max(0, num_runners - 8)
    for _ in range(2):
        for idx in range(7, -1, -1):
            if rem <= 0:
                break
            counts[idx] += 1
            rem -= 1
    frames: list[int] = []
    for f, c in enumerate(counts, start=1):
        frames.extend([f] * c)
    return frames[:num_runners]


def format_time(seconds: float) -> str:
    rounded = round(seconds, 1)
    minutes = int(rounded // 60)
    return f"{minutes}:{rounded - minutes * 60:04.1f}"


def generate_passing_order(style: str, num_runners: int, rng: random.Random) -> str:
    if style == "逃げ":
        c = [1, 1, rng.choice([1, 2]), rng.choice([1, 2])]
    elif style == "先行":
        s = rng.randint(2, 5)
        c = [s, s, max(2, s - rng.choice([0, 1])), max(1, s - rng.choice([0, 1]))]
    elif style == "差し":
        s = rng.randint(6, max(7, num_runners - 5))
        c = [s, s, max(5, s - 1), max(4, s - 2)]
    else:
        s = rng.randint(max(11, num_runners - 5), num_runners)
        c = [s, s, max(9, s - 1), max(8, s - 2)]
    return "-".join(str(x) for x in c)


def main() -> None:
    project_root = Path(__file__).resolve().parent.parent
    out_path = (
        Path(sys.argv[1]).resolve()
        if len(sys.argv) > 1
        else project_root / "data" / "csv" / "sample_japancup.csv"
    )
    out_path.parent.mkdir(parents=True, exist_ok=True)

    rng = random.Random(SEED)
    used_names: set[str] = set()

    def pick_name() -> str:
        while True:
            name = rng.choice(HORSE_PREFIXES) + rng.choice(HORSE_SUFFIXES)
            if name not in used_names:
                used_names.add(name)
                return name

    rows: list[list] = []
    for ed in RACE_EDITIONS:
        year = ed["year"]
        date = ed["date"]
        track = ed["track"]
        weather = ed["weather"]
        runners = ed["runners"]
        frames = assign_frames(runners)
        jockeys = rng.sample(JOCKEYS, k=runners)

        entries = []
        for idx in range(runners):
            sex = rng.choices(["牡", "牝", "セ"], weights=[64, 30, 6])[0]
            age = rng.choices([3, 4, 5, 6], weights=[25, 35, 25, 15])[0]
            style = rng.choices(RUNNING_STYLES, weights=[10, 32, 38, 20])[0]
            ability = rng.uniform(0.3, 0.95)
            entries.append(
                {
                    "frame_no": frames[idx],
                    "horse_no": idx + 1,
                    "horse_name": pick_name(),
                    "sex_age": f"{sex}{age}",
                    "jockey": jockeys[idx],
                    "weight_carried": (58.0 if year >= 2023 else 57.0)
                    - (2.0 if age == 3 else 0.0)
                    - (2.0 if sex == "牝" else 0.0),
                    "horse_weight": rng.randint(448, 526),
                    "weight_diff": rng.choice([-8, -4, -2, 0, 2, 4, 8]),
                    "style": style,
                    "pop_score": ability + rng.uniform(-0.12, 0.12),
                    "perf_score": ability + rng.gauss(0, 0.16),
                }
            )

        for pop_rank, e in enumerate(
            sorted(entries, key=lambda x: x["pop_score"], reverse=True), start=1
        ):
            e["popularity"] = pop_rank
            e["odds"] = round(1.5 + (pop_rank**1.75) * rng.uniform(0.7, 1.3), 1)

        elapsed = 0.0
        for rank, e in enumerate(
            sorted(entries, key=lambda x: x["perf_score"], reverse=True), start=1
        ):
            if rank > 1:
                elapsed += rng.choice([0.1, 0.1, 0.2, 0.3, 0.4])
            ft = round(ed["base_time"] + elapsed, 1)
            l3f = round(33.2 + (rank - 1) * 0.1 + rng.uniform(-0.3, 0.5), 1)
            rows.append(
                [
                    f"{date.replace('-', '')}_05_12_{e['horse_no']:02d}",
                    date,
                    year,
                    "ジャパンカップ",
                    "G1",
                    "東京",
                    "芝",
                    2400,
                    "左",
                    track,
                    weather,
                    e["frame_no"],
                    e["horse_no"],
                    e["horse_name"],
                    e["sex_age"],
                    e["jockey"],
                    e["weight_carried"],
                    e["horse_weight"],
                    e["weight_diff"],
                    rank,
                    ft,
                    format_time(ft),
                    l3f,
                    generate_passing_order(e["style"], runners, rng),
                    e["style"],
                    e["popularity"],
                    e["odds"],
                ]
            )

    with out_path.open("w", encoding="utf-8", newline="") as f:
        writer = csv.writer(f)
        writer.writerow(CSV_HEADERS)
        writer.writerows(rows)

    print(f"Generated sample CSV: {out_path} ({len(rows)} records)")


if __name__ == "__main__":
    main()
