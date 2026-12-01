"""
Before/after comparison of the intent classifiers on the SAME hand-written test set (data/test_v6.csv).

    python compare_v6.py            (run from ai-training; writes eval/compare_v6.md and .json)

The older models know fewer intents, so every model's predictions and the expected v6 intents are
mapped to one shared, coarser label set (the v5 intents). v6 intents with no clean v5 equivalent
(ZOO_LOCATION, EXHIBIT_INFORMATION, VISITOR_SERVICES) are left out of the shared comparison and
reported separately. The defense-day model had no animal_location / out_of_scope intents: its
"navigation" is accepted for location questions and "general" for unsupported ones.
"""
import json
import os

import pandas as pd
import torch
from sklearn.metrics import accuracy_score, f1_score, precision_recall_fscore_support
from transformers import AutoModelForSequenceClassification, AutoTokenizer

MODELS = [
    ("Defense day (2026-10-17 checkpoint, 10 intents)", "models_previous_2026-10-30"),
    ("Before (v5, 2026-11-13, 12 intents)", "models"),
    ("After (v6, 20 intents)", "models_v6"),
]
V6_TO_V5 = {
    "ANIMAL_LOCATION": "animal_location", "ANIMAL_INFORMATION": "animal_info", "ANIMAL_DIET": "animal_info",
    "ANIMAL_HABITAT": "animal_info", "ANIMAL_CHARACTERISTICS": "animal_info", "TICKET_PRICE": "tickets",
    "TICKET_DISCOUNT": "tickets", "OPERATING_HOURS": "zoo_hours", "FACILITY_LOCATION": "facilities",
    "NAVIGATION": "navigation", "VISITOR_GUIDELINES": "general", "GREETINGS": "greeting",
    "GENERAL_ZOO_INQUIRY": "general", "UNKNOWN_OR_UNSUPPORTED": "out_of_scope", "EMERGENCY": "emergency",
    "EVENTS": "events", "PARKING": "parking",
}
# The defense-day model's labels for intents it didn't have
DEFENSE_EQUIV = {"animal_location": {"navigation"}, "out_of_scope": {"general"}}

test = pd.read_csv("data/test_v6.csv", dtype=str, keep_default_na=False)
shared = test[test["intent"].isin(V6_TO_V5)].reset_index(drop=True)
expected = [V6_TO_V5[i] for i in shared["intent"]]
REGRESSIONS = ["Where is the dog?", "Magkano ang tickets?", "Saan makikita ang aso?", "Nasaan yung dog?", "Magkano ang ticket?"]


def predict(path: str, texts: list[str]) -> list[tuple[str, float]]:
    tok = AutoTokenizer.from_pretrained(path)
    model = AutoModelForSequenceClassification.from_pretrained(path).eval()
    out = []
    with torch.no_grad():
        for i in range(0, len(texts), 32):
            batch = tok(texts[i:i + 32], return_tensors="pt", padding=True, truncation=True, max_length=64)
            probs = torch.softmax(model(**batch).logits, dim=1)
            conf, idx = probs.max(dim=1)
            out += [(model.config.id2label[j.item()], c.item()) for j, c in zip(idx, conf)]
    return out


rows, details = [], {}
for name, path in MODELS:
    if not os.path.exists(path):
        print(f"skip {name}: {path} missing")
        continue
    preds = predict(path, shared["text"].tolist())
    coarse = [V6_TO_V5.get(p, p) for p, _ in preds]
    if "Defense" in name:
        coarse = [e if p in DEFENSE_EQUIV.get(e, set()) else p for p, e in zip(coarse, expected)]
    labels = sorted(set(expected))
    p, r, f, _ = precision_recall_fscore_support(expected, coarse, labels=labels, average="macro", zero_division=0)
    acc = accuracy_score(expected, coarse)
    reg = {q: predict(path, [q])[0] for q in REGRESSIONS}
    rows.append({"model": name, "path": path, "accuracy": round(acc, 4), "macro_precision": round(p, 4), "macro_recall": round(r, 4),
                 "macro_f1": round(f, 4), "regressions": {q: f"{l} ({c:.2f})" for q, (l, c) in reg.items()}})
    details[name] = [{"text": t, "expected": e, "predicted": c} for t, e, c in zip(shared["text"], expected, coarse) if e != c]
    print(f"{name}: accuracy {acc:.1%}  macro P {p:.3f} R {r:.3f} F1 {f:.3f}")

os.makedirs("eval", exist_ok=True)
with open("eval/compare_v6.json", "w", encoding="utf-8") as fh:
    json.dump({"shared_test_size": len(shared), "results": rows, "errors": details}, fh, ensure_ascii=False, indent=2)

md = ["# Intent classifier: before / after on the same hand-written test set", "",
      f"{len(shared)} sentences of data/test_v6.csv whose intent exists (in some form) in every model; labels mapped to the v5 intents.", "",
      "| Model | Accuracy | Macro precision | Macro recall | Macro F1 |", "|---|---|---|---|---|"]
md += [f"| {r['model']} | {r['accuracy']:.1%} | {r['macro_precision']:.3f} | {r['macro_recall']:.3f} | {r['macro_f1']:.3f} |" for r in rows]
md += ["", "## The defense questions (raw model output)", "", "| Question | " + " | ".join(r["model"] for r in rows) + " |", "|---" * (len(rows) + 1) + "|"]
md += [f"| {q} | " + " | ".join(r["regressions"][q] for r in rows) + " |" for q in REGRESSIONS]
for name, errs in details.items():
    md += ["", f"## {name}: {len(errs)} errors", ""] + [f"- \"{e['text']}\": expected {e['expected']}, got {e['predicted']}" for e in errs]
with open("eval/compare_v6.md", "w", encoding="utf-8") as fh:
    fh.write("\n".join(md) + "\n")
print("Wrote eval/compare_v6.md")
