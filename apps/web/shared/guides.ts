/**
 * The guides under /ghid, in the order a parent meets the questions: whether,
 * with what, where, and — years later — the exam.
 *
 * Only what a list of guides needs: the link text and one sentence. The title
 * and description a search engine reads are in seo.ts, with every other page's;
 * a test holds the two lists together.
 */
export interface Guide {
  slug: string;
  /** The question, as it reads in a link and in the page's H1. */
  title: string;
  /** The answer in one sentence, shown under the link. */
  blurb: string;
  /** Who it was written for, as the small line above the question. */
  audience: string;
  /** Reading time, rounded up from the word count at about 200 words a minute. */
  minutes: number;
  /** The day it first went up. Later revisions move `updated` in seo.ts, not this. */
  published: string;
}

export const GUIDES: Guide[] = [
  {
    slug: "de-la-ce-varsta-programare",
    audience: "Pentru părinți cu copii de 6–13 ani",
    minutes: 4,
    title: "De la ce vârstă poate învăța un copil programare?",
    blurb:
      "De la 6 ani calculatorul ca unealtă, de la 9 ani primele programe în Scratch, de la 13 " +
      "ani C++. Ce poate face la fiecare vârstă.",
    published: "2026-12-10",
  },
  {
    slug: "scratch-python-sau-cpp",
    audience: "Pentru părinți cu copii de 9–15 ani",
    minutes: 3,
    title: "Scratch, Python sau C++: cu ce începe un copil?",
    blurb:
      "Sub 12–13 ani, Scratch. Apoi C++ pentru olimpiadă și BAC, sau Python pentru alte " +
      "scopuri. Ideile sunt aceleași în toate trei.",
    published: "2026-12-10",
  },
  {
    slug: "cum-alegi-curs-programare-copii",
    audience: "Pentru părinți care compară școli",
    minutes: 4,
    title: "Cum alegi un curs de programare pentru copii în București",
    blurb:
      "Opt întrebări de pus oricărei școli înainte de înscriere, cu răspunsurile noastre la " +
      "fiecare.",
    published: "2026-12-10",
  },
  {
    slug: "bac-informatica-cum-te-pregatesti",
    audience: "Pentru elevi de liceu și părinții lor",
    minutes: 3,
    title: "BAC la informatică: cum arată proba și cum te pregătești",
    blurb:
      "Cine dă proba, ce cer cele trei subiecte, în ce limbaj se scrie și cum arată o pregătire " +
      "care ține.",
    published: "2026-12-10",
  },
];

export const findGuide = (slug: string) => GUIDES.find((guide) => guide.slug === slug);
