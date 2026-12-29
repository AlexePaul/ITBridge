/**
 * The admin menu, once: the sidebar, the phone's bottom bar, the tabs under the header and the
 * „Mai multe" page all read it from here.
 *
 * It was thirty entries, and the office got lost in them. Five are left, the ones a school week is
 * made of; everything else is one tap away on „Mai multe", with what is opened a few times a year
 * folded under „Avansat". A new screen goes into a tab or onto that page, never into the menu.
 */
export interface AdminNavLink {
  label: string;
  to: string;
  icon?: string;
  /** What the screen is for, in a few words; printed on „Mai multe". */
  hint?: string;
  /** Not shown to a teacher: the page would send them back. */
  adminOnly?: boolean;
}

export interface AdminSection {
  key: "azi" | "grupe" | "parinti" | "facturi" | "mai-multe";
  label: string;
  icon: string;
  to: string;
  /** The screens of the section, shown as tabs. Empty when the section is one screen. */
  tabs: AdminNavLink[];
  /** Address prefixes that belong here besides the tabs' own. */
  also: string[];
}

export const ADMIN_SECTIONS: AdminSection[] = [
  {
    key: "azi",
    label: "Azi",
    icon: "i-lucide-sun",
    to: "/admin/dashboard",
    tabs: [],
    also: ["/admin/attendance/azi"],
  },
  {
    key: "grupe",
    label: "Grupe",
    icon: "i-lucide-users-round",
    to: "/admin/groups",
    tabs: [
      { label: "Grupe", to: "/admin/groups" },
      { label: "Orar", to: "/admin/orar" },
      { label: "Absențe", to: "/admin/absente" },
      { label: "Vacanțe", to: "/admin/calendar" },
    ],
    also: [],
  },
  {
    key: "parinti",
    label: "Părinți",
    icon: "i-lucide-heart-handshake",
    to: "/admin/profiles",
    tabs: [
      { label: "Părinți", to: "/admin/profiles" },
      { label: "Copii", to: "/admin/children" },
    ],
    also: ["/admin/attendance/children"],
  },
  {
    key: "facturi",
    label: "Facturi",
    icon: "i-lucide-receipt",
    to: "/admin/invoices",
    tabs: [
      { label: "Facturi", to: "/admin/invoices" },
      { label: "De încasat", to: "/admin/restante" },
      { label: "Plăți", to: "/admin/payments" },
      { label: "Extras", to: "/admin/reconciliere" },
    ],
    also: [],
  },
  {
    key: "mai-multe",
    label: "Mai multe",
    icon: "i-lucide-ellipsis",
    to: "/admin/setari",
    tabs: [],
    also: [],
  },
];

/** „Mai multe", the part in sight. */
export const MORE_LINKS: AdminNavLink[] = [
  {
    label: "Proiectele copiilor",
    to: "/admin/proiecte",
    icon: "i-lucide-sparkles",
    hint: "Ce au lucrat la oră, de verificat și trimis",
  },
  {
    label: "Anunțuri",
    to: "/admin/anunturi",
    icon: "i-lucide-megaphone",
    hint: "Un email către o grupă sau toată școala",
  },
  {
    label: "Rapoarte",
    to: "/admin/rapoarte",
    icon: "i-lucide-chart-bar",
    hint: "Bani, locuri ocupate, semnale",
  },
  {
    label: "Locații și săli",
    to: "/admin/locations",
    icon: "i-lucide-map-pin",
    hint: "Adresele școlii și câte locuri are fiecare sală",
  },
  {
    label: "Conturi și profesori",
    to: "/admin/conturi",
    icon: "i-lucide-user-cog",
    hint: "Cine intră în aplicație și ce grupă ține",
    adminOnly: true,
  },
];

/** „Mai multe", the part folded under „Avansat": important, and rarely opened. */
export const ADVANCED_LINKS: { label: string; links: AdminNavLink[] }[] = [
  {
    label: "Bani",
    links: [{ label: "Reduceri", to: "/admin/reduceri", icon: "i-lucide-percent" }],
  },
  {
    label: "Înscrieri",
    links: [
      { label: "Cereri și probe", to: "/admin/leads", icon: "i-lucide-inbox" },
      { label: "Formarea grupelor", to: "/admin/formare", icon: "i-lucide-user-plus" },
      { label: "Contracte nesemnate", to: "/admin/contracte", icon: "i-lucide-file-signature" },
    ],
  },
  {
    label: "Prezență",
    links: [
      {
        label: "Istoricul unui copil",
        to: "/admin/attendance/children",
        icon: "i-lucide-history",
      },
      {
        label: "Catalog cu un copil în plus",
        to: "/admin/attendance/group",
        icon: "i-lucide-clipboard-list",
      },
    ],
  },
  {
    label: "Mesaje",
    links: [
      { label: "Emailuri trimise", to: "/admin/livrari", icon: "i-lucide-send" },
      { label: "Textele emailurilor", to: "/admin/emailuri", icon: "i-lucide-mail" },
    ],
  },
  {
    label: "Date personale",
    links: [
      { label: "Acorduri pentru lucrări", to: "/admin/acorduri", icon: "i-lucide-image" },
      { label: "Cereri de ștergere", to: "/admin/stergeri", icon: "i-lucide-trash-2" },
    ],
  },
  {
    label: "Sistem",
    links: [
      { label: "Erori", to: "/admin/erori", icon: "i-lucide-bug" },
      { label: "Starea platformei", to: "/admin/sistem", icon: "i-lucide-activity" },
      { label: "Parola și dispozitivele", to: "/admin/cont", icon: "i-lucide-key-round" },
    ],
  },
];

const under = (path: string, prefix: string) => path === prefix || path.startsWith(`${prefix}/`);

/** The section an address belongs to; everything unclaimed is reached from „Mai multe". */
export function sectionOf(path: string): AdminSection {
  return (
    ADMIN_SECTIONS.find((section) =>
      [section.to, ...section.tabs.map((tab) => tab.to), ...section.also].some((prefix) =>
        under(path, prefix)
      )
    ) ?? ADMIN_SECTIONS[ADMIN_SECTIONS.length - 1]!
  );
}

/** The tab an address belongs to, so a group's own page keeps „Grupe" lit. */
export function activeTabOf(section: AdminSection, path: string): string | null {
  return section.tabs.find((tab) => under(path, tab.to))?.to ?? null;
}
