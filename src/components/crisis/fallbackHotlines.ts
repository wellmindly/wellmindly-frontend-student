import type { CrisisHotline } from "./hotlines";

/**
 * Bundled copy of a few helplines, shown when GET /students/hotlines fails or
 * returns nothing, so /crisis never ends on "0 helplines".
 *
 * Every field below is copied verbatim from the backend's
 * prisma/data/hotlines.json. Do not edit a number here without changing it
 * there. There is no international pointer: that file has no entry for one.
 */
export const FALLBACK_HOTLINES: CrisisHotline[] = [
  {
    id: "fallback-us-988",
    name: "988 Suicide & Crisis Lifeline",
    description:
      "The 988 Suicide & Crisis Lifeline provides free and confidential support 24/7 for people in distress, prevention and crisis resources for you or your loved ones across the United States.",
    phone: "988",
    website: "https://988lifeline.org",
    category: "Crisis & Suicide Support",
    country: "United States",
  },
  {
    id: "fallback-in-telemanas",
    name: "Tele-MANAS",
    description:
      "Tele-MANAS is the Government of India's free 24/7 national tele-mental health helpline. Call 14416 or 1-800-891-4416 for support in multiple Indian languages.",
    phone: "14416",
    website: "https://telemanas.mohfw.gov.in",
    category: "Crisis & Suicide Support",
    country: "India",
  },
  {
    id: "fallback-in-aasra",
    name: "AASRA",
    description:
      "AASRA (http://www.aasra.info/): +91-22-27546669 is a 24-hours a day, 7 days a week nationwide voluntary, professional and confidential services.",
    phone: "+912227546669",
    website: "http://www.aasra.info/",
    category: "Crisis & Suicide Support",
    country: "India",
  },
  {
    id: "fallback-uk-samaritans",
    name: "Samaritans Helpline",
    description: "Samaritans Helpline can be reached at 116 123.",
    phone: "116-123",
    website: "",
    category: "Crisis & Suicide Support",
    country: "England",
  },
  {
    id: "fallback-ec-msp-171",
    name: "Línea de Apoyo Emocional (MSP)",
    description:
      "Free emotional support and crisis line run by Ecuador's Ministerio de Salud Pública (MSP). Call 171 and choose option 6. In Spanish.",
    phone: "171",
    website: "",
    category: "Crisis & Suicide Support",
    country: "Ecuador",
  },
  {
    id: "fallback-ae-800hope",
    name: "800 HOPE Mental Health Support Line",
    description:
      "The UAE national mental health support line, 800 HOPE (800 4673), offers free, confidential psychological support by phone.",
    phone: "8004673",
    website: "",
    category: "Crisis & Suicide Support",
    country: "United Arab Emirates",
  },
];
