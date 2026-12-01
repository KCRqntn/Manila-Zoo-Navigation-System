# ZooBot Intent Classifier v7: Training and Evaluation

Model `bert-base-multilingual-cased` fine-tuned on 4761 sentences (22 intents; English, Filipino, Taglish), validated on 530, tested on 263 hand-written sentences and 133 sentences of the earlier test set. Trained on CPU in 50 min; best checkpoint: `models_v7/_run\checkpoint-1490`.

## Hyperparameters

| Setting | Value |
|---|---|
| epochs | 5 |
| learning_rate | 3e-05 |
| batch_size | 16 |
| max_length | 64 |
| warmup | 10% of steps, linear decay |
| weight_decay | 0.01 |
| class_weighted_loss | True |
| checkpoint_selection | best validation macro-F1 |
| seed | 42 |
| token length (mean / p95 / p99 / max) | 9.7 / 14 / 16 / 19 |

## Training history (validation after every epoch)

| Epoch | Train loss | Val loss | Val accuracy | Val macro F1 |
|---|---|---|---|---|
| 1 | 2.4694 | 0.9732 | 83.0% | 0.829 |
| 2 | 0.6146 | 0.2509 | 94.9% | 0.949 |
| 3 | 0.1619 | 0.1314 | 97.5% | 0.975 |
| 4 | 0.0723 | 0.1437 | 97.7% | 0.977 |
| 5 | 0.0311 | 0.1156 | 98.1% | 0.982 |

## Confidence threshold: 0.5

Chosen on validation data (lowest threshold whose kept answers are ≥99% correct, minimum 0.5). Test-set figures are shown for transparency only.

| Threshold | Test kept | Test accuracy of kept | Errors kept | Correct rejected |
|---|---|---|---|---|
| 0.3 | 100.0% | 91.6% | 22 | 0 |
| 0.4 | 99.6% | 92.0% | 21 | 0 |
| 0.5 | 99.2% | 92.0% | 21 | 1 |
| 0.6 | 99.2% | 92.0% | 21 | 1 |
| 0.7 | 98.1% | 93.0% | 18 | 1 |
| 0.8 | 97.7% | 93.0% | 18 | 2 |
| 0.9 | 96.2% | 93.3% | 17 | 5 |

## Hand-written test set (test_v7.csv) (263 sentences)

| Accuracy | Macro precision | Macro recall | Macro F1 | Weighted F1 |
|---|---|---|---|---|
| 91.6% | 0.921 | 0.914 | 0.912 | 0.916 |

| Intent | Precision | Recall | F1 | Sentences |
|---|---|---|---|---|
| ANIMAL_CHARACTERISTICS | 1.000 | 1.000 | 1.000 | 12 |
| ANIMAL_COUNT | 1.000 | 1.000 | 1.000 | 18 |
| ANIMAL_DIET | 0.917 | 0.917 | 0.917 | 12 |
| ANIMAL_HABITAT | 1.000 | 1.000 | 1.000 | 11 |
| ANIMAL_INFORMATION | 0.938 | 1.000 | 0.968 | 15 |
| ANIMAL_LOCATION | 1.000 | 0.882 | 0.938 | 17 |
| EMERGENCY | 0.750 | 1.000 | 0.857 | 9 |
| EVENTS | 0.778 | 1.000 | 0.875 | 7 |
| EXHIBIT_INFORMATION | 1.000 | 1.000 | 1.000 | 11 |
| FACILITY_COUNT | 1.000 | 1.000 | 1.000 | 13 |
| FACILITY_LOCATION | 0.857 | 0.857 | 0.857 | 14 |
| GENERAL_ZOO_INQUIRY | 1.000 | 0.800 | 0.889 | 10 |
| GREETINGS | 1.000 | 0.900 | 0.947 | 10 |
| NAVIGATION | 0.929 | 1.000 | 0.963 | 13 |
| OPERATING_HOURS | 0.917 | 0.786 | 0.846 | 14 |
| PARKING | 1.000 | 1.000 | 1.000 | 7 |
| TICKET_DISCOUNT | 0.800 | 0.727 | 0.762 | 11 |
| TICKET_PRICE | 0.842 | 1.000 | 0.914 | 16 |
| UNKNOWN_OR_UNSUPPORTED | 0.688 | 0.917 | 0.786 | 12 |
| VISITOR_GUIDELINES | 1.000 | 0.818 | 0.900 | 11 |
| VISITOR_SERVICES | 0.857 | 0.600 | 0.706 | 10 |
| ZOO_LOCATION | 1.000 | 0.900 | 0.947 | 10 |

Confusion matrix (rows = expected, columns = predicted):

| | A_CHAR | A_COUNT | A_DIET | A_HABITAT | A_INFO | A_LOC | EMERGENCY | EVENTS | EX_INFO | FAC_COUNT | FAC_LOC | GEN_INQUIRY | GREETINGS | NAVIGATION | OP_HOURS | PARKING | T_DISCOUNT | T_PRICE | UNKNOWN | V_GUIDELINES | V_SERVICES | ZOO_LOC |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| **A_CHAR** | 12 | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · |
| **A_COUNT** | · | 18 | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · |
| **A_DIET** | · | · | 11 | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | 1 | · |
| **A_HABITAT** | · | · | · | 11 | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · |
| **A_INFO** | · | · | · | · | 15 | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · |
| **A_LOC** | · | · | · | · | · | 15 | 2 | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · |
| **EMERGENCY** | · | · | · | · | · | · | 9 | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · |
| **EVENTS** | · | · | · | · | · | · | · | 7 | · | · | · | · | · | · | · | · | · | · | · | · | · | · |
| **EX_INFO** | · | · | · | · | · | · | · | · | 11 | · | · | · | · | · | · | · | · | · | · | · | · | · |
| **FAC_COUNT** | · | · | · | · | · | · | · | · | · | 13 | · | · | · | · | · | · | · | · | · | · | · | · |
| **FAC_LOC** | · | · | · | · | · | · | 1 | · | · | · | 12 | · | · | 1 | · | · | · | · | · | · | · | · |
| **GEN_INQUIRY** | · | · | · | · | · | · | · | · | · | · | · | 8 | · | · | 1 | · | · | · | 1 | · | · | · |
| **GREETINGS** | · | · | · | · | · | · | · | 1 | · | · | · | · | 9 | · | · | · | · | · | · | · | · | · |
| **NAVIGATION** | · | · | · | · | · | · | · | · | · | · | · | · | · | 13 | · | · | · | · | · | · | · | · |
| **OP_HOURS** | · | · | · | · | · | · | · | 1 | · | · | · | · | · | · | 11 | · | · | · | 2 | · | · | · |
| **PARKING** | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | 7 | · | · | · | · | · | · |
| **T_DISCOUNT** | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | 8 | 3 | · | · | · | · |
| **T_PRICE** | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | 16 | · | · | · | · |
| **UNKNOWN** | · | · | · | · | 1 | · | · | · | · | · | · | · | · | · | · | · | · | · | 11 | · | · | · |
| **V_GUIDELINES** | · | · | 1 | · | · | · | · | · | · | · | · | · | · | · | · | · | 1 | · | · | 9 | · | · |
| **V_SERVICES** | · | · | · | · | · | · | · | · | · | · | 1 | · | · | · | · | · | 1 | · | 2 | · | 6 | · |
| **ZOO_LOC** | · | · | · | · | · | · | · | · | · | · | 1 | · | · | · | · | · | · | · | · | · | · | 9 |

Misclassified (22):

- "I'm looking for the tigers": expected **ANIMAL_LOCATION**, got **EMERGENCY** (40%)
- "Hanapin ko yung pusa saan?": expected **ANIMAL_LOCATION**, got **EMERGENCY** (97%)
- "What's on the menu for the crocodiles?": expected **ANIMAL_DIET**, got **VISITOR_SERVICES** (84%)
- "Do PWDs pay less?": expected **TICKET_DISCOUNT**, got **TICKET_PRICE** (98%)
- "Do teachers have a special rate?": expected **TICKET_DISCOUNT**, got **TICKET_PRICE** (99%)
- "What do I need to show to get the resident rate?": expected **TICKET_DISCOUNT**, got **TICKET_PRICE** (95%)
- "Hanggang kailan pwede pumasok mamayang hapon?": expected **OPERATING_HOURS**, got **EVENTS** (99%)
- "can we still go in at 7pm": expected **OPERATING_HOURS**, got **UNKNOWN_OR_UNSUPPORTED** (96%)
- "When is the latest I can enter?": expected **OPERATING_HOURS**, got **UNKNOWN_OR_UNSUPPORTED** (98%)
- "address pls": expected **ZOO_LOCATION**, got **FACILITY_LOCATION** (67%)
- "I'm hungry where can I buy something": expected **FACILITY_LOCATION**, got **EMERGENCY** (95%)
- "Where do I get out of the zoo?": expected **FACILITY_LOCATION**, got **NAVIGATION** (99%)
- "Is it okay to throw food to the ducks?": expected **VISITOR_GUIDELINES**, got **ANIMAL_DIET** (60%)
- "What things are banned inside the zoo?": expected **VISITOR_GUIDELINES**, got **TICKET_DISCOUNT** (97%)
- "Is wi-fi free here?": expected **VISITOR_SERVICES**, got **TICKET_DISCOUNT** (99%)
- "How can I book for a school trip?": expected **VISITOR_SERVICES**, got **UNKNOWN_OR_UNSUPPORTED** (66%)
- "Paano kumontak sa Manila Zoo?": expected **VISITOR_SERVICES**, got **UNKNOWN_OR_UNSUPPORTED** (95%)
- "Is there a place to leave our bags?": expected **VISITOR_SERVICES**, got **FACILITY_LOCATION** (99%)
- "good eve": expected **GREETINGS**, got **EVENTS** (99%)
- "When did Manila Zoo first open?": expected **GENERAL_ZOO_INQUIRY**, got **OPERATING_HOURS** (99%)
- "Is it worth going to Manila Zoo?": expected **GENERAL_ZOO_INQUIRY**, got **UNKNOWN_OR_UNSUPPORTED** (96%)
- "write a story about dragons": expected **UNKNOWN_OR_UNSUPPORTED**, got **ANIMAL_INFORMATION** (99%)

## Earlier test set, relabelled (test.csv) (133 sentences)

| Accuracy | Macro precision | Macro recall | Macro F1 | Weighted F1 |
|---|---|---|---|---|
| 91.7% | 0.738 | 0.766 | 0.741 | 0.923 |

| Intent | Precision | Recall | F1 | Sentences |
|---|---|---|---|---|
| ANIMAL_CHARACTERISTICS | 0.667 | 1.000 | 0.800 | 2 |
| ANIMAL_DIET | 1.000 | 1.000 | 1.000 | 6 |
| ANIMAL_HABITAT | 1.000 | 1.000 | 1.000 | 2 |
| ANIMAL_INFORMATION | 1.000 | 0.750 | 0.857 | 4 |
| ANIMAL_LOCATION | 1.000 | 1.000 | 1.000 | 11 |
| EMERGENCY | 0.909 | 0.833 | 0.870 | 12 |
| EVENTS | 1.000 | 0.857 | 0.923 | 7 |
| FACILITY_LOCATION | 0.583 | 1.000 | 0.737 | 7 |
| GENERAL_ZOO_INQUIRY | 0.500 | 1.000 | 0.667 | 1 |
| GREETINGS | 1.000 | 0.917 | 0.957 | 12 |
| NAVIGATION | 1.000 | 0.818 | 0.900 | 11 |
| OPERATING_HOURS | 0.917 | 0.917 | 0.917 | 12 |
| PARKING | 1.000 | 0.909 | 0.952 | 11 |
| TICKET_DISCOUNT | 1.000 | 1.000 | 1.000 | 1 |
| TICKET_PRICE | 1.000 | 0.900 | 0.947 | 10 |
| UNKNOWN_OR_UNSUPPORTED | 1.000 | 0.947 | 0.973 | 19 |
| VISITOR_GUIDELINES | 0.667 | 1.000 | 0.800 | 4 |
| VISITOR_SERVICES | 1.000 | 1.000 | 1.000 | 1 |

Confusion matrix (rows = expected, columns = predicted):

| | A_CHAR | A_COUNT | A_DIET | A_HABITAT | A_INFO | A_LOC | EMERGENCY | EVENTS | EX_INFO | FAC_COUNT | FAC_LOC | GEN_INQUIRY | GREETINGS | NAVIGATION | OP_HOURS | PARKING | T_DISCOUNT | T_PRICE | UNKNOWN | V_GUIDELINES | V_SERVICES | ZOO_LOC |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| **A_CHAR** | 2 | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · |
| **A_DIET** | · | · | 6 | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · |
| **A_HABITAT** | · | · | · | 2 | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · |
| **A_INFO** | 1 | · | · | · | 3 | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · |
| **A_LOC** | · | · | · | · | · | 11 | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · |
| **EMERGENCY** | · | · | · | · | · | · | 10 | · | · | · | 2 | · | · | · | · | · | · | · | · | · | · | · |
| **EVENTS** | · | · | · | · | · | · | · | 6 | · | · | · | · | · | · | 1 | · | · | · | · | · | · | · |
| **FAC_LOC** | · | · | · | · | · | · | · | · | · | · | 7 | · | · | · | · | · | · | · | · | · | · | · |
| **GEN_INQUIRY** | · | · | · | · | · | · | · | · | · | · | · | 1 | · | · | · | · | · | · | · | · | · | · |
| **GREETINGS** | · | · | · | · | · | · | 1 | · | · | · | · | · | 11 | · | · | · | · | · | · | · | · | · |
| **NAVIGATION** | · | · | · | · | · | · | · | · | · | · | 2 | · | · | 9 | · | · | · | · | · | · | · | · |
| **OP_HOURS** | · | · | · | · | · | · | · | · | · | · | · | · | · | · | 11 | · | · | · | · | 1 | · | · |
| **PARKING** | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | 10 | · | · | · | 1 | · | · |
| **T_DISCOUNT** | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | 1 | · | · | · | · | · |
| **T_PRICE** | · | · | · | · | · | · | · | · | · | · | 1 | · | · | · | · | · | · | 9 | · | · | · | · |
| **UNKNOWN** | · | · | · | · | · | · | · | · | · | · | · | 1 | · | · | · | · | · | · | 18 | · | · | · |
| **V_GUIDELINES** | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | 4 | · | · |
| **V_SERVICES** | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | 1 | · |

Misclassified (11):

- "Magandang umaga sa inyo": expected **GREETINGS**, got **EMERGENCY** (92%)
- "Which direction is the main gate?": expected **NAVIGATION**, got **FACILITY_LOCATION** (99%)
- "Malapit ba dito yung bird sanctuary?": expected **NAVIGATION**, got **FACILITY_LOCATION** (97%)
- "Gaano kabigat ang lion?": expected **ANIMAL_INFORMATION**, got **ANIMAL_CHARACTERISTICS** (99%)
- "Where is the ticket booth?": expected **TICKET_PRICE**, got **FACILITY_LOCATION** (99%)
- "When do you stop letting people in?": expected **OPERATING_HOURS**, got **VISITOR_GUIDELINES** (86%)
- "May dumudugo dito kailangan ng tulong": expected **EMERGENCY**, got **FACILITY_LOCATION** (78%)
- "Nasaan ang clinic?": expected **EMERGENCY**, got **FACILITY_LOCATION** (99%)
- "Can I leave my bike somewhere?": expected **PARKING**, got **VISITOR_GUIDELINES** (99%)
- "What's on at the zoo this Saturday?": expected **EVENTS**, got **OPERATING_HOURS** (99%)
- "Tell me a funny story": expected **UNKNOWN_OR_UNSUPPORTED**, got **GENERAL_ZOO_INQUIRY** (77%)

## Validation split (530 sentences)

| Accuracy | Macro precision | Macro recall | Macro F1 | Weighted F1 |
|---|---|---|---|---|
| 98.1% | 0.982 | 0.982 | 0.982 | 0.981 |

| Intent | Precision | Recall | F1 | Sentences |
|---|---|---|---|---|
| ANIMAL_CHARACTERISTICS | 0.926 | 0.962 | 0.943 | 26 |
| ANIMAL_COUNT | 1.000 | 1.000 | 1.000 | 23 |
| ANIMAL_DIET | 1.000 | 1.000 | 1.000 | 26 |
| ANIMAL_HABITAT | 1.000 | 1.000 | 1.000 | 24 |
| ANIMAL_INFORMATION | 1.000 | 0.933 | 0.966 | 30 |
| ANIMAL_LOCATION | 0.973 | 1.000 | 0.986 | 36 |
| EMERGENCY | 0.957 | 0.957 | 0.957 | 23 |
| EVENTS | 1.000 | 1.000 | 1.000 | 23 |
| EXHIBIT_INFORMATION | 1.000 | 1.000 | 1.000 | 22 |
| FACILITY_COUNT | 1.000 | 1.000 | 1.000 | 20 |
| FACILITY_LOCATION | 1.000 | 1.000 | 1.000 | 29 |
| GENERAL_ZOO_INQUIRY | 0.952 | 1.000 | 0.976 | 20 |
| GREETINGS | 1.000 | 1.000 | 1.000 | 21 |
| NAVIGATION | 0.968 | 0.968 | 0.968 | 31 |
| OPERATING_HOURS | 1.000 | 0.960 | 0.980 | 25 |
| PARKING | 1.000 | 1.000 | 1.000 | 22 |
| TICKET_DISCOUNT | 1.000 | 1.000 | 1.000 | 20 |
| TICKET_PRICE | 1.000 | 1.000 | 1.000 | 25 |
| UNKNOWN_OR_UNSUPPORTED | 0.885 | 0.920 | 0.902 | 25 |
| VISITOR_GUIDELINES | 1.000 | 0.950 | 0.974 | 20 |
| VISITOR_SERVICES | 0.950 | 0.950 | 0.950 | 20 |
| ZOO_LOCATION | 1.000 | 1.000 | 1.000 | 19 |

Confusion matrix (rows = expected, columns = predicted):

| | A_CHAR | A_COUNT | A_DIET | A_HABITAT | A_INFO | A_LOC | EMERGENCY | EVENTS | EX_INFO | FAC_COUNT | FAC_LOC | GEN_INQUIRY | GREETINGS | NAVIGATION | OP_HOURS | PARKING | T_DISCOUNT | T_PRICE | UNKNOWN | V_GUIDELINES | V_SERVICES | ZOO_LOC |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| **A_CHAR** | 25 | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | 1 | · |
| **A_COUNT** | · | 23 | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · |
| **A_DIET** | · | · | 26 | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · |
| **A_HABITAT** | · | · | · | 24 | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · |
| **A_INFO** | 2 | · | · | · | 28 | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · |
| **A_LOC** | · | · | · | · | · | 36 | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · |
| **EMERGENCY** | · | · | · | · | · | · | 22 | · | · | · | · | · | · | · | · | · | · | · | 1 | · | · | · |
| **EVENTS** | · | · | · | · | · | · | · | 23 | · | · | · | · | · | · | · | · | · | · | · | · | · | · |
| **EX_INFO** | · | · | · | · | · | · | · | · | 22 | · | · | · | · | · | · | · | · | · | · | · | · | · |
| **FAC_COUNT** | · | · | · | · | · | · | · | · | · | 20 | · | · | · | · | · | · | · | · | · | · | · | · |
| **FAC_LOC** | · | · | · | · | · | · | · | · | · | · | 29 | · | · | · | · | · | · | · | · | · | · | · |
| **GEN_INQUIRY** | · | · | · | · | · | · | · | · | · | · | · | 20 | · | · | · | · | · | · | · | · | · | · |
| **GREETINGS** | · | · | · | · | · | · | · | · | · | · | · | · | 21 | · | · | · | · | · | · | · | · | · |
| **NAVIGATION** | · | · | · | · | · | · | · | · | · | · | · | · | · | 30 | · | · | · | · | 1 | · | · | · |
| **OP_HOURS** | · | · | · | · | · | · | · | · | · | · | · | · | · | · | 24 | · | · | · | 1 | · | · | · |
| **PARKING** | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | 22 | · | · | · | · | · | · |
| **T_DISCOUNT** | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | 20 | · | · | · | · | · |
| **T_PRICE** | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | 25 | · | · | · | · |
| **UNKNOWN** | · | · | · | · | · | · | 1 | · | · | · | · | · | · | 1 | · | · | · | · | 23 | · | · | · |
| **V_GUIDELINES** | · | · | · | · | · | 1 | · | · | · | · | · | · | · | · | · | · | · | · | · | 19 | · | · |
| **V_SERVICES** | · | · | · | · | · | · | · | · | · | · | · | 1 | · | · | · | · | · | · | · | · | 19 | · |
| **ZOO_LOC** | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | 19 |

Misclassified (10):

- "i was btten": expected **EMERGENCY**, got **UNKNOWN_OR_UNSUPPORTED** (99%)
- "Gaano kalaki ang itlog ng ostrich?": expected **ANIMAL_INFORMATION**, got **ANIMAL_CHARACTERISTICS** (99%)
- "How do I get to NAIA from here?": expected **UNKNOWN_OR_UNSUPPORTED**, got **NAVIGATION** (89%)
- "Pwede mo ba akong gabayan paikot ng zoo?": expected **NAVIGATION**, got **UNKNOWN_OR_UNSUPPORTED** (45%)
- "Can I enter at 7 PM?": expected **OPERATING_HOURS**, got **UNKNOWN_OR_UNSUPPORTED** (95%)
- "hw can i contacct manila zoo?": expected **VISITOR_SERVICES**, got **GENERAL_ZOO_INQUIRY** (99%)
- "Kantahan mo ako": expected **UNKNOWN_OR_UNSUPPORTED**, got **EMERGENCY** (100%)
- "Is the flamingo friendly?": expected **ANIMAL_CHARACTERISTICS**, got **VISITOR_SERVICES** (84%)
- "Gaano kabigat siya?": expected **ANIMAL_INFORMATION**, got **ANIMAL_CHARACTERISTICS** (99%)
- "bawla b ung alak": expected **VISITOR_GUIDELINES**, got **ANIMAL_LOCATION** (48%)

