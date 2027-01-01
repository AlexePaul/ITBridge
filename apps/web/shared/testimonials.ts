export interface Testimonial {
  quote: string;
  /** How the parent is credited. No names — these are children's parents. */
  source: string;
}

/**
 * Real messages from parents, published with their consent.
 *
 * Deliberately not marked up as schema.org Review or AggregateRating: reviews a
 * business collects on its own site are self-serving, Google does not show rich
 * results for them, and marking them up anyway is the kind of thing that earns
 * a manual action. They are here to be read by a parent, and quoted by an
 * assistant, as plain text.
 */
export const TESTIMONIALS = {
  /** The home page pull-quote. */
  home: {
    quote:
      "Cel mai mult mă bucură faptul că a început să vadă calculatorul altfel. Nu îl mai percepe " +
      "doar ca pe un mijloc de distracție, ci ca pe un instrument cu ajutorul căruia poate crea, " +
      "experimenta și învăța. Vine de la cursuri entuziasmată și abia așteaptă să ne arate ce a făcut.",
    source: "Mama unei eleve din clasa a IV-a",
  },
  /** On the courses page, where a parent is deciding: one small child, one result. */
  courses: [
    {
      quote:
        "De când a început cursurile de IT, am observat că fiul meu este mult mai curios și mai " +
        "dornic să descopere lucruri noi. Îmi place foarte mult că la fiecare întâlnire învață " +
        "ceva practic, dar și că se distrează. Se vede că profesorii au răbdare și știu să " +
        "lucreze cu cei mici.",
      source: "Mama lui Andrei, elev în clasa a III-a",
    },
    {
      quote:
        "Când ne-a spus nota de la Informatică, am știut că toată munca a meritat. A obținut 9,80 " +
        "la Bacalaureat, iar noi, ca părinți, nu puteam fi mai mândri. Mulțumim pentru răbdare, " +
        "explicații și pentru că l-ați ajutat să aibă încredere în el!",
      source: "Mama unui absolvent de clasa a XII-a",
    },
  ] satisfies Testimonial[],
  /** On the about page, under the two teachers it is about. */
  about: {
    quote:
      "Suntem extrem de mulțumiți de rezultatul obținut la Bacalaureat. A luat o notă foarte mare " +
      "la Informatică, iar pentru noi a fost dovada că toată munca și pregătirea din timpul " +
      "anului au dat rezultate. Ne bucurăm enorm că am ales să continue pregătirea alături de voi.",
    source: "Mama unui absolvent de clasa a XII-a",
  },
} satisfies Record<string, Testimonial | Testimonial[]>;

/**
 * Two reviews families left on Google, chosen by the school. Word for word apart from typos, with
 * at most a first name. Plain text for the reason above: no Review markup, and no star count that
 * would go stale.
 */
export const GOOGLE_REVIEWS: Testimonial[] = [
  {
    quote:
      "Copiii participă de un an la cursurile de IT și suntem foarte mulțumiți. Profesorii sunt " +
      "răbdători, implicați și atenți cu copiii. Recomandăm cu tot dragul IT Bridge School!",
    source: "Andra, mama unor gemeni din clasa I",
  },
  {
    quote:
      "Recomand cursurile organizate de echipa IT Bridge School. Fetița le urmează de un an și " +
      "este foarte entuziasmată la fiecare ședință!",
    source: "Mama unei eleve care vine la noi de un an",
  },
];

/**
 * The reviews of the main address, where nearly all of them are. By place id, because the listing's
 * own share link opens the map with the reviews a scroll away.
 */
export const GOOGLE_REVIEWS_HREF =
  "https://search.google.com/local/reviews?placeid=ChIJu6h9NSUDskARtObzz9WhqNQ";
