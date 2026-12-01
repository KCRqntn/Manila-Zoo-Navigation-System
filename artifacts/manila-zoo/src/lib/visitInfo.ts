/**
 * Official Manila Zoo operating hours and admission rates (rates updated September 14, 2023).
 * Keep in sync with the chatbot's copy in api-server/src/lib/visitInfo.ts.
 */
type Text = { en: string; fil: string };

// The official schedule: Mondays open later (11:00 AM); Tuesdays to Sundays at 9:00 AM; all close at 8:00 PM
const MONDAY_TIME = "11:00 AM – 8:00 PM";
const REGULAR_TIME = "9:00 AM – 8:00 PM";

/** Summary rows, Monday first (the offline chatbot's answer) */
export const HOURS: { days: Text; time: string }[] = [
  { days: { en: "Mondays", fil: "Lunes" }, time: MONDAY_TIME },
  { days: { en: "Tuesdays – Sundays", fil: "Martes – Linggo" }, time: REGULAR_TIME },
  { days: { en: "Holidays (Monday)", fil: "Holiday (Lunes)" }, time: MONDAY_TIME },
];

/** Each day of the week, Monday to Sunday (the Hours & Tickets page). Manila Zoo has no closed day. */
export const WEEK_HOURS: { day: Text; time: string; late?: boolean }[] = [
  { day: { en: "Monday", fil: "Lunes" }, time: MONDAY_TIME, late: true },
  { day: { en: "Tuesday", fil: "Martes" }, time: REGULAR_TIME },
  { day: { en: "Wednesday", fil: "Miyerkules" }, time: REGULAR_TIME },
  { day: { en: "Thursday", fil: "Huwebes" }, time: REGULAR_TIME },
  { day: { en: "Friday", fil: "Biyernes" }, time: REGULAR_TIME },
  { day: { en: "Saturday", fil: "Sabado" }, time: REGULAR_TIME },
  { day: { en: "Sunday", fil: "Linggo" }, time: REGULAR_TIME },
];
/** The one holiday schedule shown: a holiday on a Monday keeps Monday's hours */
export const HOLIDAY_HOURS: { day: Text; time: string }[] = [
  { day: { en: "Holidays (Monday)", fil: "Holiday (Lunes)" }, time: MONDAY_TIME },
];
export const LAST_ENTRY = "6:00 PM";

export const RATES_UPDATED: Text = { en: "Updated September 14, 2023", fil: "Na-update noong Setyembre 14, 2023" };

/** Rate per visitor type; `nonManila` is null when one price applies to everyone in the group. */
export const RATES: { who: Text; manila: string; nonManila: string | null; note?: Text }[] = [
  { who: { en: "Adults and children 3 years old and above", fil: "Matatanda at mga batang 3 taong gulang pataas" }, manila: "₱150", nonManila: "₱300" },
  { who: { en: "Students", fil: "Mga estudyante" }, manila: "₱100", nonManila: "₱200" },
  {
    who: { en: "Senior citizens and PWDs", fil: "Senior citizen at PWD" },
    note: { en: "20% discount", fil: "20% diskwento" },
    manila: "₱120", nonManila: "₱240",
  },
  {
    who: { en: "Children 2 years old and below", fil: "Mga batang 2 taong gulang pababa" },
    note: { en: "No registration needed", fil: "Hindi kailangang magparehistro" },
    manila: "Free", nonManila: null,
  },
  {
    who: { en: "Manila LGU employees and teachers under the Manila Division of City Schools", fil: "Mga empleyado ng Manila LGU at guro sa ilalim ng Manila Division of City Schools" },
    manila: "₱100", nonManila: null,
  },
];

/**
 * Filipino for the admission-rate labels stored in the Ticket Prices dataset (entered in English).
 * A label an admin adds later that isn't listed here shows as entered.
 */
export const TICKET_TEXT_FIL: Record<string, string> = {
  "Adults and children 3 years old and above": "Matatanda at mga batang 3 taong gulang pataas",
  "Students": "Mga estudyante",
  "Senior citizens and PWDs (20% discount)": "Senior citizen at PWD (20% diskwento)",
  "Senior citizens and PWDs": "Senior citizen at PWD",
  "Children 2 years old and below": "Mga batang 2 taong gulang pababa",
  "Manila LGU employees and teachers under the Manila Division of City Schools": "Mga empleyado ng Manila LGU at guro sa ilalim ng Manila Division of City Schools",
  "Senior citizens of Manila with a valid OSCA ID (Wednesdays)": "Mga senior citizen ng Maynila na may valid OSCA ID (tuwing Miyerkules)",
  "Valid ID required": "Kailangan ng valid ID",
  "Registration not required": "Hindi kailangang magparehistro",
  "Free every Wednesday": "Libre tuwing Miyerkules",
};

export const SENIOR_WEDNESDAY: Text = {
  en: "Senior citizens of Manila with a valid OSCA ID visit free every Wednesday.",
  fil: "Libre ang mga senior citizen ng Maynila na may valid OSCA ID tuwing Miyerkules.",
};

export const ID_REMINDER = {
  lead: {
    en: "Discounted visitors must present a valid ID when entering Manila Zoo:",
    fil: "Ang mga may diskwentong bisita ay kinakailangang magpakita ng kanilang valid ID bago pumasok ng Manila Zoo:",
  },
  items: [
    { en: "Manila residents: a valid ID with a Manila address", fil: "Residente ng Maynila: valid ID na may address sa Maynila" },
    { en: "Non-Manila residents: a valid ID", fil: "Hindi residente ng Maynila: valid ID" },
  ],
  thanks: { en: "Thank you for your understanding and cooperation.", fil: "Salamat sa inyong pang-unawa at pakikiisa." },
};
