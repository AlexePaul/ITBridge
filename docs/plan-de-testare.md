# Plan de testare — platforma întreagă, pe date de seed

Pentru testarea de la cap la coadă, înaintea unei lansări: fiecare rol, fiecare drum pe care îl folosește
cineva într-o săptămână obișnuită, cu ce trebuie să se întâmple. Un punct e **trecut** când
rezultatul e exact cel descris; orice altceva e un bug, chiar și o propoziție în engleză.

Totul se face **pe laptop**, la `http://localhost:3001`, pe datele de seed — nu în producție, unde
fiecare pas de mai jos ar scrie într-o bază adevărată. **Paginile parcate**
(`apps/web/shared/parked-pages.ts`) răspund 404 și aici: V3–V5, V7, B2.4 și partea cu `/proba` din T2 se pot face abia când se deschid, sau golind local, fără commit,
`PARKED_PAGES` și `PARKED_SERVER_ROUTES` din fișierul acela. Pe API, aceleași rute stau în `PARKED_ROUTES` (`apps/api/src/common/parked-routes.ts`). Ordinea contează doar în interiorul unei secțiuni; secțiunile se pot lua în orice ordine.

## 0. Pregătire

**Contul** e unul: `admin`, cu parola `parola123` — biroul, și profesorul. Părinții n-au cont. **Începe
cu date proaspete**: repopularea, cu „azi" pus pe ziua testării, e în [runbook.md](runbook.md), 3.14 —
altfel testele de mai jos pornesc de la ce au lăsat în urmă testările de dinainte.

**Emailurile nu pleacă de pe laptop**, fără `MAIL_RESEND_API_KEY` în `.env`. Fiecare mesaj se scrie totuși, cu tot cu linkurile din el: **Livrări** (`/admin/livrari`) → mesajul → „Vezi mesajul". Din același motiv, pe tabloul de bord „Mesaje nelivrate" crește — aici e normal. **Verifică întâi primul link:**
trebuie să înceapă cu `http://localhost:3001`, adică `SITE_URL` din `.env`.

**Starea platformei** (`/admin/sistem`), ca `admin`, înainte de orice: emailurile care nu pleacă, contul
pentru transfer nesetat și SmartBill oprit sunt normale aici. Orice altă problemă de acolo spune și unde
se repară. La „Versiunea", commit-ul trebuie să fie cel pe care vrei să-l testezi.

**SmartBill** e oprit: facturile au PDF-ul platformei, nu număr fiscal.

**Lățimea de telefon** pentru secțiunile 2 și 4: browserul pe 390 px. Un telefon real nu ajunge la
`localhost`-ul laptopului. La T3, „mod avion" înseamnă DevTools → Network → Offline, iar la C2 al doilea dispozitiv e alt browser sau o fereastră privată.

**Când ceva nu merge:** notează ID-ul punctului (de exemplu **B9.2**), pașii, ce ai văzut și **codul
de pe ecran**, dacă apare unul („cod 3f2a9c1d"). Codul găsește eroarea pe `/admin/erori`, cu tot ce
trebuie pentru reparat — vezi [runbook.md](runbook.md), „Un bug". O captură de ecran ajută mereu.

## 1. Vizitatorul, fără cont

- [ ] **V1 · Site-ul public** — Acasă, Cursuri (cele șase pagini), Locații, Despre noi, Contact, pe
      desktop și pe telefon. → Fiecare pagină se încarcă, meniul merge pe telefon, niciun link nu duce
      la o pagină de eroare, prețurile și adresele sunt aceleași peste tot.
- [ ] **V2 · Fără cookie-uri** — prima vizită, în fereastră privată: DevTools → Application →
      Cookies. → Niciun cookie al site-ului. Pe paginile locațiilor harta Google apare singură, cu un rând
      jos: „Accept" o lasă, „Doar esențiale" o scoate, iar rândul nu mai revine.
- [ ] **V3 · Programare la probă** — `/proba`: vârsta copilului, o oră din listă, datele, trimite. →
      „Ne vedem atunci", cu ora și adresa. În admin, cererea apare la **Cereri și probe**, cu ora; iar
      confirmarea stă în Livrări.
- [ ] **V4 · Probă fără loc** — `/proba` cu o vârstă pentru care nu e nicio oră. → „Te contactăm
      noi", fără eroare; în admin, cererea e marcată „fără loc".
- [ ] **V5 · Greșeli de tastare pe `/proba`** — un email fără `@`, un telefon cu 5 cifre. → Mesaj în
      română sub câmp; nimic nu pleacă.
- [ ] **V6 · Contact** — trimite formularul. → Confirmare, sau, dacă formularul nu e configurat
      local, o propoziție în română cu numărul de telefon — niciodată engleză.
- [ ] **V7 · Documentele** — `/termeni`, `/confidentialitate`, `/cookies`, `/acord-lucrari`. → Se
      citesc, titlurile au ancore, linkurile dintre ele merg.

## 2. Familia, fără cont

Familia vede două lucruri: mesajele și pagina facturii.

- [ ] **P1 · Pagina facturii** — Facturi → luna → o familie → linkul de WhatsApp, deschis în fereastră
      privată. → Factura ei și numai ea: suma, **restul de plată** dacă s-a plătit o parte, datele de
      transfer, PDF-ul. Niciun copil, nicio altă lună. O literă schimbată în adresă: 404.
- [ ] **P2 · Mesajele** — Livrări: factura, confirmarea unei plăți, un memento. → Fiecare are linkul
      paginii de mai sus; niciunul nu trimite la o autentificare.
- [ ] **P3 · Cine primește** — pagina familiei → doi părinți, mesajele la al doilea. → Următorul mesaj
      și linkul de WhatsApp merg la al doilea, factura rămâne pe numele primului.

### Contul biroului

- [ ] **C1 · Parola** — Parola și dispozitivele → schimbă parola: cere parola actuală, iar cea nouă are minimum 12
      caractere. → Celelalte sesiuni se închid.
- [ ] **C2 · Sesiunile** — Parola și dispozitivele → închide sesiunea celuilalt dispozitiv. → E scos la următoarea
      cerere (cel mult 15 minute).
- [ ] **C3 · „Ține-mă minte"** — autentificare fără bifă, închide browserul, redeschide. → Trebuie
      să te autentifici din nou. Cu bifă: rămâi autentificat.

## 3. Biroul

- [ ] **B1 · Tabloul de bord** — cifrele (restanțe, cataloage nefăcute, cereri, contracte, proiecte, mesaje) și orele de azi. → Fiecare cifră duce la lista ei și spune același număr.

### Familii și copii

- [ ] **B2.1 · Familie de la telefon** — Profiluri → familie nouă, fără email și telefon. → Se
      salvează: aici doar numele și prenumele sunt obligatorii. Apăsat o dată cu formularul gol,
      arată ce lipsește; completat, se salvează **de la prima apăsare**.
- [ ] **B2.2 · Adresă deja folosită** — editează o familie cu emailul altei familii. → Refuz în
      română, „deja trecută la altă familie".
- [ ] **B2.3 · Copil nou** — pagina familiei din B2.1, care n-are încă niciun copil → „Adaugă
      Copil". → Apare la Copii.
- [ ] **B2.4 · Frați pe două familii** — o programare de pe `/proba` face o familie nouă pentru
      fiecare copil. Copilul → Editează → „Mută în altă familie". → Se mută cu tot ce are; familia
      rămasă goală se poate șterge din pagina ei.
- [ ] **B2.6 · Datele familiei** — pagina familiei → „Avansat": descarcă datele, consemnează un acord pentru
      lucrări semnat pe hârtie, apoi retrage-l. → Fișierul are doar familia aceea; acordul apare și
      dispare de la **Acorduri pentru lucrări**, iar familia are confirmarea în Livrări.
- [ ] **B2.5 · Retragerea** — pagina familiei → retrage. → Refuzată cât are un copil înscris (mesajul
      spune ce să închizi întâi); după, apare la **Cereri de ștergere** cu ziua la care se șterg datele.

### Înscrieri, grupe, capacitate

- [ ] **B3.1 · Înscriere** — Grupe → grupa → „Gestionează" → „Adaugă" copilul. → O vârstă în afara
      grupei dă un avertisment care cere confirmare („Înscrie oricum"); o grupă plină refuză cu
      numere.
- [ ] **B3.3 · Transfer** — mută un copil în altă grupă. → Grupa veche are un loc liber, oferit
      primei familii de pe lista ei de așteptare (mesaj în Livrări).
- [ ] **B3.4 · Proba** — Formarea grupelor → Probe fără decizie → Tudor Neagu (proba ținută din
      seed): „A rămas" îl face înscris, nefacturat până la decizie. Pe o altă probă, „Nu continuă"
      cere motivul (fără el refuză), iar din Cereri și probe, „Pierdut…" face același lucru; locul se
      oferă listei. În ambele cazuri, cererea trece singură în starea ei. O probă viitoare transferată
      în altă grupă apare în istoric cu o perioadă de zero zile, niciodată „29.09 – 27.09".
- [ ] **B3.5 · Lista de așteptare** — o grupă plină: pune un copil pe listă, eliberează un loc. →
      Familia primește oferta de 48 de ore; locul oferit nu se mai vede ca liber.
- [ ] **B3.6 · Contractul** — Contracte nesemnate: „Semnat la" pe un rând. → Dispare din listă. O
      probă nu apare deloc aici: e gratuită și n-are contract.
- [ ] **B3.7 · Grupă nouă** — Locații și săli → locație, sală, apoi Grupe → grupă nouă. → Ora se
      suprapune cu altă grupă în aceeași sală: refuz. Orarul nu se scrie odată cu grupa: „Generează
      orarul" din Grupe îl scrie pe opt săptămâni, sărind vacanțele (sau jobul de la 04:30).
- [ ] **B3.8 · Grupa își schimbă ziua** — editează ziua sau ora unei grupe. → Orele viitoare se mută
      în săptămâna lor, familiile primesc **un** mesaj.
- [ ] **B3.9 · Formarea grupelor** — cererea neacoperită pe vârste și locații, plus probele fără
      decizie.

### Orarul și prezența

- [ ] **B4.1 · Anulare** — Orarul → o oră viitoare → anulează. → Familiile grupei au mesaj în
      Livrări; o oră cu prezențe nu se poate anula.
- [ ] **B4.2 · Mutare** — mută o oră în altă zi a aceleiași săptămâni. → Mesaj; o oră nu se mută
      într-un moment trecut; într-o sală prea mică, refuz cu numărul de copii.
- [ ] **B4.3 · Reactivare și recuperare** — reactivează ora anulată; recuperează o oră pierdută de
      sărbătoare (Recuperează, ferestrele din aceeași săptămână).
- [ ] **B4.4 · Calendarul școlar** — o vacanță de o săptămână. → Orele din ea se anulează, cu numele
      vacanței; ștergerea vacanței le pune la loc pe cele viitoare.
- [ ] **B4.5 · Absență anunțată** — Absențe anunțate → notează că un copil lipsește la o oră → mută-l
      la altă grupă în aceeași săptămână. → Familia are mesaj; copilul apare în catalogul orei-gazdă,
      marcat ca venit din altă grupă.
- [ ] **B4.6 · Catalogul pe desktop** — Prezență → grupa → o oră → marchează și salvează. → Cifra
      „cataloage nefăcute" scade.

### Bani

- [ ] **B5.1 · Emiterea** — Emitere facturi → luna cea mai recentă **terminată** și încă neemisă. →
      Pe fiecare copil, ședințele numărate din cataloage; corectura pe copil are un motiv opțional.
      Emite. → Luna curentă e refuzată până i se termină ultima săptămână. Fiecare familie cu ceva de
      plată are emailul facturii în Livrări; o lună de 0 lei nu primește email.
- [ ] **B5.2 · PDF-ul** — Facturi → luna → o factură → PDF. → Se deschide, cu datele școlii, ale
      familiei și reducerile în cuvinte.
- [ ] **B5.3 · Încasare** — Restanțe → o familie → înregistrează plata. → Suma precompletată e
      **restul**; după salvare, familia iese din restanțe dacă a plătit tot, iar chitanța e în Livrări.
- [ ] **B5.4 · Transfer anunțat** — o plată prin transfer, cu bifa „doar anunțat". → Factura rămâne la
      restanțe, cu transferul lângă ea, și nu primește mementouri; din Plăți: „au intrat" (cu ziua) sau
      „n-a venit".
- [ ] **B5.5 · Storno** — Plăți → stornează o plată. → Factura redevine datorată.
- [ ] **B5.6 · Reduceri** — Reduceri: 50% pe luna viitoare pentru o familie; butonul de recomandare
      (+ / −) din pagina familiei. → Pe luna deja facturată, reducerea e refuzată.
- [ ] **B5.7 · Extrasul bancar** — Facturi → Extras → încarcă CSV-ul din George. → Plățile cu numărul
      facturii la detalii, sau cu numele unui părinte ori al copilului și suma exactă, se confirmă toate
      dintr-o apăsare. Luna următoare, plățile din aceleași conturi se înregistrează singure la
      încărcare și apar la „Înregistrate" cu „înregistrată singură". Până nu e încărcat un extras care
      trece de termen, Azi cere extrasul, iar familiile nu primesc „neplătită".

### Comunicare

- [ ] **B6.1 · Anunț** — Anunțuri → către o grupă. → Numele unui copil în text dă avertisment; a doua
      trimitere identică în aceeași zi e refuzată; fiecare familie are mesajul în Livrări.
- [ ] **B6.2 · Șabloane** — Șabloane de email → editează textul unui șablon, previzualizează, salvează.
      → Mesajul următor folosește textul nou.
- [ ] **B6.3 · Livrări** — filtrele pe stare, destinatar și zile; un mesaj fără adresă numește familia.

### Restul

- [ ] **B7.1 · Cereri și probe** — deschide o cerere: fișa, notează ce a spus familia, „Am contactat",
      preia-o. → Se salvează câmp cu câmp; o cerere venită la telefon se adaugă de aici.
- [ ] **B7.2 · Rapoarte** — financiar (cele două calendare), ocupare, pâlnie, semnale.
- [ ] **B7.3 · Proiecte** — dacă agentul din birou e conectat: o lucrare salvată în folderul copilului
      apare „de verificat", apoi „trimis". Fără agent, se sare.
- [ ] **B7.4 · Erori** — `/admin/erori` după o zi de test. → Fiecare rând e un bug de raportat, cu
      codul lui; cifra din meniu scade când le marchezi rezolvate.

## 4. Profesorul, pe telefon

Tot ca `admin`, pe telefon (sau 390 px), la o oră din ziua de azi.

- [ ] **T1 · Catalogul de azi** — Prezența de azi → ora → atinge fiecare copil: prezent / absent. →
      Fiecare atingere se salvează singură; nu există buton de salvare.
- [ ] **T2 · „Sună părintele"** — la un copil absent. → Deschide apelul către numărul familiei. La un
      copil la probă la fel, cu numărul lăsat pe `/proba`: programează o probă pe o oră de azi care
      n-a început încă, apoi marcheaz-o absentă.
- [ ] **T3 · Fără rețea** — mod avion, marchează doi copii, scoate modul avion. → Marcajele stau în
      coadă (iconița de nor), apoi pleacă singure; nimic pierdut.
- [ ] **T4 · Altă zi** — săgețile sau data: o zi de săptămâna trecută. → Catalogul zilei aceleia, cu
      copiii grupei din ziua aceea; o zi din viitor nu se poate alege.
- [ ] **T5 · Copilul mutat** — ora-gazdă din B4.5. → Copilul mutat e în listă, cu grupa din care vine.

## 5. Ce nu se poate testa pe laptop

- **Emailuri reale** — se citesc în Livrări (secțiunea 0).
- **Facturi fiscale SmartBill** — doar după contul real (vezi [lansare-platforma.md](lansare-platforma.md)).
- **Plata cu cardul** — nu există în MVP.
- **Miniaturile video** — cer `ffmpeg` instalat; imaginile și proiectele Scratch au miniatură.
- **Agentul din birou** — doar dacă e instalat pe calculatorul școlii.

## 6. La finalul fiecărei zile

- `/admin/erori`: ce a apărut nou, cu codul — fiecare rând e un bug, chiar dacă nimeni nu l-a observat
  pe ecran.
- Punctele picate, cu ID-ul lor, într-o listă: e ordinea în care se repară.
