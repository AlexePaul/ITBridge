<template>
  <div class="page">
    <article>
      <section class="section-lead" data-intro>
        <span class="kicker">Ghiduri · Limbaje</span>
        <h1 class="page-title">{{ guide.title }}</h1>
        <p class="lede">
          Pe scurt: sub 12–13 ani, Scratch. De la gimnaziu încolo, un limbaj scris: C++ dacă urmează
          olimpiada sau Bacalaureatul la informatică, Python dacă scopul e altul. Limbajul contează
          mai puțin decât pare: buclele, condițiile și variabilele sunt aceleași în toate trei, iar
          cine a învățat bine unul îl învață pe al doilea în câteva săptămâni.
        </p>
        <p class="note">IT Bridge School · {{ updated }}</p>
      </section>

      <hr class="rule" />

      <section class="section" data-reveal>
        <h2 class="block-title">Ce este fiecare</h2>
        <p class="body-text measure-wide">
          <NuxtLink to="/cursuri/scratch" class="link">Scratch</NuxtLink> e un limbaj vizual, făcut
          pentru copii: instrucțiunile sunt blocuri colorate care se îmbină ca piesele de puzzle. E
          gratuit și merge în browser. Nu se poate greși sintaxa, deci copilul vede imediat dacă
          ideea lui e bună.
        </p>
        <p class="body-text measure-wide">
          Python e un limbaj scris, cu o sintaxă curată și puține semne de punctuație. E folosit
          mult în industrie, în știința datelor și în automatizări, și e un prim limbaj scris bun
          pentru cineva care nu are un examen în față.
        </p>
        <p class="body-text measure-wide">
          <NuxtLink to="/cursuri/cpp" class="link">C++</NuxtLink> e un limbaj scris mai strict:
          fiecare variabilă are un tip, fiecare instrucțiune se termină cu punct și virgulă, iar
          programul trebuie compilat înainte să ruleze. În România e limbajul în care se predă
          informatica la liceu și unul dintre cele două acceptate la Bacalaureat.
        </p>
      </section>

      <hr class="rule" />

      <section class="section" data-reveal>
        <h2 class="block-title">Sub 12–13 ani: Scratch</h2>
        <p class="body-text measure-wide">
          Un copil de 9 sau 10 ani care începe cu un limbaj scris se luptă întâi cu tastatura, cu
          parantezele și cu mesajele de eroare în engleză, și abia apoi cu problema. În Scratch
          lupta asta nu există. Rămâne doar partea care contează: ce vreau să facă programul și în
          ce ordine.
        </p>
        <p class="body-text measure-wide">
          Nu e un ocol. O buclă din Scratch e o buclă, o condiție e o condiție. Copilul care a scris
          un joc cu scor a folosit deja o variabilă, chiar dacă nu i-a spus nimeni așa.
        </p>
      </section>

      <hr class="rule" />

      <section class="section" data-reveal>
        <h2 class="block-title">De la 13 ani: C++ sau Python?</h2>
        <p class="body-text measure-wide">
          Depinde unde vrea să ajungă. Dacă e la un profil de matematică-informatică, sau se
          gândește la olimpiadă ori la Bacalaureatul la informatică, C++ e alegerea practică: în el
          se lucrează la cele mai multe licee și în el poate da examenul. Un elev care îl știe nu
          mai are de tradus nimic în ziua probei.
        </p>
        <p class="body-text measure-wide">
          Dacă vrea să programeze din curiozitate, să facă mici automatizări sau să lucreze cu date,
          Python îl duce mai repede la un rezultat care se vede. Nici una dintre alegeri nu o
          închide pe cealaltă.
        </p>
      </section>

      <hr class="rule" />

      <section class="section" data-reveal>
        <h2 class="block-title">Dar Python nu e mai ușor?</h2>
        <p class="body-text measure-wide">
          La scris, da: mai puține semne, mai puține reguli. La gândit, nu. Un algoritm de sortare e
          la fel de greu de înțeles în orice limbaj, iar asta e partea care ia timp. Strictețea din
          C++ are și un folos la început: elevul vede ce tip are fiecare valoare și ce se întâmplă
          cu ea, lucruri pe care Python le face singur, fără să le arate.
        </p>
      </section>

      <hr class="rule" />

      <section class="section" data-reveal>
        <h2 class="block-title">Cum facem noi</h2>
        <p class="body-text measure-wide">
          La IT Bridge School drumul e Scratch la 9–13 ani, apoi C++ de la clasa a VII-a până la
          <NuxtLink to="/cursuri/bac-informatica" class="link"
            >pregătirea pentru Bacalaureat</NuxtLink
          >. Se poate preda și Python. În general recomandăm C și C++, fiindcă acelea se dau la
          examene, iar cei mai mulți elevi de liceu care vin la noi au un examen în față.
        </p>
        <p class="body-text measure-wide">
          Dacă nu știi încă de unde să înceapă, vezi ghidul despre
          <NuxtLink to="/ghid/de-la-ce-varsta-programare" class="link"
            >vârsta potrivită pentru programare</NuxtLink
          >
          sau cele șase niveluri de pe pagina de
          <NuxtLink to="/cursuri" class="link">cursuri</NuxtLink>.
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
      <h2 class="block-title">Nu știi cu ce să înceapă?</h2>
      <p class="body-text measure-wide">
        Spune-ne vârsta copilului și ce a mai lucrat până acum. Îți recomandăm nivelul și îți spunem
        ce grupe se formează.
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
import { SCHOOL_PHONE, SCHOOL_PHONE_HREF } from "#shared/school";

definePageMeta({ layout: "default" });

useReveal();

// The same questions the page answers at length, each in two sentences: this is
// the part an assistant quotes, and the part the FAQPage node carries.
const faq = [
  {
    question: "Cu ce limbaj începe un copil de 9–12 ani?",
    answer:
      "Cu Scratch. Instrucțiunile sunt blocuri care se îmbină, deci copilul nu se luptă cu sintaxa și se ocupă doar de logica programului.",
  },
  {
    question: "C++ sau Python pentru un elev de gimnaziu sau de liceu?",
    answer:
      "C++ dacă urmează olimpiada sau Bacalaureatul la informatică, fiindcă îl predau cele mai multe licee și e unul dintre cele două limbaje acceptate la BAC. Python dacă vrea să programeze pentru alte scopuri. Ideile de bază sunt aceleași.",
  },
  {
    question: "Se pierde timp cu Scratch înainte de un limbaj scris?",
    answer:
      "Nu. Buclele, condițiile și variabilele din Scratch sunt aceleași pe care elevul le scrie mai târziu în C++ sau în Python, cu altă sintaxă.",
  },
];

const { guide, updated } = useGuidePage("scratch-python-sau-cpp", faq);
</script>
