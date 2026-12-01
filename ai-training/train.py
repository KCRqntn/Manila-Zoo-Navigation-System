"""
Fine-tune bert-base-multilingual-cased (mBERT) as the ZooBot intent classifier (v6, 20 intents),
pick the best epoch on a validation split, and evaluate it on hand-written test sets it never saw.

Run from the ai-training folder:
    python data/build_dataset_v6.py          # (re)build data/train_v6.csv from the templates
    python train.py                          # -> models_v6/  (copy to models/ to make it live)
    python train.py --output models --epochs 5
    python train.py --data-only              # show the data split and stop

Data
    data/train_v6.csv   generated + relabelled sentences  -> split 90% train / 10% validation (stratified)
    data/test_v6.csv    hand-written test sentences (never trained on, never used to choose anything)
    data/test.csv       the earlier hand-written test set, relabelled to the new intents (second test)
    Approved admin examples from the running API (--admin-api) are added to TRAIN only; old intent
    names are mapped to the new ones where the mapping is unambiguous.

Outputs (in --output)
    model.safetensors, config.json, tokenizer files   loaded by predict_api.py
    labels.json                                       intent name <-> class id
    eval_report.json / eval_report.md                 per-epoch history, accuracy, precision, recall,
                                                      F1, confusion matrices, misclassified sentences
"""
import argparse
import csv
import json
import os
import random
import shutil
import sys
import urllib.request
from collections import Counter
from datetime import datetime, timezone

import numpy as np
import pandas as pd
import torch
from datasets import Dataset
from sklearn.metrics import accuracy_score, classification_report, confusion_matrix, f1_score, precision_recall_fscore_support
from sklearn.model_selection import train_test_split
from transformers import (
    AutoModelForSequenceClassification,
    AutoTokenizer,
    DataCollatorWithPadding,
    Trainer,
    TrainingArguments,
)

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "data"))
from build_dataset_v6 import relabel  # noqa: E402  (same relabelling rules as the training data)

parser = argparse.ArgumentParser(description="Fine-tune and evaluate the ZooBot intent classifier")
parser.add_argument("--model", default="bert-base-multilingual-cased", help="Hugging Face base model")
parser.add_argument("--output", default="models_v7", help="Where to save the model and evaluation report")
parser.add_argument("--train", default="data/train_v7.csv")
parser.add_argument("--test", default="data/test_v7.csv")
parser.add_argument("--legacy-test", default="data/test.csv", help="Earlier test set (old labels), relabelled")
parser.add_argument("--epochs", type=int, default=5)
parser.add_argument("--lr", type=float, default=3e-5)
parser.add_argument("--batch-size", type=int, default=16)
parser.add_argument("--max-length", type=int, default=64)
parser.add_argument("--val-fraction", type=float, default=0.1)
parser.add_argument("--admin-api", default="http://127.0.0.1:5000/api/training/dataset")
parser.add_argument("--no-admin-data", action="store_true")
parser.add_argument("--data-only", action="store_true")
cli = parser.parse_args()

SEED = 42
random.seed(SEED)
np.random.seed(SEED)
torch.manual_seed(SEED)
os.makedirs(cli.output, exist_ok=True)

# Admin examples saved under the old 12 intents, mapped to the new ones when unambiguous
LEGACY_TO_V6 = {
    "greeting": "GREETINGS", "zoo_hours": "OPERATING_HOURS", "parking": "PARKING", "events": "EVENTS",
    "emergency": "EMERGENCY", "out_of_scope": "UNKNOWN_OR_UNSUPPORTED", "navigation": "NAVIGATION",
    "animal_location": "ANIMAL_LOCATION", "facilities": "FACILITY_LOCATION", "tickets": "TICKET_PRICE",
}


def load(path: str) -> pd.DataFrame:
    df = pd.read_csv(path, dtype=str, keep_default_na=False)
    df["text"] = df["text"].str.strip()
    df["intent"] = df["intent"].str.strip()
    df = df[df["text"] != ""]
    df = df.drop_duplicates(subset="text")
    return df.reset_index(drop=True)


full_df = load(cli.train)
test_df = load(cli.test)
labels = sorted(full_df["intent"].unique())
label2id = {l: i for i, l in enumerate(labels)}
id2label = {i: l for l, i in label2id.items()}

# The earlier hand-written test set, relabelled with the same rules (rows that don't map cleanly are left out)
legacy_rows = []
with open(cli.legacy_test, encoding="utf-8") as f:
    for r in csv.DictReader(f):
        new = relabel(r["text"].strip(), r["intent"].strip())
        if new:
            legacy_rows.append({"text": r["text"].strip(), "intent": new})
legacy_df = pd.DataFrame(legacy_rows, columns=["text", "intent"]).drop_duplicates(subset="text").reset_index(drop=True)


def load_admin_examples() -> pd.DataFrame:
    empty = pd.DataFrame(columns=["text", "intent"])
    if cli.no_admin_data:
        return empty
    try:
        with urllib.request.urlopen(cli.admin_api, timeout=10) as response:
            rows = json.load(response)
    except Exception as error:
        print(f"Admin examples skipped (could not reach {cli.admin_api}: {error})")
        return empty
    approved = [r for r in rows if r.get("is_validated")]
    out = []
    for r in approved:
        text, intent = str(r.get("question", "")).strip(), str(r.get("intent", "")).strip()
        intent = intent if intent in label2id else LEGACY_TO_V6.get(intent, "")
        if text and intent in label2id:
            out.append({"text": text, "intent": intent})
    print(f"Admin examples: {len(rows)} total, {len(approved)} approved, {len(out)} with a usable intent")
    return pd.DataFrame(out, columns=["text", "intent"])


admin_df = load_admin_examples()
full_df = pd.concat([full_df, admin_df], ignore_index=True).drop_duplicates(subset="text").reset_index(drop=True)

# Test sentences must stay unseen: drop any training sentence that matches one (case-insensitive)
held_out = set(test_df["text"].str.lower()) | set(legacy_df["text"].str.lower())
leak = full_df["text"].str.lower().isin(held_out)
if leak.any():
    print(f"Removing {int(leak.sum())} training sentences that also appear in a test set")
full_df = full_df[~leak].reset_index(drop=True)

train_df, val_df = train_test_split(full_df, test_size=cli.val_fraction, stratify=full_df["intent"], random_state=SEED)
train_df, val_df = train_df.reset_index(drop=True), val_df.reset_index(drop=True)

for name, df in (("test", test_df), ("legacy test", legacy_df)):
    missing = set(df["intent"]) - set(labels)
    if missing:
        raise SystemExit(f"{name} has intents missing from training: {missing}")

with open(f"{cli.output}/labels.json", "w", encoding="utf-8") as f:
    json.dump(label2id, f, ensure_ascii=False, indent=2)

tokenizer = AutoTokenizer.from_pretrained(cli.model)
lengths = [len(tokenizer(t)["input_ids"]) for t in full_df["text"]]
token_stats = {"mean": round(float(np.mean(lengths)), 1), "p95": int(np.percentile(lengths, 95)),
               "p99": int(np.percentile(lengths, 99)), "max": int(max(lengths)),
               "truncated_at_max_length": int(sum(l > cli.max_length for l in lengths))}

print(f"Intents ({len(labels)}): {labels}")
print(f"Train {len(train_df)} | Validation {len(val_df)} | Test {len(test_df)} | Legacy test {len(legacy_df)}")
print(f"Token lengths: {token_stats}")
print(train_df["intent"].value_counts().sort_index().to_string())
if cli.data_only:
    raise SystemExit(0)


def to_dataset(df: pd.DataFrame) -> Dataset:
    ds = Dataset.from_dict({"text": df["text"].tolist(), "label": [label2id[i] for i in df["intent"]]})
    return ds.map(lambda b: tokenizer(b["text"], truncation=True, max_length=cli.max_length), batched=True, remove_columns=["text"])


train_ds, val_ds, test_ds, legacy_ds = map(to_dataset, (train_df, val_df, test_df, legacy_df))

# Class weights (inverse frequency, mean 1) so the larger intents don't dominate the loss
counts = train_df["intent"].value_counts()
weights = torch.tensor([len(train_df) / (len(labels) * counts[l]) for l in labels], dtype=torch.float)


class WeightedTrainer(Trainer):
    def compute_loss(self, model, inputs, return_outputs=False, **kwargs):
        target = inputs.pop("labels")
        outputs = model(**inputs)
        loss = torch.nn.functional.cross_entropy(outputs.logits, target, weight=weights.to(outputs.logits.device))
        return (loss, outputs) if return_outputs else loss


def metrics(eval_pred):
    logits, y = eval_pred
    pred = np.argmax(logits, axis=1)
    return {"accuracy": accuracy_score(y, pred), "macro_f1": f1_score(y, pred, average="macro")}


model = AutoModelForSequenceClassification.from_pretrained(cli.model, num_labels=len(labels), id2label=id2label, label2id=label2id)

args = TrainingArguments(
    output_dir=f"{cli.output}/_run",
    num_train_epochs=cli.epochs,
    learning_rate=cli.lr,
    per_device_train_batch_size=cli.batch_size,
    per_device_eval_batch_size=64,
    weight_decay=0.01,
    warmup_steps=0.1,                 # transformers 5: a value below 1 is a fraction of total steps
    lr_scheduler_type="linear",
    logging_steps=25,
    eval_strategy="epoch",            # validation after every epoch...
    save_strategy="epoch",
    save_total_limit=2,
    load_best_model_at_end=True,      # ...and the best epoch on validation macro-F1 is kept
    metric_for_best_model="macro_f1",
    greater_is_better=True,
    seed=SEED,
    report_to=[],
)

trainer = WeightedTrainer(
    model=model, args=args, train_dataset=train_ds, eval_dataset=val_ds,
    processing_class=tokenizer, data_collator=DataCollatorWithPadding(tokenizer), compute_metrics=metrics,
)
started = datetime.now(timezone.utc)
train_result = trainer.train()
trained_seconds = (datetime.now(timezone.utc) - started).total_seconds()

trainer.save_model(cli.output)
tokenizer.save_pretrained(cli.output)
best_checkpoint = trainer.state.best_model_checkpoint

# Per-epoch history: training loss vs validation loss/accuracy/F1 (over/underfitting check)
history = []
train_losses = {}
for h in trainer.state.log_history:
    if "loss" in h and "epoch" in h:
        train_losses.setdefault(int(np.ceil(h["epoch"])), []).append(h["loss"])
for h in trainer.state.log_history:
    if "eval_loss" in h:
        e = int(round(h["epoch"]))
        history.append({"epoch": e, "train_loss": round(float(np.mean(train_losses.get(e, [np.nan]))), 4),
                        "val_loss": round(h["eval_loss"], 4), "val_accuracy": round(h["eval_accuracy"], 4),
                        "val_macro_f1": round(h["eval_macro_f1"], 4)})


# ─── Evaluation ──────────────────────────────────────────────────────────────

def evaluate(ds: Dataset, df: pd.DataFrame) -> dict:
    out = trainer.predict(ds)
    probs = torch.softmax(torch.tensor(out.predictions), dim=1).numpy()
    pred = [id2label[i] for i in probs.argmax(axis=1)]
    conf = probs.max(axis=1)
    y = df["intent"].tolist()
    p, r, f, _ = precision_recall_fscore_support(y, pred, labels=labels, average="macro", zero_division=0)
    pw, rw, fw, _ = precision_recall_fscore_support(y, pred, labels=labels, average="weighted", zero_division=0)
    present = sorted(set(y))
    return {
        "size": len(y),
        "accuracy": round(accuracy_score(y, pred), 4),
        "macro_precision": round(p, 4), "macro_recall": round(r, 4), "macro_f1": round(f, 4),
        "weighted_precision": round(pw, 4), "weighted_recall": round(rw, 4), "weighted_f1": round(fw, 4),
        "per_intent": {k: {m: round(v, 4) for m, v in d.items()} for k, d in
                       classification_report(y, pred, labels=present, output_dict=True, zero_division=0).items() if k in present},
        "confusion_matrix": {"labels": labels, "rows_true_cols_pred": confusion_matrix(y, pred, labels=labels).tolist()},
        "misclassified": [{"text": t, "expected": e, "predicted": q, "confidence": round(float(c), 3)}
                          for t, e, q, c in zip(df["text"], y, pred, conf) if e != q],
        "_conf": conf, "_correct": np.array([e == q for e, q in zip(y, pred)]),
    }


val_eval = evaluate(val_ds, val_df)
test_eval = evaluate(test_ds, test_df)
legacy_eval = evaluate(legacy_ds, legacy_df)


def coverage_table(ev: dict) -> list[dict]:
    """Accuracy of the answers BERT would keep at each confidence threshold, and how many it keeps."""
    rows = []
    for t in (0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9):
        keep = ev["_conf"] >= t
        rows.append({"threshold": t, "kept": round(float(keep.mean()), 4),
                     "accuracy_of_kept": round(float(ev["_correct"][keep].mean()), 4) if keep.any() else None,
                     "errors_kept": int((~ev["_correct"] & keep).sum()), "correct_rejected": int((ev["_correct"] & ~keep).sum())})
    return rows


# The confidence threshold is chosen on VALIDATION data only: the lowest threshold at which BERT's
# kept answers are at least 99% correct (0.5 if validation never drops below that).
val_cov = coverage_table(val_eval)
threshold = next((r["threshold"] for r in val_cov if r["accuracy_of_kept"] is not None and r["accuracy_of_kept"] >= 0.99), 0.5)
threshold = max(threshold, 0.5)

report = {
    "base_model": cli.model,
    "version": "v7",
    "trained_at": started.isoformat(timespec="seconds"),
    "training_seconds": round(trained_seconds),
    "device": "cuda" if torch.cuda.is_available() else "cpu",
    "best_checkpoint": best_checkpoint,
    "intents": labels,
    "train_size": len(train_df), "validation_size": len(val_df), "test_size": len(test_df), "legacy_test_size": len(legacy_df),
    "admin_examples_used": len(admin_df),
    "train_counts": {k: int(v) for k, v in counts.sort_index().items()},
    "hyperparameters": {"epochs": cli.epochs, "learning_rate": cli.lr, "batch_size": cli.batch_size, "max_length": cli.max_length,
                        "warmup": "10% of steps, linear decay", "weight_decay": 0.01, "class_weighted_loss": True,
                        "checkpoint_selection": "best validation macro-F1", "seed": SEED},
    "token_lengths": token_stats,
    "history": history,
    "confidence_threshold": threshold,
    "coverage": {"validation": val_cov, "test": coverage_table(test_eval)},
    "validation": {k: v for k, v in val_eval.items() if not k.startswith("_")},
    "test": {k: v for k, v in test_eval.items() if not k.startswith("_")},
    "legacy_test": {k: v for k, v in legacy_eval.items() if not k.startswith("_")},
    # Kept for the admin dashboard (predict_api /report), which reads report["bert"]
    "bert": {"accuracy": test_eval["accuracy"], "macro_f1": test_eval["macro_f1"]},
    "keyword_baseline": {"accuracy": None},
}
with open(f"{cli.output}/eval_report.json", "w", encoding="utf-8") as f:
    json.dump(report, f, ensure_ascii=False, indent=2)

# ─── Markdown report ─────────────────────────────────────────────────────────

short = {l: l.replace("ANIMAL_", "A_").replace("TICKET_", "T_").replace("VISITOR_", "V_").replace("_OR_UNSUPPORTED", "")
         .replace("OPERATING_", "OP_").replace("FACILITY_", "FAC_").replace("EXHIBIT_", "EX_").replace("GENERAL_ZOO_", "GEN_")
         .replace("_INFORMATION", "_INFO").replace("_CHARACTERISTICS", "_CHAR").replace("_LOCATION", "_LOC") for l in labels}


def section(title: str, ev: dict) -> list[str]:
    lines = [f"## {title} ({ev['size']} sentences)", "",
             "| Accuracy | Macro precision | Macro recall | Macro F1 | Weighted F1 |", "|---|---|---|---|---|",
             f"| {ev['accuracy']:.1%} | {ev['macro_precision']:.3f} | {ev['macro_recall']:.3f} | {ev['macro_f1']:.3f} | {ev['weighted_f1']:.3f} |",
             "", "| Intent | Precision | Recall | F1 | Sentences |", "|---|---|---|---|---|"]
    for k, r in ev["per_intent"].items():
        lines.append(f"| {k} | {r['precision']:.3f} | {r['recall']:.3f} | {r['f1-score']:.3f} | {int(r['support'])} |")
    cm = ev["confusion_matrix"]["rows_true_cols_pred"]
    lines += ["", "Confusion matrix (rows = expected, columns = predicted):", "",
              "| | " + " | ".join(short[l] for l in labels) + " |", "|---" * (len(labels) + 1) + "|"]
    for l, row in zip(labels, cm):
        if sum(row):
            lines.append(f"| **{short[l]}** | " + " | ".join(str(v) if v else "·" for v in row) + " |")
    lines += ["", f"Misclassified ({len(ev['misclassified'])}):", ""]
    lines += [f"- \"{m['text']}\": expected **{m['expected']}**, got **{m['predicted']}** ({m['confidence']:.0%})" for m in ev["misclassified"]] or ["- None"]
    return lines + [""]


md = ["# ZooBot Intent Classifier v7: Training and Evaluation", "",
      f"Model `{cli.model}` fine-tuned on {len(train_df)} sentences ({len(labels)} intents; English, Filipino, Taglish), "
      f"validated on {len(val_df)}, tested on {len(test_df)} hand-written sentences and {len(legacy_df)} sentences of the earlier test set. "
      f"Trained on {report['device'].upper()} in {round(trained_seconds / 60)} min; best checkpoint: `{best_checkpoint}`.", "",
      "## Hyperparameters", "", "| Setting | Value |", "|---|---|"]
md += [f"| {k} | {v} |" for k, v in report["hyperparameters"].items()]
md += [f"| token length (mean / p95 / p99 / max) | {token_stats['mean']} / {token_stats['p95']} / {token_stats['p99']} / {token_stats['max']} |", "",
       "## Training history (validation after every epoch)", "", "| Epoch | Train loss | Val loss | Val accuracy | Val macro F1 |", "|---|---|---|---|---|"]
md += [f"| {h['epoch']} | {h['train_loss']} | {h['val_loss']} | {h['val_accuracy']:.1%} | {h['val_macro_f1']:.3f} |" for h in history]
md += ["", f"## Confidence threshold: {threshold}", "",
       "Chosen on validation data (lowest threshold whose kept answers are ≥99% correct, minimum 0.5). Test-set figures are shown for transparency only.", "",
       "| Threshold | Test kept | Test accuracy of kept | Errors kept | Correct rejected |", "|---|---|---|---|---|"]
md += [f"| {r['threshold']} | {r['kept']:.1%} | {r['accuracy_of_kept']:.1%} | {r['errors_kept']} | {r['correct_rejected']} |" for r in report["coverage"]["test"] if r["accuracy_of_kept"] is not None]
md += [""] + section("Hand-written test set (test_v7.csv)", test_eval) + section("Earlier test set, relabelled (test.csv)", legacy_eval) + section("Validation split", val_eval)
with open(f"{cli.output}/eval_report.md", "w", encoding="utf-8") as f:
    f.write("\n".join(md) + "\n")

shutil.rmtree(f"{cli.output}/_run", ignore_errors=True)   # checkpoints are large; the best one is already saved
print("\n=== Results ===")
for name, ev in (("validation", val_eval), ("test_v7", test_eval), ("legacy test", legacy_eval)):
    print(f"{name:12} accuracy {ev['accuracy']:.1%}  macro P {ev['macro_precision']:.3f}  R {ev['macro_recall']:.3f}  F1 {ev['macro_f1']:.3f}")
print(f"Best checkpoint: {best_checkpoint}; confidence threshold {threshold}")
print(f"Report: {cli.output}/eval_report.md")
