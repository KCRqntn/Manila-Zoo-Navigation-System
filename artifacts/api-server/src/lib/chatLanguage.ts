/**
 * Which language a ZooBot message is written in: Filipino (Tagalog), English, or neither (a bare
 * name, "ok", an emoji). The website imports this same file (chat page and offline answers),
 * so the chat page and the server always pick the same reply language.
 *
 * Each word that only one of the languages uses counts for it; a Taglish message is answered in the
 * language most of its words are in ("Saan makikita ang tigers?" is Filipino, "Where is the CR po?"
 * English). Nouns both languages borrow (ticket, zoo, CR, restroom) count for neither, and neither do
 * words both languages spell the same ("at", "may").
 */
export type ChatLang = "en" | "fil";

const FILIPINO = new Set((
  // Particles, markers and pronouns
  "ang ng nang mga sa si sina ni nina kay ay ba po opo ho oo hindi di huwag wala walang meron mayroon na pa " +
  "lang lamang naman din rin daw raw kasi pero para kung kapag pag tapos saka sige sana nga talaga eh ha " +
  "ko ako akin ikaw ka mo kami kayo tayo natin namin ninyo nyo niya siya sila nila ito iyan iyon yan yun " +
  "yung iyong dito diyan dyan doon dun nasa " +
  // Question words
  "saan nasaan ano anong ano-ano sino sinong paano pano bakit kailan ilan ilang magkano alin aling gaano " +
  // Everyday verbs, nouns and greetings visitors use
  "makikita makita nakikita tingnan kumain kinakain kumakain pagkain kain hayop hayup bukas sarado oras " +
  "presyo bayad libre mahal mura salamat maraming kumusta kamusta magandang umaga tanghali hapon gabi " +
  "malapit pinakamalapit malayo pumunta punta papunta pupunta pumasok lumabas nakatira tirahan bawal " +
  "ibon unggoy ahas tubig banyo palikuran lahat bata matanda ngayon mamaya kahapon dalhin magdala bumili " +
  "gusto ayaw puwede pwede pede kailangan alam paki pakisabi tulong tulungan nawawala nawala hanap hanapin"
).split(" "));

const ENGLISH = new Set((
  "the a an is are was were be been being am do does did done can could will would should shall must " +
  "what where when how why who whom which whose there here this that these those " +
  "i you we they he she it its my your our their me us them him her " +
  "of to in on for with from by about into than and or but not no yes yeah " +
  "have has had any some many much more most very please thank thanks hello hi hey " +
  "good morning afternoon evening nearest near close closes closed open opens opening " +
  "eat eats see get go find show tell want need allowed bring buy cost costs today tomorrow"
).split(" "));

// Tagalog verb and adjective prefixes ("nagpapakain", "makakakita", "pinakamalaki"); a few English
// words start the same way ("magic", "magnet", "pageant") and are left out
const FILIPINO_AFFIX = /^(nag|mag|pag|naka|maka|nakaka|makaka|pinaka|ipag|ika)\p{L}{3,}$/u;
const ENGLISH_LOOKALIKE = /^(mag(ic|net|nif|azin|ni|ma)|pag(e|ean))/;

// Filipino grammar words: they hold a Filipino sentence together, so a question built on them is
// Filipino even with English nouns in it ("May restroom ba near the tiger?"). Count double. "Po"
// and "naman" are left at one: they are often added to an English sentence ("Where is the CR po?").
const FILIPINO_GRAMMAR = new Set("ang ng mga ba sa ay yung nasa".split(" "));

/** How many words of each language a message has (Filipino grammar words count double) */
export function languageScores(message: string): { fil: number; en: number } {
  let fil = 0, en = 0;
  const words = message.toLowerCase().normalize("NFC").split(/[^\p{L}'-]+/u).map(w => w.replace(/^['-]+|['-]+$/g, "")).filter(Boolean);
  // "May …" opening a question is Filipino ("there is"), unless it's English "May I …" / "May we …"
  if (words[0] === "may" && words[1] && !["i", "we"].includes(words[1])) fil++;
  for (const w of words) {
    if (FILIPINO_GRAMMAR.has(w)) fil += 2;
    else if (FILIPINO.has(w)) fil++;
    else if (ENGLISH.has(w)) en++;
    else if (FILIPINO_AFFIX.test(w) && !ENGLISH_LOOKALIKE.test(w)) fil++;
  }
  return { fil, en };
}

/** The message's own language, or null when its words don't tell (a name, "ok", an emoji, an even mix) */
export function detectChatLanguage(message: string): ChatLang | null {
  const { fil, en } = languageScores(message);
  return fil > en ? "fil" : en > fil ? "en" : null;
}

/**
 * The language to answer in: the message's own; else the language the conversation was already in;
 * else the language chosen in the app.
 */
export function replyLanguage(message: string, conversation: ChatLang | null, appLanguage?: string | null): ChatLang {
  return detectChatLanguage(message) ?? conversation ?? (appLanguage === "fil" ? "fil" : "en");
}

/** The language a conversation is in after these visitor messages (oldest first) */
export function conversationLanguage(messages: string[], appLanguage?: string | null): ChatLang {
  let lang: ChatLang | null = null;
  for (const m of messages) lang = replyLanguage(m, lang, appLanguage);
  return lang ?? (appLanguage === "fil" ? "fil" : "en");
}
