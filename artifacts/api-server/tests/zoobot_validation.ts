/**
 * ZooBot validation (v7): 60 questions in English, Filipino and Taglish (with misspellings) covering
 * counts, facilities, animal information and locations, tickets and hours.
 *
 * The expected numbers are NOT written into this file: they are counted from the API's own data
 * endpoints (/api/animals, /api/categories, /api/map/pins, /api/facilities) at the start of the run,
 * so the chatbot's answer is checked against the database independently of the chat code.
 *
 * For every question it checks: 1) the intent, 2) that the reply contains the database fact (the right
 * number, place or price), 3) that it contains nothing unrelated, 4) that the reply is in the
 * visitor's language. Writes ai-training/eval/validation_v7.md and .json.
 *
 *   set ZOOBOT_API=http://127.0.0.1:5099&& npx tsx ./tests/zoobot_validation.ts
 */
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";

const BASE = process.env["ZOOBOT_API"] ?? "http://127.0.0.1:5000";
const API = `${BASE}/api`;
const OUT = process.env["ZOOBOT_OUT"] ?? "../../ai-training/eval/validation_v7";

type Animal = { id: number; name: string; common_name: string | null; category_id: number | null; location_id: number | null; conservation_status: string | null };
type Pin = { id: number; name: string; pin_type: string; is_active: boolean };
type Facility = { id: number; name: string; type: string; status: string };
const get = async <T,>(path: string) => (await (await fetch(`${API}/${path}`)).json()) as T;

// ── Database facts, counted from the API's data endpoints ──
const animals = await get<Animal[]>("animals?limit=500");
const categories = await get<{ id: number; name: string }[]>("categories");
const pins = (await get<Pin[]>("map/pins")).filter(p => p.is_active !== false);
const facilities = await get<Facility[]>("facilities");
const cat = (name: string) => categories.find(c => c.name === name)?.id;
const matching = (re: RegExp) => animals.filter(a => re.test(`${a.name} ${a.common_name ?? ""}`)).length;
const FACT = {
  animals: animals.length,
  tigers: matching(/tiger/i),
  lions: matching(/\blion/i),
  zebras: matching(/zebra/i),
  crocodiles: matching(/crocodile/i),
  birds: animals.filter(a => a.category_id === cat("Birds")).length,
  reptiles: animals.filter(a => a.category_id === cat("Reptiles")).length,
  aviary: animals.filter(a => a.location_id === pins.find(p => p.name === "Aviary")?.id).length,
  facilities: facilities.length,
  restroomPins: pins.filter(p => p.pin_type === "restroom").length,
  foodPins: pins.filter(p => p.pin_type === "food_stall").length,
};
console.log("Database facts:", FACT);

const num = (n: number) => new RegExp(`\\b${n}\\b`);
// Filipino function words; an English reply must contain none, a Filipino reply must contain some
const FIL = /\b(ang|ng|sa|mga|Walang|Paumanhin|Itanong|nasa|Bukas ang|Presyo|kung|ito|hindi)\b/i;
const HOURS = /9:00 AM|11:00 AM/;
const PRICES = /₱\s?\d/;
const NOT_IN_DB = /no .+ in the Manila Zoo database|no .+ records in the Manila Zoo database|walang .+ sa database ng Manila Zoo/i;

type Lang = "en" | "fil";
type Case = { ask: string; intent: string | string[]; lang: Lang | Lang[]; says?: RegExp; notSays?: RegExp; group: string };
const C: Case[] = [];
const add = (group: string, ask: string, intent: string | string[], lang: Lang | Lang[], says?: RegExp, notSays?: RegExp) => C.push({ group, ask, intent, lang, says, notSays });

// Animal counts (the screenshot questions first)
add("Animal count", "How many tigers are in the zoo?", "ANIMAL_COUNT", "en", num(FACT.tigers), /largest cats|muscles|blue eyes/);
add("Animal count", "How many animals are in the zoo?", "ANIMAL_COUNT", "en", num(FACT.animals), /no cat|couldn't find/);
add("Animal count", "Ilan ang animals sa zoo?", "ANIMAL_COUNT", "fil", num(FACT.animals), /wala akong nakitang/);
add("Animal count", "Ilan ang tiger sa Manila Zoo?", "ANIMAL_COUNT", "fil", num(FACT.tigers));
add("Animal count", "How many tigers are there?", "ANIMAL_COUNT", "en", num(FACT.tigers));
add("Animal count", "How many animals are there?", "ANIMAL_COUNT", "en", num(FACT.animals));
add("Animal count", "Ilan ang hayop sa zoo?", "ANIMAL_COUNT", "fil", num(FACT.animals));
add("Animal count", "how many lions do u have", "ANIMAL_COUNT", "en", num(FACT.lions));
add("Animal count", "Ilan ang leon dito?", "ANIMAL_COUNT", "fil", num(FACT.lions));
add("Animal count", "How many zebras are in Manila Zoo?", "ANIMAL_COUNT", "en", num(FACT.zebras));
add("Animal count", "Ilang buwaya ang meron?", "ANIMAL_COUNT", "fil", num(FACT.crocodiles));
add("Animal count", "How many birds are there?", "ANIMAL_COUNT", "en", num(FACT.birds));
add("Animal count", "How many reptiles do you have?", "ANIMAL_COUNT", "en", num(FACT.reptiles));
add("Animal count", "Ilan ang reptilya sa zoo?", "ANIMAL_COUNT", "fil", num(FACT.reptiles));
add("Animal count", "How many animals are in the Aviary?", "ANIMAL_COUNT", "en", num(FACT.aviary));
add("Animal count", "How many dogs are in the zoo?", "ANIMAL_COUNT", "en", /\b0\b|no dog/i, /Lion|Tiger/);
add("Animal count", "Ilang elepante ang meron kayo?", "ANIMAL_COUNT", "fil", /\b0\b|Walang/i);
add("Animal count", "hw many animls r in the zoo", "ANIMAL_COUNT", "en", num(FACT.animals));
add("Animal count", "How many ang animals dito?", "ANIMAL_COUNT", ["en", "fil"], num(FACT.animals));

// Facility counts and lists
add("Facility count", "How many facilities are there?", "FACILITY_COUNT", "en", num(FACT.facilities), /can only assist/);
add("Facility count", "Ilan ang facilities?", "FACILITY_COUNT", "fil", num(FACT.facilities), /Anong pasilidad ang hinahanap mo/);
add("Facility count", "Ilan ang facilities sa Manila Zoo?", "FACILITY_COUNT", "fil", num(FACT.facilities));
add("Facility count", "What facilities are available?", "FACILITY_COUNT", "en", num(FACT.facilities), /₱/);
add("Facility count", "Anong mga facilities ang available?", "FACILITY_COUNT", "fil", num(FACT.facilities));
add("Facility count", "How many restrooms are there?", "FACILITY_COUNT", "en", num(FACT.restroomPins));
add("Facility count", "Ilan ang CR?", "FACILITY_COUNT", "fil", num(FACT.restroomPins));
add("Facility count", "How many places to eat are there?", "FACILITY_COUNT", "en", num(FACT.foodPins));
add("Facility count", "Ilan ang kainan sa zoo?", "FACILITY_COUNT", "fil", num(FACT.foodPins));
add("Facility count", "how many faciltiies does the zoo have", "FACILITY_COUNT", "en", num(FACT.facilities));

// Facility location
add("Facility location", "Where is the restroom?", "FACILITY_LOCATION", "en", /Restroom/);
add("Facility location", "Is there a first aid station?", ["FACILITY_LOCATION", "EMERGENCY"], "en", /First Aid/);
add("Facility location", "Saan ang kainan?", "FACILITY_LOCATION", "fil", /Food Court|Plaza Restaurant|Aviary Cafe/);
add("Facility location", "Nasaan ang CR?", "FACILITY_LOCATION", "fil", /Restroom/);
add("Facility location", "Where is the Veterinary Hospital?", "FACILITY_LOCATION", "en", /Veterinary Hospital.*Facilities list/);
add("Facility location", "Where is the souvenir shop?", "FACILITY_LOCATION", "en", /Souvenir Shop/);

// Animal information
add("Animal information", "Tell me about the White Bengal Tiger", "ANIMAL_INFORMATION", "en", /White Bengal Tiger/);
add("Animal information", "What does a tiger eat?", "ANIMAL_DIET", "en", /Tiger/);
add("Animal information", "Describe the Philippine crocodile", ["ANIMAL_INFORMATION", "ANIMAL_CHARACTERISTICS"], "en", /Crocodile/);
add("Animal information", "Ano ang kinakain ng zebra?", "ANIMAL_DIET", "fil", /Zebra/);
add("Animal information", "Tell me about the capybara", "ANIMAL_INFORMATION", "en", /rodent/i);

// Animal location
add("Animal location", "Where can I find the tiger?", "ANIMAL_LOCATION", "en", /Apex Predators/);
add("Animal location", "Where is the dog?", "ANIMAL_LOCATION", "en", NOT_IN_DB, /Apex|Aviary|Lion/);
add("Animal location", "Saan makikita ang mga giraffe?", "ANIMAL_LOCATION", "fil", NOT_IN_DB, /Apex|Aviary|Savannah/);
add("Animal location", "Nasaan ang tiger?", "ANIMAL_LOCATION", "fil", /Apex Predators/);
add("Animal location", "Where is the tiger?", "ANIMAL_LOCATION", "en", /Apex Predators/);
add("Animal location", "Saan ang capybara?", "ANIMAL_LOCATION", "fil", /Capybara/);
add("Animal location", "wer is d zebra", "ANIMAL_LOCATION", "en", /Zebra/);

// Tickets and hours
add("Tickets", "How much is the entrance fee?", "TICKET_PRICE", "en", PRICES, HOURS);
add("Tickets", "Magkano ang entrance fee?", "TICKET_PRICE", "fil", PRICES, HOURS);
add("Tickets", "Magkano ang tickets?", "TICKET_PRICE", "fil", PRICES, HOURS);
add("Tickets", "May discount ba for seniors?", ["TICKET_DISCOUNT", "TICKET_PRICE"], "fil", /Senior|diskwento|discount/i, HOURS);
add("Tickets", "how much tikets for students", ["TICKET_PRICE", "TICKET_DISCOUNT"], "en", PRICES);
add("Hours", "What time does the zoo open?", "OPERATING_HOURS", "en", HOURS, /₱/);
add("Hours", "Anong oras nagbubukas ang zoo?", "OPERATING_HOURS", "fil", HOURS, /₱/);
add("Hours", "Bukas ba ang zoo sa Lunes?", "OPERATING_HOURS", "fil", /11:00 AM/, /₱/);
add("Hours", "what time do u close", "OPERATING_HOURS", "en", /8:00 PM/, /₱/);

// Unavailable information is said to be unavailable
add("Unavailable", "Is there free wifi?", "VISITOR_SERVICES", "en", /not currently available/);
add("Unavailable", "How heavy is the zebra?", "ANIMAL_CHARACTERISTICS", "en", /not currently available/);
add("Unavailable", "Why is the lion sleeping?", ["ANIMAL_CHARACTERISTICS", "ANIMAL_INFORMATION"], "en", /not currently available/, /short-legged|muscular bodies/);
add("Unavailable", "How many people visit the zoo every day?", ["GENERAL_ZOO_INQUIRY", "UNKNOWN_OR_UNSUPPORTED", "ANIMAL_COUNT"], "en", undefined, num(FACT.animals));

// ── Run ──
const results = [];
for (const c of C) {
  const res = await fetch(`${API}/chat`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ message: c.ask, session_id: `zoobot-val-${Math.random().toString(36).slice(2, 10)}`, language: "en" }) });
  const r = (await res.json()) as { reply: string; intent: string; language_detected: string; bert?: { intent: string | null; confidence: number | null } | null; entities?: unknown; handler?: string };
  const p: string[] = [];
  const intents = [c.intent].flat();
  const langs = [c.lang].flat() as string[];
  if (!intents.includes(r.intent)) p.push(`intent ${r.intent}, expected ${intents.join("/")}`);
  if (c.says && !c.says.test(r.reply)) p.push(`reply lacks ${c.says}`);
  if (c.notSays && c.notSays.test(r.reply)) p.push(`reply has unrelated ${c.notSays}`);
  if (!langs.includes(r.language_detected)) p.push(`answered in ${r.language_detected}, expected ${langs.join("/")}`);
  else if (langs.length === 1 && (langs[0] === "fil" ? !FIL.test(r.reply) : FIL.test(r.reply))) p.push(`reply text not in ${langs[0]}`);
  results.push({ group: c.group, question: c.ask, expected_intent: intents.join(" / "), predicted_intent: r.intent, bert: r.bert ?? null, handler: r.handler, language: r.language_detected, entities: r.entities, reply: r.reply, pass: p.length === 0, problems: p });
  console.log(`${p.length ? "FAIL" : "PASS"} [${c.group}] ${c.ask} -> ${r.intent} (BERT ${r.bert?.intent} ${r.bert?.confidence}) [${r.language_detected}]${p.length ? `\n     ${p.join("; ")}\n     ${r.reply.slice(0, 180).replace(/\n/g, " / ")}` : ""}`);
}
const passed = results.filter(r => r.pass).length;
const bertRight = results.filter(r => r.bert?.intent && r.expected_intent.split(" / ").includes(r.bert.intent)).length;
mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(`${OUT}.json`, JSON.stringify({ api: API, ran_at: new Date().toISOString(), facts: FACT, total: results.length, passed, bert_correct: bertRight, results }, null, 2));
const esc = (s: unknown) => String(s ?? "").replace(/\|/g, "\\|").replace(/\n/g, " / ");
writeFileSync(`${OUT}.md`, [
  "# ZooBot validation (60 questions)", "",
  `Run ${new Date().toISOString()} against ${API}. **${passed}/${results.length} passed.** BERT's own prediction correct: ${bertRight}/${results.length}.`, "",
  `Database facts used as the expected answers (counted from the API's data endpoints): ${Object.entries(FACT).map(([k, v]) => `${k} ${v}`).join(", ")}.`, "",
  "| # | Group | Question | Expected intent | Predicted | BERT (conf.) | Lang | Reply | Result |", "|---|---|---|---|---|---|---|---|---|",
  ...results.map((r, i) => `| ${i + 1} | ${r.group} | ${esc(r.question)} | ${r.expected_intent} | ${r.predicted_intent} | ${r.bert?.intent ?? "-"} (${r.bert?.confidence ?? "-"}) | ${r.language} | ${esc(r.reply.slice(0, 150))}${r.reply.length > 150 ? "…" : ""} | ${r.pass ? "PASS" : `FAIL: ${esc(r.problems.join("; "))}`} |`),
].join("\n") + "\n");
console.log(`\n${passed}/${results.length} passed (BERT alone correct on ${bertRight}). Report: ${OUT}.md`);
process.exit(passed === results.length ? 0 : 1);
