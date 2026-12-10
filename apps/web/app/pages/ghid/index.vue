<template>
  <div class="page">
    <section class="section-lead" data-intro>
      <span class="kicker">Ghiduri</span>
      <h1 class="page-title">Ghiduri pentru părinți: programare și informatică pentru copii</h1>
      <p class="lede">
        Întrebările pe care le auzim cel mai des la telefon, înainte de orice înscriere, cu
        răspunsul în primul paragraf. Sunt răspunsurile noastre, din ce vedem la ore, la cele două
        săli din București.
      </p>
      <p class="note">Actualizat: {{ updated }}</p>
    </section>

    <hr class="rule" />

    <section class="section" data-reveal>
      <h2 class="kicker">Toate ghidurile</h2>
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
