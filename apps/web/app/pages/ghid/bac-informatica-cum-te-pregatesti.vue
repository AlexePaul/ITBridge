<template>
  <div class="page">
    <article>
      <section class="section-lead" data-intro>
        <span class="kicker">Ghiduri · Bacalaureat</span>
        <h1 class="page-title">{{ guide.title }}</h1>
        <p class="lede">
          Pe scurt: informatica e una dintre materiile pe care un elev de la profilul real le poate
          alege la proba E.d) a Bacalaureatului. Proba e scrisă, pe hârtie, durează trei ore și are
          trei subiecte: unul de tip grilă, unul în care trebuie să înțelegi cod scris de altcineva
          și unul în care scrii tu cod. Se scrie în C/C++ sau în Pascal. Pregătirea care ține
          înseamnă variante rezolvate cap-coadă, pe timp, cu cineva care corectează.
        </p>
        <p class="body-text measure-wide">
          Cauți pe cineva care să lucreze cu elevul? Vezi cum arată la noi
          <NuxtLink to="/cursuri/bac-informatica" class="link"
            >pregătirea pentru Bacalaureatul la informatică</NuxtLink
          >, la sală sau online.
        </p>
        <p class="note">IT Bridge School · {{ updated }}</p>
      </section>

      <hr class="rule" />

      <section class="section" data-reveal>
        <h2 class="block-title">Cine dă proba de informatică</h2>
        <p class="body-text measure-wide">
          Elevii de la filiera teoretică, profilul real, aleg la proba E.d) una dintre materiile
          profilului; pentru cei de la matematică-informatică, informatica e alegerea obișnuită,
          fiindcă au făcut-o patru ani. Subiectele diferă după specializare, deci un elev lucrează
          pe variantele scrise pentru specializarea lui.
        </p>
        <p class="body-text measure-wide">
          Regulile și programa se pot schimba de la o generație la alta. Modelele oficiale pentru
          anul tău sunt publicate de minister pe
          <a href="https://subiecte.edu.ro" class="link" rel="noopener">subiecte.edu.ro</a>;
          verifică-le acolo înainte să te bazezi pe o culegere mai veche.
        </p>
      </section>

      <hr class="rule" />

      <section class="section" data-reveal>
        <h2 class="block-title">Ce cer cele trei subiecte</h2>
        <p class="body-text measure-wide">
          Cele trei subiecte cer lucruri diferite. Primul e de tip grilă: întrebări scurte, cu
          variante de răspuns. Al doilea e despre înțeles cod: primești un algoritm sau o secvență
          gata scrisă și trebuie să spui ce face, ce afișează, cum s-ar scrie altfel. Al treilea e
          despre scris cod: pornești de la o cerință și scrii tu rezolvarea, de la zero.
        </p>
        <p class="body-text measure-wide">
          Totul se scrie de mână. Pare un detaliu și nu e: pe hârtie nu există compilator care să-ți
          arate punctul și virgula lipsă, deci trebuie exersat exact așa.
        </p>
      </section>

      <hr class="rule" />

      <section class="section" data-reveal>
        <h2 class="block-title">În ce limbaj se scrie</h2>
        <p class="body-text measure-wide">
          Subiectele vin în două variante, C/C++ și Pascal, iar elevul scrie în limbajul în care a
          învățat. Cele mai multe licee predau C++, și tot în el lucrăm și noi; mai mult pe pagina
          de <NuxtLink to="/cursuri/cpp" class="link">C++</NuxtLink>.
        </p>
      </section>

      <hr class="rule" />

      <section class="section" data-reveal>
        <h2 class="block-title">Când începe pregătirea</h2>
        <p class="body-text measure-wide">
          Materia de examen se întinde pe toți anii de liceu, deci pregătirea adevărată e să nu
          rămâi în urmă cu ea. Pregătirea de examen propriu-zisă, pe variante, are rost din clasa a
          XI-a sau de la începutul clasei a XII-a. Cine începe în primăvara examenului mai poate
          câștiga puncte la primele două subiecte; al treilea cere exercițiu care nu se strânge în
          două luni.
        </p>
      </section>

      <hr class="rule" />

      <section class="section" data-reveal>
        <h2 class="block-title">Cum arată o pregătire care ține</h2>
        <p class="body-text measure-wide">
          Variante întregi, nu exerciții răzlețe. Un subiect rezolvat de la prima cerință la ultima,
          pe timp, arată unde se pierd punctele: la citit, la scris sau la ceas. Apoi corectura cu
          baremul în față, fiindcă baremul arată ce se punctează și ce nu.
        </p>
        <p class="body-text measure-wide">
          Greșelile care costă cel mai des nu țin de materie: o cerință citită pe jumătate, un
          algoritm neverificat pe exemplul din enunț, un ultim subiect început cu zece minute
          înainte de final. Toate se repară cu exercițiu pe timp.
        </p>
      </section>

      <hr class="rule" />

      <section class="section" data-reveal>
        <h2 class="block-title">Cum facem noi</h2>
        <p class="body-text measure-wide">
          La IT Bridge School, pregătirea pentru BAC e un nivel separat: variante de examen
          rezolvate cap-coadă în C++, timp și strategie, corecturi la fiecare ședință, la Drumul
          Taberei, la Străulești sau online. {{ BAC_FORMAT_NOTE }} Detaliile sunt pe pagina de
          <NuxtLink to="/cursuri/bac-informatica" class="link"
            >pregătire pentru Bacalaureat</NuxtLink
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
      <h2 class="block-title">Spune-ne în ce clasă e și când dă examenul</h2>
      <p class="body-text measure-wide">
        Sună-ne și stabilim împreună când începe și la ce oră: individual, la sală sau online, ori
        într-o grupă, dacă se formează una la locația mai apropiată de tine.
      </p>
      <div class="actions">
        <a :href="SCHOOL_PHONE_HREF" class="btn btn-primary tnum">{{ SCHOOL_PHONE }}</a>
        <NuxtLink to="/cursuri/bac-informatica" class="btn btn-ghost"
          >Vezi pregătirea pentru BAC</NuxtLink
        >
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { useReveal } from "~/composables/useReveal";
import { useGuidePage } from "~/composables/useGuidePage";
import { BAC_FORMAT_NOTE } from "#shared/courses";
import { SCHOOL_PHONE, SCHOOL_PHONE_HREF } from "#shared/school";

definePageMeta({ layout: "default" });

useReveal();

// The same questions the page answers at length, each in two sentences: this is
// the part an assistant quotes, and the part the FAQPage node carries.
const faq = [
  {
    question: "Cât durează proba de informatică de la Bacalaureat?",
    answer:
      "Trei ore. Proba este scrisă, pe hârtie, și are trei subiecte: unul de tip grilă, unul în care trebuie să înțelegi cod și unul în care scrii cod.",
  },
  {
    question: "În ce limbaj se dă Bacalaureatul la informatică?",
    answer:
      "Subiectele au două variante, C/C++ și Pascal. Elevul scrie în limbajul în care a învățat la liceu; cele mai multe licee predau C++.",
  },
  {
    question: "Când ar trebui să înceapă pregătirea pentru BAC la informatică?",
    answer:
      "Pregătirea pe variante de examen are rost din clasa a XI-a sau de la începutul clasei a XII-a. Subiectul al treilea cere exercițiu care nu se strânge în ultimele două luni.",
  },
];

const { guide, updated } = useGuidePage("bac-informatica-cum-te-pregatesti", faq);
</script>
