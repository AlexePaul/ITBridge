<template>
  <article class="page">
    <section class="section-lead" data-intro>
      <h1 class="page-title">Confidențialitate și cookie-uri</h1>
      <p class="lede">
        Pe scurt: site-ul nu te urmărește, nu are reclame și nu pune cookie-uri proprii. Mesajele
        din formular le folosim doar ca să îți răspundem.
      </p>
      <p class="note">
        De datele tale răspunde {{ SCHOOL_COMPANY.name }}, CUI {{ SCHOOL_COMPANY.taxId }}, cu sediul
        în {{ SCHOOL_COMPANY.seat }}.
      </p>
    </section>

    <section id="cookie-uri" class="section">
      <h2 class="block-title">Cookie-uri</h2>
      <p class="body-text measure-wide">
        Singurele cookie-uri pot veni de la harta Google, pe paginile locațiilor noastre. Când
        ajungi lângă hartă, ea se încarcă de la Google, care îți vede adresa IP și poate pune
        cookie-urile ei.
        <a
          href="https://policies.google.com/technologies/cookies?hl=ro"
          class="link"
          target="_blank"
          rel="noopener"
          >Cum folosește Google cookie-urile</a
        >
      </p>
      <MapChoice />
      <p class="body-text measure-wide">
        Browserul ține minte, doar la tine, alegerea despre hartă și tema deschisă sau închisă. Nu
        sunt cookie-uri și nu ajung la noi.
      </p>
    </section>

    <section id="mesaje" class="section">
      <h2 class="block-title">Când ne scrii</h2>
      <p class="body-text measure-wide">
        Folosim numele, telefonul sau emailul și mesajul tău doar ca să îți răspundem, pentru că
        ne-ai cerut asta. Nu ești obligat să ni le dai, dar fără un telefon sau un email nu avem cum
        să te contactăm. Nu le dăm nimănui pentru reclame și le păstrăm cel mult un an.
      </p>
      <p class="body-text measure-wide">
        Despre copil ne ajunge vârsta și ce îl interesează. Numele lui nu e nevoie să îl scrii.
      </p>
      <p class="body-text measure-wide">
        Dacă ești profesor și ne ceri
        <NuxtLink to="/pentru-scoli" class="link">un atelier pentru clasa ta</NuxtLink>, ne mai
        scrii școala și clasa. Numele elevilor nu ne trebuie.
      </p>
      <p class="body-text measure-wide">
        Dacă ne scrii pe WhatsApp, se aplică și regulile WhatsApp.
      </p>
    </section>

    <section id="cine-le-vede" class="section">
      <h2 class="block-title">Cine mai are acces la date</h2>
      <p class="body-text measure-wide">
        Doar noi și firmele care ne țin site-ul și emailul în funcțiune. Ca orice site, și al nostru
        primește adresa ta IP când îl deschizi. O folosim ca site-ul să meargă și să oprim mesajele
        automate, nu ca să aflăm cine ești. Noi nu o salvăm nicăieri.
      </p>
      <p class="body-text measure-wide">
        Unele dintre aceste firme sunt din Statele Unite. Datele pot ajunge acolo în baza acordului
        dintre Uniunea Europeană și SUA pentru protecția datelor.
      </p>
    </section>

    <section id="drepturi" class="section">
      <h2 class="block-title">Ce poți cere</h2>
      <p class="body-text measure-wide">
        Ne poți cere oricând o copie a datelor tale, să le corectăm, să le ștergem, să le dăm mai
        departe cui vrei tu sau să nu le mai folosim. Scrie-ne la
        <a :href="`mailto:${SCHOOL_EMAIL}`" class="link">{{ SCHOOL_EMAIL }}</a> sau sună-ne la
        <a :href="SCHOOL_PHONE_HREF" class="link tnum">{{ SCHOOL_PHONE }}</a
        >. Îți răspundem în cel mult o lună. Dacă nu ești mulțumit de răspuns, te poți plânge la
        <a href="https://www.dataprotection.ro" class="link" target="_blank" rel="noopener"
          >Autoritatea pentru protecția datelor</a
        >.
      </p>
    </section>
  </article>
</template>

<script setup lang="ts">
import { useSeo } from "~/composables/useSeo";
import { useJsonLd } from "~/composables/useJsonLd";
import { SCHOOL_COMPANY, SCHOOL_EMAIL, SCHOOL_PHONE, SCHOOL_PHONE_HREF } from "#shared/school";
import { pageSeo } from "#shared/seo";
import { breadcrumbNode, schoolGraph, webPageNode } from "#shared/structured-data";
import { useRuntimeConfig } from "#imports";

/**
 * What the public site does with a visitor's data, short enough to be read.
 *
 * Every sentence is something the code does today: `server/api/contact.post.ts` for both forms
 * (the contact page's and the one on `/pentru-scoli`, which sends through the same route),
 * `MapEmbed` for the map, and `pnpm test:privacy` for "no cookies of ours". Change one of those and
 * this page changes with it. Providers are named by what they do, which GDPR art. 13 allows; Google
 * is named because the reader chooses about its map. It is about the site only; the full policies in `docs/legal/`, which
 * also cover enrolled families, are drafts and stay parked.
 */
definePageMeta({
  layout: "default",
  title: "Confidențialitate și cookie-uri",
});

const seo = pageSeo("/confidentialitate-si-cookies");
useSeo(seo);

const site = String(useRuntimeConfig().public.siteUrl);
useJsonLd([
  ...schoolGraph(site),
  webPageNode(site, seo),
  breadcrumbNode(site, [
    { name: "Acasă", path: "/" },
    { name: "Confidențialitate și cookie-uri", path: "/confidentialitate-si-cookies" },
  ]),
]);
</script>
