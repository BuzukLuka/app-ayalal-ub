"""Бие даалт 1 — Google Form-оос татсан хариултыг (CSV) шинжилгээнд бэлтгэх.

Ажиллуулах:
    python 02_prepare_responses.py "Google Form-ийн хариулт.csv"

Гаралт (results/ хавтас):
    prepared_responses.csv  — кодоор нэрлэсэн, цэвэрлэсэн өгөгдөл + хэмжээсийн дундаж оноо (AI Studio-д оруулна)
    reliability.csv         — хэмжээс тус бүрийн Cronbach's alpha, item-total корреляц
    descriptives.csv        — хэмжээсийн дундаж, стандарт хазайлт (нийт / банк / финтек), Welch t-test
    item_stats.csv          — асуулт тус бүрийн дундаж, стандарт хазайлт
    open_ended.csv          — нээлттэй асуултын хариултууд (текст шинжилгээнд)
    cleaning_log.txt        — хэдэн бөглөлт яагаад хасагдсан
"""
import os, re, sys
import numpy as np
import pandas as pd
from scipy import stats

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "results")
CONSTRUCTS = {
    "EOU": ["EOU1", "EOU2", "EOU3", "EOU4"], "REL": ["REL1", "REL2", "REL3", "REL4"],
    "SEC": ["SEC1", "SEC2", "SEC3"], "FUN": ["FUN1", "FUN2", "FUN3"], "SUP": ["SUP1", "SUP2", "SUP3"],
    "FEE": ["FEE1", "FEE2", "FEE3"], "REC": ["REC1", "REC2", "REC3"],
    "SAT": ["SAT1", "SAT2", "SAT3"], "CI": ["CI1", "CI2", "CI3"], "WOM": ["WOM1", "WOM2", "WOM3"],
}
NAMES = {"EOU": "Хэрэглэхэд хялбар байдал", "REL": "Найдвартай ажиллагаа", "SEC": "Аюулгүй байдал, нууцлал",
         "FUN": "Үйлчилгээний хүртээмж", "SUP": "Хэрэглэгчийн дэмжлэг", "FEE": "Үнэ, ил тод байдал",
         "REC": "Гомдол барагдуулалт", "SAT": "Сэтгэл ханамж", "CI": "Үргэлжлүүлэн ашиглах хүсэл", "WOM": "Бусдад санал болгох"}
BANKS = ["Хаан банк", "Голомт банк", "ХХБ (TDB)", "Хас банк", "Төрийн банк", "М банк", "Бусад банкны апп"]
ORD = {
    "A4": ["6 сараас бага", "6 сараас 1 жил", "1–3 жил", "3 жилээс дээш"],
    "A5": ["Сард нэг удаа буюу түүнээс цөөн", "Сард хэд хэдэн удаа", "Долоо хоногт нэг удаа", "Долоо хоногт хэд хэдэн удаа", "Өдөр бүр"],
    "E1": ["18–24", "25–34", "35–44", "45–54", "55 ба түүнээс дээш"],
    "E6": ["1 сая төгрөгөөс бага", "1–2 сая төгрөг", "2–4 сая төгрөг", "4 сая төгрөгөөс дээш"],
}


def code_of(col):
    m = re.match(r"\s*([A-Z]+[0-9]*[a-z]?)\.\s", str(col))
    return m.group(1) if m else ("Timestamp" if "timestamp" in str(col).lower() or "цаг" in str(col).lower() else str(col))


def cronbach(df):
    df = df.dropna()
    k = df.shape[1]
    if k < 2 or len(df) < 3:
        return np.nan
    return k / (k - 1) * (1 - df.var(ddof=1).sum() / df.sum(axis=1).var(ddof=1))


def main(path):
    os.makedirs(OUT, exist_ok=True)
    raw = pd.read_csv(path, encoding="utf-8-sig")
    raw.columns = [code_of(c) for c in raw.columns]
    log = [f"Нийт бөглөлт: {len(raw)}"]
    df = raw.copy()
    if "CONSENT" in df:
        df = df[df["CONSENT"].notna()]; log.append(f"Зөвшөөрөл өгсөн: {len(df)}")
    if "D1" in df:  # тоглоомын туршилтын (ТЕСТ) мөрийг хасна
        n0 = len(df); df = df[~df["D1"].astype(str).str.startswith("ТЕСТ")]; log.append(f"Туршилтын (ТЕСТ) мөр хасагдсан: {n0 - len(df)}")
    df = df[df["A1"].astype(str).str.startswith("Тийм")]; log.append(f"Сүүлийн 3 сард апп ашигласан (A1 = Тийм): {len(df)}")
    likert = [c for v in CONSTRUCTS.values() for c in v] + ["ATT1"]
    for c in likert:
        if c in df:
            df[c] = pd.to_numeric(df[c], errors="coerce")
    n0 = len(df); df = df[df["ATT1"] == 2]; log.append(f"Анхаарлын шалгалт (ATT1 = 2) давсан: {len(df)} (хасагдсан {n0 - len(df)})")
    core = [c for k in ["EOU", "REL", "SEC", "FUN", "SUP", "FEE", "SAT", "CI", "WOM"] for c in CONSTRUCTS[k]]
    straight = df[core].nunique(axis=1) == 1
    n0 = len(df); df = df[~straight]; log.append(f"Бүх асуултад ижил оноо өгсөн (straight-lining) хасагдсан: {n0 - len(df)} → эцсийн түүвэр {len(df)}")

    df["GROUP"] = np.where(df["A3"].isin(BANKS), "Банк", "Финтек")
    for c, levels in ORD.items():
        if c in df:
            df[c + "_ord"] = df[c].map({v: i + 1 for i, v in enumerate(levels)})
    df["B1_problem"] = (df["B1"].astype(str) == "Тийм").astype(int)

    rel = []
    for k, items in CONSTRUCTS.items():
        sub = df[items].dropna()
        a = cronbach(sub)
        itc = [sub[i].corr(sub.drop(columns=i).sum(axis=1)) for i in items] if len(sub) > 2 else [np.nan] * len(items)
        df[k] = df[items].mean(axis=1)
        rel.append(dict(Construct=k, Name=NAMES[k], Items=len(items), N=len(sub), Cronbach_alpha=round(a, 3),
                        Min_item_total_r=round(np.nanmin(itc), 3) if len(sub) > 2 else np.nan,
                        Reliable="Тийм" if a >= 0.7 else "Үгүй"))
    pd.DataFrame(rel).to_csv(os.path.join(OUT, "reliability.csv"), index=False, encoding="utf-8-sig")

    desc = []
    for k in CONSTRUCTS:
        b, f = df.loc[df.GROUP == "Банк", k].dropna(), df.loc[df.GROUP == "Финтек", k].dropna()
        t, p = stats.ttest_ind(b, f, equal_var=False) if len(b) > 1 and len(f) > 1 else (np.nan, np.nan)
        desc.append(dict(Construct=k, Name=NAMES[k], N=df[k].notna().sum(), Mean=round(df[k].mean(), 2), SD=round(df[k].std(), 2),
                         Bank_mean=round(b.mean(), 2), Fintech_mean=round(f.mean(), 2), Welch_t=round(t, 2), p_value=round(p, 4)))
    pd.DataFrame(desc).to_csv(os.path.join(OUT, "descriptives.csv"), index=False, encoding="utf-8-sig")
    df[likert].agg(["count", "mean", "std"]).T.round(2).to_csv(os.path.join(OUT, "item_stats.csv"), encoding="utf-8-sig")

    opn = [c for c in ["D1", "D2", "D3", "D4", "D5", "D6"] if c in df]
    df[["A3", "GROUP"] + opn].to_csv(os.path.join(OUT, "open_ended.csv"), index=False, encoding="utf-8-sig")

    df["ID"] = [f"R{i:04d}" for i in range(1, len(df) + 1)]
    keep = (["ID", "GROUP", "A3", "A4_ord", "A5_ord", "B1_problem", "E1_ord", "E2", "E3", "E4", "E5", "E6_ord"]
            + [c for v in CONSTRUCTS.values() for c in v] + list(CONSTRUCTS))
    df[[c for c in keep if c in df]].to_csv(os.path.join(OUT, "prepared_responses.csv"), index=False, encoding="utf-8")
    log.append(f"Банк: {(df.GROUP == 'Банк').sum()}, Финтек: {(df.GROUP == 'Финтек').sum()}")
    open(os.path.join(OUT, "cleaning_log.txt"), "w", encoding="utf-8").write("\n".join(log))
    print("\n".join(log)); print(pd.DataFrame(rel)[["Construct", "Cronbach_alpha"]].to_string(index=False))


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, "responses.csv"))
