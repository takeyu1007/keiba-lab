#!/usr/bin/env python3
"""
Keiba Lab - Phase 1 / Step 1-A テスト用SQLiteデータベース生成スクリプト

仕様書「4. データベース設計」のスキーマ（race_resultsテーブルおよびインデックス）に完全準拠した
public/data/keiba.sqlite を生成します。
ジャパンカップ過去10年分（2016〜2025年、約172レコード）のリアルなダミーデータを投入します。
"""

from __future__ import annotations

import os
import random
import sqlite3
from pathlib import Path

SEED = 20251124

# 開催年ごとのレース条件（東京 芝2400m 左回り、馬場・天候にバリエーションを持たせる）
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

# 複数年出走する常連馬（検索・比較テストで複数レコードがヒットしやすいように配置）
RECURRING_HORSES = [
    ("アルカディアキング", "牡", 2016, [2016, 2017, 2018], "先行", 502, 0.92),
    ("シルヴァーミスト", "牝", 2016, [2016, 2017], "差し", 464, 0.88),
    ("クロノヴァリアント", "牡", 2017, [2017, 2018, 2019], "逃げ", 516, 0.78),
    ("ルミナスベル", "牝", 2018, [2018, 2019, 2020], "差し", 472, 0.95),
    ("グランディオーソ", "牡", 2019, [2019, 2020, 2021], "先行", 498, 0.90),
    ("ステラヴェローチェス", "牡", 2020, [2020, 2021, 2022], "追込", 488, 0.80),
    ("エターナルクラウン", "牡", 2021, [2021, 2022, 2023], "先行", 506, 0.94),
    ("ソレイユドール", "牝", 2022, [2022, 2023, 2024], "差し", 468, 0.91),
    ("ヴァルキリーロード", "牝", 2023, [2023, 2024, 2025], "先行", 476, 0.96),
    ("アストラルドライブ", "牡", 2023, [2023, 2024, 2025], "差し", 494, 0.93),
    ("テンペストノヴァ", "牡", 2024, [2024, 2025], "逃げ", 510, 0.82),
    ("セレスティアルスター", "牝", 2024, [2024, 2025], "追込", 458, 0.87),
]

HORSE_PREFIXES = [
    "アドマイヤ", "サトノ", "ダノン", "メイショウ", "トウカイ", "ディープ",
    "ロード", "ウイン", "レッド", "ブルー", "コスモ", "ヴェル", "オーロラ",
    "シャドウ", "ノーブル", "ロイヤル", "プラチナ", "ファントム", "ブレイブ",
    "ミラージュ", "クリスタル", "サンダー", "ストーム", "レジェンド", "ゴールデン",
    "ミスティック", "エンペラー", "カオス", "ネオ", "オリオン", "ペガサス",
]

HORSE_SUFFIXES = [
    "インパクト", "ブレイズ", "ソナー", "ジェイド", "リベルタ", "フォース",
    "ウィング", "シーカー", "メモリー", "クラウン", "スピリット", "アロー",
    "フラッシュ", "ランナー", "ダイヤ", "フレア", "グレイス", "ナイト",
    "エクリプス", "ハーツ", "ストライド", "オーブ", "ファンタジー", "コード",
    "ライズ", "パルサー", "ヴィクトリー", "エンブレム", "ゼファー", "テンペスト",
]

JOCKEYS = [
    "C.ルメール", "川田将雅", "武豊", "戸崎圭太", "横山武史", "坂井瑠星",
    "松山弘平", "鮫島克駿", "岩田望来", "M.デムーロ", "R.ムーア", "C.デムーロ",
    "福永祐一", "池添謙一", "田辺裕信", "横山典弘", "三浦皇成", "菅原明良",
    "北村友一", "西村淳也", "T.マーカンド", "J.モレイラ", "H.ドイル", "団野大成",
]

RUNNING_STYLES = ["逃げ", "先行", "差し", "追込"]


def assign_frames(num_runners: int) -> list[int]:
    """JRAのルールに基づき出走頭数に応じた1〜8枠の割り当てリストを返す。"""
    if num_runners <= 8:
        return list(range(1, num_runners + 1))
    counts = [1] * 8
    rem = num_runners - 8
    # まず全枠2頭になるまで外枠（8枠）から順に2頭目を配分
    for idx in range(7, -1, -1):
        if rem <= 0:
            break
        counts[idx] += 1
        rem -= 1
    # 17頭以上は外枠（8枠）から3頭目を配分
    for idx in range(7, -1, -1):
        if rem <= 0:
            break
        counts[idx] += 1
        rem -= 1

    frames: list[int] = []
    for frame_no, count in enumerate(counts, start=1):
        frames.extend([frame_no] * count)
    return frames


def format_time(seconds: float) -> str:
    """秒数を M:SS.t 形式の文字列へ変換する。"""
    rounded = round(seconds, 1)
    minutes = int(rounded // 60)
    secs = rounded - minutes * 60
    return f"{minutes}:{secs:04.1f}"


def generate_passing_order(style: str, num_runners: int, rng: random.Random) -> str:
    """脚質と整合する4コーナー通過順位文字列（例: 4-4-3-3）を生成する。"""
    if style == "逃げ":
        start = rng.randint(1, 2)
        c2 = max(1, min(3, start + rng.choice([0, 0, 1, -1])))
        c3 = max(1, min(3, c2 + rng.choice([0, 0, 1])))
        c4 = max(1, min(4, c3 + rng.choice([0, 0, 1])))
    elif style == "先行":
        start = rng.randint(2, 5)
        c2 = max(2, min(6, start + rng.choice([-1, 0, 0, 1])))
        c3 = max(2, min(6, c2 + rng.choice([-1, 0, 0, 1])))
        c4 = max(1, min(6, c3 + rng.choice([-1, 0, 1])))
    elif style == "差し":
        mid_low = max(6, num_runners // 3 + 1)
        mid_high = min(num_runners - 3, (num_runners * 2) // 3 + 1)
        start = rng.randint(mid_low, mid_high)
        c2 = max(5, min(num_runners - 2, start + rng.choice([-1, 0, 0, 1])))
        c3 = max(5, min(num_runners - 2, c2 + rng.choice([-2, -1, 0, 0])))
        c4 = max(4, min(num_runners - 2, c3 + rng.choice([-2, -1, 0])))
    else:  # 追込
        start = rng.randint(max(11, num_runners - 5), num_runners)
        c2 = max(10, min(num_runners, start + rng.choice([-1, 0, 0, 1])))
        c3 = max(9, min(num_runners, c2 + rng.choice([-2, -1, 0])))
        c4 = max(8, min(num_runners, c3 + rng.choice([-2, -1, 0])))
    return f"{start}-{c2}-{c3}-{c4}"


def calc_weight_carried(sex: str, age: int, year: int) -> float:
    """ジャパンカップ（定量戦）の標準斤量を算出する。"""
    # 2023年以降はJRAの斤量改定により古馬牡58kg基準
    base = 58.0 if year >= 2023 else 57.0
    if age == 3:
        base -= 2.0
    if sex == "牝":
        base -= 2.0
    return base


def build_schema(conn: sqlite3.Connection) -> None:
    """仕様書「4. データベース設計」に完全準拠したテーブル・インデックスを作成する。"""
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


def generate_data(conn: sqlite3.Connection) -> int:
    rng = random.Random(SEED)
    used_names = {h[0] for h in RECURRING_HORSES}

    def pick_unique_name() -> str:
        while True:
            name = rng.choice(HORSE_PREFIXES) + rng.choice(HORSE_SUFFIXES)
            if name not in used_names:
                used_names.add(name)
                return name

    rows: list[tuple] = []

    for ed in RACE_EDITIONS:
        year = ed["year"]
        date = ed["date"]
        track = ed["track"]
        weather = ed["weather"]
        num_runners = ed["runners"]
        base_time = ed["base_time"]

        frames = assign_frames(num_runners)
        horse_nos = list(range(1, num_runners + 1))

        # この年の出走馬リストを構築（常連馬 + 新規馬）
        entries: list[dict] = []
        for name, sex, debut_year, years, style, base_w, ability in RECURRING_HORSES:
            if year in years:
                age = 3 + (year - debut_year)
                entries.append(
                    {
                        "horse_name": name,
                        "sex": sex,
                        "age": age,
                        "style": style,
                        "base_weight": base_w,
                        "ability": ability + rng.uniform(-0.08, 0.08),
                    }
                )

        while len(entries) < num_runners:
            sex = rng.choices(["牡", "牝", "セ"], weights=[64, 30, 6])[0]
            age = rng.choices([3, 4, 5, 6, 7], weights=[22, 34, 26, 12, 6])[0]
            style = rng.choices(RUNNING_STYLES, weights=[10, 32, 38, 20])[0]
            base_w = rng.randint(446, 534) if sex != "牝" else rng.randint(436, 496)
            entries.append(
                {
                    "horse_name": pick_unique_name(),
                    "sex": sex,
                    "age": age,
                    "style": style,
                    "base_weight": base_w,
                    "ability": rng.uniform(0.30, 0.95),
                }
            )

        rng.shuffle(entries)
        jockeys = rng.sample(JOCKEYS, k=num_runners)

        # 馬番・枠番・騎手を割り当て、人気スコアと実走パフォーマンススコアを計算
        # 東京2400mらしく内枠・先行/差しにわずかな傾向を与えつつ波乱も起こす
        for idx, entry in enumerate(entries):
            horse_no = horse_nos[idx]
            frame_no = frames[idx]
            entry["horse_no"] = horse_no
            entry["frame_no"] = frame_no
            entry["jockey"] = jockeys[idx]

            # 人気スコア（能力値 + ノイズ）
            entry["pop_score"] = entry["ability"] + rng.uniform(-0.14, 0.14)

            # 実走スコア（能力 + 枠順効果 + 脚質/馬場相性 + 当日ブレ）
            frame_bonus = 0.055 if frame_no <= 3 else (0.015 if frame_no <= 6 else -0.035)
            style_bonus = 0.0
            if track == "良" and entry["style"] in ("先行", "差し"):
                style_bonus = 0.035
            elif track in ("稍重", "重", "不良") and entry["style"] in ("逃げ", "先行"):
                style_bonus = 0.045
            # 特定の年は穴馬が激走するバリエーションを作る（単勝回収率テスト用）
            upset_noise = rng.gauss(0, 0.20 if year in (2019, 2022, 2024) else 0.14)
            entry["perf_score"] = entry["ability"] + frame_bonus + style_bonus + upset_noise

        # 人気とオッズの決定
        pop_sorted = sorted(entries, key=lambda x: x["pop_score"], reverse=True)
        # リアルな単勝オッズ曲線（1番人気 1.7〜3.8倍 〜 18番人気 150〜320倍）
        odds_templates = [
            (1.7, 3.6), (3.7, 6.2), (5.5, 9.5), (8.0, 14.5), (11.0, 19.5),
            (15.0, 27.0), (20.0, 36.0), (26.0, 48.0), (35.0, 65.0), (48.0, 88.0),
            (62.0, 115.0), (80.0, 145.0), (105.0, 185.0), (130.0, 220.0),
            (160.0, 260.0), (190.0, 310.0), (220.0, 360.0), (260.0, 420.0),
        ]
        prev_odds = 1.4
        for pop_rank, entry in enumerate(pop_sorted, start=1):
            low, high = odds_templates[min(pop_rank - 1, len(odds_templates) - 1)]
            raw_odds = max(prev_odds + rng.uniform(0.2, 1.5), rng.uniform(low, high))
            odds_val = round(raw_odds, 1)
            prev_odds = odds_val
            entry["popularity"] = pop_rank
            entry["odds"] = odds_val

        # 2021年のみ1頭を競走中止（finish_order = 99）にして異常値ハンドリングもテスト可能にする
        dnf_horse_no = horse_nos[-1] if year == 2021 else None

        active_entries = [e for e in entries if e["horse_no"] != dnf_horse_no]
        dnf_entries = [e for e in entries if e["horse_no"] == dnf_horse_no]

        active_entries.sort(key=lambda x: x["perf_score"], reverse=True)

        # 着順・走破タイム・上がり3F・通過順を付与
        cumulative_gap = 0.0
        for rank, entry in enumerate(active_entries, start=1):
            if rank == 1:
                finish_time = round(base_time, 1)
            else:
                gap = rng.choices(
                    [0.0, 0.1, 0.2, 0.3, 0.5, 0.8],
                    weights=[12, 30, 28, 16, 10, 4],
                )[0]
                if rank == 2 and gap == 0.0:
                    gap = 0.1
                cumulative_gap += gap
                finish_time = round(base_time + cumulative_gap, 1)

            # 上がり3Fは馬場状態・脚質・着順に応じてリアルに設定
            track_3f_base = 33.4 if track == "良" else (34.4 if track == "稍重" else 35.6)
            style_3f_adj = {"逃げ": 1.1, "先行": 0.4, "差し": -0.35, "追込": -0.55}[entry["style"]]
            rank_3f_adj = (rank - 1) * 0.09
            last_3f = round(
                max(32.3, track_3f_base + style_3f_adj + rank_3f_adj + rng.uniform(-0.45, 0.55)),
                1,
            )

            entry["finish_order"] = rank
            entry["finish_time"] = finish_time
            entry["finish_time_str"] = format_time(finish_time)
            entry["last_3f"] = last_3f
            entry["passing_order"] = generate_passing_order(entry["style"], num_runners, rng)

        for entry in dnf_entries:
            entry["finish_order"] = 99
            entry["finish_time"] = None
            entry["finish_time_str"] = None
            entry["last_3f"] = None
            entry["passing_order"] = None

        # 挿入用タプル作成（id = YYYYMMDD_05_12_HH : 05=東京, 12=12R想定）
        date_compact = date.replace("-", "")
        for entry in entries:
            horse_no = entry["horse_no"]
            record_id = f"{date_compact}_05_12_{horse_no:02d}"
            weight_diff = rng.choice([-12, -8, -6, -4, -2, 0, 0, 2, 4, 6, 8, 10])
            horse_weight = entry["base_weight"] + weight_diff
            weight_carried = calc_weight_carried(entry["sex"], entry["age"], year)
            sex_age = f"{entry['sex']}{entry['age']}"

            rows.append(
                (
                    record_id,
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
                    entry["frame_no"],
                    horse_no,
                    entry["horse_name"],
                    sex_age,
                    entry["jockey"],
                    weight_carried,
                    horse_weight,
                    weight_diff,
                    entry["finish_order"],
                    entry["finish_time"],
                    entry["finish_time_str"],
                    entry["last_3f"],
                    entry["passing_order"],
                    entry["style"],
                    entry["popularity"],
                    entry["odds"],
                )
            )

    conn.executemany(
        """
        INSERT INTO race_results (
            id, race_date, race_year, race_name, grade, place, surface, distance,
            turn, track_condition, weather, frame_no, horse_no, horse_name,
            sex_age, jockey, weight_carried, horse_weight, weight_diff,
            finish_order, finish_time, finish_time_str, last_3f, passing_order,
            running_style, popularity, odds
        ) VALUES (
            ?, ?, ?, ?, ?, ?, ?, ?,
            ?, ?, ?, ?, ?, ?,
            ?, ?, ?, ?, ?,
            ?, ?, ?, ?, ?,
            ?, ?, ?
        );
        """,
        rows,
    )
    conn.commit()
    return len(rows)


def main() -> None:
    project_root = Path(__file__).resolve().parent.parent
    output_path = project_root / "public" / "data" / "keiba.sqlite"
    output_path.parent.mkdir(parents=True, exist_ok=True)

    if output_path.exists():
        output_path.unlink()

    conn = sqlite3.connect(output_path)
    try:
        build_schema(conn)
        count = generate_data(conn)
        # SQLite ファイルサイズを最適化
        conn.execute("VACUUM;")
        conn.commit()

        # 検証用サマリー出力
        cur = conn.cursor()
        years = cur.execute(
            "SELECT MIN(race_year), MAX(race_year), COUNT(DISTINCT race_year) FROM race_results"
        ).fetchone()
        tracks = cur.execute(
            "SELECT track_condition, COUNT(*) FROM race_results GROUP BY track_condition"
        ).fetchall()
        styles = cur.execute(
            "SELECT running_style, COUNT(*) FROM race_results GROUP BY running_style"
        ).fetchall()
        roi = cur.execute(
            "SELECT ROUND(SUM(CASE WHEN finish_order = 1 THEN odds ELSE 0 END) * 100.0 / COUNT(*), 1) FROM race_results"
        ).fetchone()[0]

        print(f"Generated: {output_path} ({os.path.getsize(output_path):,} bytes)")
        print(f"Total records: {count} ({years[0]}-{years[1]}, {years[2]} editions)")
        print(f"Track breakdown: {tracks}")
        print(f"Style breakdown: {styles}")
        print(f"Overall Win ROI: {roi}%")
    finally:
        conn.close()


if __name__ == "__main__":
    main()
