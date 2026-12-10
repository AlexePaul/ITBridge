<template>
  <div class="page">
    <section class="section-lead split split-start" data-intro>
      <div>
        <span class="kicker">Ghiduri</span>
        <h1 class="page-title">Ghiduri pentru părinți: programare și informatică pentru copii</h1>
        <p class="lede">
          Aproape fiecare părinte care ne sună începe cu una dintre întrebările de mai jos. Le-am
          scris aici, cu răspunsul în primul paragraf, ca să le poți citi în liniște, fără să fie
          nevoie de un telefon.
        </p>
        <p class="body-text">
          Sunt răspunsurile noastre, din ce vedem la ore în fiecare săptămână, la cele două săli din
          București. Nu sunt singurele răspunsuri bune, iar acolo unde alte școli fac altfel, spunem
          și asta.
        </p>
        <p class="note">Paul și Ana, profesorii IT Bridge School · {{ updated }}</p>
      </div>
      <figure class="plate portrait plate-md">
        <NuxtPicture
          format="webp"
          src="/images/paul-ana.jpg"
          alt="Alexe Vasile Paul și Alexe Ana Iulia, profesorii IT Bridge School"
          width="800"
          height="1200"
          sizes="sm:100vw md:50vw lg:400px"
        />
      </figure>
    </section>

    <hr class="rule" />

    <section class="section" data-reveal>
      <h2 class="kicker">Alege întrebarea ta</h2>
      <GuideList />
    </section>

    <hr class="rule" />

    <section class="section-close" data-reveal>
      <h2 class="block-title">Ai o întrebare care nu e aici?</h2>
      <p class="body-text measure-wide">
        Sună-ne sau scrie-ne. Îți răspundem, iar dacă o mai întreabă și alți părinți, o scriem și
        aici.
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
import { useSeo } from "~/composables/useSeo";
import { useJsonLd } from "~/composables/useJsonLd";
import { GUIDES } from "#shared/guides";
import { SCHOOL_PHONE, SCHOOL_PHONE_HREF } from "#shared/school";
import { monthAndYear, pageSeo, pageUpdated } from "#shared/seo";
import { breadcrumbNode, schoolGraph, webPageNode } from "#shared/structured-data";
import { useRuntimeConfig } from "#imports";

definePageMeta({ layout: "default" });

useReveal();

const seo = pageSeo("/ghid");
useSeo(seo);
const updated = monthAndYear(pageUpdated(seo));

const site = String(useRuntimeConfig().public.siteUrl);
const base = site.replace(/\/$/, "");
useJsonLd([
  ...schoolGraph(site),
  webPageNode(site, seo),
  breadcrumbNode(site, [
    { name: "Acasă", path: "/" },
    { name: "Ghiduri", path: "/ghid" },
  ]),
  {
    "@type": "ItemList",
    "@id": `${base}/ghid#ghiduri`,
    name: "Ghiduri pentru părinți",
    numberOfItems: GUIDES.length,
    itemListElement: GUIDES.map((guide, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: guide.title,
      url: `${base}/ghid/${guide.slug}`,
    })),
  },
]);
</script>

<style scoped>
/* The lede is followed by a second, quieter paragraph here; without a gap the
   two read as one block in two sizes. */
.lede + .body-text {
  margin-top: var(--rhythm-1);
}
</style>
