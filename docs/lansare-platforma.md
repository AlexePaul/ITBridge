# Lansarea platformei — ce se completează la final

**Platforma e în producție din 28 decembrie 2026, ca unealtă a biroului.** `release/prod` e platforma
întreagă: API-ul pe `api.itbridgeschool.com`, aplicația biroului pe `app.itbridgeschool.com`, site-ul
public pe `itbridgeschool.com`. Mediul de stage pe care a fost construită a fost oprit.

Pagina asta rămâne lista, în ordine, a **conturilor și valorilor școlii**. Pașii 5 și 6 sunt făcuți;
ceilalți deschid, pe rând, facturile fiscale, emailurile și accesul familiilor. Ce e setat azi pe server
se citește în `/admin/sistem`, nu aici.

## 1. Ce trebuie adus

Fiecare valoare stă într-un singur loc (vezi [secrete.md](secrete.md)): pentru API, în **SSM
Parameter Store**, de unde `fetch-env.sh prod` scrie `/etc/itbridge/prod.env` la fiecare deploy;
pentru site, în **Vercel**, la Production.

| Ce                       | Variabile                                                                                                                                   | De unde                                                                                                                                                                       |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **SmartBill**            | `SMARTBILL_USERNAME`, `SMARTBILL_TOKEN`, `SMARTBILL_CIF`, `SMARTBILL_INVOICE_SERIES`, `SMARTBILL_RECEIPT_SERIES`                            | SmartBill Cloud → Contul Meu → Integrări → API. Seriile, **create doar pentru platformă** — nimeni nu emite de mână pe ele                                                    |
|                          | `SMARTBILL_TAX_NAME` + `SMARTBILL_TAX_PERCENTAGE`                                                                                           | doar dacă școala e plătitoare de TVA; numele exact din `pnpm smartbill:check`                                                                                                 |
|                          | `SMARTBILL_MODE=live`, `SMARTBILL_LIVE_DB=<DB_NAME>`                                                                                        | pornește doar cu `NODE_ENV=production` și cu numele bazei repetat — a doua cheie a ușii                                                                                       |
| **Email (Resend)**       | `MAIL_RESEND_API_KEY`, `MAIL_FROM`                                                                                                          | Resend: domeniul `itbridgeschool.com` verificat (SPF, DKIM, DMARC în DNS), o cheie doar de trimitere; `MAIL_FROM` de forma `IT Bridge School <notificari@itbridgeschool.com>` |
|                          | `MAIL_OFFICE_ADDRESS`                                                                                                                       | căsuța biroului, pentru mementouri și semnale                                                                                                                                 |
|                          | Vercel: `RESEND_API_KEY`, `CONTACT_FROM`                                                                                                    | formularul de contact, cu **altă** cheie                                                                                                                                      |
| **Școala pe hârtie**     | `SCHOOL_LEGAL_NAME`, `SCHOOL_CUI`, `SCHOOL_REG_COM`, `SCHOOL_SEAT`, `SCHOOL_IBAN`, `SCHOOL_BANK`                                            | actele firmei și banca. IBAN-ul se verifică la pornire cifră cu cifră; apar în portal, pe emailul facturii și pe PDF                                                          |
| **Textele juridice**     | locurile marcate `[[…]]` din [legal/](legal/README.md)                                                                                      | aceleași fapte ca rândul de mai sus, plus deciziile din README; apoi avocatul                                                                                                 |
| **AWS**                  | `AWS_REGION`, `AWS_S3_BUCKET`                                                                                                               | un bucket al producției; accesul e rolul instanței, **fără** chei statice                                                                                                     |
|                          | GitHub: secretul `EC2_INSTANCE_ID`, variabila `PROD_API_DEPLOY=enabled`                                                                     | făcut; fără variabilă, un push rulează doar verificările                                                                                                                      |
| **Secretele aplicației** | `JWT_ACCESS_TOKEN_SECRET`, `JWT_REFRESH_TOKEN_SECRET`, `DB_PASSWORD`                                                                        | `openssl rand -base64 48`, câte unul diferit, folosite numai în producție                                                                                                     |
| **Mediul**               | `NODE_ENV=production`, `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_NAME`, `CORS_ORIGINS=https://itbridgeschool.com,https://app.itbridgeschool.com` | `SITE_URL` rămâne **nesetată** (implicitul e domeniul real)                                                                                                                   |
| **Site-ul**              | Vercel, Production: `API_BASE=https://api.itbridgeschool.com`, `APP_HOST=app.itbridgeschool.com`                                            | apoi un redeploy                                                                                                                                                              |
| **DNS și TLS**           | `api.itbridgeschool.com` → instanța; blocul lui în Caddy                                                                                    | Caddy obține singur certificatul                                                                                                                                              |
| **Agentul din birou**    | `config.json` al agentului: adresa API de producție, utilizatorul și parola lui                                                             | [apps/agent/README.md](../apps/agent/README.md)                                                                                                                               |

**Ce refuză singur să pornească**, ca să nu se descopere lipsa de la un părinte: un backend cu
`NODE_ENV=production` fără `AWS_S3_BUCKET`, sau fără `MAIL_RESEND_API_KEY` și `MAIL_FROM` cât timp
trimite email — `MAIL_OUTBOX_ENABLED=false` spune că nu trimite, cum a pornit la lansare, deci variabila
**se scoate** în ziua în care emailurile trebuie să plece, după ce s-a citit `/admin/livrari` (coada
adunată de la lansare pleacă toată deodată) și după ce s-au reparat linkurile către birou (pasul 10); un IBAN cu o cifră
greșită sau fără beneficiar; `SMARTBILL_MODE=live` fără serii, fără `SMARTBILL_LIVE_DB` sau în afara
producției; secretele JWT scurte, egale sau implicite. Mesajul numește variabila. Cu linia din pasul 6
în `deploy.sh`, un refuz oprește deploy-ul, nu API-ul.

## 2. Ordinea

1. **Textele juridice.** Se completează `[[…]]`, le citește avocatul, se publică versiunea finală și se
   urcă `LEGAL_DOCUMENT_VERSIONS` după procedura din `legal-documents.ts`. Familiile acceptă la
   înregistrare exact ce e publicat.
2. **SmartBill, fără nicio factură.** Cu valorile din tabel într-un `.env` local:
   `pnpm smartbill:check` (doar citește — cote TVA, serii), apoi `pnpm smartbill:check --draft` și
   `--draft --receipt`: câte o ciornă, fără număr, care se citește în SmartBill Cloud și se șterge.
3. **Resend.** Domeniul verificat; un mail de probă trimis din Resend către o adresă a școlii.
4. **Parameter Store** — valorile din tabel, pentru producție; **Vercel** — `API_BASE`,
   `RESEND_API_KEY`, `CONTACT_FROM`.
5. **Platforma trece pe `release/prod`** — ✅ făcut pe 28 decembrie 2026 (#313), printr-un merge din
   `release/stage`, cu commit de merge. De atunci fiecare lansare e același merge, iar un push pe
   `release/prod` e un deploy.
6. **Deploy-ul producției** — ✅ făcut în aceeași zi, pe instanța pe care rulase stage-ul: CI,
   migrări, `pm2 reload`, apoi `https://api.itbridgeschool.com/ready` verde. Cere variabila
   `PROD_API_DEPLOY=enabled` (Settings → Secrets and variables → Actions) și `prod` în `fetch-env.sh`,
   `deploy.sh` și `ecosystem.config.js` — fișierele stau pe instanță, nu în repo.

   **Și două linii în `deploy.sh`.** Prima, sus, înaintea lui `pnpm install`:

   ```sh
   export CI=true
   ```

   Un deploy e CI, iar fără ea `pnpm install` poate cere o confirmare — ștergerea lui
   `node_modules`, când store-ul s-a mutat — pe care o comandă prin SSM n-are cum s-o dea, deci
   se oprește cu `ERR_PNPM_ABORTED_REMOVE_MODULES_DIR_NO_TTY`. A doua, între build și
   `pm2 reload`, rulată din clona de pe instanță (`/srv/itbridge/prod`):

   ```sh
   (cd apps/api && node --env-file=/etc/itbridge/prod.env -e 'require("./dist/load-env")') || exit 1
   ```

   Trece fișierul de mediu prin aceeași verificare pe care o face aplicația la pornire, cu build-ul
   nou, și iese cu lista a tot ce lipsește sau e greșit. Fără ea, o valoare greșită în Parameter
   Store se află abia când procesul nou refuză să pornească — iar atunci `pm2 reload` l-a oprit deja
   pe cel vechi, deci API-ul nu mai răspunde până se corectează valoarea; așa a stat mediul de
   stage după PR-ul #281. Cu ea, deploy-ul se oprește înainte și versiunea veche servește mai departe — motivul
   pentru care `deploy.sh` verifică deja `dist/main.js`.

7. **Primul admin**, pe instanță, într-un terminal:
   `pnpm --filter api admin:create --username <nume>`. Cere parola de două ori, fără ecou (minim 12
   caractere). Nu șterge nimic; seed-ul, în schimb, **refuză** o bază de producție. Aceeași comandă cu
   `--reset-password` e singura cale înapoi pentru un admin care și-a uitat parola.
8. **Școala în platformă**, din ecranele de admin: locațiile și sălile, grupele, calendarul școlar
   (vacanțe, sărbători), apoi familiile — cele care au sunat se trec de la birou. **Linkul de cont nu
   se trimite încă**: pagina lui e parcată până la pasul 10.
9. **Agentul din birou**, repornit cu adresa producției.
10. **Deschiderea către familii**, după textele juridice și Resend: paginile se scot din
    `apps/web/shared/parked-pages.ts` (cu `/api/legal` din a doua listă), rândurile lor din
    `apps/api/src/common/parked-routes.ts`, iar linkurile spre ele se pun
    la loc pe site. **Mai cere două schimbări de cod**, nefăcute încă:
    - cu `APP_HOST` setată, `/auth/login` e 404 pe site-ul public (`apps/web/shared/app-host.ts`), deci
      un părinte n-are unde se autentifica;
    - linkurile din emailurile către birou (`/admin/…`) se construiesc din același `SITE_URL` ca ale
      familiilor (`portal-urls.ts`), deci duc la un 404 pe site în loc de `app.itbridgeschool.com`. Asta
      se repară înainte să pornească emailurile.

## 3. După prima lună

- Prima emitere, după ce luna s-a predat: `/admin/invoices/emitere`. Cu `live`, facturile pleacă în
  SmartBill în câteva minute, iar familiile primesc emailul când factura are număr.
- Primul extras de bancă (CSV) din George, încărcat în Facturi → Extras: formatul e verificat pe
  extrase reale; prima plată a fiecărei familii se confirmă, următoarele se înregistrează singure.
- `/admin/livrari` și tabloul de bord arată dacă a rămas vreun mesaj nelivrat sau blocat — și cui:
  un mesaj fără adresă numește familia, de obicei una trecută de la telefon fără email. Adresa se
  completează în fișa familiei.
