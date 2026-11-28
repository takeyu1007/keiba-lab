#!/usr/bin/env python3
"""
Keiba Lab - ローカル検算専用スクリプト（work/公開禁止 JRA-VAN Data Lab との突合検証）。

※ 重要: work/公開禁止 配下の JRA-VAN データは二次配布NGのため、
本スクリプトは「生成済み data/csv/*.csv の整合性チェック（検算）」のみを行い、
JRA-VAN データをファイル出力・コピー・配信DBへ混入させることは一切行わない。

検証項目:
  - 全対象レースの収録有無・出走頭数一致
  - 馬番一致
  - 馬名一致（JRA-VAN 9文字切り詰め仕様は前方一致で許容）
  - 確定着順一致（異常コード != 0 は 99 として照合）
  - 走破タイム一致（±0.05秒以内）
  - 単勝人気一致（取消馬除く）
  - 単勝オッズ一致（±0.15以内、取消馬除く）
  - 上がり3Fタイム一致（±0.05秒以内、中止/取消除く）
  - 馬体重一致（取消/0除く）

使い方:
  python3 scripts/verify_against_local_gt.py
  python3 scripts/verify_against_local_gt.py data/csv/g1_2016_2025.csv
"""

from __future__ import annotations

import csv
import sys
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


def load_jravan_g1_gt(
    gt_path: Path, target_race_keys: set[str]
) -> dict[str, dict[int, dict]]:
    """
    対象レースキー（YYYYMMDD + 場2桁 + R2桁 = 12桁）に一致する JRA-VAN 行のみを
    メモリ上に読み込む（出力・保存は一切行わない）。
    """
    gt_by_race: dict[str, dict[int, dict]] = defaultdict(dict)
    target_years = {k[:4] for k in target_race_keys}

    with gt_path.open("rb") as f:
        header = next(csv.reader([f.readline().decode("cp932", errors="replace")]))
        for raw in f:
            # G1 (クラスコード=195) かつ対象年のみ高速事前フィルタ
            if b",195," not in raw:
                continue
            yr2 = raw[:2].decode("ascii", errors="ignore")
            if not yr2.isdigit() or f"20{yr2}" not in target_years:
                continue
            cols = next(csv.reader([raw.decode("cp932", errors="replace")]))
            if len(cols) < 49:
                continue
            d = dict(zip(header, cols))
            place = d["場所"].strip()
            pcode = PLACE_CODE_MAP.get(place)
            if not pcode:
                continue
            yr = 2000 + int(d["年"].strip())
            mo = int(d["月"].strip())
            dy = int(d["日"].strip())
            rno = int(d["レース番号"].strip())
            race_key = f"{yr:04d}{mo:02d}{dy:02d}{pcode}{rno:02d}"
            if race_key not in target_race_keys:
                continue
            hno = int(d["馬番"].strip())
            gt_by_race[race_key][hno] = d

    return gt_by_race


def is_horse_name_match(csv_name: str, jv_name: str) -> bool:
    c = csv_name.strip()
    j = jv_name.strip()
    if c == j:
        return True
    # JRA-VAN 固定幅9文字切り詰め仕様（例: ファンタスティック vs ファンタスティックムーン）を許容
    if len(j) >= 9 and c.startswith(j):
        return True
    return False


def main() -> None:
    root = Path(__file__).resolve().parent.parent
    gt_path = root / "work" / "公開禁止" / "20151219_20261123_keibadata.csv"
    csv_paths = (
        [Path(arg).resolve() for arg in sys.argv[1:]]
        if len(sys.argv) > 1
        else sorted((root / "data" / "csv").glob("*.csv"))
    )

    if not gt_path.exists():
        print(f"検算用ファイルが見つかりません（スキップ）: {gt_path}")
        sys.exit(0)

    by_race: dict[str, list[dict]] = defaultdict(list)
    for csv_path in csv_paths:
        with csv_path.open("r", encoding="utf-8-sig", newline="") as f:
            for row in csv.DictReader(f):
                by_race[row["id"][:-2]].append(row)

    gt_by_race = load_jravan_g1_gt(gt_path, set(by_race.keys()))

    diffs: dict[str, list] = defaultdict(list)
    checked_races = 0
    checked_horses = 0
    prefix_name_matches = 0

    for race_key, rows in sorted(by_race.items()):
        checked_races += 1
        rlabel = f"{rows[0]['race_date']} {rows[0]['race_name']} ({race_key})"
        gt_race = gt_by_race.get(race_key)
        if not gt_race:
            diffs["race_not_in_gt"].append(rlabel)
            continue

        if len(rows) != len(gt_race):
            diffs["runner_count"].append((rlabel, f"csv={len(rows)}", f"gt={len(gt_race)}"))

        for r in rows:
            checked_horses += 1
            hno = int(r["horse_no"])
            gt = gt_race.get(hno)
            if not gt:
                diffs["horse_no_missing"].append((rlabel, hno, r["horse_name"]))
                continue

            gt_name = gt["馬名"].strip()
            if not is_horse_name_match(r["horse_name"], gt_name):
                diffs["horse_name"].append((rlabel, hno, r["horse_name"], gt_name))
            elif r["horse_name"].strip() != gt_name:
                prefix_name_matches += 1

            # 確定着順（JRA-VAN 異常コード 1:取消, 2:発走除外, 3:競走除外, 4:中止, 5:失格 は 99。
            # 6:落馬再騎乗 / 7:降着 は完走扱いなので確定着順をそのまま採用する）
            gt_abn = gt["異常コード"].strip()
            gt_fin_raw = int(gt["確定着順"].strip()) if gt["確定着順"].strip().isdigit() else 0
            gt_fin = 99 if (gt_abn in ("1", "2", "3", "4", "5") or gt_fin_raw == 0) else gt_fin_raw
            if int(r["finish_order"]) != gt_fin:
                diffs["finish_order"].append((rlabel, hno, r["horse_name"], r["finish_order"], gt_fin))

            # 走破タイム（秒）
            gt_time_s = gt["走破タイム"].strip()
            csv_time_s = r["finish_time"].strip()
            if gt_fin < 99 and gt_time_s and gt_time_s != "0.0":
                if not csv_time_s:
                    diffs["finish_time_empty"].append((rlabel, hno, r["horse_name"], gt_time_s))
                elif abs(float(csv_time_s) - float(gt_time_s)) > 0.05:
                    diffs["finish_time"].append((rlabel, hno, r["horse_name"], csv_time_s, gt_time_s))

            # 単勝人気（取消以外）
            gt_pop = gt["人気順"].strip()
            csv_pop = r["popularity"].strip()
            if gt_pop and gt_pop != "0":
                if not csv_pop or int(csv_pop) != int(gt_pop):
                    diffs["popularity"].append((rlabel, hno, r["horse_name"], csv_pop, gt_pop))

            # 単勝オッズ（取消以外）
            gt_odds = gt["単勝オッズ"].strip()
            csv_odds = r["odds"].strip()
            if gt_odds and float(gt_odds) > 0:
                if not csv_odds or abs(float(csv_odds) - float(gt_odds)) > 0.15:
                    diffs["odds"].append((rlabel, hno, r["horse_name"], csv_odds, gt_odds))

            # 上がり3F（完走馬）
            gt_3f = gt["上がり3Fタイム"].strip()
            csv_3f = r["last_3f"].strip()
            if gt_fin < 99 and gt_3f and float(gt_3f) > 0:
                if not csv_3f or abs(float(csv_3f) - float(gt_3f)) > 0.05:
                    diffs["last_3f"].append((rlabel, hno, r["horse_name"], csv_3f, gt_3f))

            # 馬体重（出走馬）
            gt_w = gt["馬体重"].strip()
            csv_w = r["horse_weight"].strip()
            if gt_w and gt_w != "0" and gt_abn not in ("1", "2", "3"):  # 取消/除外以外
                if not csv_w or int(csv_w) != int(gt_w):
                    diffs["horse_weight"].append((rlabel, hno, r["horse_name"], csv_w, gt_w))

    total_diffs = sum(len(v) for v in diffs.values())
    target_label = ", ".join(p.name for p in csv_paths)
    print(f"=== JRA-VAN Local Ground-Truth Verification ({target_label}) ===")
    print(f"  Checked races:  {checked_races}")
    print(f"  Checked horses: {checked_horses}")
    print(f"  9-char prefix name matches (allowed): {prefix_name_matches}")
    print(f"  Total mismatches: {total_diffs}")

    for k, items in diffs.items():
        print(f"  [DIFF:{k}] {len(items)}件:")
        for sample in items[:10]:
            print(f"    {sample}")

    if total_diffs > 0:
        sys.exit(1)
    print("PERFECT VERIFICATION: 0 DIFFS ACROSS ALL RACES AND HORSES!")


if __name__ == "__main__":
    main()
