<template>
  <div class="page">
    <article>
      <section class="section-lead" data-intro>
        <span class="kicker">Ghiduri · Vârstă</span>
        <h1 class="page-title">{{ guide.title }}</h1>
        <p class="lede">
          Pe scurt: de la 6 ani un copil poate folosi calculatorul ca unealtă, de la 9 ani poate
          scrie primele programe în Scratch, iar de la 13 ani poate trece la un limbaj scris, cum e
          C++. Mai mult decât vârsta contează ce știe deja să facă: să citească o cerință, să
          folosească mouse-ul și tastatura, să ducă un lucru început până la capăt.
        </p>
        <p class="note">IT Bridge School · {{ updated }}</p>
      </section>

      <hr class="rule" />

      <section class="section" data-reveal>
        <h2 class="block-title">6–9 ani: calculatorul ca unealtă de lucru</h2>
        <p class="body-text measure-wide">
          La vârsta asta nu se scrie cod, și nu e nicio pierdere. Un copil de clasa 0–2 învață să
          folosească mouse-ul și tastatura cu precizie, să salveze și să regăsească ce a lucrat, să
          deseneze pe ecran și să construiască obiecte din forme. Sunt deprinderile fără de care
          programarea de mai târziu se împiedică în lucruri mărunte.
        </p>
        <p class="body-text measure-wide">
          La noi, primul nivel lucrează în
          <NuxtLink to="/cursuri/canva" class="link">Canva</NuxtLink> și în
          <NuxtLink to="/cursuri/tinkercad" class="link">Tinkercad</NuxtLink>: un afiș, o
          felicitare, o casă sau un breloc în 3D. Copilul pleacă de la fiecare ședință cu ceva făcut
          de el, iar pe drum exersează exact ce cere programarea: pași în ordine, atenție la
          detaliu, răbdare cu ceva care nu iese din prima.
        </p>
      </section>

      <hr class="rule" />

      <section class="section" data-reveal>
        <h2 class="block-title">9–11 ani: primele programe, din blocuri</h2>
        <p class="body-text measure-wide">
          De pe la clasa a III-a, un copil poate scrie programe adevărate în
          <NuxtLink to="/cursuri/scratch" class="link">Scratch</NuxtLink>. Instrucțiunile sunt
          blocuri colorate care se îmbină, deci nu are ce greși la scriere și se poate ocupa doar de
          logică. Primul proiect e de obicei un joc: un personaj mișcat din taste, un obstacol, un
          scor.
        </p>
        <p class="body-text measure-wide">
          Ca jocul să meargă, are nevoie de o buclă, de o condiție și de o variabilă. Le folosește
          fiindcă îi trebuie, nu fiindcă sunt în programă. Tot la vârsta asta se așază și
          <NuxtLink to="/cursuri/office" class="link">Word, PowerPoint și Excel</NuxtLink>, adică ce
          i se cere deja la școală.
        </p>
      </section>

      <hr class="rule" />

      <section class="section" data-reveal>
        <h2 class="block-title">11–13 ani: algoritmi și proiecte mai mari</h2>
        <p class="body-text measure-wide">
          La clasa 5–6 proiectele din Scratch cresc: mai multe personaje, niveluri, reguli care
          depind una de alta. Copilul începe să gândească un program înainte să-l scrie, adică un
          algoritm. Tot acum apar primele pagini web simple, în HTML și CSS, primul contact cu un
          limbaj care se scrie literă cu literă.
        </p>
      </section>

      <hr class="rule" />

      <section class="section" data-reveal>
        <h2 class="block-title">De la 13 ani: un limbaj scris</h2>
        <p class="body-text measure-wide">
          Pe la clasa a VII-a, un copil are răbdarea și matematica de care are nevoie un limbaj
          scris. La noi acela e <NuxtLink to="/cursuri/cpp" class="link">C++</NuxtLink>, fiindcă în
          el se dau olimpiada de informatică și Bacalaureatul. Cine vine din Scratch recunoaște
          buclele și condițiile; le scrie acum cu sintaxa lor. De ce C++ și nu altceva explicăm în
          ghidul despre
          <NuxtLink to="/ghid/scratch-python-sau-cpp" class="link">Scratch, Python sau C++</NuxtLink
          >.
        </p>
      </section>

      <hr class="rule" />

      <section class="section" data-reveal>
        <h2 class="block-title">Are 14 ani și n-a programat niciodată. E prea târziu?</h2>
        <p class="body-text measure-wide">
          Nu. Nivelul de clasa 7–8 pornește de la prima instrucțiune, iar Scratch înainte ajută, dar
          nu e o condiție. Un copil mai mare prinde în câteva luni ce unul mai mic învață în doi
          ani, fiindcă are deja matematica și cititul atent. Ce nu se poate recupera într-o lună e
          exercițiul: programarea se învață rezolvând probleme, săptămână de săptămână.
        </p>
      </section>

      <hr class="rule" />

      <section class="section" data-reveal>
        <h2 class="block-title">Cum îți dai seama că e pregătit</h2>
        <p class="body-text measure-wide">
          Câteva semne care contează mai mult decât vârsta: întreabă cum e făcut un joc, nu doar cum
          se câștigă; poate lucra o jumătate de oră la același lucru; nu renunță la prima greșeală,
          sau renunță și se întoarce. Dacă încă nu le are, nu e un motiv să aștepți: sunt tocmai
          lucrurile care se formează la primele niveluri.
        </p>
        <p class="body-text measure-wide">
          Nu trebuie să alegi singur nivelul. La prima discuție ne uităm de unde pornește copilul și
          îți recomandăm grupa potrivită vârstei și experienței lui. Toate cele șase niveluri sunt
          pe pagina de <NuxtLink to="/cursuri" class="link">cursuri</NuxtLink>.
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
      <h2 class="block-title">Spune-ne câți ani are</h2>
      <p class="body-text measure-wide">
        Sună-ne și îți spunem la ce nivel ar intra copilul și ce grupe se formează la locația mai
        apropiată de tine, în Drumul Taberei sau în Străulești.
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
    question: "De la ce vârstă poate începe un copil programarea?",
    answer:
      "Primele programe adevărate se pot scrie de la 9 ani, în Scratch. Între 6 și 9 ani copilul învață să folosească calculatorul ca unealtă: desen digital, modelare 3D, mouse și tastatură.",
  },
  {
    question: "La ce vârstă se trece la un limbaj scris?",
    answer:
      "În jurul vârstei de 13 ani, la clasa a VII-a. La IT Bridge School limbajul este C++, fiindcă îl predau cele mai multe licee și e unul dintre cele două limbaje acceptate la Bacalaureat.",
  },
  {
    question: "E prea târziu să înceapă la 14 ani?",
    answer:
      "Nu. Nivelul de clasa 7–8 pornește de la prima instrucțiune, iar un copil mai mare recuperează repede, fiindcă are deja matematica și cititul atent.",
  },
];

const { guide, updated } = useGuidePage("de-la-ce-varsta-programare", faq);
</script>
