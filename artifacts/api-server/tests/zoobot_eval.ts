/**
 * ZooBot end-to-end evaluation (v6): 200+ questions sent to the RUNNING chat API, which calls the
 * running BERT service and the database. For every question it records the expected intent, the
 * intent ZooBot reported, BERT's own prediction, the extracted entities, the retrieved records
 * (animals, map places, route), the reply, and PASS/FAIL.
 *
 *   npx tsx ./tests/zoobot_eval.ts                         (API at http://127.0.0.1:5000)
 *   set ZOOBOT_API=http://127.0.0.1:5099&& npx tsx ./tests/zoobot_eval.ts
 *   set ZOOBOT_OUT=../../ai-training/eval/e2e_v6&& npx tsx ./tests/zoobot_eval.ts   (report file prefix)
 *   set ZOOBOT_ONLY=Regression&& ...                       (one group only)
 *
 * A case PASSES when the reported intent is one of the expected intents AND the reply contains the
 * expected database facts AND none of the unrelated ones (e.g. "Where is the dog?" must not mention
 * any exhibit). Expectations come from the zoo database as of 2026-11-25.
 */
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";

const API = `${process.env["ZOOBOT_API"] ?? "http://127.0.0.1:5000"}/api`;
const OUT = process.env["ZOOBOT_OUT"] ?? "../../ai-training/eval/e2e_v6";
const ONLY = process.env["ZOOBOT_ONLY"];
const INSIDE: [number, number] = [14.56505, 120.98845];   // on the walkway near the Aviary

type Reply = {
  reply: string; intent: string; confidence: number; handler?: string; intent_source?: string;
  route?: { from_name: string; to_name: string }; location?: { name: string };
  related_animals?: { name: string }[]; related_locations?: { name: string }[];
  entities?: Record<string, unknown>; needs_clarification?: boolean;
  bert?: { intent: string | null; confidence: number | null } | null;
};
type Check = { intent: string | string[]; says?: RegExp; notSays?: RegExp; route?: boolean; routeTo?: RegExp; noAnimals?: boolean; entity?: RegExp };
type Case = { group: string; ask: string; expect: Check; at?: [number, number]; before?: string[] };

const C: Case[] = [];
const add = (group: string, ask: string, expect: Check, extra: Partial<Case> = {}) => C.push({ group, ask, expect, ...extra });

const EXHIBIT_NAMES = /Apex Predators|Aviary|Savannah|Primates|Indoor Reptiles|Outdoor Reptile|Zebra exhibit|Capybara exhibit|Philippine Endemic/;
const HOURS = /9:00 AM|8:00 PM|11:00 AM|Last entry|huling pagpasok/i;
const PRICES = /â‚±\s?\d|Libre|Free/;
const NOT_IN_DB = /no .+ in the Manila Zoo database|walang .+ sa database ng Manila Zoo|couldn't find|wala akong nakitang/i;
const MISSING = /not currently available in the Manila Zoo database|kasalukuyang wala sa database|isn't in the Manila Zoo database|couldn't find a zoo rule|Wala akong nakitang patakaran/i;
const OOS = /can only assist with questions related to Manila Zoo|makakatulong lamang ako sa mga tanong tungkol sa Manila Zoo/;

// â”€â”€ 1. Mandatory regression tests: the two final-defense failures and their variants â”€â”€
add("Regression", "Where is the dog?", { intent: "ANIMAL_LOCATION", says: NOT_IN_DB, notSays: EXHIBIT_NAMES, noAnimals: true, route: false, entity: /dog/ });
add("Regression", "Magkano ang tickets?", { intent: "TICKET_PRICE", says: PRICES, notSays: HOURS });
add("Regression", "Where can I find the dog?", { intent: "ANIMAL_LOCATION", says: NOT_IN_DB, notSays: EXHIBIT_NAMES, noAnimals: true, entity: /dog/ });
add("Regression", "Saan makikita ang aso?", { intent: "ANIMAL_LOCATION", says: NOT_IN_DB, notSays: EXHIBIT_NAMES, noAnimals: true, entity: /dog/ });
add("Regression", "Nasaan yung dog?", { intent: "ANIMAL_LOCATION", says: NOT_IN_DB, notSays: EXHIBIT_NAMES, noAnimals: true, entity: /dog/ });
add("Regression", "Nasaan ang aso?", { intent: "ANIMAL_LOCATION", says: NOT_IN_DB, notSays: EXHIBIT_NAMES, noAnimals: true, entity: /dog/ });
add("Regression", "where is the dog", { intent: "ANIMAL_LOCATION", says: NOT_IN_DB, notSays: EXHIBIT_NAMES, noAnimals: true });
add("Regression", "Magkano ang ticket?", { intent: "TICKET_PRICE", says: PRICES, notSays: HOURS });
add("Regression", "magkano tickets", { intent: "TICKET_PRICE", says: PRICES, notSays: HOURS });
add("Regression", "Magkano ang tickets bukas?", { intent: "TICKET_PRICE", says: PRICES, notSays: HOURS });
add("Regression", "Magkano po ang tickets ngayon?", { intent: "TICKET_PRICE", says: PRICES, notSays: HOURS });
add("Regression", "Where is APEX?", { intent: ["ANIMAL_LOCATION", "EXHIBIT_INFORMATION"], says: /Apex Predators/ });
add("Regression", "How do I get to the dog?", { intent: ["NAVIGATION", "ANIMAL_LOCATION"], says: NOT_IN_DB, notSays: EXHIBIT_NAMES, route: false });
add("Regression", "What does the dog eat?", { intent: "ANIMAL_DIET", says: NOT_IN_DB, notSays: /carnivore|herbivore|omnivore/i, noAnimals: true });
// Screenshot 2 (2026-11-25): a specific question answered with the lion's whole description
const DESCRIPTION_DUMP = /short-legged|muscular bodies|mane, which covers/i;
add("Regression", "Why does the lion is still sleeping", { intent: ["ANIMAL_CHARACTERISTICS", "ANIMAL_INFORMATION"], says: MISSING, notSays: DESCRIPTION_DUMP });
add("Regression", "Why is the lion sleeping?", { intent: ["ANIMAL_CHARACTERISTICS", "ANIMAL_INFORMATION"], says: MISSING, notSays: DESCRIPTION_DUMP });
add("Regression", "Bakit natutulog ang leon?", { intent: ["ANIMAL_CHARACTERISTICS", "ANIMAL_INFORMATION"], says: MISSING, notSays: DESCRIPTION_DUMP });
add("Regression", "Does the lion have a mane?", { intent: ["ANIMAL_CHARACTERISTICS", "ANIMAL_INFORMATION"], says: /record says.*mane|mane/i });
add("Regression", "Tell me about the lion", { intent: "ANIMAL_INFORMATION", says: /African Lion \(Panthera leo\)/ });

// â”€â”€ 2. ANIMAL_LOCATION: animals in the database, their exhibit â”€â”€
const located: [string, RegExp][] = [
  ["Where is the lion?", /Apex Predators/], ["Where are the tigers?", /Apex Predators/], ["Where can I see the white tiger?", /Apex Predators/],
  ["Nasaan yung crocodile?", /Outdoor Reptile/], ["Saan makikita ang leon?", /Apex Predators/], ["Nasaan ang tigre?", /Apex Predators/],
  ["Where is the zebra?", /Zebra/], ["Where can I find the capybara?", /Capybara/], ["Where is the ostrich?", /Savannah/],
  ["Where is the Philippine eagle?", /Philippine Endemic/], ["Saan ang buwaya?", /Outdoor Reptile/], ["Where are the monkeys?", /Primates/],
  ["Nasaan ang unggoy?", /Primates/], ["Where is the cassowary?", /Savannah/], ["Where can we see the lemur?", /Primates/], // "pagong": three tortoises in two exhibits, so ZooBot asks which one
  ["Where is the cobra?", /Indoor Reptiles/], ["Saan makikita ang sawa?", /Indoor Reptiles/], ["Where is the gibbon?", /Primates/],
  ["Where is the hornbill?", /Aviary/], ["Where can I see the peacock?", /Aviary/], ["Saan ang pagong?", /Reptile|Aling hayop|Which one/],
  ["Where is the Philippine deer?", /Savannah/], ["Which exhibit is the cockatoo in?", /Aviary/], ["Where is the owl?", /Aviary/],
  ["wer is teh zebra", /Zebra/], ["Saan po banda ang capybara?", /Capybara/], ["Where is the painted stork?", /Aviary/],
];
for (const [q, where] of located) add("Animal location", q, { intent: "ANIMAL_LOCATION", says: where, route: false });

// â”€â”€ 3. Animals the database doesn't have: "not in the database", never another animal â”€â”€
for (const q of ["Where is the elephant?", "Where is the giraffe?", "Nasaan ang pusa?", "Where can I see a panda?", "May elepante ba dito?",
  "Where are the cats?", "Saan ang kabayo?", "Do you have a kangaroo?", "Where is the penguin?", "Where is the hippo?",
  "Is there a dolphin here?", "Nasaan ang baka?", "Where can my kids see a rabbit?", "Where is the polar bear?", "Saan makikita ang manok?"]) {
  add("Animal not in zoo", q, { intent: "ANIMAL_LOCATION", says: NOT_IN_DB, notSays: EXHIBIT_NAMES, noAnimals: true, route: false });
}

// â”€â”€ 4. ANIMAL_INFORMATION â”€â”€
add("Animal information", "Tell me about the capybara", { intent: "ANIMAL_INFORMATION", says: /rodent/i });
add("Animal information", "What is the scientific name of the lion?", { intent: "ANIMAL_INFORMATION", says: /Panthera leo/ });
add("Animal information", "What is the conservation status of the lion?", { intent: "ANIMAL_INFORMATION", says: /Vulnerable/ });
add("Animal information", "Ano ang scientific name ng tigre?", { intent: "ANIMAL_INFORMATION", says: /Panthera tigris/ });
add("Animal information", "What is the scientific name of the saltwater crocodile?", { intent: "ANIMAL_INFORMATION", says: /Crocodylus porosus/ });
add("Animal information", "Is the Philippine eagle endangered?", { intent: "ANIMAL_INFORMATION", says: /Critically Endangered|Endangered/ });
add("Animal information", "Tell me about the zebra", { intent: "ANIMAL_INFORMATION", says: /Zebra/ });
add("Animal information", "Fun facts about the lion?", { intent: "ANIMAL_INFORMATION", says: /Fun fact|lion/i });
add("Animal information", "Ano ang capybara?", { intent: "ANIMAL_INFORMATION", says: /Capybara/ });
add("Animal information", "What is the conservation status of the zebra?", { intent: "ANIMAL_INFORMATION", says: MISSING });
add("Animal information", "Tell me about the elephant", { intent: "ANIMAL_INFORMATION", says: NOT_IN_DB, noAnimals: true });
add("Animal information", "How long does the lion live?", { intent: ["ANIMAL_INFORMATION", "ANIMAL_CHARACTERISTICS"], says: /years|not currently available/i });
add("Animal information", "Kwento ka tungkol sa Philippine eagle", { intent: "ANIMAL_INFORMATION", says: /Philippine Eagle/ });

// â”€â”€ 5. ANIMAL_DIET â”€â”€
add("Animal diet", "What does the lion eat?", { intent: "ANIMAL_DIET", says: /herbivorous animals/i, notSays: /Panthera|Apex|grassy plain/ });
add("Animal diet", "What does the zebra eat?", { intent: "ANIMAL_DIET", says: /herbivore/i });
add("Animal diet", "Ano ang kinakain ng leon?", { intent: "ANIMAL_DIET", says: /herbivorous animals/i });
add("Animal diet", "When is the lion fed?", { intent: "ANIMAL_DIET", says: /10:00 AM/ });
add("Animal diet", "When is feeding time for the Philippine eagle?", { intent: "ANIMAL_DIET", says: /11:00 AM/ });
add("Animal diet", "What do capybaras eat?", { intent: "ANIMAL_DIET", says: /Capybara/ });
add("Animal diet", "Ano ang pagkain ng tigre?", { intent: "ANIMAL_DIET", says: /Tiger/ });
add("Animal diet", "When is the zebra fed?", { intent: "ANIMAL_DIET", says: MISSING });
add("Animal diet", "Is the ostrich a herbivore?", { intent: "ANIMAL_DIET", says: /Ostrich/ });
add("Animal diet", "What does the giraffe eat?", { intent: "ANIMAL_DIET", says: NOT_IN_DB, noAnimals: true });

// â”€â”€ 6. ANIMAL_HABITAT â”€â”€
add("Animal habitat", "What is the habitat of the lion?", { intent: "ANIMAL_HABITAT", says: /grassy plain/i, notSays: /herbivorous|Apex/ });
add("Animal habitat", "Where does the lion live in the wild?", { intent: "ANIMAL_HABITAT", says: /grassy plain/i, notSays: /Apex/ });
add("Animal habitat", "Ano ang tirahan ng leon?", { intent: "ANIMAL_HABITAT", says: /grassy plain/i });
add("Animal habitat", "Where do zebras live?", { intent: "ANIMAL_HABITAT", says: MISSING });
add("Animal habitat", "Where does the capybara come from?", { intent: "ANIMAL_HABITAT", says: /Capybara|not currently available/i, notSays: /Capybara exhibit/ });
add("Animal habitat", "Saan nakatira ang buwaya sa kalikasan?", { intent: "ANIMAL_HABITAT", says: /Crocodile|wala sa database/i });
add("Animal habitat", "What is the natural habitat of the Philippine eagle?", { intent: "ANIMAL_HABITAT", says: /forest|not currently available/i });
add("Animal habitat", "Where does the dog live in the wild?", { intent: "ANIMAL_HABITAT", says: NOT_IN_DB, noAnimals: true });

// â”€â”€ 7. ANIMAL_CHARACTERISTICS â”€â”€
add("Animal characteristics", "How does the lion look?", { intent: "ANIMAL_CHARACTERISTICS", says: /190 kg|largest wild cat|lion/i });
add("Animal characteristics", "What does the zebra look like?", { intent: "ANIMAL_CHARACTERISTICS", says: /stripes/i });
add("Animal characteristics", "How heavy is the zebra?", { intent: "ANIMAL_CHARACTERISTICS", says: MISSING });
add("Animal characteristics", "Is the cobra venomous?", { intent: "ANIMAL_CHARACTERISTICS", says: /venom|doesn't record/i });
add("Animal characteristics", "How big is the saltwater crocodile?", { intent: "ANIMAL_CHARACTERISTICS", says: /Crocodile|not currently available/i });
add("Animal characteristics", "Delikado ba ang buwaya?", { intent: "ANIMAL_CHARACTERISTICS", says: /Crocodile|buwaya|Hindi nakatala/i });
add("Animal characteristics", "Gaano kabigat ang leon?", { intent: "ANIMAL_CHARACTERISTICS", says: /kg|wala sa database/i });
add("Animal characteristics", "How big is the dog?", { intent: "ANIMAL_CHARACTERISTICS", says: NOT_IN_DB, noAnimals: true });

// â”€â”€ 8. TICKET_PRICE (vs OPERATING_HOURS) â”€â”€
for (const q of ["How much is the ticket?", "How much is the entrance fee?", "Magkano entrance?", "Magkano ang bayad sa pagpasok?",
  "How much for students?", "How much do we need to pay?", "What are the ticket prices?", "Magkano po ang ticket?",
  "Magkano ang entrance fee?", "How much is admission?", "magkanu ang entrnce fee", "Ticket price?", "How much is the ticket on Sunday?",
  "Magkano ang ticket para sa bata?", "How much is it for non-Manila residents?", "entrance fee magkano po"]) {
  add("Ticket price", q, { intent: ["TICKET_PRICE", "TICKET_DISCOUNT"], says: PRICES, notSays: HOURS });
}

// â”€â”€ 9. TICKET_DISCOUNT â”€â”€
for (const q of ["May discount ba for senior citizens?", "Is there a student discount?", "Do PWDs get a discount?", "Libre ba ang mga bata?",
  "Who can enter for free?", "Are kids below 2 free?", "Is there a senior citizen discount?", "May discount po ba kayo?",
  "Is it free for seniors on Wednesdays?", "Do teachers get a discount?"]) {
  add("Ticket discount", q, { intent: ["TICKET_DISCOUNT", "TICKET_PRICE"], says: /discount|Libre|Free|diskwento|Senior|Student|PWD/i, notSays: HOURS });
}

// â”€â”€ 10. OPERATING_HOURS (vs TICKET_PRICE) â”€â”€
for (const q of ["What time does the zoo open?", "What time does it close?", "Anong oras nagbubukas?", "Anong oras nagsasara?",
  "What are the operating hours?", "Is the zoo open on Monday?", "Bukas ba ang zoo bukas?", "What time is the last entry?",
  "Anong oras bukas ang zoo?", "Are you open on holidays?", "Hanggang anong oras kayo bukas?", "Opening hours?", "Bukas ba kayo sa Linggo?"]) {
  add("Operating hours", q, { intent: "OPERATING_HOURS", says: HOURS, notSays: /â‚±/ });
}

// â”€â”€ 11. ZOO_LOCATION â”€â”€
for (const q of ["Where is Manila Zoo?", "What is the address of Manila Zoo?", "Saan ang Manila Zoo?", "Ano ang address ng Manila Zoo?",
  "How do I get to Manila Zoo?", "Where is Manila Zoo located?", "zoo address?", "Saan matatagpuan ang Manila Zoo?"]) {
  add("Zoo location", q, { intent: "ZOO_LOCATION", says: /Adriatico/, route: false });
}
add("Zoo location", "How do I get to Manila Zoo from Cubao?", { intent: "UNKNOWN_OR_UNSUPPORTED", says: OOS });

// â”€â”€ 12. FACILITY_LOCATION (vs ANIMAL_LOCATION) â”€â”€
const facilities: [string, RegExp, [number, number]?][] = [
  ["Where is the restroom?", /Restroom/], ["Saan ang CR?", /Restroom/], ["Where is the nearest restroom?", /Restroom/, INSIDE],
  ["Where can I eat?", /Food Court|Plaza Restaurant|Aviary Cafe/], ["Where is the food court?", /Food Court/],
  ["Where is the first aid station?", /First Aid|security/i], ["Nasaan ang labasan?", /Welcome Gate|labasan|Exit/i],
  ["Where is the souvenir shop?", /Souvenir Shop/], ["Where is the information desk?", /Information Desk/],
  ["Saan ang banyo?", /Restroom/], ["Where is the nearest comfort room?", /Restroom/, INSIDE], ["Is there a restroom near the zebra?", /Restroom/],
  ["Where can I buy food?", /Food Court|Plaza Restaurant|Aviary Cafe/], ["Saan pwedeng kumain?", /Food Court|Plaza Restaurant|Aviary Cafe/],
];
for (const [q, says, at] of facilities) add("Facility location", q, { intent: ["FACILITY_LOCATION", "EMERGENCY"], says, notSays: /no .+ in the Manila Zoo database/ }, at ? { at } : {});

// â”€â”€ 13. NAVIGATION (vs GENERAL_ZOO_INQUIRY) â”€â”€
const routes: [string, RegExp][] = [
  ["How do I get to the lion exhibit?", /Apex Predators/], ["How do I get to the Aviary?", /Aviary/], ["Paano pumunta sa Savannah?", /Savannah/],
  ["Directions to the food court", /Food Court/], ["Take me to the capybara", /Capybara/], ["How do I get to the zebra?", /Zebra/],
  ["Paano pumunta sa CR?", /Restroom/], ["How far is the Primates exhibit?", /Primates/], ["Route to the Indoor Reptiles", /Indoor Reptiles/],
  ["Paano makarating sa leon?", /Apex Predators/], ["How do I get to the bird exhibit?", /Aviary/], ["Guide me to the souvenir shop", /Souvenir Shop/],
];
for (const [q, to] of routes) add("Navigation", q, { intent: q === "How do I get to the bird exhibit?" ? ["NAVIGATION", "ANIMAL_LOCATION"] : "NAVIGATION", route: true, routeTo: to }, { at: INSIDE });

// â”€â”€ 14. EXHIBIT_INFORMATION â”€â”€
add("Exhibit information", "What animals are in the aviary?", { intent: "EXHIBIT_INFORMATION", says: /Cockatoo|Hornbill|Owl/ });
add("Exhibit information", "What's in the Apex Predators?", { intent: "EXHIBIT_INFORMATION", says: /Lion|Tiger/ });
add("Exhibit information", "Anong mga hayop ang nasa Primates?", { intent: "EXHIBIT_INFORMATION", says: /Macaque|Lemur|Gibbon/ });
add("Exhibit information", "What can I see in the Savannah?", { intent: "EXHIBIT_INFORMATION", says: /Ostrich|Cassowary|Deer/ });
add("Exhibit information", "What exhibits are there?", { intent: "EXHIBIT_INFORMATION", says: /Aviary/ });
add("Exhibit information", "What animals are there?", { intent: "EXHIBIT_INFORMATION", says: /African Lion/ });
add("Exhibit information", "Which animals are endangered?", { intent: ["EXHIBIT_INFORMATION", "ANIMAL_INFORMATION"], says: /Endangered/ });
add("Exhibit information", "Ano ang nasa Indoor Reptiles?", { intent: "EXHIBIT_INFORMATION", says: /Python|Cobra/ });
add("Exhibit information", "What reptiles do you have?", { intent: ["EXHIBIT_INFORMATION", "ANIMAL_INFORMATION"], says: /Crocodile|Python|Tortoise/ });

// â”€â”€ 15. VISITOR_GUIDELINES â”€â”€
add("Visitor guidelines", "Can I bring my dog?", { intent: "VISITOR_GUIDELINES", says: /pets are not allowed/i, notSays: NOT_IN_DB });
add("Visitor guidelines", "Pwede bang magdala ng aso?", { intent: "VISITOR_GUIDELINES", says: /alagang hayop|pets?|bawal/i });
add("Visitor guidelines", "Can I smoke inside?", { intent: "VISITOR_GUIDELINES", says: /smok/i });
add("Visitor guidelines", "Is outside food allowed?", { intent: "VISITOR_GUIDELINES", says: /food/i });
add("Visitor guidelines", "Can I feed the animals?", { intent: "VISITOR_GUIDELINES", says: /not allowed/i });
add("Visitor guidelines", "Bawal ba manigarilyo?", { intent: "VISITOR_GUIDELINES", says: /manigarilyo|sigarilyo|bawal|smok/i });
add("Visitor guidelines", "Can I bring balloons?", { intent: "VISITOR_GUIDELINES", says: /balloon|lobo/i });
add("Visitor guidelines", "Are pets allowed?", { intent: "VISITOR_GUIDELINES", says: /pets/i });
add("Visitor guidelines", "Can I bring a tumbler?", { intent: "VISITOR_GUIDELINES", says: /tumbler/i });
add("Visitor guidelines", "Pwede ba magdala ng alak?", { intent: "VISITOR_GUIDELINES", says: /alak|alcohol|bawal|not allowed/i });

// â”€â”€ 16. VISITOR_SERVICES â”€â”€
add("Visitor services", "Are wheelchairs available?", { intent: "VISITOR_SERVICES", says: /wheelchairs are available/i });
add("Visitor services", "Do you have wheelchairs?", { intent: "VISITOR_SERVICES", says: /wheelchair/i });
add("Visitor services", "How can I contact Manila Zoo?", { intent: "VISITOR_SERVICES", says: /manilazoo@manila\.gov\.ph/ });
add("Visitor services", "Can I get a refund for my reservation?", { intent: "VISITOR_SERVICES", says: /refund|cancel/i });
add("Visitor services", "Is there free wifi?", { intent: "VISITOR_SERVICES", says: MISSING });
add("Visitor services", "Can I pay with GCash?", { intent: "VISITOR_SERVICES", says: MISSING });
add("Visitor services", "Ano ang email ng Manila Zoo?", { intent: "VISITOR_SERVICES", says: /manilazoo@manila\.gov\.ph/ });

// â”€â”€ 17. GREETINGS â”€â”€
for (const q of ["Hello", "Hi ZooBot!", "Magandang umaga", "Kumusta?", "Good afternoon"]) add("Greetings", q, { intent: "GREETINGS", says: /ZooBot|Manila Zoo/ });
for (const q of ["Thank you", "Salamat po", "thank you so much", "Bye"]) add("Greetings", q, { intent: "GREETINGS", says: /welcome|Walang anuman/i });

// â”€â”€ 18. GENERAL_ZOO_INQUIRY â”€â”€
add("General inquiry", "What is the history of Manila Zoo?", { intent: "GENERAL_ZOO_INQUIRY", says: /1959/ });
add("General inquiry", "Ano ang kasaysayan ng Manila Zoo?", { intent: "GENERAL_ZOO_INQUIRY", says: /1959/ });
add("General inquiry", "When did Manila Zoo first open?", { intent: "GENERAL_ZOO_INQUIRY", says: /1959/ });
add("General inquiry", "How many hectares is the zoo?", { intent: "GENERAL_ZOO_INQUIRY", notSays: /â‚±|9:00 AM/ });
add("General inquiry", "Is Manila Zoo worth visiting?", { intent: "GENERAL_ZOO_INQUIRY", notSays: /â‚±|9:00 AM/ });

// â”€â”€ 19. UNKNOWN_OR_UNSUPPORTED â”€â”€
for (const q of ["What is the weather today?", "Who is the president of the Philippines?", "What is 25 times 4?", "Where is the nearest LRT station?",
  "Tell me about Avilon Zoo", "Recommend a good movie", "Saan may mall malapit dito?", "Any good restaurants near Manila Zoo?",
  "What's the largest animal in the world?", "Can you do my homework?"]) {
  add("Unsupported", q, { intent: "UNKNOWN_OR_UNSUPPORTED", says: OOS, route: false });
}
for (const q of ["asdfghjkl", "hmm"]) add("Unsupported", q, { intent: ["UNKNOWN_OR_UNSUPPORTED", "GREETINGS", "GENERAL_ZOO_INQUIRY"], notSays: /â‚±|9:00 AM|Apex/ });

// â”€â”€ 20. EMERGENCY / EVENTS / PARKING (existing features) â”€â”€
for (const q of ["My child is lost", "Someone fainted", "Tulong! Nawawala ang anak ko", "I need a doctor", "There's an emergency"]) {
  add("Emergency", q, { intent: "EMERGENCY", says: /security|8525-7275/ });
}
for (const q of ["Are there any events this weekend?", "May event ba ngayon?", "Any shows today?"]) add("Events", q, { intent: "EVENTS", says: /event|kaganapan/i });
for (const q of ["Where can I park?", "Is there parking?", "May parking ba?"]) add("Parking", q, { intent: "PARKING", says: /Adriatico|parking/i });

// â”€â”€ 21. Confusing pairs side by side â”€â”€
add("Confusing pairs", "Where is the Savannah?", { intent: ["ANIMAL_LOCATION", "EXHIBIT_INFORMATION", "FACILITY_LOCATION"], says: /Savannah is an exhibit|Ostrich|Cassowary/, notSays: /Restroom/ });
add("Confusing pairs", "Where is the Aviary?", { intent: ["ANIMAL_LOCATION", "EXHIBIT_INFORMATION", "FACILITY_LOCATION"], says: /Aviary is an exhibit|Cockatoo|Hornbill/, notSays: /Restroom|Aviary Cafe/ });
add("Confusing pairs", "Where is the restroom near the lion?", { intent: "FACILITY_LOCATION", says: /Restroom/ });
add("Confusing pairs", "Where does the tiger live?", { intent: "ANIMAL_HABITAT", notSays: /Apex Predators exhibit/ });
add("Confusing pairs", "Where is the tiger?", { intent: "ANIMAL_LOCATION", says: /Apex Predators/ });
add("Confusing pairs", "How much is the ticket tomorrow?", { intent: "TICKET_PRICE", says: PRICES, notSays: HOURS });
add("Confusing pairs", "Is the zoo open tomorrow?", { intent: "OPERATING_HOURS", says: HOURS, notSays: /â‚±/ });
add("Confusing pairs", "What time does the ticket booth open?", { intent: "OPERATING_HOURS", says: HOURS });
add("Confusing pairs", "How big is Manila Zoo?", { intent: "GENERAL_ZOO_INQUIRY", route: false });
add("Confusing pairs", "How far is the Aviary?", { intent: "NAVIGATION", route: true }, { at: INSIDE });

// â”€â”€ 22. Follow-ups (same session) â”€â”€
add("Follow-ups", "Where can I find it?", { intent: "ANIMAL_LOCATION", says: /Zebra/ }, { before: ["What does the zebra eat?"] });
add("Follow-ups", "How do I get there?", { intent: "NAVIGATION", route: true, routeTo: /Apex Predators/ }, { before: ["Where is the lion?"], at: INSIDE });
add("Follow-ups", "What about the ostrich?", { intent: "ANIMAL_LOCATION", says: /Savannah/ }, { before: ["Where is the zebra?"] });

// â”€â”€â”€ Runner â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

async function ask(message: string, session_id: string, at?: [number, number]): Promise<Reply> {
  const res = await fetch(`${API}/chat`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message, session_id, language: "en", ...(at ? { context_lat: at[0], context_lng: at[1] } : {}) }),
  });
  return (await res.json()) as Reply;
}

// ZOOBOT_LEGACY=1: score the previous system (v5 model, 12 old intent names) with the same questions.
// Each new intent is accepted under the old name(s) that covered it, so the old system is not
// penalised for the renaming itself; only its answers are compared.
const LEGACY = process.env["ZOOBOT_LEGACY"] === "1";
const OLD_NAMES: Record<string, string[]> = {
  ANIMAL_LOCATION: ["animal_location"], ANIMAL_INFORMATION: ["animal_info"], ANIMAL_DIET: ["animal_info"], ANIMAL_HABITAT: ["animal_info"],
  ANIMAL_CHARACTERISTICS: ["animal_info", "not_recorded"], TICKET_PRICE: ["tickets"], TICKET_DISCOUNT: ["tickets"], OPERATING_HOURS: ["zoo_hours"],
  ZOO_LOCATION: ["general", "out_of_scope", "navigation"], FACILITY_LOCATION: ["facilities"], NAVIGATION: ["navigation"],
  EXHIBIT_INFORMATION: ["animal_location", "animal_info"], VISITOR_GUIDELINES: ["general", "safety"], VISITOR_SERVICES: ["facilities", "general"],
  GREETINGS: ["greeting"], GENERAL_ZOO_INQUIRY: ["general", "not_recorded"], UNKNOWN_OR_UNSUPPORTED: ["out_of_scope"],
  EMERGENCY: ["emergency"], EVENTS: ["events"], PARKING: ["parking"],
};

function problems(r: Reply, e: Check): string[] {
  const p: string[] = [];
  const intents = LEGACY ? [e.intent].flat().flatMap(i => [i, ...(OLD_NAMES[i] ?? [])]) : [e.intent].flat();
  if (!intents.includes(r.intent)) p.push(`intent ${r.intent}, expected ${intents.join("/")}`);
  if (e.says && !e.says.test(r.reply)) p.push(`reply lacks ${e.says}`);
  if (e.notSays && e.notSays.test(r.reply)) p.push(`reply has unrelated ${e.notSays}`);
  if (e.route === true && !r.route) p.push("no route");
  if (e.route === false && r.route) p.push("unexpected route");
  if (e.routeTo && !e.routeTo.test(r.route?.to_name ?? "")) p.push(`route to ${r.route?.to_name ?? "none"}`);
  if (e.noAnimals && (r.related_animals?.length ?? 0) > 0) p.push(`returned animals ${r.related_animals!.map(a => a.name).join(", ")}`);
  if (e.entity && !LEGACY && !e.entity.test(JSON.stringify(r.entities ?? {}))) p.push(`entity lacks ${e.entity}`);
  return p;
}

const cases = ONLY ? C.filter(c => c.group === ONLY) : C;
const results = [];
for (const c of cases) {
  const session = `zoobot-eval-${Math.random().toString(36).slice(2, 10)}`;
  for (const b of c.before ?? []) await ask(b, session, c.at);
  const r = await ask(c.ask, session, c.at);
  const found = problems(r, c.expect);
  const retrieved = [
    ...(r.related_animals ?? []).map(a => a.name),
    ...(r.route ? [`route ${r.route.from_name} â†’ ${r.route.to_name}`] : []),
    ...(r.location ? [`place ${r.location.name}`] : (r.related_locations ?? []).slice(0, 3).map(p => `place ${p.name}`)),
  ];
  results.push({
    group: c.group, question: c.ask, expected_intent: [c.expect.intent].flat().join(" / "), predicted_intent: r.intent,
    bert_intent: r.bert?.intent ?? null, bert_confidence: r.bert?.confidence ?? null, handler: r.handler, intent_source: r.intent_source,
    entities: r.entities, retrieved, reply: r.reply, pass: found.length === 0, problems: found,
  });
  console.log(`${found.length ? "FAIL" : "PASS"} [${c.group}] ${c.ask}  ->  ${r.intent} (BERT ${r.bert?.intent} ${r.bert?.confidence})${found.length ? `\n     ${found.join("; ")}\n     ${r.reply.slice(0, 160).replace(/\n/g, " / ")}` : ""}`);
}

const passed = results.filter(r => r.pass).length;
const byGroup = new Map<string, { pass: number; total: number }>();
for (const r of results) {
  const g = byGroup.get(r.group) ?? { pass: 0, total: 0 };
  byGroup.set(r.group, { pass: g.pass + (r.pass ? 1 : 0), total: g.total + 1 });
}
const intentRight = results.filter(r => !r.problems.some(p => p.startsWith("intent "))).length;
const bertRight = results.filter(r => r.bert_intent && r.expected_intent.split(" / ").includes(r.bert_intent)).length;

mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(`${OUT}.json`, JSON.stringify({ api: API, ran_at: new Date().toISOString(), total: results.length, passed, results }, null, 2));
const esc = (s: unknown) => String(s ?? "").replace(/\|/g, "\\|").replace(/\n/g, " / ");
const md = [
  "# ZooBot end-to-end test results", "",
  `Run ${new Date().toISOString()} against ${API}. **${passed}/${results.length} passed** (${(100 * passed / results.length).toFixed(1)}%).`, "",
  `Reported intent correct: ${intentRight}/${results.length}. BERT's own prediction correct (before the backend rules): ${bertRight}/${results.length}.`, "",
  "| Group | Passed |", "|---|---|", ...[...byGroup].map(([g, s]) => `| ${g} | ${s.pass}/${s.total} |`), "",
  "| # | Question | Expected intent | Predicted intent | BERT (conf.) | Entities | Retrieved | Reply | Result |", "|---|---|---|---|---|---|---|---|---|",
  ...results.map((r, i) => {
    const e = r.entities as Record<string, unknown> | undefined;
    const ent = e ? [...((e["animals"] as string[]) ?? []), e["unknown_animal"] ? `not in DB: ${e["unknown_animal"]}` : "", e["place"] ?? "", e["facility_type"] ?? "", ...((e["visitor_groups"] as string[]) ?? [])].filter(Boolean).join(", ") || String(e["category"] ?? "") : "";
    return `| ${i + 1} | ${esc(r.question)} | ${esc(r.expected_intent)} | ${esc(r.predicted_intent)} | ${esc(r.bert_intent)} (${r.bert_confidence ?? "-"}) | ${esc(ent)} | ${esc(r.retrieved.slice(0, 4).join("; "))} | ${esc(r.reply.slice(0, 140))}${r.reply.length > 140 ? "â€¦" : ""} | ${r.pass ? "PASS" : `FAIL: ${esc(r.problems.join("; "))}`} |`;
  }),
];
writeFileSync(`${OUT}.md`, md.join("\n") + "\n");
console.log(`\n${passed}/${results.length} passed. Report: ${OUT}.md`);
for (const [g, s] of byGroup) console.log(`  ${g.padEnd(24)} ${s.pass}/${s.total}`);
process.exit(passed === results.length ? 0 : 1);
