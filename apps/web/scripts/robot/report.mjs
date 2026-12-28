import { readFileSync } from "node:fs";
import { join } from "node:path";

/** How a value is said to a person; Playwright's own messages come with terminal colours in them. */
const words = (value) => {
  if (typeof value === "boolean") return value ? "da" : "nu";
  return String(value ?? "lipsește").replace(/\u001b\[\d+m/g, "");
};

/**
 * One page for the person who would otherwise have tested by hand: did it hold, the sums next to
 * each other, a picture of every step. A single file with the pictures in it, so that it can be
 * opened from wherever it was downloaded.
 */
const escape = (value) => words(value).replace(/[&<>"]/g, (sign) => `&#${sign.charCodeAt(0)};`);

const DEVICE = { iphone: "Telefon (motorul Safari)", desktop: "Calculator (Chrome)" };

const YOURS = [
  "O factură de probă în contul tău SmartBill, ca ciornă: aici SmartBill e o imitație.",
  "Un iPhone adevărat: robotul folosește motorul Safari, dar pe Linux. Notificările și deschiderea WhatsApp se văd numai pe telefon.",
  "Fișierul adevărat din George, prima dată: aici extrasul e scris de robot, în același format.",
  "Facturile care pleacă singure și reminderele: robotul emite cu butonul, ca tine.",
  "Sumele primei luni reale, înainte de emitere: robotul știe regulile din contract, nu și înțelegerile tale cu părinții.",
];

export const failuresOf = ({ month, screens, broken }) => [
  ...broken,
  ...month.steps.flatMap(({ title, checks }) =>
    checks
      .filter(({ ok }) => !ok)
      .map(
        ({ what, expected, actual }) =>
          `${title}. ${what}: trebuia ${words(expected)}, a ieșit ${words(actual)}`
      )
  ),
  ...[...month.problems, ...screens.problems].map(({ path, what }) => `${path}: ${what}`),
];

export function reportPage(runs, { out, on }) {
  const failures = runs.flatMap((run) =>
    failuresOf(run).map((what) => ({ device: run.device, what }))
  );
  const checks = runs.flatMap(({ month }) => month.steps).flatMap((step) => step.checks).length;
  const opened = runs.reduce((sum, { screens }) => sum + screens.opened, 0);

  // The device whose sums are wrong, if one is; otherwise they are the same.
  const shown =
    runs.find(({ month }) =>
      month.sums.some((row) =>
        ["screen", "smartBill", "parent"].some((at) => row[at] !== row.byHand)
      )
    ) ?? runs[0];
  const sums = (run) => `
    <h2>Sumele pe ianuarie 2027</h2>
    <p>Prima coloană e calculată de mână din contract. Celelalte sunt citite din aplicație.</p>
    <div class="wide"><table>
      <tr><th>Familia (inventată)</th><th>De mână</th><th>La emitere</th><th>În SmartBill</th><th>La părinte</th></tr>
      ${run.month.sums
        .map(({ family, byHand, screen, smartBill, parent }) => {
          const cell = (sum) => `<td class="${sum === byHand ? "ok" : "bad"}">${escape(sum)}</td>`;
          return `<tr><td>${escape(family)}</td><td>${escape(byHand)}</td>${[screen, smartBill, parent].map(cell).join("")}</tr>`;
        })
        .join("")}
    </table></div>`;

  const step = ({ title, checks: made, picture, note }, at) => `
    <figure>
      ${picture ? `<img loading="lazy" alt="" src="data:image/jpeg;base64,${readFileSync(join(out, picture)).toString("base64")}">` : ""}
      <figcaption>
        <strong>${at + 1}. ${escape(title)}</strong>${note ? ` <small>${escape(note)}</small>` : ""}
        <ul>${made
          .map(({ what, expected, actual, ok }) =>
            ok
              ? `<li class="ok">${escape(what)}</li>`
              : `<li class="bad">${escape(what)}: trebuia ${escape(expected)}, a ieșit ${escape(actual)}</li>`
          )
          .join("")}</ul>
      </figcaption>
    </figure>`;

  return `<!doctype html>
<html lang="ro"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>O lună întreagă, testată de robot</title>
<meta name="claude:search" content="Raportul robotului care testează platforma: o lună întreagă pe familii inventate, cu sumele așteptate lângă cele din aplicație și câte o poză la fiecare pas.">
<style>
  :root[data-theme="light"] { color-scheme: light; } :root[data-theme="dark"] { color-scheme: dark; }
  :root:not([data-theme]) { color-scheme: light dark; }
  :root { --ok: light-dark(#17693b, #7fd6a2); --bad: light-dark(#b3261e, #ffb4ab); --line: light-dark(#ddd, #444); }
  body { font: 16px/1.5 system-ui, sans-serif; max-width: 72rem; margin: 0 auto; padding: 1.5rem 1rem 4rem; background: light-dark(#fff, #161616); color: light-dark(#1d1d1d, #eee); }
  h1 { line-height: 1.2; } h2 { margin-top: 2.5rem; }
  .ok { color: var(--ok); } .bad { color: var(--bad); font-weight: 600; }
  .wide { overflow-x: auto; }
  table { border-collapse: collapse; } th, td { text-align: left; vertical-align: top; padding: .4rem .7rem .4rem 0; border-bottom: 1px solid var(--line); }
  .steps { display: grid; gap: 2rem 1.5rem; grid-template-columns: repeat(auto-fill, minmax(17rem, 1fr)); }
  figure { margin: 0; } img { width: 100%; border: 1px solid var(--line); border-radius: .5rem; }
  figcaption ul { margin: .4rem 0 0; padding-left: 1.1rem; font-size: .9rem; }
</style></head><body>
<h1 class="${failures.length === 0 ? "ok" : "bad"}">${failures.length === 0 ? "Totul a mers" : `Nu a mers: ${failures.length}`}</h1>
<p>Robotul a trăit luna ianuarie 2027 în aplicație, cu familii inventate, pe o copie locală: ${checks} verificări și ${opened} de ecrane deschise. Rulat pe ${escape(on)}.</p>
${failures.length > 0 ? `<ul>${failures.map(({ device, what }) => `<li class="bad">${escape(DEVICE[device])}: ${escape(what)}</li>`).join("")}</ul>` : ""}
${sums(shown)}
<h2>Ce rămâne la tine</h2>
<ul>${YOURS.map((line) => `<li>${escape(line)}</li>`).join("")}</ul>
${runs
  .map(
    (
      run
    ) => `<h2>${escape(DEVICE[run.device])}, pas cu pas</h2><div class="steps">${run.month.steps.map(step).join("")}</div>
<p>Ecrane deschise după aceea, cu datele lunii în ele: ${run.screens.opened}.${run.screens.skipped.length > 0 ? ` Sărite, fiindcă nu aveau ce arăta: ${escape(run.screens.skipped.join(", "))}.` : ""}</p>`
  )
  .join("")}
</body></html>`;
}
