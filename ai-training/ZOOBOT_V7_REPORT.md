# ZooBot v7: Counting Questions, Facilities and Validation

Date: 2026-11-26. Follows `ZOOBOT_V6_REPORT.md`. All numbers below were produced by the scripts named,
on this machine (CPU only); none were estimated.

## 1. What caused the reported failures

| Question | What happened | Cause |
|---|---|---|
| "How many tigers are in the zoo?" | Whole White Bengal Tiger description | **No intent for counting existed** in either model (v5 read it as `animal_info`, v6 as `GENERAL_ZOO_INQUIRY`), and **no backend code counted anything**. With no detail recognised, the animal overview was returned. |
| "How many facilities are there?" | "I can only assist with questions related to Manila Zoo" | v5 classified it `out_of_scope` (0.64). |
| "Ilan ang facilities?" | "Anong pasilidad ang hinahanap mo?…" | v5 → `facilities`; that handler only finds the *nearest* restroom/food/first aid and asks which kind when none is named. |
| "How many animals are in the zoo?" | "Sorry, I couldn't find that animal…" (the "no cat" reply in the screenshot was the answer to the previous question) | v5 → `animal_info`; no animal named, so "not found". |
| "What facilities are available?" | Ticket prices | v5 → `tickets` (0.64), v6 → `PARKING`. |

Found while testing: **"Ilang elepante ang meron kayo?" matched the Black Crowned Night Heron** because the
typo-tolerant animal matcher read the Filipino word *meron* ("there is") as a misspelling of *heron*.
This affected every feature that names animals, not only counts. Fixed: common Filipino function words
are never read as animal-name typos.

## 2. What the database actually records (verified before writing any query)

* **Animals:** 36 records in `animals`. There is **no head-count column**: each row is an animal profile
  (mostly one per species; "African Lion" and "Lioness" are separate rows). So ZooBot answers counts as
  *records* and says so: *"The database lists animal profiles, not the number of individual animals in
  each exhibit."* It never invents a head count.
* **Facilities, two real sources:**
  * `facilities` table (admin **Facilities** page): 20 active registered facilities with type and
    status (open / maintenance / closed).
  * Visitor places on the map (`map_pins`, non-animal): 5 restrooms, 3 places to eat, 1 first-aid point,
    the Welcome Gate, Information Desk, Souvenir Shop, Parking, Botanical Garden.
  * The two lists overlap under different names (both have restrooms and parking), so ZooBot reports them
    **separately** and never adds them into a made-up total.

## 3. BERT model changes (v7)

* **Two new intents:** `ANIMAL_COUNT` and `FACILITY_COUNT` (22 intents in total).
* **Training data:** 5,327 sentences (was 4,826). New: 233 ANIMAL_COUNT and 204 FACILITY_COUNT sentences
  from 57 and 51 templates in English, Filipino and Taglish with typing noise, filled with zoo animals,
  animals the zoo doesn't have (dog, elephant, giraffe…), kinds (birds, reptiles), exhibits and facility
  names. Count questions that had been filed under EXHIBIT_INFORMATION and GENERAL_ZOO_INQUIRY were moved.
* **Contrast pairs** so counting is kept apart from look-alikes: "How many tigers?" (COUNT) vs "Tell me
  about the tiger" (INFORMATION) vs "Where are the tigers?" (LOCATION); "How many animals are in the
  aviary?" (COUNT) vs "What animals are in the aviary?" (EXHIBIT); "How many years do lions live?" and
  "Ilang taon nabubuhay ang leon?" (INFORMATION); "How many kilos…" (CHARACTERISTICS); "How many hours…"
  (GENERAL); "How many tickets…" (TICKET_PRICE); "How many restrooms?" (FACILITY_COUNT) vs "Where is the
  restroom?" (FACILITY_LOCATION); "What facilities are available?" (FACILITY_COUNT) vs "Are wheelchairs
  available?" (VISITOR_SERVICES).
* **Conflicting labels removed:** the two rows added to `data/train.csv` on 2026-11-25
  (`Where is the dog?` and `Why does the lion is still sleeping`, both labelled `out_of_scope`) are no
  longer trained on; the dataset builder drops old `out_of_scope` rows that name an animal and prints them.
  `train.csv` itself was not edited.
* **Same training setup as v6** (mBERT, lr 3e-5, batch 16, class-weighted loss, 90/10 stratified split,
  best epoch by validation macro-F1, threshold chosen on validation). Training took about 50 minutes.

### Training history

| Epoch | Train loss | Val loss | Val accuracy | Val macro-F1 |
|---|---|---|---|---|
| 1 | 2.469 | 0.973 | 83.0% | 0.829 |
| 2 | 0.615 | 0.251 | 94.9% | 0.949 |
| 3 | 0.162 | 0.131 | 97.6% | 0.975 |
| 4 | 0.072 | 0.144 | 97.7% | 0.977 |
| **5 (kept)** | 0.031 | 0.116 | 98.1% | 0.982 |

### Model results (BERT alone, `models_v7/eval_report.md`)

| Data | Sentences | Accuracy | Macro P | Macro R | Macro F1 |
|---|---|---|---|---|---|
| Validation | 530 | 98.1% | 0.982 | 0.982 | 0.982 |
| **Hand-written test (test_v7.csv)** | 263 | **91.6%** | **0.921** | **0.914** | **0.912** |
| Earlier test set, relabelled | 133 | 91.7% | 0.738 | 0.766 | 0.741 |

v6 on its hand-written test: 87.8% / F1 0.878. **New intents on unseen hand-written questions:
ANIMAL_COUNT 18/18, FACILITY_COUNT 13/13 (precision and recall 1.000).** The 31 new test questions
were written before training, and the exact screenshot questions were removed from training by
`train.py`, so the model had to generalise to them.

Still weak (unchanged areas): TICKET_DISCOUNT vs TICKET_PRICE ("Do PWDs pay less?" → PRICE; the answer
is still the full verified rate table), some hours phrasings ("When is the latest I can enter?" →
UNKNOWN), and open-ended out-of-scope requests ("write a story about dragons" → ANIMAL_INFORMATION).
All 22 misclassified test sentences are listed in `models_v7/eval_report.md` with the full confusion matrix.

## 4. Database queries added (`artifacts/api-server/src/routes/chat.ts`)

| Question | Query |
|---|---|
| Total animals | All `animals` rows, joined to `categories` and `map_pins`: total, by category, number of exhibits |
| Animals of a kind ("tigers", "unggoy", "snakes") | The matched records plus every record of the same kind by name/common name ("lions" = African Lion + Lioness; "eagles" ≠ Philippine Eagle Owl) |
| Animals by category ("birds", "reptiles", "endangered") | `animals` filtered by `categories.name` / `conservation_status` |
| Animals in an exhibit ("in the Aviary") | `animals.location_id` = that exhibit's pin |
| Animal not in the database ("dogs") | Reported as 0 records, by name |
| Total / list of facilities | `SELECT … FROM facilities WHERE is_active` grouped by type with status, plus active non-animal `map_pins` grouped by type |
| Facilities of a kind ("restrooms", "kainan", "first aid") | Map pins of that type and `facilities` rows of the matching type, listed separately |
| A registered facility's location ("Veterinary Hospital") | Name match in `facilities`; reply gives type and current status and points to the map's Facilities layer |

Supporting changes: a narrow safety net sends unmistakable counting questions ("how many / ilan" + an
animal or facility word, never "how many years / kilos / hours / tickets") to the count handlers if BERT
picks a neighbouring topic, and the keyword fallback (used when BERT is down) knows them too. Lifespan
detection now covers "how many years". Replies stay in the visitor's language (English / Filipino;
Taglish by majority) using the existing language detection.

## 5. Validation: 60 questions (`tests/zoobot_validation.ts`, `eval/validation_v7.md`)

The expected numbers are **not written in the test**; they are counted from the API's own data endpoints
at run time (animals 36, tigers 1, lions 2, zebras 1, crocodiles 1, birds 13, reptiles 11, Aviary 11,
registered facilities 20, restrooms on the map 5, places to eat 3). Each question checks the intent, the
database fact in the reply, the absence of unrelated content, and the reply language.

| Group | Questions | Passed |
|---|---|---|
| Animal count (EN/FIL/Taglish, typos) | 19 | 19 |
| Facility count / list | 10 | 10 |
| Facility location | 6 | 6 |
| Animal information | 5 | 5 |
| Animal location (incl. dog, giraffe) | 7 | 7 |
| Ticket prices / discounts | 5 | 5 |
| Operating hours | 4 | 4 |
| Unavailable information | 4 | 4 |
| **Total** | **60** | **60** (BERT alone correct on 60) |

With the BERT service switched off (keyword fallback only): 58/60. Both misses give the correct answer
but report a different intent label (souvenir shop, wifi).

Regression checks, all with v7: 250-question suite 250/250; consecutive conversations (lion → dog →
tickets → hours…) 26/26; older suite 66/66.

**Caveat:** I wrote the 60 validation questions and the 250-question suite alongside the code, so
100% there overstates real-world performance. The hand-written test result (91.6%) is the better
estimate of BERT on wording nobody has seen; the backend rules recover some of its mistakes, not all.

## 6. Remaining limitations

* **No head counts.** The database has no field for how many individual animals live in an exhibit, so
  "How many tigers?" can only be answered as "1 tiger record". Adding a `count` column to the Animals
  page would let ZooBot answer real head counts with the same handler.
* **Mallard Duck has no category**, so it is not counted among the 13 birds (shown as "1 uncategorised").
  Set its category on the admin Animals page.
* Two facility sources overlap (restrooms, parking) and are reported side by side; the zoo may want to
  keep one list.
* Registered facilities have no "Show on map" button (they are not map pins); the reply points to the
  map's Facilities layer.
* BERT weak spots listed in section 3.

## 7. Files changed in this round

`ai-training/data/build_dataset_v6.py` (new intents, contrast pairs, moved templates, conflicting-label
filter; writes `train_v7.csv`), `ai-training/data/train_v7.csv`, `ai-training/data/test_v7.csv`,
`ai-training/train.py` (v7 defaults), `ai-training/models_v7/`,
`artifacts/api-server/src/lib/intents.ts` (ANIMAL_COUNT, FACILITY_COUNT, count detection),
`artifacts/api-server/src/lib/entities.ts`, `artifacts/api-server/src/lib/animalAnswers.ts`
("how many years" = lifespan), `artifacts/api-server/src/routes/chat.ts` (count handlers, facility
lookups, "meron"/heron fix, safety nets), `artifacts/api-server/tests/zoobot_validation.ts` (new).

## 8. Deployment status

**Not live yet.** The new model is in `ai-training/models_v7`; the running chatbot (API :5000, BERT
:8000) still uses the v5 model and the code from before this round. All results above come from separate
test instances. To go live: back up `models`, copy `models_v7` into `models`, restart the AI service and
the API (their "Zoo …" windows restart them automatically). The deployed server must be rebuilt too.
