# Intent classifier: before / after on the same hand-written test set

198 sentences of data/test_v6.csv whose intent exists (in some form) in every model; labels mapped to the v5 intents.

| Model | Accuracy | Macro precision | Macro recall | Macro F1 |
|---|---|---|---|---|
| Defense day (2026-10-17 checkpoint, 10 intents) | 79.3% | 0.791 | 0.803 | 0.773 |
| Before (v5, 2026-11-13, 12 intents) | 83.3% | 0.838 | 0.830 | 0.819 |
| After (v6, 20 intents) | 89.4% | 0.897 | 0.879 | 0.884 |

## The defense questions (raw model output)

| Question | Defense day (2026-10-17 checkpoint, 10 intents) | Before (v5, 2026-11-13, 12 intents) | After (v6, 20 intents) |
|---|---|---|---|
| Where is the dog? | navigation (0.98) | animal_location (0.98) | ANIMAL_LOCATION (0.99) |
| Magkano ang tickets? | tickets (0.97) | tickets (0.98) | TICKET_PRICE (0.99) |
| Saan makikita ang aso? | facilities (0.78) | animal_location (0.99) | ANIMAL_LOCATION (0.99) |
| Nasaan yung dog? | emergency (0.51) | animal_location (0.98) | ANIMAL_LOCATION (0.99) |
| Magkano ang ticket? | tickets (0.97) | tickets (0.98) | TICKET_PRICE (0.99) |

## Defense day (2026-10-17 checkpoint, 10 intents): 41 errors

- "Saan makikita ang aso?": expected animal_location, got facilities
- "Nasaan yung dog?": expected animal_location, got emergency
- "Do you guys have a giraffe?": expected animal_location, got animal_info
- "Meron ba kayong elepante?": expected animal_location, got zoo_hours
- "Is there a panda in this zoo?": expected animal_location, got facilities
- "Hanapin ko yung pusa saan?": expected animal_location, got greeting
- "Ano ang kinakain ng aso?": expected animal_info, got general
- "What's on the menu for the crocodiles?": expected animal_info, got events
- "At what time do the tigers get their food?": expected animal_info, got events
- "Pinapakain ba ng karne ang sawa?": expected animal_info, got general
- "feeding time ng zebra kailan": expected animal_info, got events
- "In the wild where do zebras roam?": expected animal_info, got navigation
- "Saan sa mundo nakatira ang capybara?": expected animal_info, got navigation
- "Do eagles live in mountains?": expected animal_info, got navigation
- "Anong klaseng lugar ang tirahan ng buwaya?": expected animal_info, got facilities
- "Which continent are ostriches from?": expected animal_info, got navigation
- "Gaano kahaba ang sawa?": expected animal_info, got general
- "How heavy is a dog?": expected animal_info, got general
- "Are there free days?": expected tickets, got zoo_hours
- "nasaan ang first aid": expected facilities, got emergency
- "Where do I get out of the zoo?": expected facilities, got navigation
- "Saan may upuan para makapagpahinga?": expected facilities, got tickets
- "Paano pumunta sa CR galing dito?": expected navigation, got facilities
- "Ituro mo nga ang daan sa Primates": expected navigation, got animal_info
- "Ilang minutong lakad papunta sa zebra?": expected navigation, got animal_info
- "can i bring my puppy inside": expected general, got emergency
- "thank you so much": expected greeting, got general
- "Ok salamat sa tulong": expected greeting, got emergency
- "good eve": expected greeting, got general
- "bye bye": expected greeting, got general
- "What are you?": expected greeting, got general
- "When did Manila Zoo first open?": expected general, got zoo_hours
- "How many animals live here?": expected general, got animal_info
- "How many hours do we need to see everything?": expected general, got zoo_hours
- "Kailan ang best time pumunta?": expected general, got events
- "What's 12 times 8?": expected out_of_scope, got zoo_hours
- "Where is the nearest LRT station?": expected out_of_scope, got parking
- "Sino ang nanalo sa eleksyon?": expected out_of_scope, got animal_info
- "Saan may Jollibee malapit?": expected out_of_scope, got navigation
- "Anong bus papuntang Cubao?": expected out_of_scope, got parking
- "write a story about dragons": expected out_of_scope, got animal_info

## Before (v5, 2026-11-13, 12 intents): 33 errors

- "I'm looking for the tigers": expected animal_location, got emergency
- "Is the Philippine eagle somewhere here?": expected animal_location, got animal_info
- "Do you guys have a giraffe?": expected animal_location, got animal_info
- "Meron ba kayong elepante?": expected animal_location, got zoo_hours
- "Is there a panda in this zoo?": expected animal_location, got facilities
- "Ano ba talaga ang kalangay?": expected animal_info, got general
- "What's on the menu for the crocodiles?": expected animal_info, got general
- "Saan sa mundo nakatira ang capybara?": expected animal_info, got animal_location
- "Taga saan ba talaga ang tigre?": expected animal_info, got animal_location
- "Does the owl stay awake at night?": expected animal_info, got general
- "How expensive is it to visit?": expected tickets, got out_of_scope
- "Can my grandfather get in free with his OSCA ID?": expected tickets, got out_of_scope
- "Are there free days?": expected tickets, got zoo_hours
- "When is the latest I can enter?": expected zoo_hours, got events
- "I'm hungry where can I buy something": expected facilities, got emergency
- "nasaan ang first aid": expected facilities, got emergency
- "Where do I get out of the zoo?": expected facilities, got navigation
- "Where can my kids play?": expected facilities, got events
- "Saan may upuan para makapagpahinga?": expected facilities, got tickets
- "thank you so much": expected greeting, got general
- "Ok salamat sa tulong": expected greeting, got general
- "good eve": expected greeting, got general
- "bye bye": expected greeting, got general
- "What are you?": expected greeting, got general
- "When did Manila Zoo first open?": expected general, got zoo_hours
- "How large is Manila Zoo in hectares?": expected general, got out_of_scope
- "How many animals live here?": expected general, got animal_info
- "How many hours do we need to see everything?": expected general, got zoo_hours
- "Is it worth going to Manila Zoo?": expected general, got out_of_scope
- "Kailan ang best time pumunta?": expected general, got zoo_hours
- "Is it going to be sunny tomorrow?": expected out_of_scope, got zoo_hours
- "Sino ang nanalo sa eleksyon?": expected out_of_scope, got tickets
- "jjjjjj": expected out_of_scope, got general

## After (v6, 20 intents): 21 errors

- "I'm looking for the tigers": expected animal_location, got navigation
- "Hanapin ko yung pusa saan?": expected animal_location, got emergency
- "How expensive is it to visit?": expected tickets, got general
- "Hanggang kailan pwede pumasok mamayang hapon?": expected zoo_hours, got navigation
- "When is the latest I can enter?": expected zoo_hours, got out_of_scope
- "I'm hungry where can I buy something": expected facilities, got out_of_scope
- "Is there a souvenir store?": expected facilities, got VISITOR_SERVICES
- "Where do I get out of the zoo?": expected facilities, got navigation
- "Ituro mo nga ang daan sa Primates": expected navigation, got EXHIBIT_INFORMATION
- "Is there a wheelchair route to the aviary?": expected navigation, got VISITOR_SERVICES
- "Is it okay to throw food to the ducks?": expected general, got animal_info
- "Pwede ba ang drone dito?": expected general, got parking
- "good eve": expected greeting, got events
- "When did Manila Zoo first open?": expected general, got zoo_hours
- "How many animals live here?": expected general, got EXHIBIT_INFORMATION
- "How many hours do we need to see everything?": expected general, got zoo_hours
- "Is it going to be sunny tomorrow?": expected out_of_scope, got zoo_hours
- "Sino ang nanalo sa eleksyon?": expected out_of_scope, got EXHIBIT_INFORMATION
- "Tell me about Singapore Zoo": expected out_of_scope, got general
- "jjjjjj": expected out_of_scope, got greeting
- "write a story about dragons": expected out_of_scope, got animal_info
