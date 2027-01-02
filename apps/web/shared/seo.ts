import { isParked } from "./parked-pages";
import { SCHOOL_EMAIL, SCHOOL_PHONE } from "./school";
import {
  BAC_INDIVIDUAL_HOURS,
  BAC_INDIVIDUAL_PRICE,
  MODULE_WEEKS_MAX,
  MODULE_WEEKS_MIN,
  PRICE_ONE_CHILD,
} from "./courses";

/**
 * The day the facts on the fact-carrying pages were last checked, or the pages
 * themselves last changed in a way a reader would notice. Update this one line
 * when a price, an address or a timetable changes, and when titles, headings or
 * descriptions are rewritten — `lastmod` in the sitemap reads it too.
 *
 * Machine-readable because `dateModified` in the structured data reads it, and
 * a date is how a model settles a contradiction between two sources: prices and
 * timetables outlive their accuracy in search results, in directories and in the
 * memory of assistants trained a year ago, and an undated page loses that
 * argument to a confident older one.
 */
export const CONTENT_UPDATED_ISO = "2026-12-29";

const MONTHS_RO = [
  "ianuarie",
  "februarie",
  "martie",
  "aprilie",
  "mai",
  "iunie",
  "iulie",
  "august",
  "septembrie",
  "octombrie",
  "noiembrie",
  "decembrie",
];

/**
 * The same day as a reader sees it, derived rather than retyped — two constants
 * spelling one date is two constants that eventually disagree.
 */
export const monthAndYear = (iso: string) =>
  `${MONTHS_RO[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`;

export const CONTENT_UPDATED = monthAndYear(CONTENT_UPDATED_ISO);

export interface PageSeo {
  path: string;
  /** The whole <title>, brand included. */
  title: string;
  description: string;
  /** One line for llms.txt — what a reader would find here. */
  summary: string;
  priority: number;
  /**
   * The day this page was written or last revised, where that is not the day
   * the school's facts were last checked. A guide is dated on its own: it is
   * an article, and a reader weighs it by when it was written.
   */
  updated?: string;
}

/** The date a page carries in the sitemap and in its structured data. */
export const pageUpdated = (page: { updated?: string }) => page.updated ?? CONTENT_UPDATED_ISO;

const STATIC_PAGES: PageSeo[] = [
  {
    path: "/",
    // "IT" is the word parents type — "cursuri it" is the one Romanian query
    // Search Console shows for this site — and it appeared in no title outside
    // the brand. No brand suffix, as on the location pages: with it the title
    // ran to 69 characters and Google cut the end of it, and the site name is
    // printed on its own line from the WebSite node anyway.
    title: "Cursuri IT și programare pentru copii în București",
    // The service first, then the price, then both sectors: a snippet is read
    // against the query, and "cursuri it sector 6" should find its words in it.
    description:
      "Cursuri IT și programare pentru copii în București, de la clasa 0 la BAC. Grupe mici, " +
      `${PRICE_ONE_CHILD} lei pe lună, în Drumul Taberei (Sector 6) și Străulești (Sector 1).`,
    summary:
      "Prezentarea școlii: ce se învață, cele două locații din București, prețuri și contact.",
    priority: 1,
  },
  {
    path: "/cursuri",
    // "Informatică" and "elevi" joined the title in December 2026: Search Console
    // showed "cursuri informatica elevi" at position 58, and neither word was in
    // any title outside the Bacalaureat page. Added beside "programare" and
    // "copii", not in their place. No brand suffix, as on the location pages:
    // with it the title runs past 85 characters.
    title: "Cursuri de informatică și programare pentru copii și elevi, 6–19 ani",
    // "Informatică" here and "IT" on the home page: the two pages used to open
    // with the same phrase and compete for it. Each now owns one.
    // The price inside the first eighty characters: a snippet is cut at about
    // 155 on a desktop and 120 on a phone, and the price is what gets the click.
    description:
      `Cursuri de informatică și programare pentru copii și elevi de 6–19 ani, ${PRICE_ONE_CHILD} lei pe lună. ` +
      "Șase niveluri, de la primii pași pe calculator la C++ și BAC, în module de " +
      `${MODULE_WEEKS_MIN}–${MODULE_WEEKS_MAX} săptămâni.`,
    summary:
      "Cele șase niveluri de curs pe vârste, cum decurge înscrierea, prețurile și întrebările frecvente.",
    priority: 0.9,
    // "Informatică" and "elevi" joined the title, the description and the lede;
    // four days later the <h1> took the searched phrase and the city.
    updated: "2026-12-19",
  },
  {
    path: "/despre-noi",
    title: "Profesorii: Alexe Vasile Paul și Alexe Ana Iulia | IT Bridge School",
    description:
      "Cine predă la IT Bridge School: Alexe Vasile Paul, programare și algoritmi, și Alexe Ana " +
      "Iulia, competențe digitale și creativitate.",
    summary: "Profesorii, formarea lor, valorile școlii și cele două locații.",
    priority: 0.7,
  },
  {
    path: "/contact",
    title: "Contact: telefon, email și locațiile | IT Bridge School",
    description:
      `Telefon ${SCHOOL_PHONE}, email ${SCHOOL_EMAIL}. Două locații: Valea Oltului 73, Sector 6, ` +
      "și Șos. București-Târgoviște 19A, Sector 1.",
    summary: "Telefon, email, program de lucru, adresele și hărțile celor două locații.",
    priority: 0.7,
  },
  {
    path: "/pentru-scoli",
    // The phrase a teacher types, and the one the two chains that already do this rank for:
    // "atelier gratuit programare școala altfel". No brand suffix, for length.
    title: "Atelier gratuit de programare pentru Școala altfel, București",
    // Under 155 characters, so the two sectors survive the cut on a desktop result.
    description:
      "Atelier gratuit de programare pentru clasa ta, de Școala altfel sau de Săptămâna verde. " +
      "Venim la școală, în Sectorul 6 și Sectorul 1.",
    summary:
      "Atelierul gratuit de programare pe care școala îl ține în școli, de Școala altfel sau de " +
      "Săptămâna verde: cum decurge și formularul prin care îl cere un profesor.",
    priority: 0.7,
    updated: "2027-01-02",
  },
  {
    path: "/proba",
    title: "Lecție de probă gratuită | IT Bridge School",
    description:
      "Programează online o lecție de probă gratuită, fără cont și fără telefon. Alegi ziua și ora " +
      "dintre grupele cu locuri libere, la Drumul Taberei sau Străulești.",
    summary:
      "Formularul prin care un părinte își programează singur o lecție de probă gratuită, alegând " +
      "ora dintre grupele care au loc liber.",
    // Second only to the home page: it is the conversion path the whole site leads to, and the one
    // page a search result should land on when somebody types „lecție de probă programare copii".
    priority: 0.9,
  },
];

const LOCATIONS_INDEX: PageSeo = {
  path: "/locatii",
  // The hub is where a sector-level search should land — "cursuri it sector 6"
  // has no neighbourhood in it — so the sectors are in the title. No brand
  // suffix, as on the two location pages, for the same reason of length.
  title: "Locații: cursuri IT pentru copii în Sectorul 6 și Sectorul 1",
  // A hyphen in the street name, as in school.ts and in the PostalAddress on
  // the same page: a matcher reads an en dash as a different address.
  description:
    "Cursuri IT pentru copii la două adrese din București: Valea Oltului 73, Drumul Taberei " +
    "(Sector 6), și Șos. București-Târgoviște 19A, Străulești (Sector 1).",
  summary: "Cele două locații, cu adresă și zonele pe care le acoperă fiecare.",
  priority: 0.8,
  // The <h1> names the two sectors, as the title does.
  updated: "2026-12-19",
};

// Written one at a time, on purpose. A template over SCHOOL_LOCATIONS would
// give the two pages the same sentence with the neighbourhood swapped — the
// pattern the pages themselves are built to avoid — and would put a URL in the
// sitemap for any third location before the page existed.
const LOCATION_PAGES: PageSeo[] = [
  {
    path: "/locatii/drumul-taberei",
    // No brand suffix on the two location titles: with it they run to 70 and 66
    // characters and Google truncates it away anyway. The neighbourhood is the
    // whole point of the page, and the site name still reaches the SERP through
    // og:site_name and the WebSite node.
    // Three words for one thing, one per place: "IT" in the title, "informatică"
    // in the H1, "programare" in the description. A local search is typed with
    // any of them, and usually with the sector.
    title: "Cursuri IT pentru copii în Drumul Taberei, Sector 6",
    description:
      "Cursuri IT și programare pentru copii în Drumul Taberei, pe Valea Oltului 73, Sector 6, " +
      `la 600–850 m de metroul M5. Grupe mici, ${PRICE_ONE_CHILD} lei pe lună.`,
    summary:
      "Locația din Drumul Taberei: cum ajungi cu metroul M5 sau cu autobuzul, program, preț și " +
      "întrebări frecvente.",
    priority: 0.8,
    // Links to the C++ and Bacalaureat pages joined the text.
    updated: "2026-12-19",
  },
  {
    path: "/locatii/straulesti",
    title: "Cursuri IT pentru copii în Străulești, Sector 1",
    description:
      "Cursuri IT și programare pentru copii în Străulești, pe Șos. București-Târgoviște 19A, " +
      `Sector 1, aproape de Bucureștii Noi și Chitila. ${PRICE_ONE_CHILD} lei pe lună.`,
    summary:
      "Locația din Străulești: din ce zone vin copiii, cum ajungi cu mașina sau cu metroul M4, " +
      "program și preț.",
    priority: 0.8,
  },
];

// The legal pages — E22 S2. In the sitemap so they are found and checked (the a11y run reads the
// sitemap back), at the bottom of the list because nobody searches for them.
const LEGAL_PAGES: PageSeo[] = [
  {
    path: "/confidentialitate-si-cookies",
    title: "Confidențialitate și cookie-uri | IT Bridge School",
    description:
      "Ce face site-ul IT Bridge School cu datele tale: mesajele din formularul de contact, harta " +
      "Google și cum o oprești, ce ne poți cere.",
    summary: "Ce date folosește site-ul public și cum oprești harta Google.",
    priority: 0.2,
    updated: "2027-01-02",
  },
  {
    path: "/termeni",
    title: "Termeni și condiții | IT Bridge School",
    description:
      "Termenii de utilizare a contului de părinte: ce e contul, ce poți face din portal, cum se " +
      "facturează, ce se întâmplă cu datele la retragere.",
    summary: "Termenii contului de părinte, acceptați la înregistrare.",
    priority: 0.2,
  },
  {
    path: "/confidentialitate",
    title: "Politica de confidențialitate | IT Bridge School",
    description:
      "Ce date păstrăm despre familie și despre copil, de ce, cât timp, cu cine le împărțim și ce " +
      "drepturi ai.",
    summary: "Nota de informare privind prelucrarea datelor familiei și ale copilului.",
    priority: 0.2,
  },
  {
    path: "/cookies",
    title: "Politica de cookie-uri | IT Bridge School",
    description:
      "Cele cinci cookie-uri proprii ale portalului, ce ține browserul în afara lor, și harta Google " +
      "care se încarcă doar dacă o ceri.",
    summary: "Cookie-urile site-ului și ale portalului, și singurul terț.",
    priority: 0.2,
  },
  {
    path: "/acord-lucrari",
    title: "Acordul pentru lucrările copilului | IT Bridge School",
    description:
      "Ce înseamnă să ne dai voie să folosim lucrările copilului în materialele școlii: unde apar, " +
      "ce nu apare niciodată lângă ele și cum retragi acordul.",
    summary: "Textul acordului pe care îl dă un părinte, copil cu copil, din portal.",
    priority: 0.2,
  },
];

// One per subject, written out like the locations: the title is the phrase a
// parent types, and a template would give six pages one sentence with the
// tool's name swapped. The paths have to match SUBJECTS in subjects.ts —
// a test holds the two lists together.
const SUBJECT_PAGES: PageSeo[] = [
  {
    path: "/cursuri/canva",
    title: "Canva pentru copii, 6–9 ani | IT Bridge School",
    description:
      "Afișe, felicitări și colaje făcute de copii de 6–9 ani, la primul nivel de curs. Text, " +
      "imagine și culoare pe o pagină, cu un rezultat pe care îl arată acasă.",
    summary: "Ce fac copiii de 6–9 ani în Canva și la ce nivel se predă.",
    priority: 0.8,
  },
  {
    path: "/cursuri/tinkercad",
    title: "Tinkercad pentru copii, 6–9 ani | IT Bridge School",
    description:
      "Primele obiecte 3D la 6–9 ani: o casă, o mașină, un breloc cu numele lor, din forme unite " +
      "și scobite în Tinkercad. Grupe mici, la Drumul Taberei și Străulești.",
    summary: "Modelare 3D în Tinkercad la 6–9 ani: ce construiesc copiii și ce învață pe drum.",
    priority: 0.8,
  },
  {
    path: "/cursuri/office",
    title: "Word, PowerPoint și Excel pentru copii | IT Bridge School",
    description:
      "Office pentru copii de 9–11 ani: un referat cu titluri și imagini în Word, o prezentare " +
      "în PowerPoint, un tabel cu o formulă în Excel. Ce cere școala, învățat cu structură.",
    summary:
      "Word, PowerPoint și Excel la 9–11 ani: ce lucrări fac copiii și de ce înainte de programare.",
    priority: 0.8,
  },
  {
    path: "/cursuri/scratch",
    title: "Cursuri Scratch pentru copii, 9–13 ani | IT Bridge School",
    description:
      "Primul joc scris de copil, la 9–13 ani: personaje, scor, bucle și condiții în Scratch. " +
      "Aceleași idei pe care le va scrie în C++ peste doi ani, fără sintaxă.",
    summary:
      "Scratch la 9–13 ani: primul joc, ce noțiuni de programare rămân și la ce nivel se predă.",
    priority: 0.8,
  },
  {
    path: "/cursuri/cpp",
    title: "Cursuri C++, 13–19 ani: olimpiadă și BAC | IT Bridge School",
    description:
      "C++ de la prima instrucțiune la Bacalaureat, 13–19 ani: algoritmi, vectori, structuri de " +
      "date, probleme de olimpiadă. Programa după care se dau examenele.",
    summary:
      "C++ la 13–19 ani: ce probleme rezolvă elevii la fiecare nivel, de ce C++ și nu Python, BAC.",
    priority: 0.8,
    // The exam is taken in C/C++ or Pascal; the lede said C++ alone.
    updated: "2026-12-28",
  },
  {
    path: "/cursuri/bac-informatica",
    // "Meditații" is the word a parent types for this, and it appeared nowhere
    // on the site; the two neighbourhoods are in the H1, not here — the title
    // has room for the city, and one page serves both searches.
    // "Pregătire" joined it in December 2026: Search Console showed "pregatire
    // bacalaureat informatica" and "pregatire bac informatica" at positions
    // 40–47, and the word was in the lede but not in the title.
    title: "Pregătire și meditații BAC informatică, București | IT Bridge School",
    description:
      "Meditații pentru Bacalaureatul la informatică, individual sau în grupă mică, la Drumul " +
      "Taberei, la Străulești sau online: variante de examen, C++, corecturi pe loc. " +
      `${BAC_INDIVIDUAL_PRICE} lei ședința de ${BAC_INDIVIDUAL_HOURS} ore.`,
    summary:
      "Meditații pentru BAC la informatică: cum arată o ședință, cine predă, la ce nivel, la " +
      "ambele locații sau online.",
    priority: 0.8,
    // One-to-one at a price by the session, a group only when one forms. The
    // <h1> opens with "Pregătire", the word the December queries start with.
    updated: "2026-12-28",
  },
];

/**
 * The guides under /ghid: articles that answer what a parent asks before they
 * know they want a course. Written one at a time, like the subject pages, and
 * dated on their own. The paths have to match GUIDES in guides.ts — a test
 * holds the two lists together.
 */
const GUIDES_INDEX: PageSeo = {
  path: "/ghid",
  title: "Ghiduri pentru părinți: programare pentru copii | IT Bridge School",
  description:
    "Răspunsuri scurte la ce întreabă părinții: de la ce vârstă programare, Scratch, Python sau " +
    "C++, cum alegi un curs în București și cum arată BAC-ul la informatică.",
  summary: "Lista ghidurilor pentru părinți, fiecare cu răspunsul în primul paragraf.",
  priority: 0.6,
  updated: "2026-12-10",
};

const GUIDE_PAGES: PageSeo[] = [
  {
    path: "/ghid/de-la-ce-varsta-programare",
    title: "De la ce vârstă poate învăța un copil programare? | IT Bridge School",
    description:
      "De la 6 ani, calculatorul ca unealtă; de la 9 ani, primele programe în Scratch; de la 13 " +
      "ani, C++. Ce poate face un copil la fiecare vârstă și cum îți dai seama că e pregătit.",
    summary:
      "Ce poate învăța un copil la 6, 9, 11 și 13 ani, și cum îți dai seama că e pregătit pentru " +
      "programare.",
    priority: 0.6,
    updated: "2026-12-28",
  },
  {
    path: "/ghid/scratch-python-sau-cpp",
    title: "Scratch, Python sau C++: cu ce începe un copil? | IT Bridge School",
    description:
      "Sub 12–13 ani, Scratch. Apoi un limbaj scris: C++ pentru olimpiadă și BAC, Python pentru " +
      "alte scopuri. Ce are fiecare și de ce ideile contează mai mult decât limbajul.",
    summary:
      "Cele trei limbaje comparate pe vârste și scopuri, și de ce școala merge de la Scratch la C++.",
    priority: 0.6,
    updated: "2026-12-28",
  },
  {
    path: "/ghid/cum-alegi-curs-programare-copii",
    title: "Cum alegi un curs de programare pentru copii în București",
    description:
      "Opt întrebări de pus oricărei școli înainte să înscrii copilul la programare: grupa, " +
      "profesorul, ce face la o oră, unde duce cursul, prețul, drumul. Cu răspunsurile noastre.",
    summary:
      "Opt întrebări de pus oricărei școli de programare pentru copii, cu răspunsurile IT Bridge " +
      "School la fiecare.",
    priority: 0.6,
    updated: "2026-12-10",
  },
  {
    path: "/ghid/bac-informatica-cum-te-pregatesti",
    title: "BAC la informatică: cum arată proba și cum te pregătești | IT Bridge School",
    description:
      "Proba de informatică de la Bacalaureat: cine o dă, ce cer cele trei subiecte, în ce limbaj " +
      "se scrie și cum arată o pregătire care ține, din clasa a XI-a până în iunie.",
    summary:
      "Cine dă proba de informatică la Bacalaureat, ce cer cele trei subiecte și cum se " +
      "pregătește un elev.",
    priority: 0.6,
    updated: "2026-12-28",
  },
];

/**
 * A parked page keeps its copy above and is left out here, so it is in neither the sitemap nor
 * `llms.txt` and is not prerendered — see `parked-pages.ts`.
 */
export const PUBLIC_PAGES: PageSeo[] = [
  ...STATIC_PAGES,
  LOCATIONS_INDEX,
  ...LOCATION_PAGES,
  ...SUBJECT_PAGES,
  ...LEGAL_PAGES,
  GUIDES_INDEX,
  ...GUIDE_PAGES,
].filter((page) => !isParked(page.path));

export const pageSeo = (path: string): PageSeo => {
  const page = PUBLIC_PAGES.find((entry) => entry.path === path);
  if (!page) throw new Error(`No SEO copy declared for ${path}`);
  return page;
};
