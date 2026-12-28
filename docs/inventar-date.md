# Inventarul datelor personale

> **Generat din cod. Nu se editează de mână.**
> Sursa e `apps/api/src/privacy/data-inventory.ts`; fișierul ăsta se reface cu
> `pnpm --filter api inventory:render`, iar `data-inventory.spec.ts` pică dacă cele două nu mai spun
> același lucru.

E07 S1. Tabelul răspunde, pentru fiecare câmp: unde stă, de ce, pe ce temei legal, cât se
păstrează și cine îl poate vedea. **Nota de confidențialitate din E22 S2 se scrie din el**, nu
alături de el.

Trei lucruri de citit înainte de tabele:

- **Ce face o coloană personală e că poartă un fapt despre om, nu că îi scrie numele.** Suma
  unei facturi nu e un număr în abstract, e ce datorează *familia asta*; regula din GDPR e
  „informație care *privește* o persoană identificabilă", nu „informație care o identifică".
  Ce rămâne în afară sunt cheile surogat, marcajele de timp ale rândului și mecanica internă:
  descriu rândul, nu persoana.
- **Ștergerea urmează rândul, nu coloana.** Ce pleacă odată cu familia decide tabelul de mai
  jos, prin `linkedVia`, nu tabelul de aici: un `createdAt` de pe rândul unui copil se șterge
  cu el, chiar dacă nu e trecut ca dată personală. Cele două tabele răspund la întrebări
  diferite — primul la „ce scrie în nota de confidențialitate", al doilea la „ce dispare".
- **Termenele nu sunt aici.** „Cât se păstrează" grupează câmpurile în cinci reguli; numărul pe
  care îl pune fiecare regulă e scris în E22 S3, fiindcă e o promisiune făcută familiei și
  trăiește în documentul pe care ea îl citește. E07 S4 și E04 S5 îl execută.

## Pe scurt

- **39 tabele**, cu **339 coloane** clasificate — toate, fiindcă garda cere o clasificare, nu o listă.
- **146 coloane sunt date personale**, în **29 tabele**.
- Restul de **193** sunt identificatori, marcaje de timp, orarul școlii sau mecanică internă; motivul e scris la fiecare.

## Datele personale, câmp cu câmp

| Câmp | Despre | Categorie | De ce | Temei | Cât | Cine vede |
| ---- | ------ | --------- | ----- | ----- | --- | --------- |
| `users.username` | Titularul contului | Identitate | Numele cu care se autentifică titularul contului. | Executarea contractului | Cât ține contul familiei (termenul: E22 S3) | Admin, Familia respectivă |
| `users.passwordHash` | Titularul contului | Credențiale | Verificarea parolei la autentificare. | Executarea contractului | Cât ține contul familiei (termenul: E22 S3) | Nimeni (nu se citește înapoi) |
| `users.role` | Titularul contului | Urme de utilizare | Ce poate face contul în platformă. | Executarea contractului | Cât ține contul familiei (termenul: E22 S3) | Admin, Familia respectivă |
| `users.emailConfirmedAt` | Titularul contului | Urme de utilizare | Dovada că adresa de email chiar aparține familiei. | Executarea contractului | Cât ține contul familiei (termenul: E22 S3) | Admin, Familia respectivă |
| `users.approvalStatus` | Titularul contului | Urme de utilizare | Dacă școala a recunoscut familia și i-a deschis contul. | Executarea contractului | Cât ține contul familiei (termenul: E22 S3) | Admin, Familia respectivă |
| `users.approvalDecidedAt` | Titularul contului | Urme de utilizare | Când s-a luat decizia de aprobare. | Executarea contractului | Cât ține contul familiei (termenul: E22 S3) | Admin, Familia respectivă |
| `users.rejectionReason` | Titularul contului | Conținut | Motivul scris de admin la respingerea unui cont. | Interes legitim | Cât ține contul familiei (termenul: E22 S3) | Admin, Familia respectivă |
| `users.suspendedAt` | Titularul contului | Urme de utilizare | Când școala a suspendat contul pentru folosire contrară regulilor (termeni §14). | Executarea contractului | Cât ține contul familiei (termenul: E22 S3) | Admin, Familia respectivă |
| `users.suspensionReason` | Titularul contului | Conținut | De ce a fost suspendat contul — termenii §14 promit un email care spune de ce. | Executarea contractului | Cât ține contul familiei (termenul: E22 S3) | Admin, Familia respectivă |
| `profiles.email` | Părinte | Date de contact | Facturi, chitanțe, anunțuri despre ore și proiectele copilului. | Executarea contractului | Cât ține contul familiei (termenul: E22 S3) | Admin, Familia respectivă |
| `profiles.phone` | Părinte | Date de contact | Contactul telefonic al școlii cu familia. | Executarea contractului | Cât ține contul familiei (termenul: E22 S3) | Admin, Familia respectivă |
| `profiles.firstName` | Părinte | Identitate | Identificarea familiei pe ecrane, facturi și mesaje. | Executarea contractului | Cât ține contul familiei (termenul: E22 S3) | Admin, Familia respectivă |
| `profiles.lastName` | Părinte | Identitate | Identificarea familiei pe ecrane, facturi și mesaje. | Executarea contractului | Cât ține contul familiei (termenul: E22 S3) | Admin, Familia respectivă |
| `profiles.address` | Părinte | Date de contact | Adresa de facturare. | Obligație legală | Termenul contabil legal | Admin, Familia respectivă |
| `profiles.emergencyContactName` | Părinte | Date de contact | Pe cine sună școala dacă i se întâmplă ceva copilului și părintele nu răspunde. | Executarea contractului | Cât ține contul familiei (termenul: E22 S3) | Admin, Familia respectivă |
| `profiles.emergencyContactRelation` | Părinte | Date de contact | Ce e persoana de urgență pentru copil. | Executarea contractului | Cât ține contul familiei (termenul: E22 S3) | Admin, Familia respectivă |
| `profiles.emergencyContactPhone` | Părinte | Date de contact | Numărul la care se sună în urgență. | Executarea contractului | Cât ține contul familiei (termenul: E22 S3) | Admin, Familia respectivă |
| `profiles.relation` | Părinte | Identitate | Ce e persoana de contact pentru copii: mama, tata sau altcineva. | Executarea contractului | Cât ține contul familiei (termenul: E22 S3) | Admin, Familia respectivă |
| `profiles.secondFirstName` | Părinte | Identitate | Celălalt părinte: cum îl cheamă. | Executarea contractului | Cât ține contul familiei (termenul: E22 S3) | Admin, Familia respectivă |
| `profiles.secondLastName` | Părinte | Identitate | Celălalt părinte: cum îl cheamă. | Executarea contractului | Cât ține contul familiei (termenul: E22 S3) | Admin, Familia respectivă |
| `profiles.secondPhone` | Părinte | Date de contact | Al doilea număr la care sună școala despre copil. | Executarea contractului | Cât ține contul familiei (termenul: E22 S3) | Admin, Familia respectivă |
| `profiles.secondEmail` | Părinte | Date de contact | Adresa celuilalt părinte, folosită de birou. Platforma nu îi scrie singură. | Executarea contractului | Cât ține contul familiei (termenul: E22 S3) | Admin, Familia respectivă |
| `profiles.secondRelation` | Părinte | Identitate | Ce e celălalt părinte pentru copii. | Executarea contractului | Cât ține contul familiei (termenul: E22 S3) | Admin, Familia respectivă |
| `profiles.messagesToSecond` | Părinte | Date de contact | Care dintre părinți primește mesajele școlii. | Executarea contractului | Cât ține contul familiei (termenul: E22 S3) | Admin, Familia respectivă |
| `profiles.smartBillClient` | Părinte | Date de contact | Numele și adresa cu care familia e client în SmartBill, ca factura să se emită pe el. | Executarea contractului | Cât ține contul familiei (termenul: E22 S3) | Admin, Familia respectivă |
| `profiles.marketingOptIn` | Părinte | Urme de utilizare | Dacă familia a acceptat comunicările comerciale. | Consimțământ | Cât ține contul familiei (termenul: E22 S3) | Admin, Familia respectivă |
| `profiles.unsubscribeToken` | Părinte | Credențiale | Recunoaște familia în linkul de dezabonare dintr-un mesaj promoțional (E17 S4). | Obligație legală | Cât ține contul familiei (termenul: E22 S3) | Admin |
| `profiles.erasureRequestedAt` | Părinte | Urme de utilizare | Ziua în care familia a cerut ștergerea contului; de la ea curge termenul de 30 de zile. | Obligație legală | Cât ține contul familiei (termenul: E22 S3) | Admin, Familia respectivă |
| `profiles.erasedAt` | Părinte | Urme de utilizare | Ziua în care s-a făcut ștergerea. | Obligație legală | Termenul contabil legal | Admin |
| `profiles.withdrawnAt` | Părinte | Urme de utilizare | Ziua în care școala a consemnat plecarea familiei; de la ea curge termenul de păstrare (E22 S3). | Obligație legală | Termenul contabil legal | Admin |
| `children.firstName` | Copil | Identitate | Catalogul, orarul și fișa copilului. | Executarea contractului | Cât ține contul familiei (termenul: E22 S3) | Admin, Familia respectivă |
| `children.lastName` | Copil | Identitate | Catalogul, orarul și fișa copilului. | Executarea contractului | Cât ține contul familiei (termenul: E22 S3) | Admin, Familia respectivă |
| `children.birthDate` | Copil | Identitate | Potrivirea cu banda de vârstă a grupei. | Executarea contractului | Cât ține contul familiei (termenul: E22 S3) | Admin, Familia respectivă |
| `enrollments.status` | Copil | Participare | Dacă copilul e la probă, activ sau a ieșit. | Executarea contractului | Cât ține contul familiei (termenul: E22 S3) | Admin, Familia respectivă |
| `enrollments.startDate` | Copil | Participare | De când vine copilul la grupă. | Executarea contractului | Cât ține contul familiei (termenul: E22 S3) | Admin, Familia respectivă |
| `enrollments.endDate` | Copil | Participare | Când s-a încheiat participarea. | Executarea contractului | Cât ține contul familiei (termenul: E22 S3) | Admin, Familia respectivă |
| `enrollments.trialUntil` | Copil | Participare | Până când a fost probă, ca lecția de probă să nu se factureze după decizie. | Executarea contractului | Cât ține contul familiei (termenul: E22 S3) | Admin, Familia respectivă |
| `enrollments.exitReason` | Copil | Conținut | De ce a ieșit copilul din grupă. | Interes legitim | Cât ține contul familiei (termenul: E22 S3) | Admin |
| `enrollments.contractSignedAt` | Copil | Participare | Ziua în care s-a semnat contractul pe hârtie (E07 S8). | Executarea contractului | Termenul contabil legal | Admin, Familia respectivă |
| `waitlist_entries.status` | Copil | Participare | Unde stă cererea: în așteptare, ofertată, acceptată, expirată. | Executarea contractului | Cât ține contul familiei (termenul: E22 S3) | Admin, Familia respectivă |
| `waitlist_entries.offeredAt` | Copil | Participare | Când i s-a oferit familiei locul eliberat. | Executarea contractului | Cât ține contul familiei (termenul: E22 S3) | Admin, Familia respectivă |
| `waitlist_entries.respondBy` | Copil | Participare | Până când ține oferta. | Executarea contractului | Cât ține contul familiei (termenul: E22 S3) | Admin, Familia respectivă |
| `waitlist_entries.note` | Copil | Conținut | Nota biroului pe cererea din listă. | Interes legitim | Cât ține contul familiei (termenul: E22 S3) | Admin |
| `attendances.type` | Copil | Participare | În ce calitate a fost copilul la oră — înscris, la probă, la recuperare. | Executarea contractului | Cât ține contul familiei (termenul: E22 S3) | Admin, Familia respectivă |
| `attendances.present` | Copil | Participare | Prezența la ședință; stă la baza facturii lunii. | Executarea contractului | Termenul contabil legal | Admin, Familia respectivă |
| `absence_notices.reason` | Copil | Conținut | Ce a spus familia — de obicei „răcit", „plecați din oraș". | Executarea contractului | Cât ține contul familiei (termenul: E22 S3) | Admin, Familia respectivă |
| `absence_notices.inTime` | Copil | Participare | Dacă anunțul a venit înainte de termen — se îngheață la scriere. | Executarea contractului | Cât ține contul familiei (termenul: E22 S3) | Admin, Familia respectivă |
| `session_count_overrides.monthIssued` | Copil | Financiar | Luna pe care se aplică decizia. | Executarea contractului | Termenul contabil legal | Admin |
| `session_count_overrides.sessions` | Copil | Financiar | Numărul de ședințe facturat în locul celui numărat din catalog. | Executarea contractului | Termenul contabil legal | Admin |
| `session_count_overrides.reason` | Copil | Conținut | De ce s-a decis altfel decât spune catalogul. | Interes legitim | Termenul contabil legal | Admin |
| `family_month_amounts.monthIssued` | Părinte | Financiar | Luna pentru care s-a stabilit suma. | Executarea contractului | Termenul contabil legal | Admin |
| `family_month_amounts.amount` | Părinte | Financiar | Suma care ajunge pe factură. | Executarea contractului | Termenul contabil legal | Admin |
| `invoices.amount` | Părinte | Financiar | Cât datorează familia pe luna respectivă. | Obligație legală | Termenul contabil legal | Admin, Familia respectivă |
| `invoices.dateIssued` | Părinte | Financiar | Data emiterii; de la ea curg cele 7 zile de termen. | Obligație legală | Termenul contabil legal | Admin, Familia respectivă |
| `invoices.monthIssued` | Părinte | Financiar | Luna de curs facturată. | Obligație legală | Termenul contabil legal | Admin, Familia respectivă |
| `invoices.status` | Părinte | Financiar | Dacă factura e neplătită, restantă, plătită sau anulată. | Obligație legală | Termenul contabil legal | Admin, Familia respectivă |
| `invoices.fiscalSeries` | Părinte | Financiar | Seria facturii fiscale emise în SmartBill. | Obligație legală | Termenul contabil legal | Admin, Familia respectivă |
| `invoices.fiscalNumber` | Părinte | Financiar | Numărul facturii fiscale din SmartBill — după el o găsesc familia, contabilul și extrasul. | Obligație legală | Termenul contabil legal | Admin, Familia respectivă |
| `invoices.fiscalViewUrl` | Părinte | Financiar | Linkul public SmartBill către PDF-ul facturii fiscale, pentru familie. | Obligație legală | Termenul contabil legal | Admin, Familia respectivă |
| `invoices.fiscalIssuedAt` | Părinte | Financiar | Când a emis SmartBill factura fiscală. | Obligație legală | Termenul contabil legal | Admin, Familia respectivă |
| `invoices.fiscalPaidAmount` | Părinte | Financiar | Cât consideră SmartBill încasat pe factură, citit pentru raportul de divergențe (E16 S8). | Obligație legală | Termenul contabil legal | Admin |
| `invoices.fiscalTotalAmount` | Părinte | Financiar | Totalul facturii așa cum îl are SmartBill, citit pentru raportul de divergențe (E16 S8). | Obligație legală | Termenul contabil legal | Admin |
| `payments.amount` | Părinte | Financiar | Cât a plătit familia. | Obligație legală | Termenul contabil legal | Admin, Familia respectivă |
| `payments.method` | Părinte | Financiar | Cum a venit banul — numerar, transfer. | Obligație legală | Termenul contabil legal | Admin, Familia respectivă |
| `payments.status` | Părinte | Financiar | Dacă plata e inițiată, reușită, eșuată sau stornată. | Obligație legală | Termenul contabil legal | Admin, Familia respectivă |
| `payments.date` | Părinte | Financiar | Ziua plății. | Obligație legală | Termenul contabil legal | Admin, Familia respectivă |
| `payments.externalReference` | Părinte | Financiar | Referința din extrasul de cont, ca să se poată potrivi cu banca. | Obligație legală | Termenul contabil legal | Admin, Familia respectivă |
| `payments.fiscalReceiptSeries` | Părinte | Financiar | Seria chitanței fiscale emise în SmartBill pentru o plată în numerar. | Obligație legală | Termenul contabil legal | Admin, Familia respectivă |
| `payments.fiscalReceiptNumber` | Părinte | Financiar | Numărul chitanței fiscale emise în SmartBill pentru o plată în numerar. | Obligație legală | Termenul contabil legal | Admin, Familia respectivă |
| `payments.fiscalRecordedAt` | Părinte | Financiar | Când a ajuns încasarea în SmartBill. | Obligație legală | Termenul contabil legal | Admin, Familia respectivă |
| `payments.notes` | Părinte | Conținut | Nota biroului pe încasare. | Interes legitim | Termenul contabil legal | Admin |
| `discounts.name` | Părinte | Financiar | Cum se numește reducerea pe factură — „Frate", „Recomandare". | Executarea contractului | Termenul contabil legal | Admin, Familia respectivă |
| `discounts.description` | Părinte | Conținut | Explicația scrisă de birou lângă reducere. | Interes legitim | Termenul contabil legal | Admin |
| `discounts.type` | Părinte | Financiar | Dacă reducerea e în lei sau în procente. | Executarea contractului | Termenul contabil legal | Admin, Familia respectivă |
| `discounts.value` | Părinte | Financiar | Cât se scade din factura familiei. | Executarea contractului | Termenul contabil legal | Admin, Familia respectivă |
| `discounts.monthIssued` | Părinte | Financiar | Luna pe care se aplică. | Executarea contractului | Termenul contabil legal | Admin, Familia respectivă |
| `projects.title` | Copil | Conținut | Numele lucrării, așa cum îl vede familia. | Executarea contractului | Cât ține contul familiei (termenul: E22 S3) | Admin, Familia respectivă |
| `projects.description` | Copil | Conținut | Ce a scris profesorul despre lucrare. | Executarea contractului | Cât ține contul familiei (termenul: E22 S3) | Admin, Familia respectivă |
| `projects.capturedOn` | Copil | Conținut | Când a fost salvată lucrarea. | Executarea contractului | Cât ține contul familiei (termenul: E22 S3) | Admin, Familia respectivă |
| `projects.status` | Copil | Conținut | Dacă lucrarea e nouă, revizuită sau trimisă. | Executarea contractului | Cât ține contul familiei (termenul: E22 S3) | Admin |
| `projects.source` | Copil | Conținut | De unde a venit lucrarea — agent sau încărcare manuală. | Executarea contractului | Cât ține contul familiei (termenul: E22 S3) | Admin |
| `projects.sentAt` | Copil | Conținut | Când a plecat lucrarea către familie. | Executarea contractului | Cât ține contul familiei (termenul: E22 S3) | Admin, Familia respectivă |
| `projects.sentToEmail` | Părinte | Date de contact | Adresa la care s-a trimis efectiv, păstrată ca dovadă a trimiterii. | Executarea contractului | Cât ține contul familiei (termenul: E22 S3) | Admin |
| `projects.reassignedAt` | Copil | Conținut | Când s-a corectat atribuirea greșită a unei lucrări (E14 S7). | Interes legitim | Cât ține contul familiei (termenul: E22 S3) | Admin |
| `projects.reassignedFromChildId` | Copil | Conținut | De la ce copil a fost mutată lucrarea. | Interes legitim | Cât ține contul familiei (termenul: E22 S3) | Admin |
| `project_files.originalName` | Copil | Conținut | Numele sub care a salvat copilul fișierul. | Executarea contractului | Cât ține contul familiei (termenul: E22 S3) | Admin, Familia respectivă |
| `project_files.ingestionKey` | Copil | Conținut | Cheia de idempotență la încărcare: copilul plus hash-ul conținutului. | Executarea contractului | Cât ține contul familiei (termenul: E22 S3) | Nimeni (nu se citește înapoi) |
| `project_links.label` | Copil | Conținut | Cum se numește legătura. | Executarea contractului | Cât ține contul familiei (termenul: E22 S3) | Admin, Familia respectivă |
| `project_links.url` | Copil | Conținut | Unde duce — de obicei proiectul copilului pe un site terț. | Executarea contractului | Cât ține contul familiei (termenul: E22 S3) | Admin, Familia respectivă |
| `bank_statement_lines.bookedOn` | Părinte | Financiar | Ziua în care a intrat banul — ziua plății înregistrate din linie. | Obligație legală | Termenul contabil legal | Admin |
| `bank_statement_lines.amount` | Părinte | Financiar | Cât a intrat în cont. | Obligație legală | Termenul contabil legal | Admin |
| `bank_statement_lines.description` | Părinte | Financiar | Detaliile transferului, unde familia scrie numărul facturii. | Executarea contractului | Cât ține contul familiei (termenul: E22 S3) | Admin |
| `bank_statement_lines.counterparty` | Părinte | Identitate | Cine a trimis banii, cum îl scrie banca. | Executarea contractului | Cât ține contul familiei (termenul: E22 S3) | Admin |
| `bank_statement_lines.payerIban` | Părinte | Financiar | Contul din care a venit transferul, ca următoarea plată din el să fie recunoscută singură. | Executarea contractului | Cât ține contul familiei (termenul: E22 S3) | Admin |
| `bank_statement_lines.bankReference` | Părinte | Financiar | Referința tranzacției la bancă. | Obligație legală | Termenul contabil legal | Admin |
| `unassigned_files.relativePath` | Copil | Conținut | Unde stătea fișierul pe partajare, ca adminul să se ducă să se uite. | Interes legitim | Cât e nevoie operațional | Admin |
| `unassigned_files.fileName` | Copil | Conținut | Numele fișierului rătăcit. | Interes legitim | Cât e nevoie operațional | Admin |
| `leads.status` | Părinte | Participare | Unde a ajuns familia în pâlnie. | Interes legitim | Cât e nevoie operațional | Admin |
| `leads.source` | Părinte | Urme de utilizare | De unde a venit familia — formular, telefon, recomandare. | Interes legitim | Cât e nevoie operațional | Admin |
| `leads.channel` | Părinte | Urme de utilizare | Pe ce canal a ajuns la școală. | Interes legitim | Cât e nevoie operațional | Admin |
| `leads.parentName` | Părinte | Identitate | Cine a întrebat. | Interes legitim | Cât e nevoie operațional | Admin |
| `leads.parentEmail` | Părinte | Date de contact | Cum răspunde școala. | Interes legitim | Cât e nevoie operațional | Admin |
| `leads.parentPhone` | Părinte | Date de contact | Cum sună școala înapoi. | Interes legitim | Cât e nevoie operațional | Admin |
| `leads.childFirstName` | Copil | Identitate | Despre ce copil e vorba. | Interes legitim | Cât e nevoie operațional | Admin |
| `leads.childLastName` | Copil | Identitate | Despre ce copil e vorba. | Interes legitim | Cât e nevoie operațional | Admin |
| `leads.childBirthDate` | Copil | Identitate | Ca să se vadă ce grupă i s-ar potrivi. | Interes legitim | Cât e nevoie operațional | Admin |
| `leads.experience` | Copil | Conținut | Ce a spus părintele despre experiența copilului. | Interes legitim | Cât e nevoie operațional | Admin |
| `leads.lostReason` | Părinte | Conținut | De ce nu s-a înscris familia. | Interes legitim | Cât e nevoie operațional | Admin |
| `leads.notes` | Părinte | Conținut | Notele biroului după telefon. | Interes legitim | Cât e nevoie operațional | Admin |
| `leads.nextActionAt` | Părinte | Urme de utilizare | Când se recontactează familia. | Interes legitim | Cât e nevoie operațional | Admin |
| `leads.lastActivityAt` | Părinte | Urme de utilizare | Când s-a mișcat ultima oară ceva pe lead. | Interes legitim | Cât e nevoie operațional | Admin |
| `leads.trialHeldAt` | Copil | Participare | Când a fost ținută lecția de probă. | Interes legitim | Cât e nevoie operațional | Admin |
| `leads.decidedAt` | Părinte | Urme de utilizare | Când s-a hotărât familia, într-un sens sau altul. | Interes legitim | Cât e nevoie operațional | Admin |
| `outbox.to` | Părinte | Date de contact | Adresa la care pleacă mesajul. | Executarea contractului | Cât e nevoie operațional | Admin |
| `outbox.subject` | Părinte | Conținut | Subiectul mesajului trimis familiei. | Executarea contractului | Cât e nevoie operațional | Admin |
| `outbox.bodyText` | Părinte | Conținut | Textul trimis familiei — poate numi copilul, factura sau ora anulată. | Executarea contractului | Cât e nevoie operațional | Admin |
| `outbox.bodyHtml` | Părinte | Conținut | Aceeași scrisoare, în HTML. | Executarea contractului | Cât e nevoie operațional | Admin |
| `outbox.sentAt` | Părinte | Urme de utilizare | Când a plecat mesajul — dovada că familia a fost anunțată. | Executarea contractului | Cât e nevoie operațional | Admin |
| `push_subscriptions.endpoint` | Titularul contului | Date de contact | Adresa la care serviciul de notificări livrează către acest browser. | Executarea contractului | Cât ține contul familiei (termenul: E22 S3) | Nimeni (nu se citește înapoi) |
| `push_subscriptions.p256dh` | Titularul contului | Credențiale | Cheia cu care se criptează ce se trimite browserului. | Executarea contractului | Cât ține contul familiei (termenul: E22 S3) | Nimeni (nu se citește înapoi) |
| `push_subscriptions.auth` | Titularul contului | Credențiale | Secretul cu care browserul recunoaște mesajul. | Executarea contractului | Cât ține contul familiei (termenul: E22 S3) | Nimeni (nu se citește înapoi) |
| `sessions.tokenHash` | Titularul contului | Credențiale | Recunoașterea tokenului la reîmprospătare. | Executarea contractului | Expiră singur | Nimeni (nu se citește înapoi) |
| `sessions.revokedAt` | Titularul contului | Urme de utilizare | Când s-a încheiat sesiunea — logout sau semnal de furt. | Executarea contractului | Expiră singur | Admin |
| `sessions.userAgent` | Titularul contului | Urme de utilizare | De pe ce dispozitiv s-a intrat, ca sesiunile să se poată deosebi într-o listă. | Interes legitim | Expiră singur | Admin, Familia respectivă |
| `password_resets.tokenHash` | Titularul contului | Credențiale | Recunoașterea linkului de resetare. Nu se stochează tokenul, doar amprenta lui. | Executarea contractului | Expiră singur | Nimeni (nu se citește înapoi) |
| `password_resets.email` | Titularul contului | Date de contact | Adresa la care a plecat linkul — înghețată la emitere, ca o adresă schimbată după aceea să oprească tokenul. | Executarea contractului | Expiră singur | Nimeni (nu se citește înapoi) |
| `password_resets.consumedAt` | Titularul contului | Urme de utilizare | Când s-a folosit linkul și s-a schimbat parola. | Executarea contractului | Expiră singur | Admin |
| `account_claims.tokenHash` | Titularul contului | Credențiale | Recunoașterea linkului de cont. Nu se stochează tokenul, doar amprenta lui. | Executarea contractului | Expiră singur | Nimeni (nu se citește înapoi) |
| `account_claims.email` | Titularul contului | Date de contact | Adresa la care a plecat linkul — înghețată la emitere, ca o adresă corectată după aceea să oprească tokenul. | Executarea contractului | Expiră singur | Nimeni (nu se citește înapoi) |
| `account_claims.usedAt` | Titularul contului | Urme de utilizare | Când s-a creat contul din link. | Executarea contractului | Expiră singur | Admin |
| `email_confirmations.tokenHash` | Titularul contului | Credențiale | Recunoașterea linkului de confirmare. | Executarea contractului | Expiră singur | Nimeni (nu se citește înapoi) |
| `email_confirmations.email` | Titularul contului | Date de contact | Adresa care se confirmă — înghețată la emitere, ca o schimbare ulterioară să nu valideze altceva. | Executarea contractului | Expiră singur | Nimeni (nu se citește înapoi) |
| `email_confirmations.consumedAt` | Titularul contului | Urme de utilizare | Când s-a deschis linkul. | Executarea contractului | Expiră singur | Admin |
| `document_acceptances.document` | Titularul contului | Urme de utilizare | Care document a fost acceptat. | Obligație legală | Evidență; supraviețuiește rândului descris | Admin, Familia respectivă |
| `document_acceptances.version` | Titularul contului | Urme de utilizare | Ce versiune de text a citit familia — singura întrebare care contează dacă cineva întreabă. | Obligație legală | Evidență; supraviețuiește rândului descris | Admin, Familia respectivă |
| `document_acceptances.acceptedAt` | Titularul contului | Urme de utilizare | Când a acceptat. | Obligație legală | Evidență; supraviețuiește rândului descris | Admin, Familia respectivă |
| `publication_consents.purpose` | Copil | Urme de utilizare | Pentru ce s-a dat acordul — azi un singur scop: materialele de promovare ale școlii. | Obligație legală | Cât ține contul familiei (termenul: E22 S3) | Admin, Familia respectivă |
| `publication_consents.textVersion` | Copil | Urme de utilizare | Ce versiune a textului a citit familia când a acceptat — GDPR art. 7 alin. 1 cere ca acordul să poată fi dovedit. | Obligație legală | Cât ține contul familiei (termenul: E22 S3) | Admin, Familia respectivă |
| `publication_consents.grantedAt` | Copil | Urme de utilizare | Din ce zi e permisă folosirea. | Obligație legală | Cât ține contul familiei (termenul: E22 S3) | Admin, Familia respectivă |
| `publication_consents.grantedVia` | Copil | Urme de utilizare | Dacă acordul l-a dat familia din portal sau l-a consemnat biroul după un formular pe hârtie. | Obligație legală | Cât ține contul familiei (termenul: E22 S3) | Admin, Familia respectivă |
| `publication_consents.revokedAt` | Copil | Urme de utilizare | Din ce zi nu mai e permisă; gol cât acordul e în vigoare. | Obligație legală | Cât ține contul familiei (termenul: E22 S3) | Admin, Familia respectivă |
| `publication_consents.revokedVia` | Copil | Urme de utilizare | Cine a consemnat retragerea: familia din portal, sau biroul la cererea ei. | Obligație legală | Cât ține contul familiei (termenul: E22 S3) | Admin, Familia respectivă |
| `audit_log.actorUserId` | Titularul contului | Urme de utilizare | Ce cont a făcut schimbarea. | Obligație legală | Evidență; supraviețuiește rândului descris | Admin |
| `audit_log.actorUsername` | Titularul contului | Urme de utilizare | Numele contului, copiat la scriere ca urma să rămână citibilă după ștergerea lui. | Obligație legală | Evidență; supraviețuiește rândului descris | Admin |
| `audit_log.changes` | Părinte | Financiar | Ce s-a schimbat: suma, data, starea — doar câmpurile care s-au mișcat. | Obligație legală | Evidență; supraviețuiește rândului descris | Admin |
| `error_reports.recent` | Titularul contului | Urme de utilizare | Ultimele douăzeci de apariții: când, codul arătat pe ecran, adresa paginii și contul care a întâlnit eroarea — ca biroul să poată suna familia și să reproducă defectul. | Interes legitim | Cât e nevoie operațional | Admin |

## Unde stau rândurile unei familii

Coloana din mijloc e drumul pe care îl parcurge E07 S4: un export trebuie să găsească fiecare
rând despre o familie, iar o ștergere aceeași mulțime. Cele trei rânduri fără drum sunt scrise
așa dinadins, iar motivul e la fiecare în „Ce se ratează ușor".

| Tabel | Despre | Cum se ajunge la familie | Ce ține |
| ----- | ------ | ------------------------ | ------- |
| `users` | Titularul contului | `profile` | Contul de autentificare: cine se poate loga și cu ce rol. |
| `profiles` | Părinte | `self` | Familia: cine e părintele și cum se ia legătura cu el. |
| `children` | Copil | `parent` | Copilul înscris: cine e și în ce grupă intră. |
| `enrollments` | Copil | `child.parent` | Participarea unui copil la o grupă: de când, până când, în ce stare. |
| `waitlist_entries` | Copil | `child.parent` | Cererea unui copil pentru o grupă plină, și oferta făcută când s-a eliberat un loc. |
| `attendances` | Copil | `child.parent` | Catalogul: dacă un copil a fost la o ședință. |
| `absence_notices` | Copil | `child.parent` | Anunțul familiei că un copil nu vine la o ședință. |
| `session_count_overrides` | Copil | `child.parent` | Decizia biroului de a factura alt număr de ședințe decât cel numărat, pentru un copil, pe o lună. |
| `family_month_amounts` | Părinte | `parent` | Suma stabilită de birou pentru o familie, pe o lună, în locul celei calculate. |
| `invoices` | Părinte | `parent` | Factura lunii pentru o familie. |
| `payments` | Părinte | `invoice.parent` | O sumă primită de la o familie pe o factură. |
| `discounts` | Părinte | `parent` | O reducere acordată unei familii pe o lună. |
| `projects` | Copil | `child.parent` | O lucrare a unui copil, de la salvarea pe partajare până la trimiterea către familie. |
| `project_versions` | Copil | `project.child.parent` | O versiune a lucrării — copilul a salvat din nou. |
| `project_files` | Copil | `version.project.child.parent` | Un fișier al lucrării, urcat în bucket. |
| `project_links` | Copil | `project.child.parent` | O legătură pusă lângă lucrare — Scratch, un site. |
| `bank_statement_lines` | Părinte | `payment.invoice.parent` | O încasare din extrasul bancar al școlii, adusă pentru potrivirea cu facturile (E16 S8). |
| `unassigned_files` | Copil | **nu se poate ajunge prin relații** | Un fișier pe care agentul nu l-a putut atribui unui copil (E14 S2). |
| `leads` | Părinte | `profile` | Tot ce e între „cineva a întrebat" și „s-a înscris" (E20). |
| `outbox` | Părinte | `profile` | Coada de mesaje: tot ce pleacă din backend trece pe aici. |
| `push_subscriptions` | Titularul contului | `user.profile` | Un browser al biroului pe care s-au pornit notificările. |
| `sessions` | Titularul contului | `user.profile` | Un refresh token emis, ca să poată fi revocat. |
| `password_resets` | Titularul contului | `user.profile` | Linkul prin care o familie își recapătă contul când nu mai știe parola. |
| `account_claims` | Titularul contului | `profile` | Linkul prin care o familie trecută în platformă de birou își face singură contul, la adresa din fișă. |
| `email_confirmations` | Titularul contului | `user.profile` | Tokenul trimis la înregistrare, ca să se confirme adresa. |
| `document_acceptances` | Titularul contului | `user.profile` | Ce versiune a cărui document a acceptat cine, și când (E22 S4). |
| `publication_consents` | Copil | `child.parent` | Acordul familiei ca lucrările unui copil să apară în materialele școlii, de la acordare la retragere (E07 S2). |
| `audit_log` | Titularul contului | **nu se poate ajunge prin relații** | Cine a schimbat ce și când, pe drumurile banilor (E07 S3). |
| `error_reports` | Titularul contului | **nu se poate ajunge prin relații** | Ce s-a stricat în platformă, unde și de câte ori, ca să poată fi reparat (E06 S1). |

## Ce nu e dată personală, și de ce

| Motiv | Câte | Coloane |
| ----- | ---- | ------- |
| configurația școlii | 20 | `locations.name`, `locations.slug`, `locations.street`, `locations.city`, `locations.district`, `locations.postalCode`, `locations.latitude`, `locations.longitude`, `locations.phone`, `locations.email`, `locations.openingHours`, `locations.isActive`, `rooms.name`, `rooms.isActive`, `groups.isActive`, `billing_settings.autoInvoicing`, `billing_settings.autoSince`, `agent_status.agentName`, `agent_status.version`, `agent_status.watchedRoot` |
| identificator surogat | 43 | `users.id`, `profiles.id`, `children.id`, `enrollments.id`, `waitlist_entries.id`, `attendances.id`, `absence_notices.id`, `session_count_overrides.id`, `family_month_amounts.id`, `invoices.id`, `invoices.publicId`, `invoices.fiscalDocumentId`, `payments.id`, `discounts.id`, `projects.id`, `projects.publicId`, `project_versions.id`, `project_files.id`, `project_links.id`, `bank_statement_lines.id`, `unassigned_files.id`, `leads.id`, `outbox.id`, `announcements.id`, `mail_templates.id`, `push_subscriptions.id`, `sessions.id`, `password_resets.id`, `account_claims.id`, `email_confirmations.id`, `document_acceptances.id`, `publication_consents.id`, `audit_log.id`, `error_reports.id`, `error_references.id`, `error_references.ref`, `locations.id`, `rooms.id`, `groups.id`, `class_sessions.id`, `non_teaching_periods.id`, `billing_settings.id`, `agent_status.id` |
| mecanică internă | 35 | `invoices.fiscalDocumentUrl`, `invoices.fiscalAttempts`, `invoices.fiscalNextAttemptAt`, `invoices.fiscalExpectedNumber`, `invoices.fiscalLastError`, `invoices.fiscalCheckedAt`, `payments.fiscalAttempts`, `payments.fiscalNextAttemptAt`, `payments.fiscalExpectedPaid`, `payments.fiscalExpectedNumber`, `payments.fiscalLastError`, `projects.sentOutboxMessageId`, `project_files.contentType`, `project_files.sizeBytes`, `bank_statement_lines.fingerprint`, `unassigned_files.sizeBytes`, `unassigned_files.reportKey`, `leads.bookingKey`, `outbox.attempts`, `outbox.nextAttemptAt`, `outbox.lastError`, `outbox.dedupeKey`, `outbox.attachments`, `announcements.dedupeKey`, `sessions.familyId`, `audit_log.entityType`, `audit_log.entityId`, `audit_log.note`, `error_reports.fingerprint`, `error_reports.origin`, `error_reports.errorName`, `error_reports.message`, `error_reports.stack`, `error_reports.occurrences`, `agent_status.lastError` |
| marcaj de timp al rândului | 33 | `users.createdAt`, `children.createdAt`, `enrollments.createdAt`, `waitlist_entries.createdAt`, `absence_notices.createdAt`, `session_count_overrides.createdAt`, `session_count_overrides.updatedAt`, `family_month_amounts.createdAt`, `family_month_amounts.updatedAt`, `invoices.createdAt`, `payments.createdAt`, `projects.createdAt`, `project_versions.createdAt`, `project_files.uploadedAt`, `project_files.createdAt`, `project_links.createdAt`, `bank_statement_lines.importedAt`, `unassigned_files.reportedAt`, `leads.createdAt`, `leads.updatedAt`, `outbox.createdAt`, `announcements.createdAt`, `mail_templates.updatedAt`, `push_subscriptions.createdAt`, `sessions.createdAt`, `password_resets.createdAt`, `account_claims.createdAt`, `email_confirmations.createdAt`, `audit_log.occurredAt`, `error_reports.firstSeenAt`, `error_reports.lastSeenAt`, `error_references.at`, `non_teaching_periods.createdAt` |
| orar, sală, capacitate | 18 | `rooms.capacity`, `rooms.computers`, `rooms.hasProjector`, `rooms.hasWhiteboard`, `groups.name`, `groups.weekday`, `groups.startTime`, `groups.endTime`, `groups.capacity`, `groups.minAge`, `groups.maxAge`, `class_sessions.date`, `class_sessions.scheduledFor`, `class_sessions.startTime`, `class_sessions.endTime`, `non_teaching_periods.startDate`, `non_teaching_periods.endDate`, `non_teaching_periods.classesOptional` |
| text scris de școală | 10 | `announcements.audience`, `announcements.kind`, `announcements.subject`, `announcements.bodyText`, `mail_templates.key`, `mail_templates.subject`, `mail_templates.bodyText`, `mail_templates.bodyHtml`, `class_sessions.notes`, `non_teaching_periods.name` |
| starea rândului | 34 | `invoices.whatsappOpenedAt`, `invoices.fiscalStatus`, `payments.fiscalStatus`, `projects.hasThumbnail`, `projects.thumbnailAttemptedAt`, `project_versions.versionNumber`, `bank_statement_lines.matchedAt`, `bank_statement_lines.automatic`, `bank_statement_lines.ignoredAt`, `bank_statement_lines.ignoredReason`, `unassigned_files.reason`, `unassigned_files.resolvedAt`, `leads.noSeats`, `outbox.status`, `outbox.undeliverableReason`, `announcements.recipientCount`, `announcements.declinedCount`, `mail_templates.version`, `sessions.expiresAt`, `password_resets.expiresAt`, `account_claims.expiresAt`, `email_confirmations.expiresAt`, `audit_log.action`, `error_reports.source`, `error_reports.statusCode`, `error_reports.code`, `error_reports.resolvedAt`, `class_sessions.status`, `class_sessions.isVacation`, `billing_settings.autoPreviewMonth`, `billing_settings.autoPreviewDay`, `billing_settings.statementThrough`, `agent_status.lastSeenAt`, `agent_status.pendingFiles` |

## Ce se ratează ușor

- **`users.passwordHash`** — Hash bcrypt, niciodată parola. Coloana e `select: false`: iese din bază doar cerută pe nume, de `AuthService.login`.
- **`users.rejectionReason`** — Nota adminului. Nu pleacă în email și nu se întoarce în răspunsurile portalului — de asta `parent.user` se scoate din ele —, dar e o notă despre familie, deci e în copia datelor ei (GDPR art. 15).
- **`users.suspendedAt`** — Se golește la reactivare; cine și când a suspendat rămâne în jurnal, fără valoare.
- **`users.suspensionReason`** — Spre deosebire de motivul respingerii, pleacă în emailul către familie. Se golește la reactivare.
- **`profiles.emergencyContactName`** — Poate fi o a treia persoană, care nu are cont: datele ei ajung aici prin părinte.
- **`profiles.secondFirstName`** — Datele lui ajung aici prin familie sau prin birou.
- **`profiles.marketingOptIn`** — Implicit `false`. Gatează exclusiv `queueMarketing`; nicio factură și niciun anunț despre ore nu trece prin ea.
- **`profiles.unsubscribeToken`** — Singura coloană de tip `credential` ținută în clar, și dinadins: linkul trimis prin e-mail trebuie să funcționeze peste luni, deci nu poate fi comparat cu un hash al unui secret pe care nu-l mai are nimeni. Ce face acceptabil compromisul e cât de puțin poate: oprește marketingul, niciodată nu-l pornește, și nu deschide nimic altceva. Nu apare în export și pe niciun ecran, iar ștergerea contului îl **rotește** (E07 S4) — altfel un link dintr-un mesaj de acum un an ar rămâne viu către rândul unei familii care a cerut să dispară.
- **`profiles.erasureRequestedAt`** — O a doua cerere înainte ca prima să fie servită e aceeași cerere făcută de două ori: ziua dintâi rămâne.
- **`profiles.erasedAt`** — Rândul supraviețuiește ștergerii fiindcă facturile atârnă de el (`Invoice.parent` e `CASCADE`). Coloana asta e ce spune ecranelor că e o coajă, nu o familie pe care n-a completat-o nimeni.
- **`profiles.withdrawnAt`** — Consemnată de un admin, niciodată dedusă din inactivitate (E04 S5). Rămâne pe coajă după ștergere, ca `erasedAt`: e motivul pentru care rândul e gol.
- **`children.birthDate`** — Data nașterii unui minor. Verificarea de vârstă din E11 S6 e singurul lucru care o citește ca regulă.
- **`enrollments.exitReason`** — Text liber scris de birou despre o familie.
- **`enrollments.contractSignedAt`** — Doar faptul și ziua. Textul contractului nu e în platformă.
- **`absence_notices.reason`** — **De semnalat avocatului.** Școala nu cere date de sănătate, dar câmpul e liber și părinții scriu „răcit", „varicelă" — deci poate primi date din art. 9 GDPR fără ca cineva să le fi cerut. Ce se face cu asta se decide în E22 S2; aici se consemnează doar că se poate întâmpla.
- **`invoices.publicId`** — UUID pentru linkul facturii, trimis familiei; nu conține nimic despre ea.
- **`invoices.whatsappOpenedAt`** — Când a deschis biroul WhatsApp cu mesajul facturii.
- **`invoices.status`** — O memorie, nu adevărul: restanța se derivă din plățile reușite (E16 S7).
- **`invoices.fiscalStatus`** — Unde e factura cu SmartBill: în coadă, trimisă, emisă, refuzată (E16 S2).
- **`invoices.fiscalDocumentId`** — Id-ul documentului în SmartBill; singur nu spune nimic despre familie.
- **`invoices.fiscalDocumentUrl`** — Pagina documentului în SmartBill Cloud, construită din id; nu se deschide fără un cont SmartBill.
- **`invoices.fiscalViewUrl`** — Se deschide fără cont, deci e tratat ca documentul însuși: numele și adresa familiei sunt pe el.
- **`invoices.fiscalExpectedNumber`** — Următorul număr al seriei, citit înainte de cerere: dovada că cererea a plecat (E16 S2).
- **`invoices.fiscalLastError`** — Mesajul SmartBill despre factura asta. Poate numi chiar clientul ei, niciodată pe altcineva.
- **`invoices.fiscalCheckedAt`** — Când a fost citită ultima dată factura din SmartBill.
- **`payments.fiscalStatus`** — Unde e încasarea față de SmartBill (E16 S5).
- **`payments.fiscalExpectedPaid`** — Suma încasată pe factură în SmartBill, citită înainte de cerere: dovada că încasarea a plecat (E16 S5).
- **`payments.fiscalExpectedNumber`** — Următorul număr al seriei de chitanțe, citit înainte de cerere.
- **`payments.fiscalLastError`** — Mesajul SmartBill despre plata asta. Poate numi factura familiei, niciodată pe altcineva.
- **`projects.publicId`** — UUID pentru linkul de partajare; nu conține nimic despre copil.
- **`projects.status`** — Portalul arată doar `sent`: părintele nu vede ce n-a verificat încă nimeni.
- **`projects.sentToEmail`** — O a doua copie a adresei părintelui, înghețată la momentul trimiterii. E07 S4 trebuie să o găsească și pe ea.
- **`projects.reassignedFromChildId`** — Trimite la un alt copil decât cel al rândului: e urma greșelii, și e chiar rostul coloanei.
- **`project_files.originalName`** — Copiii își pun numele în numele fișierului. De asta cheile de obiect se derivă din identificatori, nu din el.
- **`project_files.ingestionKey`** — `{childId}:{sha256}` — conține id-ul copilului, deci e legată de el, chiar dacă nu se citește înapoi nicăieri.
- **`project_links.url`** — Poate conține numele de utilizator al copilului pe acel site.
- **`bank_statement_lines.fingerprint`** — Conținutul liniei, hash-uit, ca un extras importat de două ori să nu adauge nimic.
- **`bank_statement_lines.description`** — Scrise de plătitor, deci pot conține orice nume, al copilului inclusiv. La ștergerea familiei (E07 S4) se înlocuiesc cu „Șters la cererea familiei" pe liniile devenite plățile ei și pe celelalte venite din conturile doar ale ei; cifrele, ziua și referința băncii rămân, cu plata. Evidența contabilă e extrasul băncii, nu copia asta.
- **`bank_statement_lines.counterparty`** — Adesea părintele, uneori un bunic sau o firmă. Golit la ștergerea familiei, ca detaliile. O linie nepotrivită nu se leagă de nicio familie, deci `linkedVia` n-o găsește pornind de la familie — rămâne cât extrasul din care a venit.
- **`bank_statement_lines.payerIban`** — Contul e al familiei cât există o linie din el devenită plata ei. Golit la ștergerea familiei, deci odată cu el pleacă și recunoașterea.
- **`bank_statement_lines.matchedAt`** — Când a devenit plată. Rămâne și după o plată anulată, ca linia să nu se mai înregistreze singură.
- **`bank_statement_lines.automatic`** — Înregistrată la import, fără nicio apăsare: cont cunoscut și suma datorată.
- **`bank_statement_lines.ignoredAt`** — Pusă deoparte: nu e o familie care plătește o factură.
- **`bank_statement_lines.ignoredReason`** — De ce: linia, contul întreg, sau o plată mai veche decât prima factură din platformă.
- **`unassigned_files.relativePath`** — Calea trece prin folderele copiilor, deci **poate conține numele unui copil** — și nu se poate lega de un rând `Child`, fiindcă tocmai asta a eșuat. De aceea `linkedVia` e `null`: E07 S4 nu poate găsi rândul pornind de la familie.
- **`unassigned_files.reportKey`** — Grup plus cale, hash-uit pentru idempotență.
- **`leads.parentName`** — Scris de un formular public, înainte să existe vreun cont.
- **`leads.childBirthDate`** — Data nașterii unui minor, scrisă dintr-un formular public. Cel mai sensibil câmp pe care îl poate scrie cineva fără cont.
- **`leads.noSeats`** — Cererea pe care școala nu a putut-o servi. Despre grupă, nu despre familie.
- **`leads.bookingKey`** — Idempotență pentru formularul public.
- **`outbox.to`** — Familia căreia i s-a scris stă în `profile` (niciodată pe mesajele către birou, nici pe cele despre o familie). Rândurile fără legătură — cele de dinainte de ea — se găsesc după adresa garantată (`messagesOfFamily`).
- **`outbox.lastError`** — Mesajul furnizorului. Poate cita adresa respinsă — de asta e citit doar de admin.
- **`outbox.dedupeKey`** — Conține identificatori (`receipt:412`), niciodată nume.
- **`outbox.attachments`** — Chei de obiect, nu octeți: cheile sunt derivate din identificatori.
- **`announcements.subject`** — Scris de școală. O verificare refuză să numească un copil fără confirmare explicită.
- **`push_subscriptions.endpoint`** — Dată de browser, la Google, Apple sau Mozilla. Dispare când cineva oprește notificările.
- **`push_subscriptions.p256dh`** — Cheie publică a browserului.
- **`push_subscriptions.auth`** — Folosit doar la trimitere.
- **`sessions.tokenHash`** — SHA-256, niciodată tokenul: un backup scurs nu trebuie să dea nimănui sesiuni valide.
- **`sessions.familyId`** — Identifică lanțul de tokenuri al unui login, nu persoana.
- **`sessions.userAgent`** — Trunchiat dinadins: cât să deosebești două sesiuni, nu cât să faci o amprentă.
- **`audit_log.actorUsername`** — Denormalizat dinadins: o urmă care arată către un rând ce poate fi șters pierde exact intrările care contează.
- **`audit_log.entityId`** — Trimite la rândul schimbat — o factură, o plată. Datele familiei stau acolo, nu aici.
- **`audit_log.changes`** — Cifrele banilor se consemnează cu valoarea lor; textul liber despre o familie — nota unei plăți, motivul unei corecturi, numele unei reduceri — doar cu numele câmpului (`FREE_TEXT_FIELDS`), la fel ca datele din `Profile` și `Child`: jurnalul trăiește mai mult decât familia, iar o propoziție copiată aici ar fi singurul loc la care ștergerea nu ajunge.
- **`audit_log.note`** — Identificatori („copil 5, luna 2026-10"), niciodată nume.
- **`error_reports.fingerprint`** — Amprenta defectului: felul erorii și locul, fără numere și valori.
- **`error_reports.origin`** — Ruta sau pagina ca tipar (`/profiles/:id`), niciodată adresa cu id-ul unei familii.
- **`error_reports.message`** — Curățat la scriere de adrese de email, telefoane, IBAN-uri, tokenuri și valorile citate de Postgres (`scrub`). Mesajele platformei numesc familiile prin id, niciodată prin nume.
- **`error_reports.stack`** — Locul din cod; trece prin aceeași curățare.
- **`error_reports.recent`** — Contul e un id, nu o relație: rândul pleacă la 30 de zile după ultima apariție (`ERROR_REPORT_RETENTION_DAYS`), ca logurile tehnice din nota §7.
- **`error_references.ref`** — Un identificator întâmplător al cererii sau al ecranului; contul și adresa paginii stau pe raportul erorii, nu aici.
- **`locations.phone`** — Telefonul filialei, nu al unei persoane.
- **`locations.email`** — Adresa filialei, nu a unei persoane.
- **`groups.minAge`** — Banda de vârstă a grupei, nu vârsta cuiva.
- **`class_sessions.scheduledFor`** — Ziua pentru care a scris-o generatorul; o mutare nu o schimbă.
- **`class_sessions.notes`** — De ce s-a anulat ora — „Vacanța de iarnă". Despre oră, nu despre cineva.
- **`billing_settings.statementThrough`** — Până în ce zi ajung extrasele încărcate.
- **`agent_status.agentName`** — Numele serviciului, nu al unui om.
- **`agent_status.watchedRoot`** — Rădăcina partajării. Sub ea sunt folderele copiilor, dar calea în sine e configurație.
