"""
ZooBot intent API. Loads the fine-tuned model from ./models (fully offline once trained).

Run from the ai-training folder:
    python -m uvicorn predict_api:app --host 127.0.0.1 --port 8000
    set ZOO_MODEL_PATH=models_v6&& python -m uvicorn predict_api:app --port 8001   (try another model)
"""
import json
import os

import torch
from fastapi import FastAPI
from pydantic import BaseModel
from transformers import AutoModelForSequenceClassification, AutoTokenizer

MODEL_PATH = os.environ.get("ZOO_MODEL_PATH", "models")

tokenizer = AutoTokenizer.from_pretrained(MODEL_PATH)
model = AutoModelForSequenceClassification.from_pretrained(MODEL_PATH)
model.eval()

# Intent names come from the model config (train.py sets id2label); labels.json is the backup.
labels = {int(i): name for i, name in model.config.id2label.items()}
if all(name.startswith("LABEL_") for name in labels.values()):
    with open(f"{MODEL_PATH}/labels.json", encoding="utf-8") as file:
        labels = {int(index): name for name, index in json.load(file).items()}


def _report() -> dict | None:
    try:
        with open(f"{MODEL_PATH}/eval_report.json", encoding="utf-8") as file:
            return json.load(file)
    except FileNotFoundError:
        return None


REPORT = _report()
# Chosen by train.py on the validation split; below it the backend asks the visitor to clarify
THRESHOLD = float((REPORT or {}).get("confidence_threshold", 0.5))
MAX_LENGTH = int((REPORT or {}).get("hyperparameters", {}).get("max_length", 64))
VERSION = (REPORT or {}).get("version", "v5")

app = FastAPI()


class UserInput(BaseModel):
    text: str


@app.get("/")
def root():
    return {"message": "Manila Zoo AI API is running!", "version": VERSION, "threshold": THRESHOLD, "intents": sorted(labels.values())}


@app.get("/report")
def report():
    """Summary of the loaded model's evaluation (written by train.py), for the admin dashboard."""
    r = REPORT
    if not r:
        return {"available": False, "intents": sorted(labels.values())}
    test = r.get("test") or {}
    return {
        "available": True,
        "version": VERSION,
        "base_model": r.get("base_model"),
        "trained_at": r.get("trained_at"),
        "train_size": r.get("train_size"),
        "validation_size": r.get("validation_size"),
        "admin_examples_used": r.get("admin_examples_used", 0),
        "test_size": r.get("test_size"),
        "accuracy": r["bert"]["accuracy"],
        "macro_f1": r["bert"]["macro_f1"],
        "macro_precision": test.get("macro_precision"),
        "macro_recall": test.get("macro_recall"),
        "keyword_accuracy": (r.get("keyword_baseline") or {}).get("accuracy"),
        "threshold": THRESHOLD,
        "intents": sorted(labels.values()),
    }


@app.post("/predict")
def predict(data: UserInput):
    inputs = tokenizer(data.text, return_tensors="pt", truncation=True, max_length=MAX_LENGTH)
    with torch.no_grad():
        probs = torch.softmax(model(**inputs).logits, dim=1)[0]
    top = torch.topk(probs, k=min(3, len(labels)))
    ranked = [{"intent": labels[i.item()], "confidence": round(p.item(), 4)} for p, i in zip(top.values, top.indices)]
    return {"intent": ranked[0]["intent"], "confidence": ranked[0]["confidence"], "alternatives": ranked[1:],
            "threshold": THRESHOLD, "version": VERSION}
