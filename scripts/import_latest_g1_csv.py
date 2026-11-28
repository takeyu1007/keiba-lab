#!/usr/bin/env python3
"""
Keiba Lab - 追加収集CSV（例: work/latestlace.csv）を標準中間CSVフォーマットへ整形し、
data/csv/g1_2025late_2026.csv として出力する変換スクリプト。

処理内容:
  1. 途中混入した重複ヘッダー行（id == 'id'）を除去
  2. 中止(99)行等で余分な空カンマにより27列へ右ズレした行を自動検出・補正
  3. 列名・形式を標準26+1列（jockey, odds, finish_time秒換算, finish_time_str, turn, weather）へ統一
  4. レース名の全角カッコ等を正式名称へ正規化（天皇賞（春）-> 天皇賞(春) 等）
  5. 騎手名を正式表記へ統一し、通過順位から脚質（running_style）を既存と同一ルールで再算出

使い方:
  python3 scripts/import_latest_g1_csv.py
  python3 scripts/import_latest_g1_csv.py work/latestlace.csv data/csv/g1_2025late_2026.csv
"""

from __future__ import annotations

import csv
import sys
from pathlib import Path

from build_g1_from_kaggle import (
    OUTPUT_COLUMNS,
    assign_running_styles,
    canonicalize_jockey,
    make_record_id,
    parse_finish_order,
    parse_opt_number_str,
    parse_time_to_seconds,
)

PLACE_TURN_DEFAULT = {
    "東京": "左",
    "中京": "左",
    "新潟": "左",
    "中山": "右",
    "京都": "右",
    "阪神": "右",
    "札幌": "右",
    "函館": "右",
    "福島": "右",
    "小倉": "右",
}

RACE_NAME_NORMALIZE = {
    "天皇賞（春）": "天皇賞(春)",
    "天皇賞（秋）": "天皇賞(秋)",
    "フェブラリーS": "フェブラリーステークス",
    "スプリンターズS": "スプリンターズステークス",
    "マイルチャンピオンS": "マイルチャンピオンシップ",
    "阪神ジュベナイルF": "阪神ジュベナイルフィリーズ",
    "朝日フューチュリティ": "朝日杯フューチュリティステークス",
}


def normalize_race_name(raw: str) -> str:
    val = raw.strip().replace("（", "(").replace("）", ")")
    return RACE_NAME_NORMALIZE.get(val, val)


def main() -> None:
    root = Path(__file__).resolve().parent.parent
    src_path = (
        Path(sys.argv[1]).resolve()
        if len(sys.argv) > 1
        else root / "work" / "latestlace.csv"
    )
    out_path = (
        Path(sys.argv[2]).resolve()
        if len(sys.argv) > 2
        else root / "data" / "csv" / "g1_2025late_2026.csv"
    )

    rows: list[dict] = []
    skipped_headers = 0
    fixed_shifted = 0

    with src_path.open("r", encoding="utf-8-sig", newline="") as f:
        reader = csv.reader(f)
        header = next(reader, None)
        if not header:
            raise ValueError(f"CSVヘッダーが空です: {src_path}")

        expected_cols = len(header)
        for line_no, raw_cols in enumerate(reader, start=2):
            if not raw_cols or all(c.strip() == "" for c in raw_cols):
                continue
            if raw_cols[0].strip() == "id":
                skipped_headers += 1
                continue

            cols = list(raw_cols)
            # 中止行等で finish_time/margin 付近に空カンマが1個余分に入った27列行を補正
            if (
                len(cols) == expected_cols + 1
                and cols[17] == ""
                and cols[18] == ""
                and cols[19] == ""
            ):
                del cols[19]
                fixed_shifted += 1

            if len(cols) != expected_cols:
                raise ValueError(
                    f"{src_path}:{line_no} 列数が想定({expected_cols})と一致しません: {len(cols)}列 {cols}"
                )

            rec = dict(zip(header, cols))
            race_date = rec["race_date"].strip()
            place = rec["place"].strip()
            race_no = int(rec["race_no"].strip())
            horse_no = int(rec["horse_no"].strip())
            frame_no = int(rec["frame_no"].strip())
            race_name = normalize_race_name(rec["race_name"])

            surface_raw = rec["surface"].strip()
            surface = "芝" if "芝" in surface_raw else ("ダート" if "ダ" in surface_raw else surface_raw)
            turn = rec.get("turn", "").strip() or PLACE_TURN_DEFAULT.get(place, "")
            weather = rec.get("weather", "").strip()

            finish_order = parse_finish_order(rec["finish_order"])
            finish_time, finish_time_str = parse_time_to_seconds(rec["finish_time"])
            last_3f = parse_opt_number_str(rec["last_3f"], is_float=True)
            passing_order = rec["passing_order"].strip()

            jockey_raw = rec.get("jockey") or rec.get("jockey_name") or ""
            odds_raw = rec.get("odds") or rec.get("win_odds") or ""

            rows.append(
                {
                    "id": make_record_id(race_date, place, race_no, horse_no),
                    "race_date": race_date,
                    "race_year": race_date[:4],
                    "race_name": race_name,
                    "grade": rec["grade"].strip() or "G1",
                    "place": place,
                    "surface": surface,
                    "distance": str(int(rec["distance"].strip())),
                    "turn": turn,
                    "track_condition": rec["track_condition"].strip(),
                    "weather": weather,
                    "frame_no": str(frame_no),
                    "horse_no": str(horse_no),
                    "horse_name": rec["horse_name"].strip(),
                    "sex_age": rec["sex_age"].strip(),
                    "jockey": canonicalize_jockey(jockey_raw),
                    "weight_carried": parse_opt_number_str(rec["weight_carried"], is_float=True),
                    "horse_weight": parse_opt_number_str(rec["horse_weight"], is_float=False),
                    "weight_diff": parse_opt_number_str(rec["weight_diff"], is_float=False),
                    "finish_order": str(finish_order),
                    "finish_time": finish_time,
                    "finish_time_str": finish_time_str,
                    "last_3f": last_3f,
                    "passing_order": passing_order,
                    "running_style": "",
                    "popularity": parse_opt_number_str(rec["popularity"], is_float=False),
                    "odds": parse_opt_number_str(odds_raw, is_float=True),
                }
            )

    assign_running_styles(rows)
    rows.sort(
        key=lambda r: (
            r["race_date"],
            r["id"][:-2],
            int(r["finish_order"]),
            int(r["horse_no"]),
        )
    )

    out_path.parent.mkdir(parents=True, exist_ok=True)
    with out_path.open("w", encoding="utf-8", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=OUTPUT_COLUMNS)
        writer.writeheader()
        writer.writerows(rows)

    race_count = len({r["id"][:-2] for r in rows})
    print(f"Source: {src_path}")
    print(f"Skipped repeated headers: {skipped_headers}, Fixed shifted rows: {fixed_shifted}")
    print(f"Output: {out_path} ({race_count} races / {len(rows)} rows)")


if __name__ == "__main__":
    main()
