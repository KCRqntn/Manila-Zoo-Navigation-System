/**
 * Official Manila Zoo operating hours and admission rates (rates updated September 14, 2023).
 * Used by the chatbot and the FAQ. Keep in sync with the website's copy in
 * manila-zoo/src/lib/visitInfo.ts.
 */
export const HOURS_ANSWER = {
  en: "Manila Zoo is open every day.\n" +
    "• Mondays: 11:00 AM – 8:00 PM\n" +
    "• Tuesdays to Sundays: 9:00 AM – 8:00 PM\n" +
    "• Holidays (Monday): 11:00 AM – 8:00 PM\n" +
    "Last entry of visitors is at 6:00 PM.",
  fil: "Bukas ang Manila Zoo araw-araw.\n" +
    "• Lunes: 11:00 AM – 8:00 PM\n" +
    "• Martes hanggang Linggo: 9:00 AM – 8:00 PM\n" +
    "• Holiday (Lunes): 11:00 AM – 8:00 PM\n" +
    "Ang huling pagpasok ng mga bisita ay 6:00 PM.",
};

/** Earlier wordings of HOURS_ANSWER, so saved FAQ answers still in that exact text are updated (seedInfoFix.ts) */
export const PREVIOUS_HOURS_ANSWERS = {
  en: ["Manila Zoo is open every day.\n• Tuesdays to Sundays: 9:00 AM – 8:00 PM\n• Holidays: 9:00 AM – 8:00 PM\n• Mondays (including Monday holidays): 11:00 AM – 8:00 PM\nLast entry of visitors is at 6:00 PM."],
  fil: ["Bukas ang Manila Zoo araw-araw.\n• Martes hanggang Linggo: 9:00 AM – 8:00 PM\n• Mga holiday: 9:00 AM – 8:00 PM\n• Lunes (kasama ang holiday na tumapat sa Lunes): 11:00 AM – 8:00 PM\nAng huling pagpasok ng mga bisita ay 6:00 PM."],
};

export const TICKETS_ANSWER = {
  en: "Admission rates (updated September 14, 2023), Manila residents / non-Manila residents:\n" +
    "• Adults and children 3 years old and above: ₱150 / ₱300\n" +
    "• Students: ₱100 / ₱200\n" +
    "• Senior citizens and PWDs (20% discount): ₱120 / ₱240\n" +
    "• Children 2 years old and below: free (no registration needed)\n" +
    "• Manila LGU employees and teachers under the Manila Division of City Schools: ₱100\n" +
    "Senior citizens of Manila with a valid OSCA ID visit free every Wednesday.\n" +
    "Discounted visitors must show a valid ID at the entrance (Manila residents: an ID with a Manila address).",
  fil: "Presyo ng pagpasok (na-update noong Setyembre 14, 2023), residente ng Maynila / hindi residente ng Maynila:\n" +
    "• Matatanda at mga batang 3 taong gulang pataas: ₱150 / ₱300\n" +
    "• Mga estudyante: ₱100 / ₱200\n" +
    "• Senior citizen at PWD (20% diskwento): ₱120 / ₱240\n" +
    "• Mga batang 2 taong gulang pababa: libre (hindi kailangang magparehistro)\n" +
    "• Mga empleyado ng Manila LGU at guro sa ilalim ng Manila Division of City Schools: ₱100\n" +
    "Libre ang mga senior citizen ng Maynila na may valid OSCA ID tuwing Miyerkules.\n" +
    "Paalala: Ang mga may diskwentong bisita ay kinakailangang magpakita ng kanilang valid ID bago pumasok ng Manila Zoo.",
};
