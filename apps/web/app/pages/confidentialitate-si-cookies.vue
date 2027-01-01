<template>
  <article class="page">
    <section class="section-lead" data-intro>
      <h1 class="page-title">Confidențialitate și cookie-uri</h1>
      <p class="lede">
        Pe scurt: site-ul nu te urmărește, nu are reclame și nu pune cookie-uri proprii. Mesajele
        din formular le folosim doar ca să îți răspundem.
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
        Formularul de contact cere numele, un telefon sau un email, subiectul și mesajul. Ajung pe
        email la noi, la {{ SCHOOL_EMAIL }}, prin Resend, serviciul care trimite mesajul. Site-ul nu
        le păstrează. Le folosim ca să îți răspundem și nu le dăm nimănui pentru reclame.
      </p>
      <p class="body-text measure-wide">
        Dacă ne scrii pe WhatsApp, conversația rămâne în WhatsApp, după regulile lor.
      </p>
    </section>

    <section id="vizita" class="section">
      <h2 class="block-title">Când doar te uiți pe site</h2>
      <p class="body-text measure-wide">
        Nu avem statistici de vizitare. Site-ul e găzduit de Vercel, care vede adresa IP și tipul
        browserului, ca orice server, ca să îți poată trimite paginile. Când trimiți formularul,
        ținem adresa IP în memorie 15 minute, ca să oprim mesajele automate.
      </p>
      <p class="body-text measure-wide">
        Vercel, Resend și Google au sediul în Statele Unite, așa că o parte din date poate ajunge
        acolo.
      </p>
    </section>

    <section id="drepturi" class="section">
      <h2 class="block-title">Ce poți cere</h2>
      <p class="body-text measure-wide">
        Ne poți cere oricând să îți spunem ce date avem despre tine, să le corectăm, să le ștergem
        sau să nu le mai folosim. Scrie-ne la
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
import { SCHOOL_EMAIL, SCHOOL_PHONE, SCHOOL_PHONE_HREF } from "#shared/school";
import { pageSeo } from "#shared/seo";
import { breadcrumbNode, schoolGraph, webPageNode } from "#shared/structured-data";
import { useRuntimeConfig } from "#imports";

/**
 * What the public site does with a visitor's data, short enough to be read.
 *
 * Every sentence is something the code does today: `server/api/contact.post.ts` for the form,
 * `MapEmbed` for the map, and `pnpm test:privacy` for "no cookies of ours". Change one of those and
 * this page changes with it. It is about the site only; the full policies in `docs/legal/`, which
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
