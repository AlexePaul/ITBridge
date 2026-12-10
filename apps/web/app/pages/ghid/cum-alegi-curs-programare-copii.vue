<template>
  <div class="page">
    <article>
      <section class="section-lead" data-intro>
        <span class="kicker">Ghiduri · Alegerea cursului</span>
        <h1 class="page-title">{{ guide.title }}</h1>
        <p class="lede">
          Pe scurt: înainte să înscrii copilul la un curs de programare, întreabă câți copii sunt în
          grupă, cine predă, cu ce pleacă de la o oră, unde duce cursul peste doi ani, cât costă pe
          lună și cât durează drumul până acolo. Mai jos sunt opt întrebări pe care le poți pune
          oricărei școli din București, cu răspunsurile noastre la fiecare.
        </p>
        <p class="note">IT Bridge School · {{ updated }}</p>
      </section>

      <hr class="rule" />

      <section class="section" data-reveal>
        <h2 class="block-title">1. Câți copii sunt într-o grupă?</h2>
        <p class="body-text measure-wide">
          E întrebarea care spune cel mai mult. Într-o grupă mare, profesorul explică la tablă și
          copiii urmăresc; într-una mică, vede ecranul fiecăruia și prinde greșeala când apare. Cere
          un număr, nu un adjectiv.
        </p>
        <p class="body-text measure-wide">
          La noi: grupele sunt mici, ca fiecare copil să primească atenție. Întreabă-ne la telefon
          câți copii sunt în grupa pe care ți-o propunem.
        </p>
      </section>

      <hr class="rule" />

      <section class="section" data-reveal>
        <h2 class="block-title">2. Cine predă, și e același om tot anul?</h2>
        <p class="body-text measure-wide">
          Întreabă cum îl cheamă pe profesor, ce a studiat și dacă rămâne cu grupa de la un modul la
          altul. Un copil care schimbă profesorul la fiecare două luni o ia de fiecare dată puțin de
          la capăt.
        </p>
        <p class="body-text measure-wide">
          La noi: predau doi profesori, cu numele și formarea lor pe pagina
          <NuxtLink to="/despre-noi" class="link">Despre noi</NuxtLink>.
        </p>
      </section>

      <hr class="rule" />

      <section class="section" data-reveal>
        <h2 class="block-title">3. Cu ce pleacă de la o oră?</h2>
        <p class="body-text measure-wide">
          Un curs bun se vede în ce poate arăta copilul acasă: un joc care merge, un desen, o
          problemă rezolvată. Dacă răspunsul e „a parcurs lecția 4”, întreabă ce a făcut el, cu mâna
          lui.
        </p>
        <p class="body-text measure-wide">
          La noi: fiecare ședință combină puțină teorie cu lucru practic, iar copilul pleacă de
          fiecare dată cu ceva lucrat de el: un desen digital la nivelurile mici, un joc în
          <NuxtLink to="/cursuri/scratch" class="link">Scratch</NuxtLink> sau un program la cele
          mari.
        </p>
      </section>

      <hr class="rule" />

      <section class="section" data-reveal>
        <h2 class="block-title">4. Unde duce cursul peste doi-trei ani?</h2>
        <p class="body-text measure-wide">
          Unele cursuri sunt ateliere care se termină după câteva luni. Altele sunt un drum: ce
          învață anul ăsta se folosește anul viitor. Amândouă sunt în regulă, dar e bine să știi
          dinainte pe care îl alegi.
        </p>
        <p class="body-text measure-wide">
          La noi: sunt șase niveluri, de la clasa 0 până la
          <NuxtLink to="/cursuri/bac-informatica" class="link">Bacalaureat</NuxtLink> și olimpiadă.
          Le găsești pe toate, cu ce se învață la fiecare, pe pagina de
          <NuxtLink to="/cursuri" class="link">cursuri</NuxtLink>.
        </p>
      </section>

      <hr class="rule" />

      <section class="section" data-reveal>
        <h2 class="block-title">5. Cât costă pe lună, și ce intră în preț?</h2>
        <p class="body-text measure-wide">
          Cere prețul pe lună, nu pe ședință sau pe modul, ca să poți compara. Întreabă dacă
          materialele se plătesc separat și dacă există o reducere pentru frați.
        </p>
        <p class="body-text measure-wide">
          La noi: {{ PRICE_ONE_CHILD }} lei pe lună pentru un copil și {{ PRICE_TWO_CHILDREN }} lei
          pe lună pentru doi copii din aceeași familie, adică
          {{ PRICE_TWO_CHILDREN - PRICE_ONE_CHILD }} lei pentru al doilea. Prețul acoperă ședințele
          lunii și materialele de curs. O ședință ține 1,5 ore, o dată pe săptămână.
        </p>
      </section>

      <hr class="rule" />

      <section class="section" data-reveal>
        <h2 class="block-title">6. Cât durează drumul?</h2>
        <p class="body-text measure-wide">
          Un curs săptămânal ține doar dacă drumul e suportabil în fiecare săptămână, inclusiv în
          noiembrie, pe ploaie. În București, un curs foarte bun la o oră de mers pierde de obicei
          în fața unuia bun la cincisprezece minute.
        </p>
        <p class="body-text measure-wide">
          La noi: sunt două săli, în
          <NuxtLink to="/locatii/drumul-taberei" class="link">Drumul Taberei</NuxtLink> (Sector 6),
          la 600–850 m de metroul M5, și în
          <NuxtLink to="/locatii/straulesti" class="link">Străulești</NuxtLink> (Sector 1). Pe
          pagina fiecăreia scrie cum ajungi.
        </p>
      </section>

      <hr class="rule" />

      <section class="section" data-reveal>
        <h2 class="block-title">7. La sală sau online?</h2>
        <p class="body-text measure-wide">
          Online e comod și merge bine pentru un elev de liceu care știe deja să lucreze singur.
          Pentru un copil mic, sala are un avantaj greu de înlocuit: profesorul îi vede ecranul și
          mâinile, iar copilul nu are alt tab deschis.
        </p>
        <p class="body-text measure-wide">
          La noi: cursurile se țin la sală, la cele două locații. Singura excepție sunt
          <NuxtLink to="/cursuri/bac-informatica" class="link"
            >meditațiile pentru Bacalaureat</NuxtLink
          >, care se pot face și online.
        </p>
      </section>

      <hr class="rule" />

      <section class="section" data-reveal>
        <h2 class="block-title">8. Cum se alege nivelul?</h2>
        <p class="body-text measure-wide">
          Vârsta singură nu ajunge. Un copil de clasa a VI-a care a mai lucrat în Scratch și unul
          care deschide calculatorul prima oară nu au ce căuta în aceeași grupă. Întreabă cum se
          face repartizarea.
        </p>
        <p class="body-text measure-wide">
          La noi: la prima discuție ne uităm de unde pornește copilul și îți recomandăm nivelul.
          Dacă vrei să știi ce se poate la fiecare vârstă, vezi ghidul despre
          <NuxtLink to="/ghid/de-la-ce-varsta-programare" class="link"
            >vârsta potrivită pentru programare</NuxtLink
          >.
        </p>
      </section>

      <hr class="rule" />

      <section class="section" data-reveal>
        <h2 class="kicker">Pe scurt</h2>
        <div class="cols-2">
          <div v-for="entry in faq" :key="entry.question">
            <h3 class="sub-title">{{ entry.question }}</h3>
            <p class="body-text">{{ entry.answer }}</p>
          </div>
        </div>
      </section>
    </article>

    <hr class="rule" />

    <section class="section" data-reveal>
      <h2 class="kicker">Alte ghiduri</h2>
      <GuideList :except="guide.slug" />
    </section>

    <hr class="rule" />

    <section class="section-close" data-reveal>
      <h2 class="block-title">Pune-ne și nouă întrebările</h2>
      <p class="body-text measure-wide">
        Sună-ne și îți răspundem la toate opt pentru copilul tău: nivelul, grupa, ziua și ora, la
        locația mai apropiată de tine.
      </p>
      <div class="actions">
        <a :href="SCHOOL_PHONE_HREF" class="btn btn-primary tnum">{{ SCHOOL_PHONE }}</a>
        <NuxtLink to="/cursuri" class="btn btn-ghost">Vezi cursurile</NuxtLink>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { useReveal } from "~/composables/useReveal";
import { useGuidePage } from "~/composables/useGuidePage";
import { PRICE_ONE_CHILD, PRICE_TWO_CHILDREN } from "#shared/courses";
import { SCHOOL_PHONE, SCHOOL_PHONE_HREF } from "#shared/school";

definePageMeta({ layout: "default" });

useReveal();

// The same questions the page answers at length, each in two sentences: this is
// the part an assistant quotes, and the part the FAQPage node carries.
const faq = [
  {
    question: "Ce să întreb înainte să înscriu copilul la un curs de programare?",
    answer:
      "Câți copii sunt în grupă, cine predă, cu ce pleacă copilul de la o oră, unde duce cursul peste doi ani, cât costă pe lună și cât durează drumul până acolo.",
  },
  {
    question: "Cât costă un curs de programare pentru copii la IT Bridge School?",
    answer: `${PRICE_ONE_CHILD} lei pe lună pentru un copil și ${PRICE_TWO_CHILDREN} lei pe lună pentru doi copii din aceeași familie. Prețul acoperă ședințele lunii și materialele de curs.`,
  },
  {
    question: "Unde se țin cursurile IT Bridge School?",
    answer:
      "La sală, în două locații din București: Drumul Taberei (Sector 6) și Străulești (Sector " +
      "1). Meditațiile pentru Bacalaureat se pot face și online.",
  },
];

const { guide, updated } = useGuidePage("cum-alegi-curs-programare-copii", faq);
</script>
