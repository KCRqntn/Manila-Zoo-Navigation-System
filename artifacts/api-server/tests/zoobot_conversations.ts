/**
 * Consecutive-question regression tests: each conversation shares ONE chat session, exactly like a
 * visitor typing in the app, so an answer that leaks from the previous question is caught. This is
 * the final-defense failure: "Where is the dog" right after "Where is the lion?" was answered with
 * the lion (and the lion's "Show on map" place).
 *
 *   npx tsx ./tests/zoobot_conversations.ts                  (API at http://127.0.0.1:5000)
 *   set ZOOBOT_API=http://127.0.0.1:5099&& npx tsx ./tests/zoobot_conversations.ts
 *   set ZOOBOT_LEGACY=1  accepts the older intent names (to score the previous system)
 */
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";

const API = `${process.env["ZOOBOT_API"] ?? "http://127.0.0.1:5000"}/api`;
const OUT = process.env["ZOOBOT_OUT"] ?? "../../ai-training/eval/conversations_v6";
const LEGACY = process.env["ZOOBOT_LEGACY"] === "1";

type Reply = { reply: string; intent: string; location?: { id: number; name: string }; related_animals?: { name: string }[]; entities?: unknown; bert?: { intent: string | null; confidence: number | null } | null };
type Step = { ask: string; intent: string; legacy: string; says: RegExp; notSays?: RegExp; mapTo?: RegExp | null };

const NOT_IN_DB = /no .*dog.* in the Manila Zoo database|walang .*aso.* sa database ng Manila Zoo|couldn't find "(dog|aso)"|wala akong nakitang "(dog|aso)"/i;
const PRICES = /₱\s?\d/;
const HOURS = /9:00 AM|8:00 PM|11:00 AM/;
const lion: Step = { ask: "Where is the lion?", intent: "ANIMAL_LOCATION", legacy: "animal_location", says: /African Lion.*Apex Predators|Apex Predators/, mapTo: /Apex Predators/ };
const dog: Step = { ask: "Where is the dog?", intent: "ANIMAL_LOCATION", legacy: "animal_location", says: NOT_IN_DB, notSays: /Lion|Tiger|Crocodile|Apex Predators|Outdoor Reptile/, mapTo: null };

const CONVERSATIONS: { name: string; steps: Step[] }[] = [
  { name: "Screenshot: lion then dog (no question mark)", steps: [lion, { ...dog, ask: "Where is the dog" }] },
  { name: "TEST 1", steps: [
    lion, dog,
    { ask: "Where is the tiger?", intent: "ANIMAL_LOCATION", legacy: "animal_location", says: /Tiger.*Apex Predators/s, notSays: /African Lion/, mapTo: /Apex Predators/ },
    { ask: "Where is the crocodile?", intent: "ANIMAL_LOCATION", legacy: "animal_location", says: /Crocodile.*Outdoor Reptile/s, notSays: /Tiger|Lion/, mapTo: /Outdoor Reptile/ },
  ] },
  { name: "TEST 2", steps: [
    dog,
    { ask: "How much is the ticket?", intent: "TICKET_PRICE", legacy: "tickets", says: PRICES, notSays: HOURS, mapTo: null },
    { ask: "What time does the zoo open?", intent: "OPERATING_HOURS", legacy: "zoo_hours", says: HOURS, notSays: /₱/, mapTo: null },
    lion,
  ] },
  { name: "TEST 3", steps: [
    { ask: "Nasaan ang leon?", intent: "ANIMAL_LOCATION", legacy: "animal_location", says: /Apex Predators/, mapTo: /Apex Predators/ },
    { ask: "Saan makikita ang aso?", intent: "ANIMAL_LOCATION", legacy: "animal_location", says: NOT_IN_DB, notSays: /Lion|Apex Predators/, mapTo: null },
    { ask: "Magkano ang tickets?", intent: "TICKET_PRICE", legacy: "tickets", says: PRICES, notSays: HOURS, mapTo: null },
    { ask: "Anong oras nagbubukas ang zoo?", intent: "OPERATING_HOURS", legacy: "zoo_hours", says: HOURS, notSays: /₱/, mapTo: null },
  ] },
  { name: "TEST 4", steps: [
    lion, dog,
    { ...lion, ask: "Where is the lion again?" },
    { ...dog, ask: "Where is the dog again?" },
  ] },
  { name: "Extra: hours then tickets (the defense ticket question after a schedule question)", steps: [
    { ask: "What time does the zoo open?", intent: "OPERATING_HOURS", legacy: "zoo_hours", says: HOURS, mapTo: null },
    { ask: "Magkano ang tickets?", intent: "TICKET_PRICE", legacy: "tickets", says: PRICES, notSays: HOURS, mapTo: null },
    { ask: "Magkano ang tickets bukas?", intent: "TICKET_PRICE", legacy: "tickets", says: PRICES, notSays: HOURS, mapTo: null },
  ] },
  { name: "Extra: follow-ups that SHOULD use the previous animal still work", steps: [
    lion,
    { ask: "What does it eat?", intent: "ANIMAL_DIET", legacy: "animal_info", says: /African Lion/, mapTo: null },
    { ask: "How do I get there?", intent: "NAVIGATION", legacy: "navigation", says: /Apex Predators/ },
    dog,
    { ask: "What about the zebra?", intent: "ANIMAL_LOCATION", legacy: "animal_location", says: /Zebra/, notSays: /Lion|dog/i, mapTo: /Zebra/ },
  ] },
];

const rows: unknown[] = [];
let pass = 0, total = 0;
for (const conv of CONVERSATIONS) {
  const session_id = `zoobot-conv-${Math.random().toString(36).slice(2, 10)}`;
  console.log(`\n== ${conv.name}`);
  for (const s of conv.steps) {
    const res = await fetch(`${API}/chat`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ message: s.ask, session_id, language: "en" }) });
    const r = (await res.json()) as Reply;
    const p: string[] = [];
    if (r.intent !== s.intent && !(LEGACY && r.intent === s.legacy)) p.push(`intent ${r.intent}, expected ${s.intent}`);
    if (!s.says.test(r.reply)) p.push(`reply lacks ${s.says}`);
    if (s.notSays?.test(r.reply)) p.push(`reply repeats/has unrelated ${s.notSays}`);
    if (s.mapTo === null && r.location) p.push(`Show on map points to ${r.location.name}`);
    if (s.mapTo && !s.mapTo.test(r.location?.name ?? "")) p.push(`Show on map ${r.location?.name ?? "missing"}`);
    total++; if (!p.length) pass++;
    rows.push({ conversation: conv.name, question: s.ask, expected_intent: s.intent, predicted_intent: r.intent, bert: r.bert ?? null, entities: r.entities ?? null, show_on_map: r.location?.name ?? null, reply: r.reply, pass: !p.length, problems: p });
    console.log(`  ${p.length ? "FAIL" : "PASS"}  ${s.ask}  ->  [${r.intent}] ${r.reply.slice(0, 110).replace(/\n/g, " / ")}${r.location ? `  {map: ${r.location.name}}` : ""}${p.length ? `\n        ${p.join("; ")}` : ""}`);
  }
}
mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(`${OUT}.json`, JSON.stringify({ api: API, ran_at: new Date().toISOString(), passed: pass, total, rows }, null, 2));
console.log(`\n${pass}/${total} steps passed`);
process.exit(pass === total ? 0 : 1);
