# Politica de cookie-uri

**Versiunea 0.3 · ciornă din 26 septembrie 2026 · neverificată de un avocat · nepublicată.**
Nu mai are fapte marcate `[[…]]`: cele două pe care le avea erau despre hartă, iar E07 S5 le-a
răspuns în cod. Din 31 decembrie 2026 harta se încarcă singură, iar un rând jos lasă cititorul să aleagă „Doar esențiale". Ce mai
lipsește înainte de publicare e în [README](README.md).

---

## 1. Ce e un cookie și de ce contează

Un cookie e un mic text pe care browserul îl păstrează pentru un site și îl trimite înapoi la
fiecare pagină. Unele sunt necesare ca să funcționeze ceva — de exemplu să rămâi autentificat —,
altele servesc la urmărirea vizitatorilor. Legea 506/2004 și GDPR spun că pentru a doua categorie
ne trebuie acordul tău înainte să le punem; pentru prima, nu.

Site-ul `itbridgeschool.com` și portalul de părinte pun **numai cookie-uri necesare**, toate ale
noastre. Singurul lucru de la un terț e harta Google de pe paginile celor două locații, care se
încarcă când ajungi cu pagina lângă ea și poate pune cookie-uri ale Google.

## 2. Cookie-urile noastre

| Nume               | Cine îl primește             | La ce servește                                      | Cât ține                                                                       |
| ------------------ | ---------------------------- | --------------------------------------------------- | ------------------------------------------------------------------------------ |
| `accessToken`      | cine se autentifică          | tokenul de acces la portal                          | cookie de sesiune; tokenul din el expiră în 15 minute și se reînnoiește singur |
| `refreshToken`     | cine se autentifică          | reînnoiește accesul fără reautentificare            | cookie de sesiune; tokenul din el expiră în cel mult 7 zile                    |
| `refreshTokenKept` | cine bifează „Ține-mă minte" | același lucru, în locul celui de mai sus            | 7 zile, cât tokenul din el; fără bifă nu se pune deloc                         |
| `portalChild`      | părinții                     | ține minte ce copil ai ales în portal, între pagini | cookie de sesiune; se pune abia când alegi un copil                            |
| `selectedLocation` | personalul școlii            | ține minte locația filtrată în zona de administrare | cookie de sesiune; se pune abia când alegi o locație                           |

„Cookie de sesiune" înseamnă că dispare când închizi browserul. Singurul care rămâne după ce îl
închizi e `refreshTokenKept`, și numai dacă ai bifat „Ține-mă minte" la autentificare: atunci
portalul te recunoaște până la 7 zile, pe browserul acela. Niciunul nu conține date despre tine sau
despre copil — doar tokenuri și un identificator numeric — și niciunul nu e citit de altcineva
decât de platforma noastră.

Vizitatorii site-ului public, care nu se autentifică, **nu primesc niciun cookie de la noi**.

Toate cinci sunt strict necesare în sensul Legii 506/2004, art. 4: fără primele trei nu poți
rămâne autentificat — iar al treilea îl pui tu, cu bifa —, iar ultimele două apar doar după o
alegere pe care o faci tu — copilul sau locația — și dispar odată cu sesiunea. De asta nu cerem
acord pentru ele.

## 3. Ce ține browserul în afară de cookie-uri

Site-ul folosește și memoria locală a browserului (`localStorage`), tot pe domeniul nostru, și
tot pe paginile publice, nu doar în portal:

- `nuxt-color-mode` — dacă vrei temă deschisă, închisă, sau cea a sistemului tău. Se scrie pe orice
  pagină, de la prima, cu valoarea `system` până alegi altceva.
- `cookie-choice` — ce ai ales pe rândul despre cookie-uri, „Accept" sau „Doar esențiale", ca să nu
  te întrebăm din nou.
- `attendance-pending-marks-v1` — doar pentru personalul școlii, în portal: marcajele de prezență
  care așteaptă o conexiune atunci când rețeaua din sală pică.
- `dashboard-sidebar-admin` — doar pentru personalul școlii: cât de lată e bara laterală din zona
  de administrare și dacă e strânsă.

Niciuna nu e un cookie, deci nu se trimite nicăieri cu fiecare cerere, și nimic din ele nu pleacă
spre altcineva. Primele două țin ce ai ales tu, a treia ține munca făcută offline a unui profesor, a
patra o preferință de afișare a personalului; toate sunt strict
necesare în același sens ca și cookie-urile de mai sus, deci nu cerem acord nici pentru ele.

## 4. Harta Google

Pe paginile „Drumul Taberei" și „Străulești" e o hartă încorporată de la Google Maps. Când se
încarcă, browserul tău cere harta de la Google, iar Google primește adresa ta IP și poate pune
cookie-uri ale lui — `NID`, care ține până la 13 luni —, după propria
[politică de confidențialitate](https://policies.google.com/privacy). Google LLC e certificată în
Cadrul UE–SUA de protecție a datelor, deci transferul spre SUA e acoperit.

**Harta se încarcă singură**, când derulezi până aproape de ea. Pe paginile acelea un rând în josul
ecranului îți spune asta și îți lasă două butoane: cu „Accept" harta rămâne, iar cu „Doar esențiale"
dispare și nu se mai încarcă nici la vizitele următoare; în locul ei vezi adresa, o legătură către
Google Maps și un buton cu care o poți aduce înapoi. Harta nu e un cookie esențial. Pe celelalte
pagini ale site-ului nu se încarcă nimic de la Google.

## 5. Cum le controlezi

- Cookie-urile noastre le ștergi din setările browserului; la următoarea autentificare se pun la
  loc, fiindcă fără ele nu poți rămâne autentificat. Nu există o setare „fără cookie-uri
  necesare" — ar însemna „fără portal".
- Harta Google o oprești cu „Doar esențiale". Cookie-urile pe care le-a pus deja le ștergi din
  setările browserului; restul paginii merge la fel fără ele.
- Nu folosim unelte de analiză a traficului, pixeli de rețele sociale sau reclame, deci nu există
  nimic de refuzat în plus. Dacă vreodată adăugăm așa ceva, documentul ăsta se schimbă înainte, iar
  scripturile nu pornesc fără acordul tău.

## 6. Legătura cu celelalte documente

Ce facem cu datele pe care le aflăm din cookie-uri și loguri e în
[Politica de confidențialitate](politica-de-confidentialitate.md), §3.1 și §3.9. Contul și regulile
lui sunt în [Termeni și condiții](termeni-si-conditii.md).
