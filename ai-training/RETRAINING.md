# Retraining the ZooBot intent classifier (v7)

ZooBot's intent classifier is `bert-base-multilingual-cased` (mBERT), fine-tuned on Manila Zoo
visitor questions in English, Filipino and Taglish. It predicts one of 22 intents; the Express API
(`artifacts/api-server/src/routes/chat.ts`) then extracts the entities and retrieves the answer from
the database for that intent only.

All commands run from the `ai-training` folder with the project's Python environment
(`..\..\.venv\Scripts\python.exe` on this machine). Training runs on the CPU; about an hour for
5 epochs on ~4,300 sentences on an i5-1235U.

## 1. Add or change training sentences

* **Templates and entity lists**: `data/build_dataset_v6.py`. Each intent has templates such as
  `"Where is the {a}?"`; slots are filled with animals, exhibits, facilities, visitor groups.
  To teach a new animal or facility name, add it to the slot lists (`ZOO_ANIMALS_EN`, `ANIMALS_FIL`,
  `FACILITIES_EN`, ...). Keep animals the zoo does NOT have in the lists too, so the model learns the
  question, not the animal.
* **Confusing pairs**: add near-identical sentences with different intents to `CONTRAST`
  (e.g. `"Magkano ang ticket bukas?"` → TICKET_PRICE next to `"Bukas ba ang zoo bukas?"` → OPERATING_HOURS).
* **Admin examples**: approved examples added on the admin *Chatbot Configuration* page are downloaded
  automatically by `train.py` from the running API (`--admin-api`) and used for training only.
  Use the v6 intent names (old names like `tickets` are mapped when unambiguous).
* **Never** copy a sentence from `data/test_v7.csv` into training; `train.py` removes any overlap so
  the test score stays honest. Add new test sentences there by hand when you find a failure.

Then rebuild the dataset:

```
python data/build_dataset_v6.py                # writes data/train_v7.csv
```

## 2. Train

```
python train.py --data-only                  # check the split and class counts first
python train.py --output models_v7           # train; ~1 hour on CPU
```

Options: `--epochs 5 --lr 3e-5 --batch-size 16 --max-length 64 --val-fraction 0.1`, `--no-admin-data`.

What train.py does:

1. Splits `data/train_v6.csv` (+ admin examples) 90/10 into train and validation, stratified by intent.
2. Fine-tunes mBERT with a class-weighted loss (so smaller intents count as much as larger ones),
   linear learning-rate decay with 10% warm-up, weight decay 0.01.
3. Evaluates on the validation split after every epoch and keeps the epoch with the best validation
   macro-F1 (checkpoint selection never looks at the test sets).
4. Chooses the confidence threshold on the validation split (lowest threshold whose kept answers are
   ≥99% correct, minimum 0.5) and stores it in `eval_report.json`; the AI service sends it to the API.
5. Evaluates on the hand-written test set `data/test_v7.csv` and on the earlier test set
   `data/test.csv` (relabelled), and writes `eval_report.md` / `eval_report.json`: per-epoch history,
   accuracy, macro precision/recall/F1, per-intent scores, confusion matrices, every misclassified sentence.

Check the training history table: if validation loss rises while training loss keeps falling, the
model is overfitting (use fewer epochs); if both stay high, it is underfitting (more data or epochs).

## 3. Compare with the model in use

```
python compare_v6.py                         # defense-day, v5 and v6 models on the same test sentences
```

## 4. Try the new model without replacing the live one

```
set ZOO_MODEL_PATH=models_v7&& python -m uvicorn predict_api:app --host 127.0.0.1 --port 8001
```

and start a second API pointing at it (from `artifacts/api-server`, after `node ./build.mjs`):

```
set PORT=5099&& set AI_SERVICE_URL=http://127.0.0.1:8001&& node --env-file=../../.env ./dist/index.mjs
```

Run the end-to-end test suite (243 questions incl. the defense regressions) against it:

```
set ZOOBOT_API=http://127.0.0.1:5099&& npx tsx ./tests/zoobot_eval.ts
```

Also run `npx tsx ./tests/zoobot_validation.ts` (60 questions whose expected counts are read from the database) and `./tests/zoobot_conversations.ts`. The suite writes `ai-training/eval/e2e_v6.md` / `.json` with, for every question: expected intent, predicted
intent, BERT's raw prediction and confidence, extracted entities, retrieved records, reply, PASS/FAIL.
All regression tests must pass before the model goes live.

## 5. Make it live

```
robocopy models models_previous_YYYY-MM-DD /E      # keep the old model
robocopy models_v7 models /E                       # the AI service loads ./models
```

Restart the AI service (`pnpm dev:ai`) and the API (`pnpm dev:api`). On the deployed server
(`deploy/`), rebuild the `ai` and `api` containers so they pick up the new `models/` folder and code.

## Intents

ANIMAL_LOCATION, ANIMAL_INFORMATION, ANIMAL_DIET, ANIMAL_HABITAT, ANIMAL_CHARACTERISTICS,
TICKET_PRICE, TICKET_DISCOUNT, OPERATING_HOURS, ZOO_LOCATION, FACILITY_LOCATION, NAVIGATION,
EXHIBIT_INFORMATION, VISITOR_GUIDELINES, VISITOR_SERVICES, GREETINGS, GENERAL_ZOO_INQUIRY,
UNKNOWN_OR_UNSUPPORTED, EMERGENCY, EVENTS, PARKING, ANIMAL_COUNT, FACILITY_COUNT.

`artifacts/api-server/src/lib/intents.ts` maps each one to the code that answers it. A new intent
needs a handler there and in `generateReply` (chat.ts), plus templates in `build_dataset_v6.py`.
