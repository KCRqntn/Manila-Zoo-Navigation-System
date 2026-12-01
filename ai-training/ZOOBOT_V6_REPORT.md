# ZooBot v6: Debugging, Retraining and Evaluation Report

Date: 2026-11-25. All numbers below were produced by the scripts named next to them, on this machine
(Intel i5-1235U, CPU only). Nothing was estimated or copied from earlier runs.

## 1. Root causes of the defense failures

### "Where is the dog?" → the lion / Apex Predators (reproduced, fixed)

Reproduced on the unchanged system exactly as in the screenshot: "Where is the lion?" then
"Where is the dog" in the same chat returns *"The African Lion is in the Apex Predators exhibit"* and
a **Show on map** button for Apex Predators.

* **Not a BERT error.** The model classified the question correctly (`animal_location`, 98%).
* **Not React state or caching.** The frontend clears the map place on every send and replaces it
  with the new reply's `location` (Chat.tsx). The API itself returned the lion and its exhibit.
* **Cause: the follow-up memory in the backend** (`animalsFor()` in `routes/chat.ts`). When no animal
  in the database matched, any question of **4 words or fewer** that asked for a detail ("where"
  counts as a location detail) was treated as a follow-up about the previous animal. "Where is the
  dog?" is exactly 4 words, so it was answered about the lion, with the lion's map place.
  "Where is the dog again?" (5 words) was not, which is why the failure looked random.
* **Defense-day code (backup 2026-10-27)** had a second, related defect: with no `animal_location`
  intent, "where" questions went to `navigation`, whose reply attached `SELECT … FROM map_pins LIMIT 5`
  with no ordering or filter, so whatever pins Postgres returned first were shown.

**Fix:** the previous animal is reused only when the question refers back to it (a pronoun such as
"it", "siya", "sila", or a bare detail such as "Habitat?"). A question that names any other subject,
including an animal the database doesn't have, is answered about that subject. Animals not in the
database ("dog", "aso", "elephant"…) are recognised by a separate entity lexicon (`lib/entities.ts`)
and answered *"there is no dog in the Manila Zoo database"* with **no map place**.

### "Magkano ang tickets?" → schedule (could not be reproduced; most likely path fixed)

* The defense ran on the deployed server; its database and logs are not on this machine. The local
  chat history has no conversation matching the defense.
* All three models (defense-day, v5, v6) classify the sentence as tickets (96.8%, 97.3%, ≥98%), and
  the defense-day code answers `tickets` with the Ticket Prices dataset. Asked after a schedule
  question in the same session, the old system also answers correctly.
* **Most likely path:** the keyword fallback, used whenever the BERT service did not answer within
  3 seconds (plausible on a laptop/tunnel during a live demo). It checked hours words
  (`time|open|close|hours|oras|bukas|sarado`, without word boundaries) **before** price words, so any
  ticket question containing "bukas" (open / tomorrow), "open", "time" etc. got the schedule.
  **Fixed:** price words are now checked first, with whole-word matching, and the full regression and
  conversation suites pass with the BERT service switched off (section 9).
* This cannot be proven from the available data; it is reported as the most likely cause, not a confirmed one.

### "Why does the lion is still sleeping" → whole lion description (reproduced, fixed)

BERT read it correctly as a question about the lion. The backend found no detail it recognised
(diet, habitat…) and fell back to "tell me about the lion". The lion's record says nothing about
sleeping. **Fix:** a specific question is answered only from record sentences that mention what was
asked, otherwise *"that information is not currently available"* with what can be asked instead.

## 2. Files changed

| File | Change |
|---|---|
| `ai-training/data/build_dataset_v6.py` | **New.** Generates the v6 training set (templates × entities × EN/FIL/Taglish × typos, contrast pairs, relabelled old sentences) |
| `ai-training/data/train_v6.csv` | **New.** 4,826 training sentences, 20 intents |
| `ai-training/data/test_v6.csv` | **New.** 229 hand-written test sentences (never trained on) |
| `ai-training/train.py` | Rewritten: train/validation split, per-epoch validation, best-checkpoint selection, class-weighted loss, threshold chosen on validation, precision/recall/F1, confusion matrices |
| `ai-training/predict_api.py` | Returns top-3 intents and the calibrated threshold; `/report` reads the new report |
| `ai-training/compare_v6.py` | **New.** Defense-day vs v5 vs v6 models on the same test sentences |
| `ai-training/RETRAINING.md` | **New.** How to retrain, evaluate and deploy |
| `ai-training/models_v6/` | **New.** The retrained model (best checkpoint = epoch 4) and `eval_report.md/json` |
| `ai-training/eval/` | **New.** All test results (JSON + Markdown) |
| `artifacts/api-server/src/lib/intents.ts` | **New.** 20-intent taxonomy → answer handler, aspect hints, clarification suggestions |
| `artifacts/api-server/src/lib/entities.ts` | **New.** Entity extraction: animals not in the database (EN/FIL), visitor groups, categories |
| `artifacts/api-server/src/routes/chat.ts` | Follow-up memory fix; v6 intents; new handlers (ZOO_LOCATION, EXHIBIT_INFORMATION, VISITOR_GUIDELINES, VISITOR_SERVICES, TICKET_DISCOUNT); unknown-animal handling; low-confidence clarification; keyword fallback order; entity-driven corrections; response now includes `entities`, `bert`, `handler`, `intent_source` |
| `artifacts/api-server/src/lib/animalAnswers.ts` | Filipino weight/size words ("kabigat", "kalaki") |
| `artifacts/api-server/src/routes/training.ts` | Default intent list = v6 intents |
| `artifacts/manila-zoo/src/pages/admin/ChatbotConfig.tsx` | Hides the keyword-baseline figure when the report has none (instead of showing 0.0%) |
| `artifacts/api-server/tests/zoobot_eval.ts` | **New.** 250-question end-to-end suite |
| `artifacts/api-server/tests/zoobot_conversations.ts` | **New.** Consecutive-question tests (TEST 1–4 + extras) |
| `artifacts/api-server/tests/zoobot.ts` | Accepts v6 intent names; expectations updated where the database text changed |

The other modified files in `git status` (animals.ts, announcements.ts, datasets.ts, migrations.ts,
supabase-schema.sql, frontend map/home pages…) were already modified before this work and were not touched.

## 3. Training dataset

* **20 intents:** ANIMAL_LOCATION, ANIMAL_INFORMATION, ANIMAL_DIET, ANIMAL_HABITAT,
  ANIMAL_CHARACTERISTICS, TICKET_PRICE, TICKET_DISCOUNT, OPERATING_HOURS, ZOO_LOCATION,
  FACILITY_LOCATION, NAVIGATION, EXHIBIT_INFORMATION, VISITOR_GUIDELINES, VISITOR_SERVICES, GREETINGS,
  GENERAL_ZOO_INQUIRY, UNKNOWN_OR_UNSUPPORTED, plus EMERGENCY, EVENTS and PARKING (kept so the
  existing emergency, events and parking features keep working).
* **4,826 sentences**, 195–355 per intent (before: 676 sentences, 12 intents). 548 of them are the
  earlier hand-written sentences relabelled where the mapping is unambiguous; 26 ambiguous ones were dropped.
* Animal slots mix animals the zoo has with ones it doesn't (dog/aso, cat/pusa, elephant/elepante…),
  so the model learns the *question* ("Where is the ___?"), not a list of names.
* Contrast pairs for the confusing intents, e.g. "Magkano ang ticket bukas?" (TICKET_PRICE) beside
  "Bukas ba ang zoo bukas?" (OPERATING_HOURS); "Where is the lion?" (LOCATION) beside "Where does the
  lion live?" (HABITAT); "Can I bring my dog?" (GUIDELINES) beside "Where is the dog?" (LOCATION).
* About 25% of generated sentences carry phone-typing noise (missing/swapped letters, "wer", "mgkano",
  no punctuation, lowercase).
* **Test set:** 229 sentences written by hand separately. `train.py` removed 25 training sentences
  that also appeared in a test set (including "Where is the dog?" and "Magkano ang tickets?"), so the
  model had to generalise to the defense questions. Noisy variants of them ("where is d dog") remain
  in training; this is disclosed because it makes those two specific sentences easier.

## 4. Fine-tuning configuration

| Setting | Value | Why |
|---|---|---|
| Base model | bert-base-multilingual-cased (same as before) | Existing model family kept |
| Train / validation | 4,320 / 481 (stratified 90/10) | Validation picks the epoch, never the test set |
| Epochs | 5, best kept by validation macro-F1 → **epoch 4** | Epoch 5 validation loss rose (0.097 → 0.102) |
| Learning rate | 3e-5, linear decay, 10% warm-up | Standard for BERT fine-tuning |
| Batch size | 16 | |
| Max length | 64 tokens (longest sentence: 18; none truncated) | |
| Class balancing | Inverse-frequency class weights in the loss | |
| Weight decay | 0.01 | |
| Confidence threshold | 0.5, chosen on validation | See section 6 |
| Training time | ≈ 65 min on CPU | |

## 5. Training history (validation after every epoch)

| Epoch | Train loss | Val loss | Val accuracy | Val macro-F1 |
|---|---|---|---|---|
| 1 | 2.294 | 0.892 | 84.6% | 0.835 |
| 2 | 0.626 | 0.258 | 93.8% | 0.939 |
| 3 | 0.183 | 0.128 | 97.7% | 0.977 |
| **4 (kept)** | 0.072 | **0.097** | 97.9% | 0.979 |
| 5 | 0.033 | 0.102 | 97.9% | 0.979 |

No underfitting; slight overfitting begins at epoch 5, which is why epoch 4 was kept. Validation
sentences come from the same templates as training, so validation is optimistic; **the hand-written
test set is the honest measure.**

## 6. Model results (BERT alone, source: `models_v6/eval_report.md`)

| Data | Sentences | Accuracy | Macro precision | Macro recall | Macro F1 |
|---|---|---|---|---|---|
| Validation | 481 | 97.9% | 0.980 | 0.980 | 0.979 |
| **Hand-written test (test_v6.csv)** | 229 | **87.8%** | **0.880** | **0.882** | **0.878** |
| Earlier test set, relabelled | 133 | 87.2% | 0.752 | 0.820 | 0.763 |

Per intent (hand-written test): TICKET_PRICE F1 0.938 (precision 0.938, recall 0.938),
OPERATING_HOURS 0.828, ANIMAL_LOCATION 0.933 (precision 1.000), TICKET_DISCOUNT 0.952,
ANIMAL_HABITAT 0.957, ZOO_LOCATION 0.947. Weakest: UNKNOWN_OR_UNSUPPORTED 0.609,
VISITOR_SERVICES 0.737, GENERAL_ZOO_INQUIRY 0.762, FACILITY_LOCATION 0.783. The full per-intent table,
the 20×20 confusion matrix and all 28 misclassified sentences are in `models_v6/eval_report.md`.

Key cells of the confusion matrix (hand-written test):
* **TICKET_PRICE vs OPERATING_HOURS: 0 confusions either way.**
* ANIMAL_LOCATION: 14/16 correct; 1 → NAVIGATION ("I'm looking for the tigers"), 1 → EMERGENCY ("Hanapin ko yung pusa saan?").
* NAVIGATION: 11/13; FACILITY_LOCATION: 9/12; UNKNOWN_OR_UNSUPPORTED: 7/12.

Honest notes:
* Most remaining errors are **high-confidence** (above 0.9), so a higher threshold would not catch
  them: at 0.9 only 7 of 27 errors are removed while 12 correct answers would be rejected. The
  validation-chosen threshold 0.5 was kept. These need more varied training data, especially for
  open-ended out-of-scope questions ("write a story about dragons" → ANIMAL_INFORMATION).
* 4 of the 17 errors on the relabelled earlier test set are mistakes in my relabelling, not in the
  model ("Where is the ticket booth?" is a facility question, "Do seniors pay less?" a discount
  question, "Nasaan ang clinic?" a facility question, "Gaano kabigat ang lion?" a characteristics
  question). The numbers above are reported as measured, without correcting those labels afterwards.

## 7. Before / after: the models on the same test sentences (`eval/compare_v6.md`)

198 hand-written test sentences whose intent exists in every model, labels mapped to the old intents:

| Model | Accuracy | Macro precision | Macro recall | Macro F1 |
|---|---|---|---|---|
| Defense day (2026-10-17 checkpoint) | 79.3% | 0.791 | 0.803 | 0.773 |
| Before (v5, 2026-11-13) | 83.3% | 0.838 | 0.830 | 0.819 |
| **After (v6)** | **89.4%** | **0.897** | **0.879** | **0.884** |

## 8. Before / after: the whole chatbot (API + BERT + database)

| Test | Before (live system, v5) | After (v6) |
|---|---|---|
| 250-question end-to-end suite (`tests/zoobot_eval.ts`) | 219/250 (87.6%) | **250/250** |
| — of which mandatory regression cases | 15/19 | **19/19** |
| Consecutive conversations, TEST 1–4 + extras (`tests/zoobot_conversations.ts`) | 20/26 steps | **26/26** |
| Older suite (`tests/zoobot.ts`) | — | 66/66 |

"Before" was scored generously: every new intent was accepted under the old intent name(s) that
covered it, so the old system was judged on its answers, not on the renaming.

**Caveat:** the 250-question suite was written during this work, alongside the fixes, so 250/250
overstates how the chatbot will do on questions nobody has seen. The 87.8% hand-written test result
(section 6) is the better estimate of BERT on new wording; the backend rules recover many of BERT's
mistakes, but not all.

Each row of `eval/e2e_v6.md` records the question, expected intent, predicted intent, BERT's raw
prediction and confidence, extracted entities, retrieved records (animals, map place, route), the
reply, and PASS/FAIL.

## 9. Regression and consecutive-question results (after)

| Conversation | Result |
|---|---|
| Screenshot: "Where is the lion?" → "Where is the dog" | Lion: Apex Predators (map: Apex Predators). Dog: *"Sorry, there is no dog in the Manila Zoo database…"*, **no map place** |
| TEST 1: lion → dog → tiger → crocodile | 4/4 (tiger: Apex Predators; crocodile: Outdoor Reptiles; each with its own map place) |
| TEST 2: dog → ticket → hours → lion | 4/4 (ticket: verified prices, no hours; hours: schedule, no prices) |
| TEST 3: leon → aso → Magkano ang tickets? → Anong oras nagbubukas? | 4/4, answered in Filipino |
| TEST 4: lion → dog → lion again → dog again | 4/4 |
| Extra: hours then "Magkano ang tickets?" / "…bukas?" | 3/3 TICKET_PRICE |
| Extra: follow-ups that should reuse the animal ("What does it eat?", "How do I get there?", "What about the zebra?") | 5/5 |
| **Same conversations with the BERT service switched off** | 26/26 |
| **Regression cases with the BERT service switched off** | 19/19 |

## 10. Data issues found (not invented around)

* The lion's diet record reads *"Hunts for almost any large herbivorous animals…"* and its habitat
  *"lives in grassy plain…"*; the older test file expected "carnivore"/"savanna", which the database
  no longer says. ZooBot answers from the record as it is.
* The database has no fields for behaviour (sleeping, speed, intelligence…); those questions are
  answered from the description when it mentions them, otherwise "not available".
* No data exists for wifi, lockers, GCash/card payment or tour guides; ZooBot says so.
* `ai-training/data/train.csv` gained two rows at 14:08 today (after the v6 dataset was built, so they
  were not used): `Where is the dog?,out_of_scope` and `Why does the lion is still sleeping,out_of_scope`.
  Both labels conflict with the intended behaviour (the first is ANIMAL_LOCATION; the second is a
  question about the lion). Remove or relabel them before the next retrain.

## 11. Deployment status and retraining

* **The new model is not live yet.** It is in `ai-training/models_v6`; the running services
  (API :5000, BERT :8000) were left untouched. All "after" results came from separate test instances
  (API :5099 → BERT :8001 with `models_v6`; API :5098 with BERT unreachable).
* To go live: copy `models_v6` to `models` (keep a backup), restart `pnpm dev:ai` and `pnpm dev:api`.
  The deployed server (`deploy/`) must be rebuilt as well, since that is where the defense ran.
* Full retraining instructions: `ai-training/RETRAINING.md`.
