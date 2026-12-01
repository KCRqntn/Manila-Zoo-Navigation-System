/**
 * ZooBot content moderation: profanity, insults, sexual content and slurs in English, Filipino and
 * Taglish, checked BEFORE spelling correction and BERT so an abusive message never reaches an intent.
 *
 * What it does NOT flag (each has a test in tests/zoobot_moderation.ts):
 *  - complaints and negative feedback without abuse ("the restroom is dirty", "this chatbot is useless",
 *    "ang baho ng CR", "pangit ng serbisyo")
 *  - animal words that look like slang: cockatoo, cockatiel, booby, great tit, titmouse, "female dog",
 *    "horny toad", "hayop" (animal) unless it is "hayop ka" (an insult), "leche flan"
 *  - words that merely contain a bad word (Scunthorpe problem): every pattern matches whole words
 *
 * Escalation per chat session: first offence -> the default polite redirection; 2nd-3rd -> a brief,
 * firm reminder; 4th and later -> ZooBot stops engaging with the abuse (a short closing line).
 * Replies rotate so the same text is never sent twice in a row. An apology resets the count, and so
 * do 30 minutes without abuse. A real zoo question is always answered, even with a swear word in it.
 */

type Term = { re: RegExp; lang: "en" | "fil"; severe?: boolean; unless?: RegExp };

const I = "i";
// A real word for "dog" or "cat" next to the slang word means the animal ("is a female dog called a bitch?")
const DOG_CONTEXT = /\b(dogs?|aso|female|puppy|puppies|canines?|wol(f|ves)|fox(es)?|breed(ing)?)\b/i;
const CAT_CONTEXT = /\b(cats?|kitty|kittens?|pusa|willow)\b/i;
// ...unless it is aimed at someone ("you bitch")
const AIMED = /\b(you|u|ya|ur)\s+(\w+\s+)?(b[i*!]+tch|puss(y|ies))\b|\b(b[i*!]+tch|pussy)\s+(you|u)\b/i;

const TERMS: Term[] = [
  // ── English profanity ──
  { re: new RegExp(String.raw`\b(mother\s?)?f+[u*]+c*k+(s|ed|er|ers|ing|in|face|head|off|tard)?\b|\bf+c+k+(ing|in)?\b|\bfuk+(ing|in)?\b|\bphuck\w*|\bf\*+\w*\b`, I), lang: "en" },
  { re: new RegExp(String.raw`\b(bull)?sh[i*!]+t+(s|ty|tier|head|hole|ting|face)?\b|\bsh\*+t?\b`, I), lang: "en" },
  { re: new RegExp(String.raw`\bb[i*!]+tch(es|y|ing)?\b`, I), lang: "en", unless: DOG_CONTEXT },
  { re: new RegExp(String.raw`\bpuss(y|ies)\b`, I), lang: "en", unless: CAT_CONTEXT },
  { re: new RegExp(String.raw`\b(as+hole?s?|dumbass(es)?|kiss\s+my\s+ass|bastards?|dickheads?|douche(bag)?s?|piss\s+off|wtf|stfu|gtfo)\b`, I), lang: "en" },
  { re: new RegExp(String.raw`\b(c[u*]nts?|whores?|sluts?|retard(ed|s)?)\b`, I), lang: "en", severe: true },
  { re: new RegExp(String.raw`\b(n[i1*]gg(a|as|er|ers|uh)|fag(got|gots|s)?|chink|spic)\b`, I), lang: "en", severe: true },
  // ── English insults aimed at ZooBot or the visitor's listener ──
  { re: new RegExp(String.raw`\b(you|u|ya)\s+(are\s+|r\s+)?(so\s+|such\s+an?\s+|an?\s+|really\s+|very\s+|fucking\s+|stupid\s+)*(stupid|idiots?|idiotic|dumb|morons?|moronic|useless|trash|garbage|retarded|pathetic|worthless|losers?|imbeciles?|brainless|clowns?)\b`, I), lang: "en" },
  { re: new RegExp(String.raw`\b(you'?re|youre|ur|ure)\s+(so\s+|such\s+an?\s+|an?\s+|really\s+|very\s+|fucking\s+)*(stupid|idiots?|idiotic|dumb|morons?|moronic|useless|trash|garbage|retarded|pathetic|worthless|losers?|imbeciles?|brainless|clowns?)\b`, I), lang: "en" },
  // "you're a (dirty) pig / animal": an insult, unlike "do you have monkeys?"
  { re: new RegExp(String.raw`\b(you'?re|youre|you\s+are|u\s+r|ur)\s+(an?\s+)?(\w+\s+)?(animal|pig|monkey|donkey|ape|rat|cow|dog)\b`, I), lang: "en" },
  { re: new RegExp(String.raw`^\W*(you|u)\s+(stupid\s+|dirty\s+|ugly\s+|fat\s+|dumb\s+)?(pig|monkey|donkey|ape|dog|animal|rat|cow)s?\W*$`, I), lang: "en" },
  { re: new RegExp(String.raw`\b(stupid|dumb|idiot|idiotic|useless|shitty|crappy|retarded)\s+(bot|chatbot|zoobot|ai|machine|robot)\b|\b(bot|chatbot|zoobot)\s+(is\s+)?(so\s+|really\s+)?(stupid|dumb|idiotic|trash|garbage|retarded|moronic)\b`, I), lang: "en" },
  { re: new RegExp(String.raw`\b(you|u)\s+suck\b|\bscrew\s+(you|u)\b|\bshut\s+(the\s+\w+\s+)?up\b|\bgo\s+to\s+hell\b|\bget\s+lost\b(?=\W*$)|\bdie\s+(bot|zoobot)\b|\bgo\s+die\b`, I), lang: "en" },
  { re: new RegExp(String.raw`\bkill\s+(your\s?self|urself)\b|\bkys\b`, I), lang: "en", severe: true },
  // ── Filipino / Taglish profanity and insults ──
  { re: new RegExp(String.raw`\b(put[a@]ng?\s*ina\w*|put[a@]\s*ng\s*ina|pot[a@]ng?\s*ina\w*|tang\s*ina\w*|tngina\w*|ptngina\w*|kingina\w*|bwakanangina\w*|taena|amp(o|u)ta|p[u*]ta|pota|pucha|putcha|punyeta|punyemas|pakshet|pakyu|pak\s+yu|letse|leche(?!\s*flan)|lintik|hinayupak|hudas\s+ka)\b`, I), lang: "fil" },
  { re: new RegExp(String.raw`\b(tarantad[oa]|ul[ou]l|gag[oau](ng)?|tanga(ng)?|tangek|bob[oa](ng)?|inutil|sira\s*ulo|kupal|engot|shunga|ungas|ogag)\b`, I), lang: "fil" },
  // "Hayop ka!" insults; "hayop ba ang tao?" and "anong hayop" do not
  { re: new RegExp(String.raw`\b(hayop|hayup|baboy|unggoy|aso|animal|demonyo|buwaya)\s+ka\b(?!\s+ba\b)`, I), lang: "fil" },
  { re: new RegExp(String.raw`\bwala\s+kang\s+(kwenta|kuwenta|silbi|utak|alam)\b|\bwalang\s+(kwenta|kuwenta|silbi|utak)\s+ka\b|\b(ang\s+)?(bastos|pangit|tanga|bobo)\s+mo\b`, I), lang: "fil" },
  // ── Sexual content (either language) ──
  { re: new RegExp(String.raw`\b(kantot\w*|jakol\w*|tite|titi|puke|pekpek|burat|iyot\w*|malibog|libog|porn\w*|nudes?|naked\s+(pics?|photos?)|blow\s?jobs?|horny(?!\s+(toads?|lizards?))|sex\s+(with|chat)|dick\s+pics?|suck\s+my\s+\w+)\b`, I), lang: "en", severe: true },
];

/** Lowercase, accents off, leetspeak inside words (sh1t, b!tch, put@ng), stretched letters (fuuuck, gagooo), spaced letters (f u c k). */
export function normalizeForModeration(text: string): string {
  const leet: Record<string, string> = { "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "@": "a", $: "s", "!": "i" };
  return text
    .normalize("NFKD").replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/(?<=\p{L})[013457@$!](?=\p{L})/gu, c => leet[c] ?? c)
    .replace(/(\p{L})\1{2,}/gu, "$1")
    .replace(/\b(?:\p{L}[\s.\-_]){2,}\p{L}\b/gu, m => (m.replace(/[\s.\-_]/g, "").length >= 4 ? m.replace(/[\s.\-_]/g, "") : m));
}

export type ModerationResult = {
  flagged: boolean;
  severe: boolean;
  /** Language of the abusive words found (decides the reply language when the rest says nothing) */
  lang: "en" | "fil" | null;
  /** The message with the abusive words removed, to answer a real question inside it */
  cleaned: string;
  matches: string[];
};

export function moderate(text: string): ModerationResult {
  const norm = normalizeForModeration(text);
  let cleaned = norm, severe = false, lang: "en" | "fil" | null = null;
  const matches: string[] = [];
  for (const t of TERMS) {
    const global = new RegExp(t.re.source, "gi");
    const hits = norm.match(global);
    if (!hits) continue;
    if (t.unless && t.unless.test(norm) && !AIMED.test(norm)) continue;
    matches.push(...hits.map(h => h.trim()));
    severe ||= !!t.severe;
    lang ??= t.lang;
    cleaned = cleaned.replace(global, " ");
  }
  cleaned = cleaned.replace(/\s+([,.?!])/g, "$1").replace(/^[\s,.!]+|[\s,]+$/g, "").replace(/\s{2,}/g, " ");
  return { flagged: matches.length > 0, severe, lang, cleaned, matches };
}

// ─── Replies ─────────────────────────────────────────────────────────────────

const POLITE = [
  {
    en: "I'm here to help you with Manila Zoo information. Let's keep our conversation respectful. Feel free to ask me about animals, exhibits, facilities, or zoo services.",
    fil: "Narito ako para tumulong sa impormasyon tungkol sa Manila Zoo. Panatilihin nating magalang ang ating usapan. Maaari mo akong tanungin tungkol sa mga hayop, exhibit, pasilidad, o serbisyo ng zoo.",
  },
];
const FIRM = [
  {
    en: "Please keep the conversation respectful. I can only continue helping with questions about Manila Zoo, such as animals, exhibits, tickets, or facilities.",
    fil: "Pakiusap, panatilihin nating magalang ang usapan. Makakatulong lamang ako sa mga tanong tungkol sa Manila Zoo, gaya ng mga hayop, exhibit, tiket, o pasilidad.",
  },
  {
    en: "I can't respond to offensive language. If you have a question about Manila Zoo, I'm happy to help.",
    fil: "Hindi ako tumutugon sa mga bastos na salita. Kung may tanong ka tungkol sa Manila Zoo, ikalulugod kong tumulong.",
  },
];
const DISENGAGE = [
  {
    en: "I won't respond to abusive messages. When you're ready, you can ask me a question about Manila Zoo.",
    fil: "Hindi ako tutugon sa mga mapang-abusong mensahe. Kapag handa ka na, maaari kang magtanong tungkol sa Manila Zoo.",
  },
  {
    en: "I'm only able to continue with respectful questions about Manila Zoo.",
    fil: "Makakapagpatuloy lamang ako sa mga magalang na tanong tungkol sa Manila Zoo.",
  },
];
/** Put before the answer when a real zoo question came with abusive words in it */
export const RESPECT_NOTE = { en: "Let's keep our conversation respectful. ", fil: "Panatilihin nating magalang ang ating usapan. " };
export const APOLOGY_REPLY = {
  en: "Thank you, I appreciate that. How can I help you with your Manila Zoo visit?",
  fil: "Salamat, naiintindihan ko. Paano kita matutulungan sa iyong pagbisita sa Manila Zoo?",
};
export const APOLOGY = /^\W*(sorry|so\s+sorry|i'?m\s+sorry|i\s+apologi[sz]e|apologies|my\s+bad|pasensya|pasensiya|patawad|patawarin\s+mo\s+ako|sorry\s+po|pasensya\s+na)\b/i;

export type ModerationLevel = "polite" | "firm" | "disengage";

// ─── Per-session strike count ────────────────────────────────────────────────

const STRIKE_TTL_MS = 30 * 60_000;
const strikes = new Map<string, { count: number; at: number; last: string | null }>();

function current(sessionId: string) {
  const s = strikes.get(sessionId);
  if (s && Date.now() - s.at > STRIKE_TTL_MS) { strikes.delete(sessionId); return undefined; }
  return s;
}

export function offenceCount(sessionId: string): number {
  return current(sessionId)?.count ?? 0;
}

export function clearOffences(sessionId: string): void {
  strikes.delete(sessionId);
}

/** Counts one offence (two for slurs, sexual content and "kill yourself") and returns the level now reached. */
export function recordOffence(sessionId: string, severe: boolean): { level: ModerationLevel; count: number } {
  const s = current(sessionId) ?? { count: 0, at: 0, last: null };
  const first = s.count === 0;
  s.count += severe ? 2 : 1;
  s.at = Date.now();
  strikes.set(sessionId, s);
  if (strikes.size > 5000) for (const [k, v] of strikes) if (Date.now() - v.at > STRIKE_TTL_MS) strikes.delete(k);
  // The first offence always gets the polite redirection, even a severe one; severe ones escalate faster after that
  const level: ModerationLevel = first ? "polite" : s.count >= 4 ? "disengage" : "firm";
  return { level, count: s.count };
}

/** The reply for a level, never the same text as this session's previous moderation reply. */
export function moderationReply(sessionId: string, level: ModerationLevel, isFil: boolean): string {
  const pool = level === "polite" ? POLITE : level === "firm" ? FIRM : DISENGAGE;
  const s = current(sessionId);
  const candidates = pool.map(p => (isFil ? p.fil : p.en));
  const pick = candidates.find(c => c !== s?.last) ?? candidates[0]!;
  if (s) s.last = pick;
  return pick;
}
