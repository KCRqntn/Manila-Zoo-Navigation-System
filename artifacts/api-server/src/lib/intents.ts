import type { Aspect } from "./animalAnswers";

/**
 * ZooBot v6 intent taxonomy.
 *
 * The fine-tuned mBERT model (ai-training/train.py) predicts one of these 20 intents. Each intent is
 * answered by one "handler" in routes/chat.ts, which retrieves only that category of information
 * (ticket prices from the Ticket Prices dataset, hours from visitInfo, an animal's exhibit from the
 * animals and map tables, ...). Several intents share a handler: the four animal-detail intents all
 * read the animal's record, and the intent says which field to answer from.
 */
export const INTENTS = [
  "ANIMAL_LOCATION", "ANIMAL_INFORMATION", "ANIMAL_DIET", "ANIMAL_HABITAT", "ANIMAL_CHARACTERISTICS",
  "TICKET_PRICE", "TICKET_DISCOUNT", "OPERATING_HOURS", "ZOO_LOCATION", "FACILITY_LOCATION", "NAVIGATION",
  "EXHIBIT_INFORMATION", "VISITOR_GUIDELINES", "VISITOR_SERVICES", "GREETINGS", "GENERAL_ZOO_INQUIRY",
  "UNKNOWN_OR_UNSUPPORTED", "EMERGENCY", "EVENTS", "PARKING",
  // v7: "How many tigers / animals?" and "How many / what facilities?" are answered with database counts
  "ANIMAL_COUNT", "FACILITY_COUNT",
] as const;
export type Intent = (typeof INTENTS)[number];

export type Handler =
  | "animal_location" | "animal_info" | "tickets" | "zoo_hours" | "zoo_location" | "facilities" | "navigation"
  | "exhibit_info" | "guidelines" | "services" | "greeting" | "general" | "out_of_scope" | "emergency" | "events"
  | "parking" | "not_recorded" | "animal_count" | "facility_count";

const HANDLER: Record<Intent, Handler> = {
  ANIMAL_LOCATION: "animal_location",
  ANIMAL_INFORMATION: "animal_info", ANIMAL_DIET: "animal_info", ANIMAL_HABITAT: "animal_info", ANIMAL_CHARACTERISTICS: "animal_info",
  TICKET_PRICE: "tickets", TICKET_DISCOUNT: "tickets",
  OPERATING_HOURS: "zoo_hours",
  ZOO_LOCATION: "zoo_location",
  FACILITY_LOCATION: "facilities",
  NAVIGATION: "navigation",
  EXHIBIT_INFORMATION: "exhibit_info",
  VISITOR_GUIDELINES: "guidelines",
  VISITOR_SERVICES: "services",
  GREETINGS: "greeting",
  GENERAL_ZOO_INQUIRY: "general",
  UNKNOWN_OR_UNSUPPORTED: "out_of_scope",
  EMERGENCY: "emergency", EVENTS: "events", PARKING: "parking",
  ANIMAL_COUNT: "animal_count", FACILITY_COUNT: "facility_count",
};

// Intents of the previous model (v5, 12 intents), so an older model on the AI service still works
const LEGACY: Record<string, Handler> = {
  animal_location: "animal_location", animal_info: "animal_info", tickets: "tickets", zoo_hours: "zoo_hours",
  facilities: "facilities", navigation: "navigation", greeting: "greeting", general: "general",
  out_of_scope: "out_of_scope", emergency: "emergency", events: "events", parking: "parking",
};

export const isIntent = (s: string): s is Intent => (INTENTS as readonly string[]).includes(s);

/** The handler that answers a model intent (v6 or the older v5 names); null for an unknown name. */
export function handlerFor(intent: string): Handler | null {
  return isIntent(intent) ? HANDLER[intent] : LEGACY[intent] ?? null;
}

/**
 * The animal detail an animal intent asks for, used only when the wording itself names no detail
 * ("Saan galing ang capybara?" names none the rules know, but ANIMAL_HABITAT says it is the habitat).
 */
export function aspectHint(intent: string): Aspect[] | null {
  switch (intent) {
    case "ANIMAL_DIET": return ["diet"];
    case "ANIMAL_HABITAT": return ["habitat"];
    case "ANIMAL_CHARACTERISTICS": return ["appearance"];
    case "ANIMAL_LOCATION": return ["location"];
    default: return null;
  }
}

const DISCOUNT_WORDS = /\b(discount|diskwento|promo|free|libre|bawas|osca|senior|pwds?|students?|estudyante|teachers?|guro|babies|baby|toddlers?|kids?|children|bata|residents?|taga-?maynila)\b/i;
const ASKS_PRICE = /\bhow\s+much\b|\bmagkano\b|\bprice|\bpresyo\b|\bcost\b|\brates?\b|\bfee\b|\bbayad\b/i;

/**
 * The intent to report for the answer actually given. When the rules in chat.ts move a message to
 * another handler (e.g. a safety answer), the model's label no longer describes the answer, so the
 * handler's own intent is reported, refined by the details asked for.
 */
export function reportedIntent(handler: string, modelIntent: string | null, aspects: Aspect[], message: string): Intent {
  if (modelIntent && isIntent(modelIntent) && HANDLER[modelIntent] === handler) return modelIntent;
  switch (handler) {
    case "animal_location": return "ANIMAL_LOCATION";
    case "animal_info":
      if (aspects.includes("diet") || aspects.includes("feeding")) return "ANIMAL_DIET";
      if (aspects.includes("habitat")) return "ANIMAL_HABITAT";
      if (aspects.some(a => a === "appearance" || a === "weight" || a === "height")) return "ANIMAL_CHARACTERISTICS";
      return "ANIMAL_INFORMATION";
    case "tickets": return DISCOUNT_WORDS.test(message) && !ASKS_PRICE.test(message) ? "TICKET_DISCOUNT" : "TICKET_PRICE";
    case "zoo_hours": return "OPERATING_HOURS";
    case "zoo_location": return "ZOO_LOCATION";
    case "facilities": return "FACILITY_LOCATION";
    case "navigation": return "NAVIGATION";
    case "exhibit_info": return "EXHIBIT_INFORMATION";
    case "guidelines": case "safety": return "VISITOR_GUIDELINES";
    case "services": return "VISITOR_SERVICES";
    case "greeting": return "GREETINGS";
    case "general": case "not_recorded": return "GENERAL_ZOO_INQUIRY";
    case "emergency": return "EMERGENCY";
    case "events": return "EVENTS";
    case "parking": return "PARKING";
    case "animal_count": return "ANIMAL_COUNT";
    case "facility_count": return "FACILITY_COUNT";
    default: return "UNKNOWN_OR_UNSUPPORTED";
  }
}

/** Example questions offered when ZooBot isn't sure what was asked, for the intents it thought likeliest. */
export const SUGGESTIONS: Record<Handler, { en: string; fil: string }> = {
  animal_location: { en: "Where is the lion?", fil: "Saan makikita ang leon?" },
  animal_info: { en: "What does the zebra eat?", fil: "Ano ang kinakain ng zebra?" },
  tickets: { en: "How much is the ticket?", fil: "Magkano ang ticket?" },
  zoo_hours: { en: "What time does the zoo open?", fil: "Anong oras bukas ang zoo?" },
  zoo_location: { en: "What is the address of Manila Zoo?", fil: "Ano ang address ng Manila Zoo?" },
  facilities: { en: "Where is the nearest restroom?", fil: "Saan ang pinakamalapit na CR?" },
  navigation: { en: "How do I get to the Aviary?", fil: "Paano pumunta sa Aviary?" },
  exhibit_info: { en: "What animals are in the Aviary?", fil: "Anong mga hayop ang nasa Aviary?" },
  guidelines: { en: "Can I bring food inside?", fil: "Pwede bang magdala ng pagkain?" },
  services: { en: "Are wheelchairs available?", fil: "May wheelchair ba?" },
  greeting: { en: "What can you do?", fil: "Ano ang kaya mong gawin?" },
  general: { en: "What is the history of Manila Zoo?", fil: "Ano ang kasaysayan ng Manila Zoo?" },
  out_of_scope: { en: "What animals are there?", fil: "Anong mga hayop ang meron?" },
  emergency: { en: "Where is the first aid station?", fil: "Saan ang first aid?" },
  events: { en: "Are there any events this weekend?", fil: "May event ba ngayong weekend?" },
  parking: { en: "Where can I park?", fil: "Saan pwedeng mag-park?" },
  not_recorded: { en: "Tell me about the capybara", fil: "Ano ang capybara?" },
  animal_count: { en: "How many animals are in the zoo?", fil: "Ilan ang hayop sa zoo?" },
  facility_count: { en: "What facilities are available?", fil: "Anong mga pasilidad ang meron?" },
};

/**
 * A counting question ("How many tigers?", "Ilan ang facilities?"), but not "how many years / kilos /
 * hours / tickets", which ask for a lifespan, a weight, a duration or a price.
 */
export const COUNT_QUESTION = /\b(how\s+many|ilan|ilang|number\s+of|total\s+(number|count)|count\s+of|gaano\s+karami)\b/i;
export const NOT_A_COUNT = /\b(years?|yrs?|taon|kilos?|kg|hours?|hrs?|oras|minutes?|mins?|minuto|legs?|paa|hectares?|ektarya|tickets?|tiket|days?|araw|times?|beses|pesos?|people|tao|visitors?|bisita|meters?|metro|km)\b/i;
export const isCountQuestion = (message: string) => COUNT_QUESTION.test(message) && !NOT_A_COUNT.test(message);
