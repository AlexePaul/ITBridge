<template>
  <div class="page">
    <section class="section-lead" data-intro>
      <!--
        As on the home page and on the courses page: the <h1> is the small line and says what the
        page is in the words a teacher searches; the sentence below keeps the display size.
      -->
      <h1 class="kicker">Atelier gratuit de programare pentru Școala altfel</h1>
      <p class="page-title">O oră de programare pentru clasa ta</p>
      <p class="lede">
        De Școala altfel sau de Săptămâna verde, venim la școala ta și ținem cu elevii un atelier de
        programare, pe calculator. E pentru orice clasă, {{ WORKSHOP_CLASSES }}.
      </p>
      <p class="offer">Atelierul e gratuit, pentru școală și pentru părinți.</p>
      <p class="note">Actualizat: {{ updated }}</p>
      <div class="actions">
        <a href="#cere-un-atelier" class="btn btn-primary">Cere un atelier</a>
        <a
          :href="SCHOOL_WHATSAPP_WORKSHOP_HREF"
          class="btn btn-ghost"
          target="_blank"
          rel="noopener"
          >Scrie-ne pe WhatsApp</a
        >
      </div>
    </section>

    <section class="section" data-reveal>
      <h2 class="kicker">Cum decurge</h2>
      <div class="cols-3" data-reveal-children>
        <div v-for="(step, index) in steps" :key="step.title" class="entry">
          <h3 class="sub-title">
            <span class="marked-num">{{ index + 1 }}.</span> {{ step.title }}
          </h3>
          <p class="body-text">{{ step.body }}</p>
        </div>
      </div>
    </section>

    <section class="section" aria-label="Întrebări frecvente" data-reveal>
      <h2 class="kicker">Bine de știut</h2>
      <div class="cols-2" data-reveal-children>
        <div v-for="entry in faq" :key="entry.question">
          <h3 class="sub-title">{{ entry.question }}</h3>
          <p class="body-text">{{ entry.answer }}</p>
        </div>
      </div>
    </section>

    <section id="cere-un-atelier" class="section split split-start" data-reveal>
      <div>
        <h2 class="block-title">Cere un atelier</h2>

        <div v-if="sent" class="card card-lg card-notice" role="status">
          <p class="body-text">
            Cererea a plecat. Îți răspundem în cel mult 24 de ore, la datele pe care ni le-ai lăsat,
            ca să alegem ziua.
          </p>
          <button type="button" class="btn btn-ghost" @click="composeAnother">
            Trimite încă o cerere
          </button>
        </div>

        <form v-else class="form" novalidate @submit.prevent="onSubmit">
          <!-- As on the contact page: when the request could not leave, the ways that always work. -->
          <div v-if="failure || errorMessage" class="card card-lg card-notice" role="alert">
            <p v-if="failure === 'offline'" class="body-text">
              Nu am putut trimite cererea. Verifică-ți conexiunea și încearcă din nou. Ne găsești și
              la <a :href="SCHOOL_PHONE_HREF" class="link tnum">{{ SCHOOL_PHONE }}</a> sau la
              <a :href="`mailto:${SCHOOL_EMAIL}`" class="link">{{ SCHOOL_EMAIL }}</a
              >.
            </p>
            <p v-else-if="failure === 'unavailable'" class="body-text">
              Nu am putut trimite cererea. Sună-ne la
              <a :href="SCHOOL_PHONE_HREF" class="link tnum">{{ SCHOOL_PHONE }}</a> sau scrie-ne
              direct la <a :href="`mailto:${SCHOOL_EMAIL}`" class="link">{{ SCHOOL_EMAIL }}</a
              >. Răspundem la fel de repede.
            </p>
            <p v-else class="body-text">{{ errorMessage }}</p>
          </div>

          <div class="form-row">
            <div class="field">
              <label for="workshop-name">Numele tău</label>
              <input
                id="workshop-name"
                v-model="form.name"
                class="input"
                type="text"
                name="name"
                autocomplete="name"
                placeholder="ex. Maria Ionescu"
                aria-required="true"
                :aria-invalid="Boolean(errors.name)"
                :aria-describedby="errors.name ? 'workshop-name-error' : undefined"
              />
              <p v-if="errors.name" id="workshop-name-error" class="field-error">
                {{ errors.name }}
              </p>
            </div>
            <div class="field">
              <label for="workshop-reply">Telefon sau email</label>
              <input
                id="workshop-reply"
                v-model="form.reply"
                class="input"
                type="text"
                name="reply"
                autocomplete="tel"
                placeholder="ex. 07xx xxx xxx"
                aria-required="true"
                :aria-invalid="Boolean(errors.reply)"
                :aria-describedby="errors.reply ? 'workshop-reply-error' : undefined"
              />
              <p v-if="errors.reply" id="workshop-reply-error" class="field-error">
                {{ errors.reply }}
              </p>
            </div>
          </div>
          <div class="field">
            <label for="workshop-school">Școala și clasa</label>
            <input
              id="workshop-school"
              v-model="form.school"
              class="input"
              type="text"
              name="school"
              autocomplete="off"
              placeholder="ex. Școala nr. 100, clasa a III-a B"
              aria-required="true"
              :aria-invalid="Boolean(errors.school)"
              :aria-describedby="errors.school ? 'workshop-school-error' : undefined"
            />
            <p v-if="errors.school" id="workshop-school-error" class="field-error">
              {{ errors.school }}
            </p>
          </div>
          <div class="field">
            <label for="workshop-when">În ce săptămână, dacă știi deja</label>
            <input
              id="workshop-when"
              v-model="form.when"
              class="input"
              type="text"
              name="when"
              autocomplete="off"
              placeholder="ex. săptămâna 22–26 martie"
              :aria-invalid="Boolean(errors.when)"
              :aria-describedby="errors.when ? 'workshop-when-error' : undefined"
            />
            <p v-if="errors.when" id="workshop-when-error" class="field-error">
              {{ errors.when }}
            </p>
          </div>
          <div class="field">
            <label for="workshop-notes">Altceva de știut, dacă e cazul</label>
            <textarea
              id="workshop-notes"
              v-model="form.notes"
              class="input"
              rows="3"
              name="notes"
              placeholder="Câți elevi sunt, dacă școala are laborator de informatică…"
              :aria-invalid="Boolean(errors.notes)"
              :aria-describedby="errors.notes ? 'workshop-notes-error' : undefined"
            ></textarea>
            <p v-if="errors.notes" id="workshop-notes-error" class="field-error">
              {{ errors.notes }}
            </p>
          </div>

          <!-- The honeypot, as on the contact page: out of sight, out of the tab order. -->
          <div class="honeypot" aria-hidden="true">
            <label :for="`workshop-${HONEYPOT_FIELD}`">Nu completa acest câmp</label>
            <input
              :id="`workshop-${HONEYPOT_FIELD}`"
              v-model="form[HONEYPOT_FIELD]"
              type="text"
              :name="HONEYPOT_FIELD"
              tabindex="-1"
              autocomplete="off"
            />
          </div>

          <div>
            <button type="submit" class="btn btn-primary" :disabled="loading">
              {{ loading ? "Se trimite…" : "Trimite cererea" }}
            </button>
            <p class="note">
              Îți răspundem în cel mult 24 de ore. Cererea ajunge doar în căsuța noastră de email,
              iar numele elevilor nu ne trebuie:
              <NuxtLink to="/confidentialitate-si-cookies#mesaje" class="link"
                >ce facem cu datele tale</NuxtLink
              >.
            </p>
          </div>
        </form>
      </div>

      <div>
        <h2 class="block-title">Sau direct</h2>
        <div class="stack stack-wide" data-reveal-children>
          <div class="marked">
            <UIcon name="i-lucide-message-circle" class="marker size-4.5" />
            <div>
              <a :href="SCHOOL_WHATSAPP_WORKSHOP_HREF" class="link" target="_blank" rel="noopener"
                >Scrie-ne pe WhatsApp</a
              >
              <p class="note">Mesajul e deja scris, doar îl trimiți</p>
            </div>
          </div>
          <div class="marked">
            <UIcon name="i-lucide-phone" class="marker size-4.5" />
            <div>
              <a :href="SCHOOL_PHONE_HREF" class="link tnum">{{ SCHOOL_PHONE }}</a>
            </div>
          </div>
          <div class="marked">
            <UIcon name="i-lucide-mail" class="marker size-4.5" />
            <div>
              <a :href="`mailto:${SCHOOL_EMAIL}`" class="link">{{ SCHOOL_EMAIL }}</a>
            </div>
          </div>
        </div>
      </div>
    </section>

    <section class="section-close" data-reveal>
      <h2 class="block-title">Ești părinte?</h2>
      <p class="body-text measure-wide">
        Cursurile pentru copii se țin la sălile noastre din {{ WORKSHOP_ROOMS }}.
        {{ FIRST_LESSON_FREE }}
      </p>
      <div class="actions">
        <NuxtLink to="/cursuri" class="btn btn-primary">Vezi cursurile</NuxtLink>
        <NuxtLink to="/contact" class="btn btn-ghost">Contactează-ne</NuxtLink>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { nextTick, reactive, ref } from "vue";
import { useReveal } from "~/composables/useReveal";
import { useSeo } from "~/composables/useSeo";
import { useJsonLd } from "~/composables/useJsonLd";
import { monthAndYear, pageSeo, pageUpdated } from "#shared/seo";
import { breadcrumbNode, schoolGraph, webPageNode, withFaq } from "#shared/structured-data";
import { useRuntimeConfig } from "#imports";
import { FIRST_LESSON_FREE } from "#shared/courses";
import {
  SCHOOL_EMAIL,
  SCHOOL_PHONE,
  SCHOOL_PHONE_HREF,
  SCHOOL_WHATSAPP_WORKSHOP_HREF,
} from "#shared/school";
import {
  HONEYPOT_FIELD,
  contactErrorPayload,
  contactFailureOf,
  type ContactFailure,
  type ContactField,
} from "#shared/contact";
import {
  SCHOOL_PROGRAMMES_UNTIL,
  SCHOOL_PROGRAMMES_YEAR,
  WORKSHOP_CLASSES,
  WORKSHOP_MINUTES,
  WORKSHOP_ROOMS,
  WORKSHOP_SECTORS,
  workshopAsContactMessage,
  workshopFieldErrorsOf,
  workshopFieldOf,
  workshopRequestSchema,
  type WorkshopField,
} from "#shared/workshop";

/**
 * The page a teacher lands on: what the free workshop is, in a screen, and a form of three
 * required boxes. It sends through the contact route — there is one sending path on the site —
 * so the request arrives in the same inbox, under its own subject.
 */
definePageMeta({
  layout: "default",
  title: "Pentru școli",
});

useReveal();

const seo = pageSeo("/pentru-scoli");
const updated = monthAndYear(pageUpdated(seo));

const steps = [
  {
    title: "Ne scrii",
    body: "Prin formularul de mai jos sau pe WhatsApp. Îți răspundem în cel mult 24 de ore.",
  },
  {
    title: "Alegem ziua",
    body:
      "Ne spui săptămâna aleasă de școală și găsim împreună ziua și ora. În anul școlar " +
      `${SCHOOL_PROGRAMMES_YEAR}, Școala altfel și Săptămâna verde se pot ține până pe ` +
      `${SCHOOL_PROGRAMMES_UNTIL}.`,
  },
  {
    title: "Ținem atelierul",
    body:
      `Venim la școală și lucrăm cu elevii o oră de curs, cam ${WORKSHOP_MINUTES} de minute. ` +
      "Fiecare copil pleacă cu ceva făcut de el.",
  },
];

// Shown on the page and carried in the structured data, as on the courses page.
const faq = [
  {
    question: "Cât costă atelierul?",
    answer: "Nimic. Atelierul e gratuit pentru școală, pentru profesor și pentru părinți.",
  },
  {
    question: "Pentru ce clase e atelierul?",
    answer:
      `Pentru orice clasă, ${WORKSHOP_CLASSES}. Potrivim atelierul cu vârsta: cei mici desenează ` +
      "și construiesc pe calculator, iar de la clasa a III-a elevii își fac primul joc în Scratch.",
  },
  {
    question: "Unde se ține atelierul?",
    answer:
      "La școală, în laboratorul de informatică. Dacă școala nu are laborator, scrie-ne oricum " +
      "și căutăm împreună o variantă.",
  },
  {
    question: "La ce școli ajungeți?",
    answer:
      `La școli din ${WORKSHOP_SECTORS}, aproape de sălile noastre din ${WORKSHOP_ROOMS}. ` +
      "Dacă școala ta e în altă zonă din București, întreabă-ne.",
  },
  {
    question: "Cine ține atelierul?",
    answer:
      "Ana și Paul, cei doi profesori ai IT Bridge School, aceiași care țin cursurile de la sală.",
  },
  {
    question: "Ce urmează după atelier?",
    answer:
      "Nimic obligatoriu. Copiii care vor să continue pot veni, cu părinții, la o primă lecție " +
      "gratuită la sala noastră.",
  },
];

const emptyForm = () => ({
  name: "",
  reply: "",
  school: "",
  when: "",
  notes: "",
  [HONEYPOT_FIELD]: "",
});

const form = reactive(emptyForm());
const errors = reactive<Partial<Record<WorkshopField, string>>>({});
const loading = ref(false);
const sent = ref(false);
const errorMessage = ref<string | null>(null);
/** The send failed, and the page answers with the phone and the address rather than a sentence. */
const failure = ref<ContactFailure | null>(null);

const clearErrors = () => {
  for (const field of Object.keys(errors) as WorkshopField[]) delete errors[field];
};

const composeAnother = () => {
  Object.assign(form, emptyForm());
  clearErrors();
  errorMessage.value = null;
  failure.value = null;
  sent.value = false;
};

/** The caret goes to the first field that failed, and its `aria-describedby` reads the reason. */
const focusFirstError = async () => {
  await nextTick();
  document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
};

const onSubmit = async () => {
  if (loading.value) return;

  clearErrors();
  errorMessage.value = null;
  failure.value = null;

  const result = workshopRequestSchema.safeParse({ ...form });
  if (!result.success) {
    Object.assign(errors, workshopFieldErrorsOf(result.error));
    void focusFirstError();
    return;
  }

  loading.value = true;
  try {
    // `$fetch` directly, as on the contact page: our own Nitro route on the same origin, public
    // and unauthenticated, not the NestJS backend the `composables/api/` wrappers speak to.
    await $fetch("/api/contact", { method: "POST", body: workshopAsContactMessage(result.data) });
    sent.value = true;
  } catch (error) {
    const payload = contactErrorPayload(error);
    for (const [field, message] of Object.entries(payload.fieldErrors ?? {})) {
      const own = workshopFieldOf(field as ContactField);
      if (own && message) errors[own] ??= message;
    }
    if (Object.keys(errors).length > 0) void focusFirstError();
    failure.value = contactFailureOf(error);
    errorMessage.value = failure.value ? null : (payload.message ?? null);
  } finally {
    loading.value = false;
  }
};

useSeo(seo);

const site = String(useRuntimeConfig().public.siteUrl);
useJsonLd([
  ...schoolGraph(site),
  withFaq(webPageNode(site, seo), faq),
  breadcrumbNode(site, [
    { name: "Acasă", path: "/" },
    { name: "Pentru școli", path: "/pentru-scoli" },
  ]),
]);
</script>
