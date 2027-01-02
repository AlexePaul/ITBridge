<template>
  <div class="page">
    <!--
      `data-intro` rather than `data-reveal`: the first screen is above the
      fold on every device, so it has nothing to wait for an observer for. The
      inner span of each display line is what the line's mask slides — the
      outer one is the mask.

      The heading and the slogan have swapped elements, not places. The <h1>
      is the small line above: it says what the page is in the words a parent
      searches, and it is what Google substitutes for a title it decides to
      rewrite — the slogan, as an <h1>, would have been that substitute. The
      slogan keeps the display size and the two-line mask; it is just no
      longer the heading.
    -->
    <section class="section-hero" data-intro>
      <h1 class="kicker">Cursuri IT și programare pentru copii în București</h1>
      <p class="display">
        <span><span>Copiii nu doar folosesc tehnologia. </span></span>
        <span><span>La noi învață să o creeze</span></span>
      </p>
      <p class="lede">
        IT Bridge School este o școală de informatică pentru copii și elevi de 6–19 ani, cu două
        locații în București:
        <NuxtLink to="/locatii/drumul-taberei" class="link">Drumul Taberei</NuxtLink> și
        <NuxtLink to="/locatii/straulesti" class="link">Străulești</NuxtLink>.
      </p>
      <p class="offer">{{ FIRST_LESSON_FREE }} Vezi cum e, apoi te hotărăști.</p>
      <div class="actions">
        <NuxtLink to="/cursuri" class="btn btn-primary">Vezi cursurile</NuxtLink>
        <!-- Moves to `/proba` (E20/S2) when the booking form opens; see `shared/parked-pages.ts`. -->
        <NuxtLink to="/contact" class="btn btn-ghost">Programează o discuție</NuxtLink>
      </div>
      <!-- Born revealed: it can start low on the first screen, and would blink out and back. -->
      <figure class="plate hero-shot is-revealed reveal-instant">
        <NuxtPicture
          format="webp"
          src="/images/clasa-04.jpg"
          alt="Doi elevi lucrează în Scratch, cu proiectul afișat pe tabla din sala de curs"
          width="1200"
          height="1113"
          sizes="xs:66vw sm:90vw md:100vw lg:1024px"
          preload
          loading="eager"
        />
      </figure>
    </section>

    <section class="section" aria-label="IT Bridge School, în cifre">
      <div class="stats-grid" data-reveal-children>
        <div v-for="stat in stats" :key="stat.label">
          <p class="stat-num">
            <AnimatedNumber :value="stat.value" />
          </p>
          <p class="stat-label">{{ stat.label }}</p>
        </div>
      </div>
    </section>

    <section class="section" data-reveal>
      <h2 class="kicker">Ce învață copiii</h2>
      <p class="body-text measure-wide">
        De la primii pași pe calculator până la C++, olimpiade și
        <NuxtLink to="/cursuri/bac-informatica" class="link">pregătirea pentru Bacalaureat</NuxtLink
        >, în grupe mici, cu proiecte practice la fiecare ședință.
      </p>
      <div class="cols-3 cols-tiles" data-reveal-children>
        <div v-for="subject in subjects" :key="subject.title">
          <h3 class="block-title">{{ subject.title }}</h3>
          <p class="body-text">{{ subject.body }}</p>
        </div>
      </div>
      <!--
        The one page Google has indexed links the courses page from a button
        that says "Vezi cursurile" and nothing else. A link whose text says
        what is on the other side is what moves a never-fetched page up the
        crawl queue, and "cursuri de programare pentru copii" is the other
        side.
      -->
      <p class="body-text">
        <NuxtLink to="/cursuri" class="link"
          >Toate cursurile de programare pentru copii, 6–19 ani</NuxtLink
        >
      </p>
    </section>

    <section class="section" data-reveal>
      <div class="strip-intro">
        <h2 class="kicker">Momentele noastre</h2>
        <h3 class="section-title">Ore în care se construiește ceva, la propriu</h3>
        <p class="body-text measure">
          Fiecare ședință de 1,5 ore se termină cu ceva lucrat de copil: un desen digital la
          nivelurile mici, un joc în
          <NuxtLink to="/cursuri/scratch" class="link">Scratch</NuxtLink> la mijloc, o pagină web
          sau un program în <NuxtLink to="/cursuri/cpp" class="link">C++</NuxtLink> la cele mari.
          Grupele sunt mici tocmai ca profesorul să ajungă la fiecare copil în timpul orei, nu doar
          la cei care ridică mâna.
        </p>
        <p class="body-text">
          <NuxtLink to="/despre-noi" class="link">Cunoaște echipa și locațiile</NuxtLink>
        </p>
      </div>
      <PhotoStrip :photos="photos" label="Momente de la orele IT Bridge School" />
    </section>

    <section class="section-close" data-reveal>
      <figure>
        <blockquote class="pull-quote">„{{ TESTIMONIALS.home.quote }}”</blockquote>
        <figcaption class="pull-quote-source">{{ TESTIMONIALS.home.source }}</figcaption>
      </figure>
    </section>

    <section class="section" data-reveal>
      <h2 class="kicker">Recenzii pe Google</h2>
      <div class="cols-2" data-reveal-children>
        <figure v-for="review in GOOGLE_REVIEWS" :key="review.source">
          <blockquote class="quote">„{{ review.quote }}”</blockquote>
          <figcaption class="quote-source">{{ review.source }}</figcaption>
        </figure>
      </div>
      <p class="body-text">
        <a :href="GOOGLE_REVIEWS_HREF" class="link" target="_blank" rel="noopener"
          >Vezi toate recenziile pe Google</a
        >
      </p>
    </section>

    <section class="section-close" data-reveal>
      <h2 class="block-title">Vezi ce locuri sunt libere</h2>
      <p class="body-text measure-wide">
        Scrie-ne sau sună-ne: stabilim împreună nivelul potrivit și verificăm ce grupe au locuri, la
        locația mai aproape de tine.
      </p>
      <div class="actions">
        <NuxtLink to="/contact" class="btn btn-primary">Scrie-ne</NuxtLink>
        <a :href="SCHOOL_PHONE_HREF" class="btn btn-ghost tnum">{{ SCHOOL_PHONE }}</a>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { useReveal } from "~/composables/useReveal";
import { useSeo } from "~/composables/useSeo";
import { useJsonLd } from "~/composables/useJsonLd";
import { SCHOOL_PHONE, SCHOOL_PHONE_HREF } from "#shared/school";
import { FIRST_LESSON_FREE } from "#shared/courses";
import { pageSeo } from "#shared/seo";
import { GOOGLE_REVIEWS, GOOGLE_REVIEWS_HREF, TESTIMONIALS } from "#shared/testimonials";
import { schoolGraph, webPageNode } from "#shared/structured-data";
import { useRuntimeConfig } from "#imports";

definePageMeta({
  layout: "default",
  title: "Acasă",
});

useReveal();

const seo = pageSeo("/");
useSeo(seo);

const site = String(useRuntimeConfig().public.siteUrl);
useJsonLd([...schoolGraph(site), webPageNode(site, seo)]);

const photos = [
  {
    src: "/images/paul-ana.jpg",
    alt: "Alexe Ana Iulia și Alexe Vasile Paul, profesorii IT Bridge School",
    caption: "Ana și Paul, cei doi profesori",
  },
  {
    src: "/images/clasa-01.jpg",
    alt: "Oră la sala din Drumul Taberei, elevi la laptopuri",
    caption: "La lucru, în Drumul Taberei",
  },
  {
    src: "/images/clasa-02.jpg",
    alt: "Recapitulare cu rebus, la sala din Drumul Taberei",
    caption: "Recapitulare cu rebus",
  },
  {
    src: "/images/straulesti-01.jpg",
    alt: "Oră la sala din Străulești, cu profesorul lângă un elev",
    caption: "La lucru, în Străulești",
  },
  {
    src: "/images/clasa-03.jpg",
    alt: "Oră despre istoria calculatoarelor, la sala din Drumul Taberei",
    caption: "Istoria calculatoarelor",
  },
  {
    src: "/images/straulesti-02.jpg",
    alt: "Oră despre combinațiile de taste, la sala din Străulești",
    caption: "Combinații de taste",
  },
];

// No accent on any of them: one gold numeral pulled the eye to whichever
// figure carried it, and that was the number of addresses — the least
// interesting thing about the school. Order carries the emphasis instead.
const stats = [
  { value: "6", label: "Niveluri, de la clasa 0 la BAC" },
  { value: "6–8", label: "Săptămâni într-un modul" },
  { value: "1,5", label: "Ore pe ședință" },
  { value: "2", label: "Locații în București" },
];

const subjects = [
  {
    title: "Programare",
    body:
      "De la Scratch la C și C++, în funcție de vârstă și nivel. Copiii scriu cod de la " +
      "primele ore și ajung, pas cu pas, la algoritmi, structuri de date și probleme de concurs.",
  },
  {
    title: "Gândire logică",
    body:
      "Exercițiile și proiectele practice antrenează gândirea critică și descompunerea " +
      "problemelor, abilități care se văd la școală, la examene și mult după.",
  },
  {
    title: "Creativitate digitală",
    body:
      "Cu Scratch, Tinkercad și Canva, copiii explorează latura creativă a tehnologiei: desen " +
      "digital, modelare 3D și proiecte pe care le arată cu mândrie acasă.",
  },
];
</script>
