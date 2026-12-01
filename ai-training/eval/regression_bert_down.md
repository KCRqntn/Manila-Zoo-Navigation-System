# ZooBot end-to-end test results

Run 2026-11-25T06:59:07.270Z against http://127.0.0.1:5098/api. **19/19 passed** (100.0%).

Reported intent correct: 19/19. BERT's own prediction correct (before the backend rules): 0/19.

| Group | Passed |
|---|---|
| Regression | 19/19 |

| # | Question | Expected intent | Predicted intent | BERT (conf.) | Entities | Retrieved | Reply | Result |
|---|---|---|---|---|---|---|---|---|
| 1 | Where is the dog? | ANIMAL_LOCATION | ANIMAL_LOCATION |  (-) | not in DB: dog |  | Sorry, there is no dog in the Manila Zoo database, so I can't show where it is. See the Animals page for the animals you can visit. | PASS |
| 2 | Magkano ang tickets? | TICKET_PRICE | TICKET_PRICE |  (-) | admission fee |  | Presyo ng pagpasok sa Manila Zoo: / • Adults and children 3 years old and above: ₱150 (residente ng Maynila) / ₱300 (hindi residente ng Maynilâ€¦ | PASS |
| 3 | Where can I find the dog? | ANIMAL_LOCATION | ANIMAL_LOCATION |  (-) | not in DB: dog |  | Sorry, there is no dog in the Manila Zoo database, so I can't show where it is. See the Animals page for the animals you can visit. | PASS |
| 4 | Saan makikita ang aso? | ANIMAL_LOCATION | ANIMAL_LOCATION |  (-) | not in DB: aso (dog) |  | Paumanhin, walang "aso (dog)" sa database ng Manila Zoo, kaya hindi ko maipapakita kung nasaan ito. Tingnan ang Animals page para sa mga hayâ€¦ | PASS |
| 5 | Nasaan yung dog? | ANIMAL_LOCATION | ANIMAL_LOCATION |  (-) | not in DB: dog |  | Paumanhin, walang "dog" sa database ng Manila Zoo, kaya hindi ko maipapakita kung nasaan ito. Tingnan ang Animals page para sa mga hayop na â€¦ | PASS |
| 6 | Nasaan ang aso? | ANIMAL_LOCATION | ANIMAL_LOCATION |  (-) | not in DB: aso (dog) |  | Paumanhin, walang "aso (dog)" sa database ng Manila Zoo, kaya hindi ko maipapakita kung nasaan ito. Tingnan ang Animals page para sa mga hayâ€¦ | PASS |
| 7 | where is the dog | ANIMAL_LOCATION | ANIMAL_LOCATION |  (-) | not in DB: dog |  | Sorry, there is no dog in the Manila Zoo database, so I can't show where it is. See the Animals page for the animals you can visit. | PASS |
| 8 | Magkano ang ticket? | TICKET_PRICE | TICKET_PRICE |  (-) | admission fee |  | Presyo ng pagpasok sa Manila Zoo: / • Adults and children 3 years old and above: ₱150 (residente ng Maynila) / ₱300 (hindi residente ng Maynilâ€¦ | PASS |
| 9 | magkano tickets | TICKET_PRICE | TICKET_PRICE |  (-) | admission fee |  | Presyo ng pagpasok sa Manila Zoo: / • Adults and children 3 years old and above: ₱150 (residente ng Maynila) / ₱300 (hindi residente ng Maynilâ€¦ | PASS |
| 10 | Magkano ang tickets bukas? | TICKET_PRICE | TICKET_PRICE |  (-) | admission fee |  | Presyo ng pagpasok sa Manila Zoo: / • Adults and children 3 years old and above: ₱150 (residente ng Maynila) / ₱300 (hindi residente ng Maynilâ€¦ | PASS |
| 11 | Magkano po ang tickets ngayon? | TICKET_PRICE | TICKET_PRICE |  (-) | admission fee |  | Presyo ng pagpasok sa Manila Zoo: / • Adults and children 3 years old and above: ₱150 (residente ng Maynila) / ₱300 (hindi residente ng Maynilâ€¦ | PASS |
| 12 | Where is APEX? | ANIMAL_LOCATION / EXHIBIT_INFORMATION | ANIMAL_LOCATION |  (-) | Apex Predators | African Lion; Lioness; White Bengal Tiger; place Apex Predators | Apex Predators is an exhibit in Manila Zoo, marked on the map. Animals here: African Lion, Lioness, White Bengal Tiger. Ask "How do I get thâ€¦ | PASS |
| 13 | How do I get to the dog? | NAVIGATION / ANIMAL_LOCATION | NAVIGATION |  (-) | not in DB: dog |  | Sorry, there is no dog in the Manila Zoo database, so I can't show where it is. See the Animals page for the animals you can visit. | PASS |
| 14 | What does the dog eat? | ANIMAL_DIET | ANIMAL_DIET |  (-) | not in DB: dog, food_stall |  | Sorry, there is no dog in the Manila Zoo database, so I don't have information about it. See the Animals page for the zoo's animals. | PASS |
| 15 | Why does the lion is still sleeping | ANIMAL_CHARACTERISTICS / ANIMAL_INFORMATION | ANIMAL_INFORMATION |  (-) | African Lion | African Lion | Sorry, that information is not currently available in the Manila Zoo database. You can ask about the African Lion's diet, habitat, feeding tâ€¦ | PASS |
| 16 | Why is the lion sleeping? | ANIMAL_CHARACTERISTICS / ANIMAL_INFORMATION | ANIMAL_INFORMATION |  (-) | African Lion | African Lion | Sorry, that information is not currently available in the Manila Zoo database. You can ask about the African Lion's diet, habitat, feeding tâ€¦ | PASS |
| 17 | Bakit natutulog ang leon? | ANIMAL_CHARACTERISTICS / ANIMAL_INFORMATION | ANIMAL_INFORMATION |  (-) | African Lion | African Lion | Paumanhin, ang impormasyong iyan ay kasalukuyang wala sa database ng Manila Zoo. Maaari mong itanong ang tungkol sa kinakain, tirahan, oras â€¦ | PASS |
| 18 | Does the lion have a mane? | ANIMAL_CHARACTERISTICS / ANIMAL_INFORMATION | ANIMAL_INFORMATION |  (-) | African Lion | African Lion | The African Lion's record says: "Lions have relatively short-legged, long, muscular bodies and large heads. The mane, which covers the head â€¦ | PASS |
| 19 | Tell me about the lion | ANIMAL_INFORMATION | ANIMAL_INFORMATION |  (-) | African Lion | African Lion | African Lion (Panthera leo): Lions have relatively short-legged, long, muscular bodies and large heads. The mane, which covers the head and â€¦ | PASS |
