#!/usr/bin/env python3
"""
Keiba Lab - Kaggle 公開データセット（CC BY 4.0 + CC0）＋ 公開G1開催スケジュールマスターから
JRA 平地 G1（2016〜2025年）の標準中間CSV（data/csv/g1_2016_2025.csv）を生成する変換スクリプト。

データソース方針:
  - 2016年1月〜2021年7月:
      work/jra-horse-racing-dataset/19860105-20210731_race_result.csv
      (takamotoki/jra-horse-racing-dataset, CC BY 4.0)
  - 2021年8月〜2025年12月:
      work/Japan Horse Racing Data 2010-2025/keiba_results.csv + keiba_races.csv
      (Japan Horse Racing Data 2010-2025, CC0)
      ＋ data/master/g1_schedule_2021_2025.csv（公開事実情報に基づくG1日程マスター）
  ※ work/公開禁止（JRA-VAN Data Lab）は本スクリプトでは一切参照しない（検算専用）。

使い方:
  python3 scripts/build_g1_from_kaggle.py
"""

from __future__ import annotations

import csv
import re
import unicodedata
from collections import defaultdict
from pathlib import Path

PLACE_CODE_MAP = {
    "札幌": "01",
    "函館": "02",
    "福島": "03",
    "新潟": "04",
    "東京": "05",
    "中山": "06",
    "中京": "07",
    "京都": "08",
    "阪神": "09",
    "小倉": "10",
}

# Kaggle ② の略称レース名 → 正式名称マップ（2018京都JBC等の地方Jpn1は対象外として除外）
KAGGLE2_G1_NAME_MAP = {
    "フェブラリーS": "フェブラリーステークス",
    "高松宮記念": "高松宮記念",
    "大阪杯": "大阪杯",
    "桜花賞": "桜花賞",
    "皐月賞": "皐月賞",
    "天皇賞(春)": "天皇賞(春)",
    "NHKマイルカップ": "NHKマイルカップ",
    "ヴィクトリアマイル": "ヴィクトリアマイル",
    "優駿牝馬": "優駿牝馬",
    "東京優駿": "東京優駿",
    "安田記念": "安田記念",
    "宝塚記念": "宝塚記念",
    "スプリンターズS": "スプリンターズステークス",
    "秋華賞": "秋華賞",
    "菊花賞": "菊花賞",
    "天皇賞(秋)": "天皇賞(秋)",
    "エリザベス女王杯": "エリザベス女王杯",
    "マイルチャンピオンS": "マイルチャンピオンシップ",
    "ジャパンカップ": "ジャパンカップ",
    "チャンピオンズカップ": "チャンピオンズカップ",
    "阪神ジュベナイルF": "阪神ジュベナイルフィリーズ",
    "朝日フューチュリティ": "朝日杯フューチュリティステークス",
    "有馬記念": "有馬記念",
    "ホープフルステークス": "ホープフルステークス",
}

OUTPUT_COLUMNS = [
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

WEIGHT_PATTERN = re.compile(r"^(\d+)\(([+-]?\d+)\)$")

# 4文字略称（Kaggle由来）→ 正式騎手名への統一マップ（全期間で同一騎手を1IDに集約）
JOCKEY_CANONICAL_MAP = {
    "ルメール": "C.ルメール",
    "M.デム": "M.デムーロ",
    "C.デム": "C.デムーロ",
    "ムーア": "R.ムーア",
    "モレイラ": "J.モレイラ",
    "レーン": "D.レーン",
    "ボウマン": "H.ボウマン",
    "スミヨン": "C.スミヨン",
    "デットー": "L.デットーリ",
    "ビュイッ": "W.ビュイック",
    "マーフィ": "O.マーフィー",
    "マーカン": "T.マーカンド",
    "ドイル": "H.ドイル",
    "ムルザバ": "B.ムルザバエフ",
    "シュタル": "A.シュタルケ",
    "バルザロ": "M.バルザローナ",
    "ギュイヨ": "M.ギュイヨン",
    "ブノワ": "G.ブノワ",
    "キング": "R.キング",
    "マクドナ": "J.マクドナルド",
    "ピーヒュ": "R.ピーヒュレク",
    "プーシャ": "A.プーシャン",
    "ヴェロン": "M.ヴェロン",
    "ベリー": "F.ベリー",
    "ブドー": "P.ブドー",
    "ミナリク": "F.ミナリク",
    "ディー": "M.ディー",
    "ザーラ": "M.ザーラ",
    "ジェルー": "F.ジェルー",
    "ファーガ": "I.ファーガソン",
    "パリッシ": "C.パリッシュ",
    "ポルク": "D.ポルク",
    "佐々木大": "佐々木大輔",
    "石川裕紀": "石川裕紀人",
    "藤田菜七": "藤田菜七子",
    "吉村誠之": "吉村誠之助",
    "武士沢友": "武士沢友治",
    "竹之下智": "竹之下智昭",
    "藤井勘一": "藤井勘一郎",
    "御神本訓": "御神本訓史",
    "永島まな": "永島まなみ",
}


def normalize_text(raw: str | None) -> str:
    val = (raw or "").strip()
    if not val:
        return ""
    val = unicodedata.normalize("NFKC", val)
    return re.sub(r"\s+", "", val)


def canonicalize_jockey(raw: str | None) -> str:
    val = normalize_text(raw)
    return JOCKEY_CANONICAL_MAP.get(val, val)


def parse_time_to_seconds(raw: str | None) -> tuple[str, str]:
    """'1:50.1' -> ('110.1', '1:50.1')。無効・空は ('', '')。"""
    val = (raw or "").strip()
    if not val:
        return "", ""
    m = re.match(r"^(\d+):(\d{1,2})\.(\d)$", val)
    if m:
        minutes = int(m.group(1))
        seconds = int(m.group(2))
        tenths = int(m.group(3))
        total = minutes * 60 + seconds + tenths / 10.0
        time_str = f"{minutes}:{seconds:02d}.{tenths}"
        return f"{total:.1f}", time_str
    try:
        sec = float(val)
        minutes = int(sec // 60)
        rem = sec - minutes * 60
        return f"{sec:.1f}", f"{minutes}:{rem:04.1f}"
    except ValueError:
        return "", ""


def parse_finish_order(raw: str | None) -> int:
    val = (raw or "").strip()
    m = re.match(r"^(\d+)", val)
    if m:
        return int(m.group(1))
    return 99


def parse_opt_number_str(raw: str | None, is_float: bool = False) -> str:
    val = (raw or "").strip()
    if not val or val in ("計不", "---", "--", "nan", "NaN"):
        return ""
    try:
        if is_float:
            return f"{float(val):.1f}"
        return str(int(float(val)))
    except ValueError:
        return ""


def parse_kaggle1_weight(raw: str | None) -> tuple[str, str]:
    val = (raw or "").strip()
    if not val or "計不" in val:
        return "", ""
    m = WEIGHT_PATTERN.match(val)
    if m:
        return m.group(1), str(int(m.group(2)))
    if val.isdigit():
        return val, ""
    return "", ""


def infer_running_style(passing_order: str, field_size: int) -> str:
    """通過順位と出走頭数から脚質（逃げ/先行/差し/追込）を統一ルールで算出する。"""
    if not passing_order or field_size <= 0:
        return ""
    parts = [int(p) for p in passing_order.split("-") if p.isdigit()]
    if not parts:
        return ""

    first_pos = parts[0]
    avg_pos = sum(parts) / len(parts)
    ratio = avg_pos / field_size

    if first_pos == 1 or avg_pos <= 1.5:
        return "逃げ"
    if ratio <= 0.35 or (len(parts) >= 2 and parts[-1] <= 4 and ratio <= 0.45):
        return "先行"
    if ratio <= 0.72:
        return "差し"
    return "追込"


def make_record_id(race_date: str, place: str, race_no: int, horse_no: int) -> str:
    ymd = race_date.replace("-", "")
    place_code = PLACE_CODE_MAP[place]
    return f"{ymd}{place_code}{race_no:02d}{horse_no:02d}"


def extract_from_kaggle2(kaggle2_path: Path) -> list[dict]:
    """2016-01-01 〜 2021-07-31 の JRA 平地 G1 を Kaggle ② から抽出する。"""
    rows: list[dict] = []
    valid_years = {b"2016", b"2017", b"2018", b"2019", b"2020", b"2021"}

    with kaggle2_path.open("rb") as f:
        header = next(csv.reader([f.readline().decode("utf-8-sig")]))
        for raw_line in f:
            if raw_line[:4] not in valid_years:
                continue
            if b",G1," not in raw_line:
                continue
            cols = next(csv.reader([raw_line.decode("utf-8-sig")]))
            rec = dict(zip(header, cols))

            if rec["リステッド・重賞競走"].strip() != "G1":
                continue
            if rec["障害区分"].strip():
                continue

            race_date = rec["レース日付"].strip()
            if not ("2016-01-01" <= race_date <= "2021-07-31"):
                continue

            raw_race_name = rec["レース名"].strip()
            canonical_name = KAGGLE2_G1_NAME_MAP.get(raw_race_name)
            if not canonical_name:
                # 2018年京都開催の JBC 等（地方Jpn1）はスキップ
                continue

            place = rec["競馬場名"].strip()
            race_no = int(rec["レース番号"].strip())
            horse_no = int(rec["馬番"].strip())
            frame_no = int(rec["枠番"].strip())

            surface_raw = rec["芝・ダート区分"].strip()
            surface = "芝" if "芝" in surface_raw else "ダート"

            turn_raw = rec["右左回り・直線区分"].strip()
            if "左" in turn_raw:
                turn = "左"
            elif "右" in turn_raw:
                turn = "右"
            elif "直" in turn_raw:
                turn = "直線"
            else:
                turn = ""

            track_condition = rec["馬場状態1"].strip()
            weather = rec["天候"].strip()

            sex = rec["性別"].strip()
            age = rec["馬齢"].strip()
            sex_age = f"{sex}{age}" if sex and age else ""

            finish_order = parse_finish_order(rec["着順"])
            finish_time, finish_time_str = parse_time_to_seconds(rec["タイム"])
            last_3f = parse_opt_number_str(rec["上り"], is_float=True)

            corners = [
                rec[c].strip()
                for c in ("1コーナー", "2コーナー", "3コーナー", "4コーナー")
                if rec[c].strip().isdigit()
            ]
            passing_order = "-".join(corners)

            horse_weight = parse_opt_number_str(rec["馬体重"], is_float=False)
            weight_diff = parse_opt_number_str(rec["場体重増減"], is_float=False)
            weight_carried = parse_opt_number_str(rec["斤量"], is_float=True)
            popularity = parse_opt_number_str(rec["人気"], is_float=False)
            odds = parse_opt_number_str(rec["単勝"], is_float=True)

            rows.append(
                {
                    "id": make_record_id(race_date, place, race_no, horse_no),
                    "race_date": race_date,
                    "race_year": race_date[:4],
                    "race_name": canonical_name,
                    "grade": "G1",
                    "place": place,
                    "surface": surface,
                    "distance": str(int(rec["距離(m)"].strip())),
                    "turn": turn,
                    "track_condition": track_condition,
                    "weather": weather,
                    "frame_no": str(frame_no),
                    "horse_no": str(horse_no),
                    "horse_name": rec["馬名"].strip(),
                    "sex_age": sex_age,
                    "jockey": canonicalize_jockey(rec["騎手"]),
                    "weight_carried": weight_carried,
                    "horse_weight": horse_weight,
                    "weight_diff": weight_diff,
                    "finish_order": str(finish_order),
                    "finish_time": finish_time,
                    "finish_time_str": finish_time_str,
                    "last_3f": last_3f,
                    "passing_order": passing_order,
                    "running_style": "",
                    "popularity": popularity,
                    "odds": odds,
                }
            )
    return rows


def extract_from_kaggle1(
    schedule_path: Path,
    races_path: Path,
    results_path: Path,
) -> list[dict]:
    """2021-08-01 〜 2025-12-31 の JRA 平地 G1 をスケジュールマスター＋Kaggle ① から抽出する。"""
    schedule_by_rid: dict[str, dict] = {}
    with schedule_path.open("r", encoding="utf-8-sig", newline="") as f:
        for row in csv.DictReader(f):
            schedule_by_rid[row["race_id"].strip()] = row

    race_meta_by_rid: dict[str, dict] = {}
    with races_path.open("r", encoding="utf-8-sig", newline="") as f:
        for row in csv.DictReader(f):
            rid = row["race_id"].strip()
            if rid in schedule_by_rid:
                race_meta_by_rid[rid] = row

    missing_meta = set(schedule_by_rid.keys()) - set(race_meta_by_rid.keys())
    if missing_meta:
        raise ValueError(f"keiba_races.csv に存在しない race_id があります: {sorted(missing_meta)}")

    target_prefixes = {rid.encode("ascii") for rid in schedule_by_rid}
    rows: list[dict] = []

    with results_path.open("rb") as f:
        header = next(csv.reader([f.readline().decode("utf-8-sig")]))
        for raw_line in f:
            if raw_line[:12] not in target_prefixes:
                continue
            cols = next(csv.reader([raw_line.decode("utf-8-sig")]))
            rec = dict(zip(header, cols))
            rid = rec["race_id"].strip()
            sched = schedule_by_rid[rid]
            rmeta = race_meta_by_rid[rid]

            race_date = sched["race_date"].strip()
            place = sched["place"].strip()
            race_no = int(rmeta["race_number"].strip())
            horse_no = int(rec["number"].strip())
            frame_no = int(rec["frame"].strip())

            turn = rmeta["turn"].strip() or sched.get("turn", "").strip()
            track_condition = rmeta["track_condition"].strip()
            weather = rmeta["weather"].strip()

            finish_order = parse_finish_order(rec["rank"])
            finish_time, finish_time_str = parse_time_to_seconds(rec["time"])
            last_3f = parse_opt_number_str(rec["last_3f"], is_float=True)
            passing_order = rec["passing"].strip()

            horse_weight, weight_diff = parse_kaggle1_weight(rec["horse_weight"])
            weight_carried = parse_opt_number_str(rec["weight"], is_float=True)
            popularity = parse_opt_number_str(rec["popularity"], is_float=False)
            odds = parse_opt_number_str(rec["odds"], is_float=True)

            rows.append(
                {
                    "id": make_record_id(race_date, place, race_no, horse_no),
                    "race_date": race_date,
                    "race_year": race_date[:4],
                    "race_name": sched["race_name"].strip(),
                    "grade": sched["grade"].strip() or "G1",
                    "place": place,
                    "surface": sched["surface"].strip(),
                    "distance": str(int(sched["distance"].strip())),
                    "turn": turn,
                    "track_condition": track_condition,
                    "weather": weather,
                    "frame_no": str(frame_no),
                    "horse_no": str(horse_no),
                    "horse_name": rec["horse_name"].strip(),
                    "sex_age": rec["sex_age"].strip(),
                    "jockey": canonicalize_jockey(rec["jockey_name"]),
                    "weight_carried": weight_carried,
                    "horse_weight": horse_weight,
                    "weight_diff": weight_diff,
                    "finish_order": str(finish_order),
                    "finish_time": finish_time,
                    "finish_time_str": finish_time_str,
                    "last_3f": last_3f,
                    "passing_order": passing_order,
                    "running_style": "",
                    "popularity": popularity,
                    "odds": odds,
                }
            )
    return rows


def assign_running_styles(rows: list[dict]) -> None:
    """レース（race_id = id[:-2]）ごとの頭数を用いて脚質を一括算出する。"""
    by_race: dict[str, list[dict]] = defaultdict(list)
    for row in rows:
        by_race[row["id"][:-2]].append(row)

    for race_rows in by_race.values():
        # 出走取消を除いた実質頭数で比率計算
        starters = sum(
            1
            for r in race_rows
            if not (int(r["finish_order"]) >= 99 and r["popularity"] == "")
        )
        field_size = starters if starters > 0 else len(race_rows)
        for r in race_rows:
            r["running_style"] = infer_running_style(r["passing_order"], field_size)


def main() -> None:
    root = Path(__file__).resolve().parent.parent
    kaggle2_path = root / "work" / "jra-horse-racing-dataset" / "19860105-20210731_race_result.csv"
    kaggle1_dir = root / "work" / "Japan Horse Racing Data 2010-2025"
    schedule_path = root / "data" / "master" / "g1_schedule_2021_2025.csv"
    output_path = root / "data" / "csv" / "g1_2016_2025.csv"

    k2_rows = extract_from_kaggle2(kaggle2_path)
    k1_rows = extract_from_kaggle1(
        schedule_path,
        kaggle1_dir / "keiba_races.csv",
        kaggle1_dir / "keiba_results.csv",
    )

    all_rows = k2_rows + k1_rows
    assign_running_styles(all_rows)

    # 決定論的な並び順: 開催日昇順 → レースID昇順 → 着順昇順 → 馬番昇順
    all_rows.sort(
        key=lambda r: (
            r["race_date"],
            r["id"][:-2],
            int(r["finish_order"]),
            int(r["horse_no"]),
        )
    )

    output_path.parent.mkdir(parents=True, exist_ok=True)
    with output_path.open("w", encoding="utf-8", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=OUTPUT_COLUMNS)
        writer.writeheader()
        writer.writerows(all_rows)

    k2_races = len({r["id"][:-2] for r in k2_rows})
    k1_races = len({r["id"][:-2] for r in k1_rows})
    total_races = len({r["id"][:-2] for r in all_rows})
    unique_names = sorted({r["race_name"] for r in all_rows})
    print(f"Kaggle 2 (2016-01〜2021-07): {k2_races} races / {len(k2_rows)} rows")
    print(f"Kaggle 1 (2021-08〜2025-12): {k1_races} races / {len(k1_rows)} rows")
    print(f"Total output: {total_races} races / {len(all_rows)} rows / {len(unique_names)} G1 titles")
    print(f"Saved: {output_path}")


if __name__ == "__main__":
    main()
