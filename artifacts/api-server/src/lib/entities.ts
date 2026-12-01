/**
 * Entity extraction for ZooBot, kept separate from intent classification: BERT decides WHAT is
 * being asked (the intent); this decides WHAT IT IS ABOUT (an animal, an exhibit, a facility, a
 * visitor group), so the database is searched for that subject and nothing else.
 *
 * Animals in the zoo's own database are matched in routes/chat.ts (findAnimals). This file knows the
 * animals visitors commonly ask about that may NOT be in the database ("dog", "aso", "elephant"), so
 * "Where is the dog?" is answered "there is no dog in the Manila Zoo database" instead of with
 * whatever record or map place happens to come first.
 */

/** Common animal words (English and Filipino) -> the English name used in replies. */
const COMMON_ANIMALS: Record<string, string> = Object.fromEntries([
  // English (singular and plural)
  ..."dog cat elephant giraffe panda hippo hippopotamus kangaroo bear penguin dolphin gorilla rhino rhinoceros horse cow rabbit koala cheetah leopard jaguar wolf fox flamingo camel hyena orangutan chimpanzee chimp tarsier carabao goat sheep pig chicken shark whale unicorn dinosaur puppy kitten hamster mouse rat bat frog toad seal walrus otter beaver squirrel raccoon sloth llama alpaca donkey mule buffalo bison moose antelope gazelle meerkat lynx puma cougar panther octopus jellyfish squid crab lobster butterfly bee spider scorpion ant snail worm owl parrot turtle duck goose swan peacock crow sparrow eagle hawk falcon vulture ostrich emu deer lion tiger zebra monkey snake crocodile alligator lizard iguana gecko chameleon tortoise python cobra macaque lemur gibbon"
    .split(" ").flatMap(w => [[w, w], [w.endsWith("y") ? `${w.slice(0, -1)}ies` : /(s|x|ch|sh)$/.test(w) ? `${w}es` : `${w}s`, w]]),
  ["mice", "mouse"], ["geese", "goose"], ["wolves", "wolf"], ["octopi", "octopus"], ["puppies", "puppy"], ["fish", "fish"],
  // Filipino
  ["aso", "dog"], ["tuta", "puppy"], ["pusa", "cat"], ["kuting", "kitten"], ["elepante", "elephant"], ["kabayo", "horse"],
  ["baka", "cow"], ["kalabaw", "carabao"], ["manok", "chicken"], ["kuneho", "rabbit"], ["oso", "bear"], ["kambing", "goat"],
  ["tupa", "sheep"], ["baboy", "pig"], ["daga", "rat"], ["palaka", "frog"], ["pating", "shark"], ["balyena", "whale"],
  ["paniki", "bat"], ["pato", "duck"], ["gansa", "goose"], ["uwak", "crow"], ["maya", "sparrow"], ["lawin", "hawk"],
  ["paru-paro", "butterfly"], ["paruparo", "butterfly"], ["bubuyog", "bee"], ["gagamba", "spider"], ["alakdan", "scorpion"],
  ["langgam", "ant"], ["suso", "snail"], ["isda", "fish"], ["pugita", "octopus"], ["alimango", "crab"], ["unggoy", "monkey"],
  ["matsing", "monkey"], ["ahas", "snake"], ["sawa", "python"], ["buwaya", "crocodile"], ["butiki", "lizard"],
  ["bayawak", "monitor lizard"], ["pagong", "turtle"], ["agila", "eagle"], ["kuwago", "owl"], ["loro", "parrot"],
  ["leon", "lion"], ["tigre", "tiger"], ["usa", "deer"], ["ibon", "bird"], ["dinosauro", "dinosaur"],
]);

// Words that look like an animal word but are something else in a visitor's sentence
// ("Saan ang CR, pusa?" is unlikely; but "maya" is also "later", "baka" is also "maybe", "suso" a breast)
const AMBIGUOUS = new Set(["maya", "baka", "suso", "bat", "seal", "crab", "fish", "bee", "ant", "mouse", "squirrel", "duck"]);
const AMBIGUOUS_CONTEXT = /\b(where|nasaan|saan|nasan|see|makita|makikita|find|have|meron|mayroon|may|the|ang|yung|ung|eat|kinakain|live|habitat|tirahan|about|tungkol|look|itsura|how\s+(big|heavy|tall|long|fast))\b/i;

/**
 * The common animal a message names, as {said, english}, or null. Ambiguous words ("baka" is also
 * "maybe") count only in an animal question.
 */
export function commonAnimalIn(message: string): { said: string; english: string } | null {
  const words = message.toLowerCase().replace(/[^\p{L}\s-]/gu, " ").split(/\s+/).filter(Boolean);
  for (const w of words) {
    const english = COMMON_ANIMALS[w];
    if (!english) continue;
    if (AMBIGUOUS.has(w) && !AMBIGUOUS_CONTEXT.test(message)) continue;
    return { said: w, english };
  }
  return null;
}

/** "aso" -> "aso (dog)"; "dog" -> "dog" */
export const animalLabel = (a: { said: string; english: string }) => (a.said === a.english || a.said === `${a.english}s` ? a.english : `${a.said} (${a.english})`);

const VISITOR_GROUPS: [RegExp, string][] = [
  [/\bseniors?\b|senior\s+citizens?|\bosca\b|\blola\b|\blolo\b|matatanda/i, "senior citizen"],
  [/\bpwds?\b|disab|may\s+kapansanan/i, "PWD"],
  [/\bstudents?\b|estudyante/i, "student"],
  [/\bteachers?\b|\bguro\b|\blgu\b|employees?/i, "teacher / LGU employee"],
  [/\bbab(y|ies)\b|toddlers?|infants?|\b[12]\s*(year|yr|taon)|dalawang\s+taon/i, "child 2 years old and below"],
  [/\bkids?\b|\bchild(ren)?\b|\bbata\b/i, "child"],
  [/\bresidents?\b|taga-?maynila|\bmanila\s+resident/i, "Manila resident"],
  [/\badults?\b|\bmatanda\b/i, "adult"],
];

/** The visitor groups a ticket question is about ("senior citizen", "student"); empty for everyone. */
export function visitorGroups(message: string): string[] {
  return VISITOR_GROUPS.filter(([re]) => re.test(message)).map(([, g]) => g);
}

export type Entities = {
  /** Animals found in the zoo's database */
  animals: string[];
  /** An animal named that the database doesn't have */
  unknown_animal: string | null;
  /** An exhibit or map place named */
  place: string | null;
  /** A kind of facility asked for (restroom, food_stall, emergency, exit, entrance) */
  facility_type: string | null;
  /** Visitor groups (ticket questions) */
  visitor_groups: string[];
  /** The information category asked for */
  category: string;
};

/** What each intent asks about, as a category name for the entity record */
export const CATEGORY: Record<string, string> = {
  ANIMAL_LOCATION: "animal location", ANIMAL_INFORMATION: "animal profile", ANIMAL_DIET: "animal diet",
  ANIMAL_HABITAT: "animal habitat", ANIMAL_CHARACTERISTICS: "animal characteristics", TICKET_PRICE: "admission fee",
  TICKET_DISCOUNT: "admission discount", OPERATING_HOURS: "operating hours", ZOO_LOCATION: "zoo address",
  FACILITY_LOCATION: "facility location", NAVIGATION: "walking route", EXHIBIT_INFORMATION: "exhibit contents",
  VISITOR_GUIDELINES: "zoo rules", VISITOR_SERVICES: "visitor services", GREETINGS: "greeting",
  GENERAL_ZOO_INQUIRY: "general zoo information", UNKNOWN_OR_UNSUPPORTED: "unsupported", EMERGENCY: "emergency",
  EVENTS: "events", PARKING: "parking", ANIMAL_COUNT: "animal count", FACILITY_COUNT: "facility count",
};
