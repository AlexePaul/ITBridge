<template>
  <div class="page">
    <section class="section-lead" data-intro>
      <span class="kicker">Cursuri · Bacalaureat</span>
      <h1 class="page-title">
        Pregătire și meditații pentru Bacalaureatul la informatică, în Drumul Taberei și Străulești
      </h1>
      <p class="lede">
        Pregătire pentru proba de informatică de la Bacalaureat, individual sau în grupă mică, la
        cele două săli ale IT Bridge School: pe Valea Oltului, în Drumul Taberei, și pe Șoseaua
        București-Târgoviște, în Străulești. Probleme tip din variantele de examen, scrise în C++,
        timp și strategie, corecturi la fiecare ședință. Se predă la {{ levelsLine }}.
        {{ BAC_FORMAT_NOTE }} Meditațiile pentru Bacalaureat se pot face și online.
      </p>
      <p class="note">Actualizat: {{ updated }}</p>
      <div class="actions">
        <a :href="SCHOOL_PHONE_HREF" class="btn btn-primary tnum">{{ SCHOOL_PHONE }}</a>
        <NuxtLink to="/cursuri" class="btn btn-ghost">Toate nivelurile</NuxtLink>
      </div>
    </section>

    <hr class="rule" />

    <section class="section" data-reveal>
      <h2 class="kicker">Cum arată o ședință</h2>
      <div class="cols-2">
        <div>
          <h3 class="block-title">Un subiect, rezolvat până la capăt</h3>
          <p class="body-text">
            Se pornește de la un subiect din variantele de examen și se merge cap-coadă: citit cu
            atenție, gândit pe hârtie, scris în C++, testat, corectat. Ce a mers și ce nu se discută
            pe loc, la aceeași ședință, nu peste o săptămână.
          </p>
        </div>
        <div>
          <h3 class="block-title">De la pseudocod la program</h3>
          <p class="body-text">
            Cele trei subiecte cer lucruri diferite: unul e de tip grilă, la al doilea trebuie să
            înțelegi cod gata scris și să spui ce face, la al treilea scrii tu cod, de mână. Se
            lucrează pe toate trei, în ordinea în care apar la examen, și pe timp, fiindcă la BAC
            timpul e parte din problemă.
          </p>
        </div>
      </div>
    </section>

    <hr class="rule" />

    <section class="section" data-reveal>
      <h2 class="kicker">Cine predă</h2>
      <p class="body-text measure-wide">
        <NuxtLink to="/despre-noi" class="link">Alexe Vasile Paul</NuxtLink>: Bacalaureatul luat cu
        10 la informatică, admis la Universitatea din București pe baza rezultatelor la olimpiadele
        școlare, licențiat în Informatică, cu experiență de predare la nivel universitar. Același
        profesor de la un modul la altul. Limbajul e C++, unul dintre cele două în care se dă
        examenul; mai mult pe pagina de <NuxtLink to="/cursuri/cpp" class="link">C++</NuxtLink>.
      </p>
    </section>

    <hr class="rule" />

    <section aria-labelledby="niveluri">
      <h2 class="kicker" id="niveluri">La ce nivel se predă</h2>
      <SubjectLevels :subject="subject" />
    </section>

    <section class="section" data-reveal>
      <h2 class="kicker">Unde</h2>
      <div class="cols-2" data-reveal-children>
        <div v-for="location in SCHOOL_LOCATIONS" :key="location.slug" class="card card-lg">
          <h3 class="sub-title">{{ location.neighbourhood }}</h3>
          <p class="body-text">
            {{ location.street }}<br />
            {{ location.district }}, {{ location.postalCode }} {{ location.city }}
          </p>
          <p class="body-text">
            <NuxtLink :to="`/locatii/${location.slug}`" class="link">
              Cum ajungi, programul și întrebările părinților de acolo →
            </NuxtLink>
          </p>
        </div>
      </div>
    </section>

    <hr class="rule" />

    <section class="section" data-reveal>
      <h2 class="kicker">Ce ne întreabă părinții despre BAC</h2>
      <div class="cols-2">
        <div v-for="entry in faq" :key="entry.question">
          <h3 class="sub-title">{{ entry.question }}</h3>
          <p class="body-text">{{ entry.answer }}</p>
        </div>
      </div>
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
        <NuxtLink to="/contact" class="btn btn-ghost">Scrie-ne</NuxtLink>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { useReveal } from "~/composables/useReveal";
import { useSeo } from "~/composables/useSeo";
import { useJsonLd } from "~/composables/useJsonLd";
import { SCHOOL_LOCATIONS, SCHOOL_PHONE, SCHOOL_PHONE_HREF } from "#shared/school";
import {
  BAC_FORMAT_NOTE,
  BAC_INDIVIDUAL_HOURS,
  BAC_INDIVIDUAL_PRICE,
  PRICE_ONE_CHILD,
} from "#shared/courses";
import { monthAndYear, pageSeo, pageUpdated } from "#shared/seo";
import { findSubject, subjectLevels, subjectLevelsLine } from "#shared/subjects";
import {
  breadcrumbNode,
  courseNode,
  schoolGraph,
  webPageNode,
  withFaq,
} from "#shared/structured-data";
import { useRuntimeConfig } from "#imports";

definePageMeta({ layout: "default" });

useReveal();

const subject = findSubject("bac-informatica")!;
const levelsLine = subjectLevelsLine(subject);

const seo = pageSeo(`/cursuri/${subject.slug}`);
const updated = monthAndYear(pageUpdated(seo));

const faq = [
  {
    // "Meditații" usually means one-to-one, and here it mostly is. The page
    // must not promise a group: one runs only when enough pupils ask for it.
    question: "E individual sau în grupă?",
    answer:
      "Mai ales individual: elevul lucrează singur cu profesorul, în ședințe de " +
      `${BAC_INDIVIDUAL_HOURS} ore. Se poate și în grupă mică, atunci când se formează una; ` +
      "întreabă-ne la telefon dacă e vreuna în lucru.",
  },
  {
    question: "Din ce clasă merită să înceapă?",
    answer:
      "Nivelul de clasa 9–12 acoperă programa de liceu de la început; nivelul de pregătire " +
      "pentru Bacalaureat e pentru ultimul an, când se lucrează numai pe variante. Un elev de a " +
      "XI-a care vrea să înceapă devreme intră la 9–12.",
  },
  {
    // The one course the school also teaches online; every other page says
    // "la sală", so this is the page that has to carry the exception.
    question: "Se poate și online?",
    answer:
      "Da. Meditațiile pentru Bacalaureat se pot face și online, nu doar la sală. E singurul " +
      "curs la care există varianta asta; celelalte niveluri se țin la cele două locații.",
  },
  {
    question: "În ce limbaj se lucrează?",
    answer:
      "În C++. Subiectele de BAC vin în C/C++ și în Pascal, iar cele mai multe licee predau C++. Se " +
      "poate preda și Python, dar la BAC ar însemna de tradus; recomandăm C și C++, și pentru " +
      "olimpiadă.",
  },
  {
    question: "Cât costă?",
    answer:
      `Individual, ${BAC_INDIVIDUAL_PRICE} lei pentru o ședință de ${BAC_INDIVIDUAL_HOURS} ore. ` +
      `În grupă mică, atunci când se formează una, ${PRICE_ONE_CHILD} lei pe lună, ca la orice ` +
      `alt nivel. Prețuri verificate în ${updated}.`,
  },
];

useSeo(seo);

const site = String(useRuntimeConfig().public.siteUrl);
useJsonLd([
  ...schoolGraph(site),
  withFaq(webPageNode(site, seo), faq),
  breadcrumbNode(site, [
    { name: "Acasă", path: "/" },
    { name: "Cursuri", path: "/cursuri" },
    { name: subject.name, path: `/cursuri/${subject.slug}` },
  ]),
  ...subjectLevels(subject).map((course) => courseNode(site, course)),
]);
</script>
