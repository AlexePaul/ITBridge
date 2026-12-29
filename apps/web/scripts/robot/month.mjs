import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { isDrawn, openContext, settled, signIn } from "./browser.mjs";
import { georgeStatement } from "./george.mjs";
import { SCHOOL } from "./stack.mjs";

/**
 * January 2027, lived through the screens: groups, families, registers, invoices as drafts, the
 * same month for real, WhatsApp, the bank statement; then February's invoices and a second one.
 *
 * **Every amount in here was worked out by hand from the school's contract**, never read from the
 * application's code or copied from what it answered. The rules they come from:
 *
 *  - 87,50 lei a class for an only child, 75 for each sibling, however many;
 *  - a billing month is whole weeks, by their Monday: January 2027 is 4 to 31 January;
 *  - an ordinary class is paid whether the child came or not; one in a school holiday only if they
 *    came; a cancelled one, or one on a closed day, is not paid;
 *  - a trial is free; a sum agreed with a family replaces the calculation.
 *
 * Everybody in it is invented.
 */
const GROUPS = {
  luni: {
    name: "Scratch Luni",
    day: "Luni",
    from: "16:00",
    to: "17:30",
    room: "Drumul Taberei · Sala 1",
  },
  miercuri: {
    name: "Python Miercuri",
    day: "Miercuri",
    from: "18:00",
    to: "19:30",
    room: "Drumul Taberei · Sala 1",
  },
  joi: { name: "Roboți Joi", day: "Joi", from: "17:00", to: "18:30", room: "Străulești · Sala 1" },
};

const FAMILIES = [
  {
    // 4 (holiday, came), 11, 18 (absent), 25 January: 4 × 87,50.
    name: "Ionescu",
    amount: 350,
    main: { relation: "Mama", first: "Ioana", phone: "0711000001", email: "ioana@exemplu.test" },
    children: [{ first: "Matei", born: "12032017", group: "luni" }],
    address: "Str. Salcâmului 1, București, Sector 1",
  },
  {
    // Ana: 11, 18, 25 (the 4th was a holiday and she did not come) = 3 × 75 = 225.
    // Luca: 13, 27 (the 6th was closed, the 20th cancelled) = 2 × 75 = 150.
    name: "Georgescu",
    amount: 375,
    main: { relation: "Tata", first: "Mihai", phone: "0711000002", email: "mihai@exemplu.test" },
    children: [
      { first: "Ana", born: "05052017", group: "luni" },
      { first: "Luca", born: "20092015", group: "miercuri" },
    ],
    address: "Str. Teiului 2, București, Sector 2",
  },
  {
    // 7 (holiday, came), 14, 21, 28 January = 350 by the rules; 300 is what was agreed.
    name: "Marinescu",
    amount: 300,
    calculated: 350,
    main: { relation: "Mama", first: "Elena", phone: "0711000003", email: "elena@exemplu.test" },
    children: [{ first: "Sofia", born: "17072016", group: "joi" }],
    address: "Str. Plopului 3, București, Sector 3",
  },
  {
    // 13, 27 January: 2 × 87,50. Invoiced to the mother, told to the father.
    name: "Dumitrescu",
    amount: 175,
    main: { relation: "Mama", first: "Carmen", phone: "0711000004", email: "carmen@exemplu.test" },
    second: { relation: "Tata", first: "Victor", phone: "0711000044" },
    messagesTo: "Victor",
    messagePhone: "40711000044",
    children: [{ first: "Radu", born: "30012016", group: "miercuri" }],
    address: "Str. Bradului 4, București, Sector 4",
  },
  {
    // From 18 January: 21, 28. 2 × 87,50. Not among SmartBill's clients until somebody adds it.
    name: "Stanciu",
    amount: 175,
    main: { relation: "Tata", first: "Paul", phone: "0711000005", email: "" },
    children: [{ first: "Eva", born: "08112016", group: "joi", since: "18012027" }],
    address: "Str. Arțarului 5, București, Sector 5",
    clientLater: true,
  },
  {
    // A trial, on 25 January. Free.
    name: "Neagu",
    amount: null,
    main: { relation: "Mama", first: "Dana", phone: "0711000006", email: "dana@exemplu.test" },
    children: [{ first: "Tudor", born: "14042017", group: "luni", since: "25012027", trial: true }],
    address: "Str. Ulmului 6, București, Sector 6",
  },
];
const BILLED = FAMILIES.filter((family) => family.amount !== null);
/** 350 + 375 + 300 + 175 + 175. */
const TOTAL = 1375;

/**
 * February, all of it paid by the ordinary rule: 4 Mondays, 4 Wednesdays, 4 Thursdays, no holiday.
 * Ilinca joins her brother on the 9th, so she has the 11th, 18th and 25th.
 */
const FEBRUARY = {
  Ionescu: 525, // two siblings: 4 × 75 + 3 × 75
  Georgescu: 600, // two siblings: 4 × 75 + 4 × 75
  Marinescu: 350, // 4 × 87,50: the sum agreed for January was for January
  Dumitrescu: 350,
  Stanciu: 350,
};

/** The registers, day by day. `absent` lists who did not come; everybody else did. */
const DAYS = [
  { day: "04", group: "luni", absent: ["Ana"], holiday: true },
  { day: "07", group: "joi", absent: [], holiday: true },
  { day: "11", group: "luni", absent: [] },
  { day: "13", group: "miercuri", absent: [] },
  // Thursday the 14th is forgotten, and found when the month is issued.
  { day: "18", group: "luni", absent: ["Matei"] },
  { day: "21", group: "joi", absent: [] },
  { day: "25", group: "luni", absent: [] },
  { day: "27", group: "miercuri", absent: [] },
  { day: "28", group: "joi", absent: [] },
];

/** The messages of the last few seconds lie over the screen the picture is of. */
const NO_TOASTS = `[data-slot="viewport"] { visibility: hidden !important; }`;

const lei = (amount) =>
  `${Number.isInteger(amount) ? amount : amount.toFixed(2).replace(".", ",")} lei`;
const parentOf = (family) => `${family.main.first} ${family.name}`;
const sector = (family) => /Sector \d/.exec(family.address)[0];
const street = (family) => family.address.split(",")[0];

export async function liveTheMonth(browser, { device, stack, out }) {
  const phone = device === "iphone";
  const steps = [];
  /** The same sum in four places, for the report: by hand, on the screen, in SmartBill, at the parent. */
  const sums = BILLED.map((family) => ({ family: parentOf(family), byHand: lei(family.amount) }));
  const seenAt = (family, where, sum) => {
    sums.find((row) => row.family === parentOf(family))[where] = sum;
  };
  const { context, problems } = await openContext(browser, { device, stack });
  const page = await context.newPage();
  page.setDefaultTimeout(Number(process.env.ROBOT_PATIENCE ?? 15_000));

  // --- what a step is --------------------------------------------------------------------------

  let current = null;
  const check = (what, expected, actual) => {
    current.checks.push({ what, expected, actual, ok: expected === actual });
  };
  /** One thing done and looked at, with its picture. A step that cannot be done ends the month. */
  const step = async (title, act) => {
    current = { title, checks: [], picture: null };
    const from = performance.now();
    steps.push(current);
    try {
      await act();
    } catch (error) {
      current.checks.push({
        what: "Pasul s-a putut face",
        expected: "da",
        actual: `nu: ${error.message.split("\n").slice(0, 6).join(" ")}`,
        ok: false,
      });
      // What a screen reader would hear there: enough to see why a button was not found.
      writeFileSync(
        join(out, `${device}-blocat.txt`),
        await page.locator("body").ariaSnapshot().catch(String)
      );
      throw error;
    } finally {
      await settled(page).catch(() => {});
      current.picture = `${device}-${String(steps.length).padStart(2, "0")}.jpg`;
      await page
        .screenshot({
          path: join(out, current.picture),
          type: "jpeg",
          quality: 70,
          scale: "css",
          timeout: 5_000,
          style: NO_TOASTS,
        })
        .catch(() => (current.picture = null));
      current.seconds = (performance.now() - from) / 1_000;
    }
  };

  // --- the app's own ways of getting around ----------------------------------------------------

  const link = (name) => page.getByRole("link", { name, exact: true });
  const button = (name) => page.getByRole("button", { name, exact: true });

  /** Through the menu, as a finger goes: the section, then its tab. No page is loaded anew. */
  const menu = async (section, tab) => {
    const sections = phone
      ? page.getByRole("navigation", { name: "Meniu" })
      : page.locator("aside, #dashboard-sidebar-admin").first();
    await sections.getByRole("link", { name: new RegExp(`^${section}`) }).click();
    await settled(page);
    if (tab) {
      await page
        .getByRole("navigation", { name: section })
        .getByRole("link", { name: tab, exact: true })
        .click();
      await settled(page);
    }
  };
  const open = async (path) => {
    await page.goto(`${stack.web}${path}`);
    await settled(page);
  };
  const arrive = async (url) => {
    await page.waitForURL(url);
    await settled(page);
  };
  /**
   * A field filled in and looked at again: filled in one stroke, in the instant the form is checking
   * the field before it, it can be drawn back as it was. Nobody types that fast; the robot does.
   */
  const write = async (field, value) => {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      await field.fill(value);
      await new Promise((done) => setTimeout(done, 60));
      if ((await field.inputValue()) === value) return;
    }
    throw new Error(`Câmpul nu a rămas completat cu „${value}”`);
  };
  /** Sends a form once it has finished checking the last field, as anybody slower than a robot does. */
  const send = async (name) => {
    await settled(page);
    await button(name).click();
  };
  const choose = async (scope, label, option) => {
    await scope.getByRole("combobox", { name: label }).click();
    await page.getByRole("option", { name: option }).click();
  };
  const typeDate = async (scope, label, digits) => {
    const field = scope.locator('[data-slot="root"]', { hasText: label }).last();
    await field.getByRole("spinbutton").first().click();
    await page.keyboard.type(digits, { delay: 15 });
  };
  /** The school's clock moved on, and the office signed in: a new day at work. */
  const nextDay = async (stamp) => {
    await stack.setClock(stamp);
    await context.clock.setFixedTime(stack.now());
    await context.clearCookies();
    await signIn(page, stack);
  };
  /** As many as were expected, and then no more of them: the queue passes every second and a half. */
  const exactly = async (what, count, list) => {
    await eventually(what, () => list().length >= count);
    await new Promise((done) => setTimeout(done, 3_500));
  };
  const eventually = async (what, ready) => {
    const deadline = Date.now() + 20_000;
    while (!(await ready())) {
      if (Date.now() > deadline) throw new Error(`Am așteptat degeaba: ${what}`);
      await new Promise((done) => setTimeout(done, 200));
    }
  };

  // --- the screens a month is made of ----------------------------------------------------------

  const addGroup = async ({ name, day, from, to, room }) => {
    await menu("Grupe");
    await link("Grupă nouă").click();
    await settled(page);
    await write(page.getByLabel("Numele grupei"), name);
    await choose(page, "Sala", new RegExp(room));
    await choose(page, "Ziua săptămânii", day);
    await write(page.getByLabel("Ora de început"), from);
    await write(page.getByLabel("Ora de sfârșit"), to);
    await write(page.getByLabel("Număr maxim de copii"), "8");
    await write(page.getByLabel("Vârsta minimă"), "7");
    await write(page.getByLabel("Vârsta maximă"), "14");
    await send("Salvează grupa");
    await arrive("**/admin/groups");
  };

  const addParent = async (card, person, name) => {
    await card.getByText(new RegExp(`^${person.relation}`)).click();
    await write(card.getByLabel("Prenume"), person.first);
    await write(card.getByLabel("Nume", { exact: true }), name);
    await write(card.getByLabel("Telefon"), person.phone);
    if (person.email) await write(card.getByLabel("Email"), person.email);
  };

  const addFamily = async (family) => {
    await menu("Părinți");
    await page
      .getByRole("link", { name: /Familie nouă|Adaugă/ })
      .first()
      .click();
    await arrive("**/admin/profiles/new");
    await addParent(
      page.getByRole("group", { name: "Părinte", exact: true }),
      family.main,
      family.name
    );
    if (family.second) {
      await addParent(
        page.getByRole("group", { name: "Celălalt părinte", exact: true }),
        family.second,
        family.name
      );
      await page
        .getByRole("group", { name: "Mesajele le primește" })
        .getByText(family.messagesTo)
        .click();
    }
    for (const [at, child] of family.children.entries()) {
      if (at > 0) await button("Încă un copil").click();
      const card = page
        .locator('[data-slot="root"]')
        .filter({
          has: page.getByRole("button", { name: `Scoate copilul ${at + 1} din formular` }),
        })
        .last();
      await write(card.getByLabel("Prenume"), child.first);
      await write(card.getByLabel("Nume", { exact: true }), family.name);
      await typeDate(card, "Data nașterii", child.born);
      await choose(card, "Grupa", new RegExp(GROUPS[child.group].name));
      if (child.since) await typeDate(card, "Vine din", child.since);
      if (child.trial) await card.getByLabel("E la probă").click();
    }
    await write(page.getByLabel("Adresa"), family.address);
    await send("Salvează familia");
    await arrive(/\/admin\/profiles(\/\d+)?$/);
  };

  /** The register that is open on the screen: everybody present, then the ones who were not. */
  const mark = async (absent) => {
    await button("Toți prezenți").click();
    for (const child of absent) {
      await page
        .locator("div.border-muted", { has: page.getByText(new RegExp(`^${child} `)) })
        .last()
        .getByRole("button", { name: "Absent" })
        .click();
    }
    await settled(page);
  };

  const familyCard = (family) =>
    page
      .locator('[data-slot="root"]')
      .filter({ has: page.getByText(parentOf(family), { exact: true }) })
      .last();
  const sumOf = async (family) =>
    (await familyCard(family).locator("p.font-bold").first().innerText()).trim();

  const issue = async () => {
    await button(`Emite ${BILLED.length} facturi`).click();
    await page.getByRole("dialog").getByRole("button", { name: "Emite", exact: true }).click();
    await page.getByText(`0 facturi · ${BILLED.length} deja facturate`).waitFor();
    // The screen is drawn anew and asks again for the parents without a client. Left before the
    // answer, WebKit calls the request refused, and the screen says so in red on its way out.
    await settled(page);
  };
  const invoiceCard = (family) =>
    page
      .locator("main li, li")
      .filter({ hasText: parentOf(family) })
      .first();

  // --- the month -------------------------------------------------------------------------------

  try {
    await signIn(page, stack);

    await step("Grupele", async () => {
      for (const group of Object.values(GROUPS)) await addGroup(group);
      for (const { name } of Object.values(GROUPS)) {
        check(
          `Grupa ${name} apare în listă`,
          1,
          await page.getByText(name, { exact: true }).count()
        );
      }
    });

    await step("Vacanța și ziua liberă", async () => {
      await menu("Grupe", "Vacanțe");
      for (const [name, from, to, kind] of [
        ["Vacanța de iarnă", "2027-01-04", "2027-01-10", "Se țin ore, vine cine vrea"],
        ["Boboteaza", "2027-01-06", "2027-01-06", "Nu se țin ore"],
      ]) {
        await write(page.getByLabel("Denumire"), name);
        await write(page.getByLabel("Prima zi"), from);
        await write(page.getByLabel("Ultima zi"), to);
        await page.getByText(kind, { exact: true }).click();
        await send("Adaugă");
        await page.getByText(name, { exact: true }).waitFor();
        await settled(page);
      }
    });

    await step("Părinții și copiii", async () => {
      for (const family of FAMILIES) await addFamily(family);
      await menu("Părinți");
      for (const family of FAMILIES) {
        check(
          `Familia ${family.name} apare în listă`,
          true,
          (await page.getByText(new RegExp(`${family.name}`)).count()) > 0
        );
      }
    });

    await step("Copiii sunt în grupele lor", async () => {
      await menu("Grupe");
      await link(GROUPS.luni.name).click();
      await settled(page);
      const text = await page.locator("body").innerText();
      check("Matei e în grupa de luni", true, text.includes("Matei Ionescu"));
      check("Ana e în grupa de luni", true, text.includes("Ana Georgescu"));
      check(
        "Niciun copil înscris nu mai e oferit ca „fără grupă”",
        false,
        text.includes("Copii fără grupă")
      );
    });

    // The office's phone turns notifications on, so that the first class rings.
    const session = await stack.signInApi();
    await session("POST", "/push/subscribe", {
      endpoint: "https://fcm.googleapis.com/fcm/send/robot",
      keys: { p256dh: "robot", auth: "robot" },
    });

    for (const { day, group, absent, holiday } of DAYS) {
      const { name, from } = GROUPS[group];
      const stamp = `2027-01-${day}T${from.slice(0, 3)}02`;

      if (day === "21") {
        await nextDay("2027-01-19T10:00");
        await step("Ora de miercuri 20 ianuarie nu se ține", async () => {
          await menu("Grupe", "Orar");
          const onTheDay = page.locator("section", {
            has: page.getByRole("heading", { name: /20 ian/ }),
          });
          await onTheDay.getByRole("button", { name: new RegExp(GROUPS.miercuri.name) }).click();
          await button("Nu se ține").click();
          await write(page.getByLabel("Motivul"), "Profesorul este bolnav");
          await send("Anulează ora");
          await arrive("**/admin/orar/anunta/*");
          for (const [who, number] of [
            ["Georgescu", "40711000002"],
            ["Dumitrescu", "40711000044"],
          ]) {
            const row = page.locator("li", { hasText: who });
            const href = decodeURIComponent(
              (await row.getByRole("link").getAttribute("href")) ?? ""
            );
            check(
              `WhatsApp pentru ${who} merge la numărul bun`,
              `https://wa.me/${number}`,
              href.split("?")[0]
            );
            check(
              `Mesajul pentru ${who} spune motivul`,
              true,
              href.includes("Profesorul este bolnav")
            );
          }
          check(
            "Se anunță doar familiile grupei",
            2,
            await page
              .locator("main li, li")
              .filter({ has: page.getByRole("link", { name: /WhatsApp/ }) })
              .count()
          );
        });
      }

      await nextDay(stamp);
      await step(
        `Prezența de ${GROUPS[group].day.toLowerCase()}, ${Number(day)} ianuarie`,
        async () => {
          const dayText = new RegExp(`^${Number(day)}\\.01\\.2027`);
          if (day === "04") {
            // Pressed on the phone, a notification opens this address and nothing else.
            await eventually("notificarea că a început ora", () =>
              stack.notifications().some(({ title }) => title.startsWith(name))
            );
            const ring = stack.notifications().find(({ title }) => title.startsWith(name));
            check("Notificarea spune ce grupă a început", `${name}: a început ora`, ring.title);
            await open(ring.url);
          } else {
            await menu("Azi");
            await page
              .getByRole("link", { name: new RegExp(name) })
              .first()
              .click();
            await settled(page);
          }
          check(
            "S-a deschis grupa bună",
            name,
            (await page.getByRole("heading", { level: 1 }).innerText()).trim()
          );
          check(
            "S-a deschis ziua bună",
            true,
            dayText.test(await page.locator("h1 + p").innerText())
          );
          if (holiday) {
            check(
              "E marcată ca oră de vacanță",
              1,
              await page.getByText("Oră de vacanță", { exact: true }).count()
            );
          }
          await mark(absent);
          const counted = await page.getByText(/^\d+ din \d+ (de )?copi/).innerText();
          const [done, all] = counted.match(/\d+/g);
          check("Toți copiii sunt bifați", all, done);
        }
      );
    }

    await step("Luna nu se poate emite înainte să se termine", async () => {
      await open("/admin/invoices/emitere?luna=2027-01");
      check(
        "Ecranul spune că sumele nu sunt încă o factură",
        1,
        await page.getByText("Estimare, nu factură", { exact: true }).count()
      );
      check(
        "Niciun buton de emitere nu se poate apăsa",
        0,
        await page.getByRole("button", { name: /^(Emite|Consemnează)/, disabled: false }).count()
      );
    });

    await nextDay("2027-02-01T09:00");
    await step("Ora uitată din 14 ianuarie", async () => {
      await menu("Facturi");
      await link("Vezi și emite").or(link("Vezi calculul")).first().click();
      await settled(page);
      check(
        "Ecranul arată o singură oră fără prezență",
        1,
        await page.getByText(/^1 oră fără prezență|^o oră fără prezență/i).count()
      );
      check("Fără ea, Marinescu ar plăti 3 ore", lei(262.5), await sumOf(FAMILIES[2]));
      await page
        .getByRole("link", { name: new RegExp(GROUPS.joi.name) })
        .first()
        .click();
      await settled(page);
      await mark([]);
    });

    await step("Sumele lunii, calculate din prezențe", async () => {
      await open("/admin/invoices/emitere?luna=2027-01");
      for (const family of BILLED) {
        check(`${parentOf(family)}`, lei(family.calculated ?? family.amount), await sumOf(family));
      }
      check("Proba nu se plătește", 0, await page.getByText("Dana Neagu").count());
    });

    await step("Altă sumă, înțeleasă cu familia Marinescu", async () => {
      await button("Altă sumă pentru Elena Marinescu").click();
      await write(page.getByLabel("Suma pe factură pentru Elena Marinescu, în lei"), "300");
      await send("Salvează");
      await page.getByText("Sumă pusă de tine").waitFor();
      await settled(page);
      check("Elena Marinescu", lei(300), await sumOf(FAMILIES[2]));
      check(
        "Totalul lunii",
        lei(TOTAL),
        (await page.locator("p.text-2xl.font-bold").last().innerText()).trim()
      );
    });

    await step("Clienții din SmartBill, legați dintr-o listă", async () => {
      await menu("Facturi");
      const rows = BILLED.filter((family) => !family.clientLater).map(
        (family) =>
          `${family.name} ${family.main.first}\t${street(family)}, Loc.${sector(family)}, Jud. Bucuresti, Tara Romania`
      );
      await button("Leagă-i dintr-o listă").click();
      await write(
        page.getByLabel("Tabelul copiat din Excel"),
        ["Client\tAdresa", ...rows].join("\n")
      );
      await send("Leagă");
      await page.getByRole("heading", { name: /fără client în SmartBill/ }).waitFor();
      await settled(page);
      const text = await page.locator("body").innerText();
      check("Stanciu a rămas fără client", true, text.includes("Stanciu Paul"));
      check("Ionescu e legat", false, text.includes("Ionescu Ioana"));
    });

    await step("Facturile de probă: ianuarie, ca ciorne", async () => {
      await open("/admin/invoices/emitere?luna=2027-01");
      await issue();
      await open("/admin/invoices/2027-01");
      await exactly("ciornele în SmartBill", 4, () => stack.smartBill.documents);
      check(
        "Ciorne ajunse în SmartBill (Stanciu așteaptă clientul)",
        4,
        stack.smartBill.documents.length
      );
      check("Nicio factură fiscală", 0, stack.smartBill.issued.length);
      for (const family of BILLED) {
        check(
          parentOf(family),
          true,
          (await invoiceCard(family).innerText()).includes(lei(family.amount))
        );
      }
    });

    const drafts = await stack.query(`SELECT "publicId" FROM invoices`);
    await step("PDF-ul unei ciorne se vede pe ecran", async () => {
      await page
        .getByRole("button", { name: `Vezi PDF-ul facturii familiei ${parentOf(FAMILIES[0])}` })
        .click();
      await arrive("**/pdf");
      check(
        "Factura e desenată pe foaie",
        true,
        await isDrawn(page.locator("iframe, canvas").first())
      );
    });

    await step("Ciornele se șterg, ca luna să se emită de-adevăratelea", async () => {
      await open("/admin/invoices/2027-01");
      await button("Șterge ciornele lunii").click();
      await button("Șterge ciornele").click();
      await page.getByText("Nu sunt facturi pentru această lună.").waitFor();
      await settled(page);
      check(
        "Nu mai e nicio factură pe ianuarie",
        1,
        await page.getByText("Nu sunt facturi pentru această lună.").count()
      );
    });

    stack.smartBill.documents.length = 0;
    await stack.restartApi("live");
    await nextDay("2027-02-01T11:00");

    await step("Facturile reale pe ianuarie", async () => {
      await open("/admin/invoices/emitere?luna=2027-01");
      check("„Altă sumă” a rămas după ștergerea ciornelor", lei(300), await sumOf(FAMILIES[2]));
      for (const family of BILLED) seenAt(family, "screen", await sumOf(family));
      await issue();
      await open("/admin/invoices/2027-01");
      await exactly("facturile în SmartBill", 4, () => stack.smartBill.issued);
      check("Facturi în SmartBill (Stanciu așteaptă clientul)", 4, stack.smartBill.issued.length);
    });

    await step("Stanciu e adăugat în SmartBill, iar factura lui pleacă", async () => {
      const late = BILLED.find((family) => family.clientLater);
      await menu("Facturi");
      await button(`Pune clientul pentru ${late.name} ${late.main.first}`).click();
      const form = page.getByRole("dialog");
      await write(form.getByLabel("Nume"), `${late.name} ${late.main.first}`);
      await write(form.getByLabel("Adresă"), street(late));
      await write(form.getByLabel("Localitate"), sector(late));
      await write(form.getByLabel("Județ"), "Bucuresti");
      await form.getByRole("button", { name: "Salvează" }).click();
      await exactly("factura lui Stanciu", 5, () => stack.smartBill.issued);
    });

    await step("Ce a primit SmartBill", async () => {
      await open("/admin/invoices/2027-01");
      const issued = stack.smartBill.issued;
      check("Facturi emise", BILLED.length, issued.length);
      for (const family of BILLED) {
        const client = `${family.name} ${family.main.first}`;
        const own = issued.filter((document) => document.payload.client.name === client);
        check(`${client}: o singură factură`, 1, own.length);
        if (own.length !== 1) continue;
        const { payload, series } = own[0];
        const total = payload.products.reduce((sum, line) => sum + line.price * line.quantity, 0);
        seenAt(family, "smartBill", lei(total));
        check(`${client}: suma`, family.amount, total);
        check(`${client}: seria`, "ITB", series);
        check(
          `${client}: adresa clientului`,
          `${street(family)}, ${sector(family)}`,
          `${payload.client.address}, ${payload.client.city}`
        );
        check(`${client}: SmartBill nu creează clientul`, false, payload.client.saveToDb);
      }
    });

    const references = {};
    let theirs = "";
    await step("Linkurile din WhatsApp duc la facturile reale", async () => {
      await open("/admin/invoices/2027-01");
      await eventually("butoanele de WhatsApp", async () => {
        if (
          (await page.getByRole("link", { name: /^Trimite pe WhatsApp/ }).count()) === BILLED.length
        )
          return true;
        await page.reload();
        await settled(page);
        return false;
      });
      const links = await invoiceLinks(page);
      theirs = links[parentOf(FAMILIES[0])].address;
      for (const family of BILLED) {
        const { number, text, address } = links[parentOf(family)];
        const receiver = family.messagePhone ?? `4${family.main.phone}`;
        check(`${family.name}: numărul de WhatsApp`, receiver, number);
        check(
          `${family.name}: mesajul`,
          "Bună ziua! Am emis factura aferentă lunii ianuarie 2027: ",
          text
        );
        check(
          `${family.name}: nu e linkul ciornei`,
          false,
          drafts.some(({ publicId }) => address.endsWith(publicId))
        );

        const seen = await context.newPage();
        await seen.goto(address);
        const body = await seen.locator("body").innerText();
        const asked = /De plată: ([\d.,]+ lei)/.exec(body)?.[1];
        seenAt(family, "parent", asked);
        check(`${family.name}: suma de pe pagina facturii`, lei(family.amount), asked);
        check(
          `${family.name}: pagina e pe numele celui facturat`,
          true,
          body.includes(`Pe numele ${parentOf(family)}`)
        );
        const written = /factura ITB \d+/.exec(body)?.[0];
        references[family.name] = written;
        const fiscal = stack.smartBill.issued.find(({ payload }) =>
          payload.client.name.startsWith(family.name)
        );
        check(
          `${family.name}: numărul e cel din SmartBill`,
          `factura ITB ${fiscal.number}`,
          written
        );
        const pdf = await context.request.get(`${address}/pdf`);
        check(
          `${family.name}: PDF-ul e chiar documentul din SmartBill`,
          true,
          stack.paperOf(fiscal.number)?.equals(await pdf.body()) ?? false
        );
        await seen.close();
      }
      const old = await context.request.get(`${stack.web}/invoices/${drafts[0].publicId}`);
      check(
        "Linkul unei ciorne șterse nu mai arată o factură",
        false,
        (await old.text()).includes("De plată")
      );
    });

    await step("Factura, cum o vede părintele", async () => {
      await page.goto(theirs);
      await settled(page);
      check(
        "Are IBAN-ul școlii",
        true,
        (await page.locator("body").innerText()).replace(/\s/g, "").includes(SCHOOL.SCHOOL_IBAN)
      );
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      check("PDF-ul se vede în josul paginii", true, await isDrawn(page.locator("canvas").first()));
    });

    await step("Luna nu se poate emite de două ori", async () => {
      await open("/admin/invoices/emitere?luna=2027-01");
      check(
        "Toate familiile sunt „Deja facturat”",
        BILLED.length,
        await page.getByText("Deja facturat", { exact: true }).count()
      );
      const again = page.getByRole("button", { name: /^(Emite|Consemnează)/ });
      check(
        "Butonul de emitere e oprit",
        true,
        (await again.count()) === 0 || (await again.isDisabled())
      );
    });

    await nextDay("2027-02-09T10:00");
    /** Loads what George exported for these days, and keeps the file beside the report. */
    const loadStatement = async (name, days) => {
      await menu("Facturi", "Extras");
      const file = join(out, `${device}-${name}.csv`);
      writeFileSync(file, georgeStatement(days, references));
      await page.locator('input[type="file"]').setInputFiles(file);
      const summary = page.getByRole("status").filter({ hasText: /de decis|nou:|încasare/ });
      await summary.waitFor();
      await settled(page);
      return summary.innerText();
    };
    // By the payer as the bank wrote it: the proposal on another line can name the same person.
    const bankLine = (payer) =>
      page.locator("li").filter({ has: page.getByText(payer, { exact: true }) });
    const confirmAlone = async (family, payer) => {
      await bankLine(payer)
        .getByRole("button", { name: new RegExp(`^Confirmă: ${family}`) })
        .click();
      await bankLine(payer).waitFor({ state: "detached" });
      await settled(page);
    };
    const lineAction = async (payer, action) => {
      await bankLine(payer)
        .getByRole("button", { name: /^Mai multe pentru/ })
        .click();
      await page.getByRole("menuitem", { name: action, exact: true }).click();
    };
    const count = (state, lines) => button(`${state} (${lines})`).waitFor();

    await step("Primul extras din George", async () => {
      const summary = await loadStatement("extras-1", {
        from: "2027-01-01",
        until: "2027-02-08",
        issued: "2027-02-09",
      });
      check(
        "Plata pentru decembrie e pusă deoparte singură",
        true,
        summary.includes("dinainte de prima factură din platformă: o plată") ||
          summary.includes("dinainte de prima factură din platformă: 1 plată")
      );
      check("Toate rândurile s-au citit", false, summary.includes("nu s-a putut citi"));
      const all = page.getByRole("button", { name: /^Confirmă (toate|plata)/ });
      check("Plăți sigure din 6", "Confirmă toate 3", (await all.innerText()).trim());
      check(
        "Transferul școlii nu e pus pe nicio familie",
        true,
        (await bankLine(SCHOOL.SCHOOL_LEGAL_NAME).innerText()).includes("Nu știu a cui e")
      );
      await all.click();
      await count("Înregistrate", 3);
      await settled(page);
      await confirmAlone("Georgescu", "GEORGESCU MIHAI");
      check(
        "Restul, din alt cont, e recunoscut după copil",
        "Confirmă plata",
        (await all.innerText()).trim()
      );
      await all.click();
      await count("Înregistrate", 5);
      await settled(page);
      await lineAction(SCHOOL.SCHOOL_LEGAL_NAME, "Pune deoparte tot din contul ăsta");
      await page
        .getByRole("dialog")
        .getByRole("button", { name: "Pune deoparte", exact: true })
        .click();
      await count("Puse deoparte", 2);
      await count("De decis", 0);
    });

    await step("Stanciu plătește numerar", async () => {
      await menu("Facturi", "De încasat");
      await button("Încasează: Paul Stanciu, ianuarie 2027").click();
      const form = page.getByRole("dialog");
      check(
        "Suma e completată cu restul",
        "175",
        await form.getByLabel("Suma încasată (lei)").inputValue()
      );
      await form.getByText("Numerar").click();
      await form.getByRole("button", { name: "Înregistrează", exact: true }).click();
      await form.waitFor({ state: "detached" });
      await settled(page);
    });

    await step("Cine a plătit și cine nu", async () => {
      await menu("Facturi", "De încasat");
      const owed = page.getByRole("button", { name: /^Încasează: / });
      check(
        "O singură familie mai are de plată, nu și cea cu 50 de bani lipsă",
        1,
        await owed.count()
      );
      check(
        "Marinescu mai are 100 de lei",
        1,
        await page.getByText("A plătit 200 lei din 300 lei").count()
      );
      await exactly("încasările în SmartBill", 6, () => stack.smartBill.collections);
      const collected = stack.smartBill.collections
        .map(({ type, value }) => `${type} ${value}`)
        .sort();
      check(
        "Încasările ajunse în SmartBill",
        [
          "Chitanta 175",
          "Ordin plata 150",
          "Ordin plata 174.5",
          "Ordin plata 200",
          "Ordin plata 225",
          "Ordin plata 350",
        ].join(", "),
        collected.join(", ")
      );
    });
    await step("Un copil înscris din pagina lui apare în grupă", async () => {
      // Without loading a page in between: the group's screen was seen before the child existed.
      await menu("Grupe");
      await page.getByText(GROUPS.joi.name, { exact: true }).click();
      await settled(page);
      await menu("Părinți");
      await page
        .getByRole("link", { name: /Ionescu/ })
        .first()
        .click();
      await settled(page);
      await link("Copil nou").click();
      await settled(page);
      await write(page.getByLabel("Prenume"), "Ilinca");
      await write(page.getByLabel("Nume", { exact: true }), "Ionescu");
      await typeDate(page, "Data nașterii", "03032018");
      await send("Salvează copilul");
      await page.getByRole("link", { name: /Ilinca/ }).click();
      await settled(page);
      await choose(page, "Grupa copilului", new RegExp(GROUPS.joi.name));
      await button("Înscrie").click();
      await settled(page);
      await menu("Grupe");
      await page.getByText(GROUPS.joi.name, { exact: true }).click();
      await settled(page);
      check("Ilinca e în grupă", 1, await button("Scoate pe Ilinca Ionescu din grupă").count());
      check(
        "Ilinca nu mai e oferită ca „fără grupă”",
        0,
        await page.getByRole("heading", { name: "Copii fără grupă" }).count()
      );
    });

    // --- the second month: what only happens once an account is known ---------------------------

    await nextDay("2027-03-01T10:00");
    await step("Facturile pe februarie", async () => {
      // How a register is taken was seen all January; here they only have to be there.
      const classes = await stack.query(
        `SELECT id FROM class_sessions WHERE date BETWEEN '2027-02-01' AND '2027-02-28'`
      );
      check("Orele din februarie", 12, classes.length);
      const office = await stack.signInApi();
      for (const { id } of classes) {
        const { entries } = JSON.parse(await office("GET", `/attendance/session/${id}/register`));
        await office("POST", `/attendance/session/${id}`, {
          childrenAttendance: entries.map(({ childId }) => ({ childId, present: true })),
        });
      }
      await open("/admin/invoices/emitere?luna=2027-02");
      for (const family of BILLED)
        check(parentOf(family), lei(FEBRUARY[family.name]), await sumOf(family));
      await issue();
      await exactly("facturile pe februarie în SmartBill", 10, () => stack.smartBill.issued);
      check("Facturi în SmartBill, pe două luni", 10, stack.smartBill.issued.length);
      const sent = stack.smartBill.issued.slice(5).map(({ payload }) => {
        const total = payload.products.reduce((sum, line) => sum + line.price * line.quantity, 0);
        return `${payload.client.name} ${total}`;
      });
      check(
        "Fiecare factură din SmartBill are clientul și suma ei",
        BILLED.map(({ name, main }) => `${name} ${main.first} ${FEBRUARY[name]}`)
          .sort()
          .join(", "),
        sent.sort().join(", ")
      );
    });

    await nextDay("2027-03-05T10:00");
    await step("Al doilea extras: conturile cunoscute se înregistrează singure", async () => {
      const summary = await loadStatement("extras-2", {
        from: "2027-02-05",
        until: "2027-03-04",
        issued: "2027-03-05",
      });
      check(
        "Ionescu și Georgescu, fără nicio apăsare",
        "2 plăți s-au înregistrat singure, 4 de decis.",
        summary.split("\n")[0].trim()
      );
      check(
        "Plățile din extrasul trecut nu intră a doua oară",
        true,
        summary.includes("Încărcate deja înainte: 3 plăți.")
      );
      check(
        "Transferul școlii se pune deoparte singur",
        true,
        /din conturile alese de tine: (1|o) plată/.test(summary)
      );
      check(
        "Un cont nou, cu nume și sumă bune, cere o apăsare",
        "Confirmă plata",
        (await page.getByRole("button", { name: /^Confirmă (toate|plata)/ }).innerText()).trim()
      );
      check(
        "Un necunoscut nu e pus pe nicio familie, deși suma se potrivește",
        true,
        (await bankLine("VASILESCU COSTIN").innerText()).includes("Nu știu a cui e")
      );
      check(
        "O plată pentru două luni e arătată ca prea mare",
        true,
        (await bankLine("MARINESCU ELENA").innerText()).includes("A plătit mai mult")
      );
    });

    await step("Ce a rămas de decis din extras", async () => {
      await page.getByRole("button", { name: "Confirmă plata", exact: true }).click();
      await count("De decis", 3);
      await settled(page);
      await confirmAlone("Dumitrescu", "DUMITRESCU VICTOR");
      await lineAction("MARINESCU ELENA", "Pune deoparte");
      await count("De decis", 1);
      await settled(page);
      await menu("Facturi", "De încasat");
      for (const month of ["ianuarie", "februarie"]) {
        const due = button(`Încasează: Elena Marinescu, ${month} 2027`);
        await due.click();
        const form = page.getByRole("dialog");
        await form.getByText("Transfer bancar").click();
        await form.getByRole("button", { name: "Înregistrează", exact: true }).click();
        await form.waitFor({ state: "detached" });
        await due.waitFor({ state: "detached" });
        await settled(page);
      }
      check(
        "Doar Dumitrescu mai are de plată",
        1,
        await page.getByRole("button", { name: /^Încasează: / }).count()
      );
      check(
        "Dumitrescu mai are 10 lei",
        1,
        await page.getByText("A plătit 340 lei din 350 lei").count()
      );
      await exactly("încasările pe februarie în SmartBill", 12, () => stack.smartBill.collections);
      check(
        "Încasările din februarie ajunse în SmartBill",
        "100, 340, 350, 350, 525, 600",
        stack.smartBill.collections
          .slice(6)
          .map(({ value }) => value)
          .sort((a, b) => a - b)
          .join(", ")
      );
    });
  } catch (error) {
    // A step that could not be done already says so. Between two steps nobody has yet.
    if (!current) throw error;
    if (current.checks.every(({ ok }) => ok))
      check("Luna a mers mai departe", "da", `nu: ${error.message.split("\n")[0]}`);
  }
  await context.close();
  return { steps, sums, problems };
}

/** What the WhatsApp button of every family would open: the number, the words and the address in them. */
async function invoiceLinks(page) {
  const found = {};
  const links = page.getByRole("link", { name: /^Trimite pe WhatsApp factura familiei / });
  for (const link of await links.all()) {
    const family = (await link.getAttribute("aria-label")).replace(
      /^Trimite pe WhatsApp factura familiei /,
      ""
    );
    const chat = new URL(await link.getAttribute("href"));
    const [, text, address] = /^(.*?)(https?:\S+)$/s.exec(chat.searchParams.get("text"));
    found[family] = { number: chat.pathname.slice(1), text, address };
  }
  return found;
}
