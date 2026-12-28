# Runbook — când ceva nu merge

Pași concreți pentru situațiile previzibile, scriși pentru cineva care n-a scris codul
([E06](epics/E06-observabilitate-operare.md) S5). Fiecare secțiune începe cu ce vezi și se termină
cu cum știi că s-a rezolvat. Comenzile sunt pentru **producție**, singurul mediu care rulează:
API-ul pe `api.itbridgeschool.com`, aplicația biroului pe `app.itbridgeschool.com`, site-ul public pe
`itbridgeschool.com`.

**„Deploy" pornește numai la un push pe `release/prod`.** `release/stage` e branch-ul unde se adună
munca: verificările rulează pe fiecare PR, iar un merge acolo nu schimbă nimic pe server. Mediul de stage
(`api-stage`, `stage.itbridgeschool.com`) a fost oprit în decembrie 2026.

**Pe aceeași instanță rulează și altă aplicație**, sub același user PM2. Comenzile `pm2` de mai jos se
dau cu numele procesului; un `pm2 restart all`, `stop all` sau `delete all` o oprește și pe ea.

## Pe scurt: ce vezi → unde te uiți

| Ce vezi                                                         | Secțiunea                                      |
| --------------------------------------------------------------- | ---------------------------------------------- |
| Un mesaj „A apărut o eroare pe server… (cod 3f2a9c1d)"          | [2. Un bug](#2-un-bug)                         |
| Un toast „Ceva n-a mers pe ecranul acesta", cu un cod           | [2. Un bug](#2-un-bug)                         |
| Portalul se încarcă, dar nimic nu vine („Nu am putut încărca…") | [3.1](#31-api-ul-nu-răspunde)                  |
| După un merge, ceva care mergea nu mai merge                    | [3.2](#32-un-deploy-a-stricat-ceva)            |
| Rularea „Deploy" din GitHub e roșie                             | [3.3](#33-deploy-ul-pică)                      |
| `/ready` spune că baza nu răspunde                              | [3.4](#34-baza-de-date)                        |
| „No space left on device" în loguri                             | [3.5](#35-discul-e-plin)                       |
| Browserul spune că certificatul nu e valid                      | [3.6](#36-https-și-certificatul)               |
| Facturile nu se descarcă, lucrările nu se încarcă               | [3.7](#37-stocarea-s3)                         |
| Familiile nu primesc emailuri                                   | [3.8](#38-emailurile)                          |
| O factură stă „în verificare" la SmartBill                      | [3.9](#39-smartbill)                           |
| Site-ul public nu se încarcă                                    | [3.10](#310-site-ul-vercel)                    |
| Cineva nu se poate autentifica                                  | [3.11](#311-conturi)                           |
| Lucrările copiilor nu mai apar din birou                        | [3.12](#312-agentul-din-birou)                 |
| Vrei date proaspete, de la zero, înaintea unei testări          | [3.14](#314-date-proaspete-pentru-o-testare)   |
| Datele sunt greșite și trebuie corectate                        | [4. Corectarea datelor](#4-corectarea-datelor) |

## 1. Unde te uiți întâi

1. **`/admin/erori`** — fiecare 500, fiecare eroare scrisă de un job și fiecare ecran stricat în
   browserul cuiva autentificat, cu codul de pe ecran, contul, adresa paginii și stack trace-ul. Al
   API-ului numește liniile din `.ts`; al unui ecran din browser numește fișierele construite
   (`/_nuxt/….js`), fiindcă site-ul nu publică hărți sursă — acolo te duc pagina și componenta din
   origine. Cifra roșie din meniu („Sistem → Erori") e numărul celor nerezolvate.
2. **`/admin/sistem`** („Sistem → Starea platformei") — configurația, citită de pe server: din ce
   commit rulează API-ul, mediul, adresa din linkurile emailurilor, dacă pleacă emailurile, SmartBill,
   contul pentru transfer, stocarea și migrările nerulate, cu problemele sus și cu locul în care se
   repară fiecare. Deschide-o după fiecare deploy — commit-ul de acolo trebuie să fie ultimul de pe
   `release/prod` — și după fiecare schimbare în Parameter Store: un `NODE_ENV` sau un `SITE_URL`
   greșit apare aici, nu în primul email. Dacă scrie că API-ul nu știe din ce commit rulează, git nu
   i-a răspuns din directorul aplicației (lipsește, sau checkout-ul e al altui utilizator decât
   `admin`); restul paginii e la fel de adevărat.
3. **Tabloul de bord** (`/admin/dashboard`) — mesaje nelivrate, cataloage nefăcute, conturi în
   așteptare.
4. **GitHub → Actions → „Deploy"** — ultima rulare pe `release/prod`: verde înseamnă că e pe
   server exact ce e pe branch.
5. **`https://api.itbridgeschool.com/ready`** — `{"status":"ready","checks":{"database":"ok","objectStorage":"ok"}}`
   înseamnă că API-ul, baza și stocarea răspund. `/health` spune doar că procesul trăiește.

### Cum ajungi pe instanță

Nu există SSH și nu există chei: se intră prin **AWS Systems Manager**.

- **Din consolă:** AWS → EC2 (regiunea **Europe (Stockholm), eu-north-1**) → Instances → instanța →
  **Connect** → **Session Manager** → Connect. Se deschide un terminal în browser, ca `ssm-user`.
- **Din terminal**, cu AWS CLI și pluginul Session Manager instalate:
  `aws ssm start-session --target <id-ul instanței> --region eu-north-1`.

Aplicația rulează ca `admin`. Dacă `whoami` spune altceva (din consolă poate fi `ssm-user`), treci
întâi pe el cu `sudo -iu admin`; altfel `pm2 ls` arată o listă goală, deși API-ul merge:

```sh
pm2 ls                                   # procesele și numele lor; coloana „status" trebuie să fie „online"
pm2 logs <nume> --lines 200 --nostream   # ultimele 200 de linii, fără să rămână deschis
curl -fsS http://127.0.0.1:3000/ready    # portul e `PORT` din /etc/itbridge/prod.env
```

Procesul se cheamă `itbridge-api-prod`; el e `<nume>` în comenzile de mai jos. Dacă `curl` răspunde
„Could not connect", citește întâi `PORT` din fișierul de mediu: un port greșit arată exact ca o
aplicație căzută.

Până în noiembrie 2026 aplicația rula ca un user dedicat, `deploy`, iar fiecare comandă de pe
instanță începea cu `sudo -iu deploy`. Dacă dai peste forma aia într-un text mai vechi, vorbește
despre asta.

Ce e unde pe instanță (nimic din lista asta nu e în repo):

| Ce                                                                     | Unde                                                                   |
| ---------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| Clona repo-ului pe care rulează mediul                                 | `/srv/itbridge/prod`                                                   |
| Scripturile de deploy, de mediu și de backup; configurația PM2         | `/srv/itbridge/{deploy.sh,fetch-env.sh,backup.sh,ecosystem.config.js}` |
| Variabilele de mediu, regenerate din Parameter Store la fiecare deploy | `/etc/itbridge/prod.env` (640, `root:admin`)                           |
| Postgres 17 și Caddy                                                   | servicii `systemd` pe aceeași mașină                                   |

## 2. Un bug

Un bug se repară cu o schimbare de cod care trece prin PR, ca orice altceva. Scurtătura de pe server
nu există: un fișier editat pe instanță dispare la următorul deploy.

1. **Ia codul.** De pe ecranul cui a întâlnit eroarea („cod 3f2a9c1d"), din toastul de eroare, sau —
   dacă nu e niciun cod — ora și ce a apăsat.
2. **Găsește eroarea.** `/admin/erori` → câmpul „Cod de pe ecran" → Caută. Rândul spune:
   - **originea** — ruta API (`GET /invoices/:id`), numele jobului sau pagina și componenta din
     browser;
   - **mesajul** și **stack trace-ul** — pentru o eroare a API-ului, primul rând din
     `apps/api/src/...` e de obicei locul. **Uneori nu e niciunul**: o eroare aruncată de TypeORM
     după ce serviciul a întors deja promisiunea (un `return qb.getMany()` fără `await`) are un stack
     numai din `node_modules`. Atunci pornești de la **origine** (`GET /deliveries`): harta ecranelor
     de mai jos îți dă controllerul și serviciul care răspund la ruta aceea. Pentru o eroare din
     browser, stack-ul numește `/_nuxt/….js`, nu `apps/web/app/...`; originea spune pagina și
     componenta (`/admin/profiles/:profileId · ProfileCard`), iar harta, fișierul paginii;
   - **aparițiile** — cine, când, la ce adresă. Linkul duce la familia care a întâlnit eroarea.

   **Fără cod** — un număr greșit, un rând lipsă, nimic roșu —, pornești de la ecran:
   [harta-ecranelor.md](harta-ecranelor.md) spune, pentru fiecare adresă din bara browserului,
   fișierul paginii, cererile pe care le face și serviciul care răspunde la fiecare. Același lucru îl
   vezi în browser: DevTools → Network, cererea care aduce numărul greșit.

3. **Reprodu local**, pe o bază de dezvoltare:

   ```sh
   git switch release/stage && git pull
   cp .env.example .env          # o dată; apoi cele două JWT_*_SECRET, fiecare cu openssl rand -base64 48
   pnpm install
   docker compose up -d          # Postgres + MinIO
   pnpm --filter api migration:run
   pnpm seed                     # admin / parola123; SEED_TODAY=2026-03-16 pnpm seed fixează ziua
   pnpm dev                      # API pe :3000, site pe :3001
   ```

   Fă aceiași pași ca în aparițiile din `/admin/erori`. Eroarea apare și local, în `/admin/erori`
   de pe laptop.

4. **Scrie întâi un test care pică** — unitar lângă cod (`*.spec.ts`), sau de integrare în
   `apps/api/test/` (`pnpm test:e2e`, cere Docker pornit). Convenția e în CLAUDE.md, „Testare".
   Cât lucrezi, rulează doar fișierul tău — suita întreagă de integrare ține vreo douăzeci de minute:

   ```sh
   pnpm --filter api test src/modules/invoice/pricing.spec.ts        # unitar, API
   pnpm --filter web test test/romanianCount.spec.ts                 # unitar, site
   pnpm exec dotenv -e .env -- pnpm --filter api test:e2e test/payments.e2e-spec.ts   # integrare
   ```

   Al treilea citește `.env` de la rădăcină, ca `pnpm test:e2e`; fără `dotenv`, testele nu văd
   portul MinIO din configurația ta.

5. **Repară**, apoi rulează ce rulează CI-ul:

   ```sh
   pnpm lint && pnpm typecheck && pnpm test && pnpm test:e2e
   ```

6. **PR în `release/stage`**, pe un branch nou, unit cu squash. CI-ul rulează aceleași verificări plus
   cele de accesibilitate; pe server nu se schimbă încă nimic.
7. **PR din `release/stage` în `release/prod`**, unit cu **„Create a merge commit"**, nu cu squash.
   Merge-ul pornește „Deploy", care durează zece-cincisprezece minute, cu tot cu verificări. Duce în
   producție tot ce s-a adunat pe `release/stage`, nu doar reparația ta: citește întâi lista de
   commituri din PR.
8. **Verifică în producție** — întâi că `/admin/sistem` arată commit-ul merge-ului tău, apoi pașii din
   aparițiile erorii —, și **„Marchează rezolvată"** pe `/admin/erori`. Dacă eroarea revine, apare un
   rând nou — e o veste, nu același rând —, iar commit-ul de lângă fiecare apariție spune dacă a
   revenit pe codul cu reparația sau pe cel dinainte.

**Dacă folosești Claude Code**, dă-i în sesiune exact ce e pe rând: codul, originea, mesajul,
stack trace-ul și pașii. Cu ele își găsește singur fișierul, iar testul care pică e primul lucru pe
care să i-l ceri.

**Un mesaj în engleză pe ecran** e tot un bug, mai mic, și are două feluri:

- **O propoziție de validare** (`profileId must be a number…`, `monthIssued must be YYYY-MM`): ecranul
  arată propozițiile validării înaintea oricărui cod, deci reparația e în DTO, pe validator —
  `@IsNumber({}, { message: 'Numărul familiei din adresă nu e valid' })`, în
  `apps/api/src/modules/<modul>/dto/`. Numele câmpului din propoziție îți spune care DTO.
- **Un cod fără propoziție** (o frază scurtă, în engleză, fără nume de câmp): codul n-are încă
  propoziția lui în română. Se adaugă în `MESSAGES` din `apps/web/app/composables/useApiError.ts`.

## 3. Incidente

### 3.1 API-ul nu răspunde

**Ce vezi:** ecranele de admin spun „Nu am putut încărca…" lângă butonul „Încearcă din nou" (portalul
părintelui: „Nu am putut încărca portalul. Încearcă din nou."), iar
`https://api.itbridgeschool.com/health` nu răspunde sau răspunde 502.

1. GitHub → Actions → ultima rulare „Deploy". Dacă e roșie la pasul de pe instanță, mergi la
   [3.3](#33-deploy-ul-pică).
2. Pe instanță (secțiunea 1): `pm2 ls`. Procesul trebuie să fie `online`, cu `restarts` care nu cresc.
3. `pm2 logs <nume> --lines 200 --nostream`. Cele mai dese cauze, în ordine:
   - **Refuzul de pornire:** o linie cu numele unei variabile (`JWT_…`, `AWS_S3_BUCKET`, `SCHOOL_IBAN`,
     `NODE_ENV`…). Variabila se corectează în **Parameter Store** (AWS → Systems Manager → Parameter
     Store), apoi se reia deploy-ul (GitHub → rularea „Deploy" → Re-run jobs).
     **`NODE_ENV` trebuie să fie `production`.**
   - **Baza nu răspunde:** `ECONNREFUSED 127.0.0.1:5432` → [3.4](#34-baza-de-date).
   - **Discul e plin:** `ENOSPC` → [3.5](#35-discul-e-plin).
4. Pornirea de mână, după ce ai corectat cauza: `pm2 restart <nume>`, apoi `/ready` din nou.

**Rezolvat când:** `/ready` răspunde `ready`, iar portalul își încarcă datele.

### 3.2 Un deploy a stricat ceva

**Ce vezi:** după un merge în `release/prod`, un ecran care mergea nu mai merge.

Revenirea e un commit, nu o comandă pe server: `deploy.sh` pune pe instanță capul branch-ului, deci
o rulare veche reluată ar pune tot codul de acum.

```sh
git fetch origin
git switch -c revert-<ce-anume> origin/release/stage
git revert <sha-ul commitului din PR>     # PR-urile se unesc squash, deci e un commit simplu
git push -u origin revert-<ce-anume>
```

Apoi PR în `release/stage`, merge după CI, și un PR din `release/stage` în `release/prod`, cu commit de
merge: „Deploy" pune pe server codul fără schimbarea stricată. Dacă pe `release/stage` s-a adunat între
timp și altceva, care nu e gata, pornește branch-ul din `origin/release/prod`, fă PR-ul direct acolo,
apoi adu `release/prod` înapoi în `release/stage` printr-un merge.

**Dacă PR-ul stricat avea o migrare** (un fișier nou în `apps/api/src/migrations/`), revert-ul
scoate fișierul, dar nu și schimbarea din bază. Aproape întotdeauna nu contează — o coloană nouă e
ignorată de codul vechi. Dacă migrarea a șters sau a redenumit ceva de care codul vechi are nevoie,
se desface și ea, pe instanță, cât timp codul cu migrarea e încă acolo. Trei lucruri înainte:

- **Se pierd date.** Desfacerea șterge coloanele și tabelele adăugate de migrare, cu tot ce s-a scris
  în ele de atunci. Primul pas de mai jos face un dump; fără el nu există cale înapoi.
- **Se desface ultima migrare rulată, nu neapărat cea stricată.** Un merge în `release/prod` poate
  aduce mai multe: primul bloc le tipărește pe ultimele trei rulate, cea mai nouă întâi.
- **Momentul e chiar înaintea merge-ului în `release/prod`**, cu PR-ul verde și gata de unit, nu
  înaintea celui în `release/stage`: până termină „Deploy", codul de pe server lucrează pe o schemă
  care nu mai e a lui.

```sh
cd /srv/itbridge/prod
set -a; . /etc/itbridge/prod.env; set +a
export PGHOST="$DB_HOST" PGPORT="$DB_PORT" PGUSER="$DB_USER" PGPASSWORD="$DB_PASSWORD" PGDATABASE="$DB_NAME"
psql -c 'SELECT name FROM migrations ORDER BY id DESC LIMIT 3'
DUMP=~/inainte-de-revert-$(date +%F-%H%M%S).dump
pg_dump -Fc > "$DUMP" && pg_restore -l "$DUMP" > /dev/null && ls -lh "$DUMP" || echo "DUMP EȘUAT: nu continua"
```

Numai dacă dump-ul a reușit și prima migrare din listă e cea stricată, în același terminal:

```sh
pnpm --filter api migration:revert       # desface ultima migrare rulată, una singură
```

**Rezolvat când:** ecranul merge din nou, iar rularea „Deploy" a revert-ului e verde. Dump-ul, dacă
ai făcut unul, se șterge atunci (`rm ~/inainte-de-revert-*.dump`): are datele tuturor familiilor.

### 3.3 Deploy-ul pică

GitHub → Actions → rularea „Deploy" → jobul roșu → pasul roșu.

- **„verify" (CI) e roșu:** codul nu trece testele — nu s-a deployat nimic, pe server e în continuare
  versiunea de dinainte. Se repară în cod (secțiunea 2). Dacă jobul „Integration tests" e roșu fără
  niciun test rulat, e infrastructura (imaginea MinIO) — vezi CLAUDE.md, „Capcane".
- **Pasul de pe instanță e roșu:** logul rulării are ieșirea lui `deploy.sh`. Build picat, migrare
  picată sau `/ready` care nu răspunde. Dacă a picat migrarea, versiunea veche servește mai departe;
  migrarea se repară într-un PR nou.
- **Ultimul pas, `/ready`, e roșu:** procesul nou a pornit, dar nu vede baza sau stocarea →
  [3.4](#34-baza-de-date) sau [3.7](#37-stocarea-s3).
- **`ERR_PNPM_ABORTED_REMOVE_MODULES_DIR_NO_TTY`:** `pnpm install` a vrut să șteargă
  `node_modules` și a cerut o confirmare, iar o comandă trimisă prin SSM n-are niciodată un
  terminal care s-o dea. Ce-l face să vrea e un `node_modules` instalat cu alt store — store-ul lui
  pnpm e per-utilizator, deci mutarea aplicației de pe un user pe altul o produce o dată.
  Reparația stă în `deploy.sh`, un `export CI=true` înaintea lui `pnpm install`: un deploy **e** CI,
  iar `--frozen-lockfile` e deja scris explicit acolo și în `ci.yml`, deci variabila nu schimbă
  altceva. Până atunci se oprește înainte de build, deci versiunea veche servește mai departe.

**Reluarea unui deploy**, după ce cauza e reparată pe instanță, nu are nevoie de un commit gol pe
branch. Două căi, în ordinea asta:

- GitHub → Actions → rularea → **Re-run failed jobs**: reia doar jobul `deploy`, fiindcă `verify`
  e deja verde, și lasă urma în același loc în care o caută oricine altcineva.
- `pnpm redeploy prod`, de pe laptop: trimite exact cele trei comenzi ale workflow-ului, prin
  SSM, și verifică `/ready` la final. Cere `ITBRIDGE_INSTANCE_ID_PROD` și credențiale AWS. Sare
  peste CI — de aia citește verificările commitului și se oprește pe una roșie — iar ce deployează
  e capul lui `origin/release/prod`, ca orice deploy, nu ce ai în arborele de lucru. Fără
  `prod` nu face nimic.

### 3.4 Baza de date

**Ce vezi:** `/ready` răspunde 503; în loguri, `ECONNREFUSED 127.0.0.1:5432` sau `too many clients`.

```sh
systemctl list-units --type=service | grep -i postgres   # numele serviciului
sudo systemctl status <serviciul>
sudo journalctl -u <serviciul> --since "1 hour ago" --no-pager | tail -50
df -h                                                    # o bază oprită e des un disc plin
sudo systemctl start <serviciul>                         # dacă e oprită
```

`too many clients`: `pm2 restart <nume>` eliberează conexiunile aplicației.

**Rezolvat când:** `/ready` spune `"database":"ok"`.

### 3.5 Discul e plin

```sh
df -h                                        # care partiție
sudo du -xh / --max-depth=2 2>/dev/null | sort -h | tail -20
```

Ce se poate șterge fără grijă, în ordinea în care crește de obicei:

- logurile PM2: `pm2 flush itbridge-api-prod`, cu numele, altfel se golesc și ale celeilalte aplicații. Rotația lor e modulul `pm2-logrotate`; `pm2 conf
pm2-logrotate` arată dacă e pornit;
- jurnalul sistemului: `sudo journalctl --vacuum-time=7d`;
- depozitul pnpm: `pnpm store prune`.

**Nu** se șterge nimic din directorul de date al Postgres-ului. **Rezolvat când:** `df -h` arată loc
liber, iar `/ready` e `ready` (dacă baza s-a oprit, pornește-o, [3.4](#34-baza-de-date)).

### 3.6 HTTPS și certificatul

Certificatele le ia și le reînnoiește **Caddy** singur. Dacă browserul refuză certificatul:

```sh
sudo systemctl status caddy
sudo journalctl -u caddy --since "1 day ago" --no-pager | grep -i -E "error|certificate" | tail -30
sudo systemctl reload caddy
```

Cauzele obișnuite: numele DNS nu mai arată spre instanță, sau porturile 80 și 443 sunt închise în
security group-ul instanței — Let's Encrypt are nevoie de 80 ca să verifice.

### 3.7 Stocarea (S3)

**Ce vezi:** PDF-ul unei facturi SmartBill sau fișierul unei lucrări nu se descarcă; `/ready` spune că stocarea nu
răspunde (`objectStorage`). **Emiterea facturilor nu depinde de S3**, iar PDF-ul platformei se desenează fără el, deci
luna se poate emite oricum.

Accesul e **rolul instanței** (IAM), fără chei. Se verifică: rolul e încă atașat instanței (EC2 →
instanța → Security → IAM role), bucket-ul din `AWS_S3_BUCKET` există, regiunea din `AWS_REGION`
e a lui. Pe instanță: `aws s3 ls s3://<bucket> --region <regiunea>` trebuie să listeze ceva.

### 3.8 Emailurile

`/admin/livrari` spune ce s-a întâmplat cu fiecare mesaj, iar tabloul de bord numără trei feluri de
„n-a ajuns":

- **blocat** (coada nu s-a mișcat de 15 minute) — cheia de trimitere lipsește sau dispecerul e oprit.
  `/admin/sistem` spune care. Cu `MAIL_OUTBOX_ENABLED=false`, cum a pornit producția la lansare, e
  dinadins și nu pleacă nimic; altfel se verifică `MAIL_RESEND_API_KEY` și `MAIL_FROM` în Parameter
  Store. **Când emailurile pornesc, coada pleacă întreagă, oricât de veche**: citește întâi
  `/admin/livrari`, fiindcă pleacă și anunțuri despre ore trecute, și linkuri expirate între timp. Din
  ecran nu se poate opri un mesaj: dacă în coadă e ceva ce nu trebuie să plece, nu porni emailurile
  până nu e scos. Tot înainte se repară linkurile din emailurile către birou
  ([lansare-platforma.md](lansare-platforma.md), pasul 10);
- **eșuat** — furnizorul a refuzat; motivul e pe rând;
- **nelivrabil** — familia n-are adresă sau n-a confirmat-o. Se completează adresa în fișa familiei;
  rândul numește familia.

**Linkurile din mesaje duc pe alt domeniu.** API-ul le construiește din `SITE_URL`; nesetată, cade
pe `https://itbridgeschool.com`. Se corectează în Parameter Store, apoi un deploy. Mesajele scrise
înainte rămân cu linkul vechi; se cere unul nou (retrimite confirmarea, „Ți-ai uitat parola?" din nou).

### 3.9 SmartBill

Implicitul e `SMARTBILL_MODE=off`: nu se trimite nimic la SmartBill. `draft` trimite
ciorne, fără număr fiscal; `live` emite facturi reale. Modul de azi e în `/admin/sistem`.

- **O factură „în verificare"** (`review`): un răspuns s-a pierdut și seria s-a mișcat. Se deschide
  SmartBill Cloud, se caută factura; apoi, în Facturi → luna → rândul facturii: dacă e acolo,
  „E emisă cu numărul ăsta", cu numărul ei; dacă nu, „Nu există, retrimite". Platforma nu adoptă
  niciodată singură un număr.
- **Blocare pentru prea multe cereri:** coada așteaptă singură zece minute; nu e nimic de făcut.
- **Divergențe** (suma încasată diferă între platformă și SmartBill): `/admin/reconciliere`,
  secțiunea „SmartBill" de sub extrasul bancar, spune motivul și unde se repară.

Detaliile sunt în CLAUDE.md, „Factura fiscală e a SmartBill".

### 3.10 Site-ul (Vercel)

Vercel → proiectul → **Deployments**. Dacă ultimul deploy e roșu, logul lui spune de ce; dacă e
verde, dar site-ul e stricat, deploy-ul de dinainte se readuce cu **„Instant Rollback"** (meniul
„…" al deploy-ului bun) — fără niciun commit. Apoi se repară în cod, ca în secțiunea 2.

**Un deploy de producție care stă „Building" zece-douăsprezece minute e normal**: site-ul așteaptă
ca API-ul să ruleze același commit și abia apoi se publică (`apps/web/scripts/wait-for-api.mjs`).
Ultimele rânduri din log spun ce așteaptă. După 25 de minute se publică oricum — atunci uită-te la
rularea Deploy din GitHub Actions, fiindcă API-ul n-a ajuns la commit-ul acela.

### 3.11 Conturi

- **Un admin și-a uitat parola:** pe instanță, cu mediul încărcat — fără el, comanda cade pe baza
  de dezvoltare din `data-source.ts` și nu găsește contul:

  ```sh
  cd /srv/itbridge/prod
  set -a; . /etc/itbridge/prod.env; set +a
  pnpm --filter api admin:create --username <nume> --reset-password
  ```

  E singura cale: un admin n-are profil, deci linkul de resetare n-are unde pleca.

- **„Prea multe parole greșite de la această conexiune":** adresa de IP e blocată la
  autentificare — cinci parole greșite în 15 minute; 15 minute prima dată, dublu la fiecare
  repetare, cel mult o zi. Blocarea oprește doar autentificarea, deci în ordine: un admin deja
  autentificat (și de la aceeași adresă) deschide „Starea platformei" și apasă „Deblochează"; sau
  te autentifici din altă rețea — datele mobile ale telefonului — și deblochezi de acolo; sau
  aștepți. Dacă nu e nimeni înăuntru și nu se poate aștepta: `pm2 restart <nume>` pe instanță,
  fiindcă blocările stau în memoria procesului. De aceea și un deploy le ridică pe toate.

- **Până la deschiderea către familii, părinții n-au pe unde intra**: autentificarea lor, resetarea
  parolei, confirmarea și linkul de cont răspund 404 (`apps/web/shared/parked-pages.ts` și
  `app-host.ts`). Nu trimite încă linkul de cont. Următoarele două puncte sunt pentru după deschidere.
- **Un părinte nu se poate autentifica:** „Ți-ai uitat parola?" din formular trimite un link valabil
  o oră.
  Dacă intră, dar nu vede nimic: „Conturi în așteptare" (`/admin/approvals`) — contul poate aștepta confirmarea emailului,
  aprobarea biroului, sau poate fi respins ori suspendat; pagina familiei spune care.
- **O familie trecută de birou vrea cont:** din pagina familiei, „Trimite linkul de cont".

### 3.12 Agentul din birou

`/admin/proiecte` arată când a raportat ultima dată agentul și ultima lui eroare. Dacă a tăcut:
calculatorul din birou e pornit, serviciul Windows al agentului rulează, partajarea de rețea e
accesibilă. Instalarea și configurarea sunt în [apps/agent/README.md](../apps/agent/README.md).
Fișierele nu se pierd cât agentul e oprit: partajarea e coada, iar la repornire urcă tot.

### 3.13 Restaurarea din backup

**După un deploy care a stricat date**, copia de dinaintea migrării e pe instanță, nu în S3; fiecare
deploy face una și le ține 14 zile. Întâi se scoate migrarea din `release/prod`, altfel deploy-ul de la
final o rulează din nou. Apoi pașii de mai jos, cu fișierul citit ca root:

```sh
sudo ls -t /var/backups/itbridge/
sudo cat /var/backups/itbridge/<fișier> | sudo -u postgres pg_restore --no-owner --role=<rolul> -d restore_proba
```

Dacă deploy-ul se oprește cu „BACKUP FAILED", nu s-a schimbat nimic: motivul e pe linia aceea, iar
versiunea veche servește mai departe.

`/srv/itbridge/backup.sh` face zilnic, la 03:15, un `pg_dump` al fiecărei baze și îl urcă în S3;
bucket-ul și prefixul sunt scrise în script.

**Că backup-ul chiar se restaurează se verifică singur, în fiecare dimineață.** Workflow-ul „Backup
check" (`scripts/check-backup.sh`) ia de pe instanță cel mai nou dump din S3, îl restaurează în baza
temporară `itbridge_restore_check`, o compară cu cea bună, pe care doar o citește, și o șterge. Când nu
iese, deschide pe GitHub un issue pe numele proprietarului repo-ului, deci vine pe email; issue-ul se
închide singur la prima verificare care trece. Se pornește și de mână: GitHub → Actions → „Backup
check" → **Run workflow**. Rularea spune și cât a durat restaurarea.

Motivul e pe linia „BACKUP CHECK FAILED":

- „the nightly backup is not running" sau „there is no database dump": `backup.sh` n-a rulat sau a sărit
  peste un dump gol. `sudo grep -rn backup /etc/cron.d /var/spool/cron` arată dacă e programat, iar
  `sudo /srv/itbridge/backup.sh`, rulat de mână, ce spune;
- „no dump in the bucket is named after this database": backup-ul bazei ăsteia lipsește, sau `backup.sh`
  numește altfel fișierele decât le caută `scripts/check-backup.sh`;
- „cannot list the bucket" sau „cannot download the dump": rolul instanței nu mai poate citi bucket-ul;
- linia lipsește: verificarea n-a ajuns la server sau n-a răspuns la timp. Se pornește din nou de mână,
  iar dacă pică la fel, problema e la rolul AWS sau la SSM, ca la un deploy care nu pornește;
- orice altceva: `sudo cat /var/backups/itbridge/restore-check.log`. Detaliile stau acolo, nu în GitHub,
  fiindcă repo-ul și logurile lui sunt publice.

Pentru o restaurare de mână, întâi pe o bază de probă, nu peste cea bună:

```sh
aws s3 ls s3://<bucket>/<prefix>/ | tail -5                 # cel mai nou dump
aws s3 cp s3://<bucket>/<prefix>/<fișier> /tmp/restore.dump
# <rolul> e DB_USER din /etc/itbridge/prod.env: fără el, tabelele ar fi ale lui postgres, nu ale aplicației
sudo -u postgres createdb -O <rolul> restore_proba
sudo -u postgres pg_restore --no-owner --role=<rolul> -d restore_proba /tmp/restore.dump   # format custom (-Fc)
# sau, pentru un .sql.gz: (echo 'SET ROLE <rolul>;'; gunzip -c /tmp/restore.dump) | sudo -u postgres psql -v ON_ERROR_STOP=1 restore_proba
```

Se verifică în `restore_proba` că tabelele au rânduri (`SELECT count(*) FROM profiles;`), iar durata se
notează în E04 S4 — e acceptanța story-ului. Apoi se șterg amândouă, fiindcă au datele tuturor
familiilor: `sudo -u postgres dropdb restore_proba` și `rm /tmp/restore.dump`.

**Doar dacă baza bună e pierdută:** se oprește aplicația (`pm2 stop <nume>`), se restaurează la fel
într-o bază **nouă și goală**, cu alt nume decât `restore_proba` și nu peste cea existentă, se pune
numele ei la `DB_NAME` în Parameter Store (și la `SMARTBILL_LIVE_DB`, dacă SmartBill e pe `live`: altfel
API-ul refuză să pornească) și se face un deploy. Verifică și că `backup.sh` o ia pe cea nouă: a doua zi
dimineață, dump-ul ei trebuie să fie în S3.

### 3.14 Date proaspete pentru o testare

**Când:** înaintea unei testări de la cap la coadă ([plan-de-testare.md](plan-de-testare.md)), sau când
baza locală a ajuns într-o stare din care nu mai înveți nimic. **Numai pe laptop**: seed-ul **golește
toate tabelele** și scrie datele de dezvoltare. Cu `NODE_ENV=production` încărcat
refuză, oricât de explicit i s-ar cere; fără el, o bază de pe `localhost` arată ca un laptop, deci seed-ul
nu se rulează pe instanță și nici printr-un tunel către ea.

```sh
docker compose up -d
pnpm --filter api migration:run
pnpm seed              # sau SEED_TODAY=2026-10-05 pnpm seed, ca „azi" să fie ziua testării
pnpm dev               # http://localhost:3001, admin / parola123
```

**Cum știi că a mers:** seed-ul tipărește la final ce a scris. Sesiunile vechi s-au închis toate — seed-ul
golește și tabela lor —, deci te autentifici din nou.

## 4. Corectarea datelor

**Întâi ecranele.** Fiecare corectură de mai jos trece prin serviciul care deține rândul, deci scrie
și ce vine odată cu ea: urma în jurnal, mesajul către familie, locul eliberat oferit listei de
așteptare, starea facturii recalculată.

| Ce e greșit                                                | Unde se corectează                                                                                                       |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Datele de contact ale unei familii                         | Profiluri → familia → „Editează" (sau meniul rândului din listă → Editează)                                              |
| Un copil trecut la familia greșită (frați pe două familii) | Copii → copilul → Editează → „Mută în altă familie"                                                                      |
| Grupa unui copil                                           | transferul: pagina copilului; scoaterea din grupă: Grupe → grupa → Copii → „Scoate din grupă"; proba: Formarea grupelor  |
| O oră anulată, mutată sau lipsă din orar                   | Orarul: anulează, mută, reactivează, recuperează; o grupă fără ore: Grupe, sau „Generează orarul grupei" din prezența ei |
| Un marcaj de prezență greșit                               | Prezența de azi → `?zi=` ziua orei, pe telefon; sau catalogul grupei                                                     |
| Numărul de ședințe facturat unui copil                     | Emitere facturi → corectura pe copil, cât timp luna nu e emisă                                                           |
| O factură emisă cu o sumă greșită                          | Facturi → luna → factura (în modul `off`); una emisă în SmartBill se stornează acolo                                     |
| O plată trecută greșit                                     | Plăți → editează sau stornează; una înregistrată în SmartBill se stornează aici și se șterge acolo                       |
| O reducere uitată sau în plus                              | Reduceri, cât timp luna nu e facturată                                                                                   |
| Un cont blocat sau respins din greșeală                    | Conturi în așteptare → „Aprobă"; o suspendare: pagina familiei → „Ridică suspendarea"                                    |
| Un mesaj care n-a plecat                                   | Livrări spune de ce; adresa se completează în fișa familiei                                                              |

**SQL doar la urmă**, când nu există ecran. Ce ocolește: jurnalul (nu rămâne nicio urmă a cine a
schimbat), mesajele către familii, recalcularea stării facturii, oferirea locului eliberat și
câmpurile derivate — `Child.group`, de exemplu, are un singur scriitor, `EnrollmentService`. Deci:

```sh
set -a; . /etc/itbridge/prod.env; set +a
export PGHOST="$DB_HOST" PGPORT="$DB_PORT" PGUSER="$DB_USER" PGPASSWORD="$DB_PASSWORD" PGDATABASE="$DB_NAME"
pg_dump -Fc > ~/inainte-de-corectura.dump
psql
```

Prin variabilele `PG*`, nu printr-o adresă `postgresql://…`: parola generată cu
`openssl rand -base64 48` conține des un `/` sau un `+`, iar într-o adresă un `/` o rupe — `psql`
răspunde „invalid integer value … for connection option "port"", fără să spună că e de la parolă.

```sql
BEGIN;
-- corectura, cu WHERE pe id, niciodată pe nume
UPDATE ...;
-- verificarea: exact rândurile așteptate?
SELECT ...;
COMMIT;   -- sau ROLLBACK; dacă verificarea arată altceva
```

Și se notează undeva ce s-a schimbat și de ce — jurnalul platformei nu o face pentru SQL. După ce ai
verificat, șterge dump-ul (`rm ~/inainte-de-corectura.dump`): are datele tuturor familiilor.

## 5. Ce nu e în repo

`ecosystem.config.js`, `deploy.sh`, `fetch-env.sh` și `backup.sh` stau pe instanță, în
`/srv/itbridge/`, iar valorile de mediu în Parameter Store și în Vercel
(site-ul). Lista completă și cum se schimbă fiecare secret sunt în [secrete.md](secrete.md); ce
mai rămâne din lansare, în [lansare-platforma.md](lansare-platforma.md).
