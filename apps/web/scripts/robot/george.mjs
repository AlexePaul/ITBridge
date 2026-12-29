/**
 * The school's bank account, as George (BCR) exports it.
 *
 * The shape is the real one, taken from the school's own exports in December 2026: twenty-two
 * columns, oldest first, the payer and the account only inside the details, money going out between
 * the money coming in, a last row with nothing but a day and the balance. **Everything written in it
 * is invented** — this repository is public, and so are the logs of its checks.
 *
 * It is one account exported twice, so the second file begins with lines the first one ended with.
 */

import { SCHOOL } from "./stack.mjs";

const HEADER = [
  "Issuing date of the statement",
  "Issuing time of the statement",
  "Starting date",
  "End date",
  "Currency ",
  "BNR exchange rate",
  "Statement issued for account ",
  "Product type",
  "Account owner",
  "First opening accounting balance",
  "Transaction completion date",
  "Transaction completion hour",
  "Transaction's details",
  "Operation's reference",
  "Debit (amount)",
  "Credit (amount)",
  "Total debit (amount)",
  "Total credit (amount)",
  "Final accounting balance",
  "Blocked amounts",
  "Available balance",
  "Credit lines available limit",
];

const account = (number) => `RO49AAAA1B3100759384${String(number).padStart(4, "0")}`;
const OPENING = 8_000;

/**
 * Two months of the account. What each line is there for is beside it; `references` are the numbers
 * SmartBill gave January's invoices, by family.
 */
const transactions = (references) => [
  // A month billed before the platform: nobody has to decide about it.
  { on: "2027-01-05", payer: "IONESCU IOANA", from: 1, in: 350, text: "curs decembrie Matei" },
  { on: "2027-01-12", fee: true, out: 0.51 },
  { on: "2027-01-15", shop: "PAPETARIE INVENTATA", out: 84.3 },
  // The number it was asked to write.
  { on: "2027-02-03", payer: "IONESCU IOANA", from: 1, in: 350, text: `${references.Ionescu} ` },
  // One invoice of 375 paid in two, from two accounts, the second of somebody nobody typed in.
  { on: "2027-02-04", payer: "GEORGESCU MIHAI", from: 2, in: 225, text: "curs Ana" },
  { on: "2027-02-04", payer: "POPA-MANEA ALINA", from: 3, in: 150, text: "curs Luca Georgescu" },
  // 174,50 for 175, written the way BCR writes a transfer between its own clients.
  {
    on: "2027-02-05",
    payer: "DUMITRESCU VICTOR",
    from: 4,
    in: 174.5,
    text: "ianuarie Radu",
    ownBank: true,
  },
  // Part of an invoice.
  { on: "2027-02-05", payer: "MARINESCU ELENA", from: 5, in: 200, text: references.Marinescu },
  // The school's own money, from its other account.
  {
    on: "2027-02-08",
    payer: SCHOOL.SCHOOL_LEGAL_NAME,
    from: 9,
    in: 5_000,
    text: "transfer intern",
  },
  { on: "2027-02-10", payee: "CHIRIE INVENTATA SRL", out: 1_500 },
  // February, quoting January's number again, as parents do for months.
  { on: "2027-03-02", payer: "IONESCU IOANA", from: 1, in: 525, text: references.Ionescu },
  { on: "2027-03-02", payer: "GEORGESCU MIHAI", from: 2, in: 600, text: "Ana si Luca" },
  // One transfer for two invoices: the 100 left of January and the 350 of February.
  { on: "2027-03-03", payer: "MARINESCU ELENA", from: 5, in: 450, text: "ianuarie si februarie" },
  // Ten lei short.
  { on: "2027-03-03", payer: "DUMITRESCU VICTOR", from: 4, in: 340, text: "Radu", ownBank: true },
  // January was paid in cash, so this account was never seen.
  { on: "2027-03-03", payer: "STANCIU PAUL", from: 6, in: 350, text: "februarie Eva" },
  // Nobody the school knows, for a sum three families owe.
  { on: "2027-03-04", payer: "VASILESCU COSTIN", from: 7, in: 350, text: "cursuri" },
  {
    on: "2027-03-04",
    payer: SCHOOL.SCHOOL_LEGAL_NAME,
    from: 9,
    in: 2_000,
    text: "transfer intern",
  },
];

const day = (iso) => iso.split("-").reverse().join(".");
/** `3,484.43`, as George writes money. */
const money = (amount) =>
  amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const cell = (text) => (/[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text);

function details({ on, payer, from, payee, fee, shop, out, text, ownBank }, number) {
  if (fee) return "Comision Procesare prin sistem de compensare a unei plati";
  if (shop)
    return (
      `Tranzactie comerciant - Tranz: Nr card 400000XXXXXX0000, ${shop}, BUCURESTI, ` +
      `Suma ${out.toFixed(2)} RON. Comision: 0 RON.`
    );
  const school = `${SCHOOL.SCHOOL_LEGAL_NAME}; ${SCHOOL.SCHOOL_IBAN}`;
  const other = `${payer ?? payee}; ${account(from ?? 99)}${ownBank ? "; SECTOR 4; BCR Unirea" : ""}`;
  return (
    `${ownBank ? "Tranzactie efectuata prin George Banking BCR " : ""}Referinta 27${number}S${number}00, ` +
    `data valutei ${day(on).replaceAll(".", "-")}, ${ownBank ? "Decontare" : "Plata Instant"} ` +
    `-Platitor: ${payer ? other : school}-Beneficiar: ${payer ? school : other}` +
    `-Detalii: ${text ?? "factura"}`
  );
}

/** The export for these days, both included, taken on `issued`. */
export function georgeStatement({ from, until, issued }, references) {
  let balance = OPENING;
  const all = transactions(references).map((row, at) => {
    const opening = balance;
    balance += (row.in ?? 0) - (row.out ?? 0);
    return { ...row, number: 4_100 + at, at, opening, closing: balance };
  });
  const shown = all.filter(({ on }) => on >= from && on <= until);
  const rows = shown.map((row) => [
    day(issued),
    "09:40",
    day(from),
    day(until),
    "RON",
    "",
    SCHOOL.SCHOOL_IBAN,
    "Cont curent George pentru firme - Conturi curente",
    SCHOOL.SCHOOL_LEGAL_NAME,
    money(shown[0].opening),
    day(row.on),
    `10:${10 + row.at}`,
    details(row, row.number),
    `${row.number} ${row.fee ? "Nota contabila" : "Ordin de plata"} ${row.number} ${day(row.on)}`,
    money(row.out ?? 0),
    money(row.in ?? 0),
    money(0),
    money(0),
    money(row.closing),
    money(0),
    money(row.closing),
    money(0),
  ]);
  const footer = HEADER.map((_, at) =>
    at === 10 ? day(until) : at === 20 ? money(shown.at(-1).closing) : ""
  );
  return `${[HEADER, ...rows, footer].map((row) => row.map(cell).join(",")).join("\n")}\n`;
}
