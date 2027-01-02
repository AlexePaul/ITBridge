<template>
  <footer>
    <hr class="rule" />
    <div class="page section">
      <div class="footer-grid footer-grid-6" data-reveal-children>
        <div>
          <p class="footer-title">IT Bridge School</p>
          <p class="footer-note">
            Școală de IT și programare pentru copii, cu două locații în București. De la primii pași
            pe calculator până la pregătirea pentru Bacalaureat și olimpiade.
          </p>
        </div>
        <div>
          <p class="kicker">Pagini</p>
          <div class="footer-links">
            <NuxtLink to="/cursuri" class="footer-link">Cursuri IT și înscrieri</NuxtLink>
            <NuxtLink to="/ghid" class="footer-link">Ghiduri pentru părinți</NuxtLink>
            <NuxtLink to="/despre-noi" class="footer-link">Despre noi</NuxtLink>
            <NuxtLink to="/pentru-scoli" class="footer-link">Pentru școli</NuxtLink>
            <NuxtLink to="/contact" class="footer-link">Contact</NuxtLink>
          </div>
        </div>
        <div>
          <p class="kicker">Ce învață</p>
          <div class="footer-links">
            <NuxtLink
              v-for="subject in SUBJECTS"
              :key="subject.slug"
              :to="`/cursuri/${subject.slug}`"
              class="footer-link"
            >
              {{ subject.name }}
            </NuxtLink>
          </div>
        </div>
        <div>
          <p class="kicker">Contact</p>
          <div class="footer-links">
            <a :href="SCHOOL_PHONE_HREF" class="footer-link tnum">{{ SCHOOL_PHONE }}</a>
            <a :href="whatsappHref" class="footer-link" target="_blank" rel="noopener"
              >Scrie-ne pe WhatsApp</a
            >
            <a :href="`mailto:${SCHOOL_EMAIL}`" class="footer-link">{{ SCHOOL_EMAIL }}</a>
            <span v-for="hours in SCHOOL_HOURS" :key="hours" class="footer-link tnum">
              {{ hours }}
            </span>
          </div>
        </div>
        <div>
          <p class="kicker">Locații</p>
          <div class="footer-links">
            <NuxtLink
              v-for="location in SCHOOL_LOCATIONS"
              :key="location.slug"
              :to="`/locatii/${location.slug}`"
              class="footer-link"
            >
              {{ location.neighbourhood }}, {{ location.street }}
            </NuxtLink>
          </div>
        </div>
        <div>
          <p class="kicker">Urmărește-ne</p>
          <div class="stack-row">
            <a
              v-for="network in socialNetworks"
              :key="network.label"
              :href="network.url"
              class="social"
              target="_blank"
              rel="noopener"
              :aria-label="network.label"
            >
              <span aria-hidden="true" v-html="network.icon"></span>
            </a>
          </div>
        </div>
      </div>
      <hr class="rule rule-loose" />
      <p class="colophon tnum">
        © {{ new Date().getFullYear() }} IT Bridge School. Toate drepturile rezervate. &nbsp;·&nbsp;
        {{ locationLine }}
        <NuxtLink to="/confidentialitate-si-cookies" class="colophon-link"
          >Confidențialitate și cookie-uri</NuxtLink
        >
      </p>
    </div>
  </footer>
</template>

<script setup lang="ts">
import { computed } from "vue";
import tiktokSvg from "~/assets/icons/tiktok.svg?raw";
import facebookSvg from "~/assets/icons/facebook.svg?raw";
import instagramSvg from "~/assets/icons/instagram.svg?raw";
import {
  SCHOOL_EMAIL,
  SCHOOL_HOURS,
  SCHOOL_LOCATIONS,
  SCHOOL_PHONE,
  SCHOOL_PHONE_HREF,
  SCHOOL_SOCIAL,
} from "#shared/school";
import { SUBJECTS } from "#shared/subjects";

// Inject fill=currentColor and make the svg scale to the wrapper
const svgWithCurrentColor = (svg: string) =>
  svg.replace(
    "<svg",
    '<svg fill="currentColor" width="100%" height="100%" style="width:100%;height:100%;display:block"'
  );

const socialNetworks = [
  // The label is the link's whole name — the icon is decorative — so it says
  // whose profile opens, not only which network.
  {
    label: "IT Bridge School pe Instagram",
    url: SCHOOL_SOCIAL.instagram,
    icon: svgWithCurrentColor(instagramSvg),
  },
  {
    label: "IT Bridge School pe Facebook",
    url: SCHOOL_SOCIAL.facebook,
    icon: svgWithCurrentColor(facebookSvg),
  },
  {
    label: "IT Bridge School pe TikTok",
    url: SCHOOL_SOCIAL.tiktok,
    icon: svgWithCurrentColor(tiktokSvg),
  },
];

const whatsappHref = useWhatsappSchool();

const locationLine = computed(() =>
  SCHOOL_LOCATIONS.map((location) => `${location.name}, ${location.street}`).join(" · ")
);
</script>
