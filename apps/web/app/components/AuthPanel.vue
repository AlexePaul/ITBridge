<template>
  <div class="page">
    <section class="section-lead" data-reveal>
      <div class="auth-panel">
        <h1 class="auth-title">Bine ai revenit</h1>

        <div v-if="errorMessage" class="card card-lg card-accent" role="alert">
          <p class="body-text">{{ errorMessage }}</p>
        </div>

        <form class="form" novalidate @submit.prevent="onSubmit">
          <div class="field">
            <label for="auth-username">Utilizator</label>
            <input
              id="auth-username"
              v-model="form.username"
              class="input"
              type="text"
              autocomplete="username"
              autocapitalize="none"
              placeholder="Numele tău de utilizator"
            />
            <p v-if="errors.username" class="field-error">{{ errors.username }}</p>
          </div>
          <div class="field">
            <label for="auth-password">Parolă</label>
            <input
              id="auth-password"
              v-model="form.password"
              class="input"
              type="password"
              autocomplete="current-password"
            />
            <p v-if="errors.password" class="field-error">{{ errors.password }}</p>
          </div>

          <label class="checkbox">
            <input v-model="form.remember" type="checkbox" />
            Ține-mă minte
          </label>
          <button type="submit" class="btn btn-primary btn-block" :disabled="loading">
            {{ loading ? "Se procesează…" : "Autentifică-te" }}
          </button>
        </form>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { reactive, watch } from "vue";
import type * as z from "zod";
import { loginSchema } from "~/composables/useAuthForms";
import { useReveal } from "~/composables/useReveal";

defineProps<{
  loading?: boolean;
  errorMessage?: string | null;
}>();

export interface LoginSubmitPayload {
  username: string;
  password: string;
  remember: boolean;
}

const emit = defineEmits<{ login: [payload: LoginSubmitPayload] }>();

useReveal();

type FieldName = keyof z.infer<typeof loginSchema>;

const form = reactive({
  username: "",
  password: "",
  // The installed app is the office's own phone, and iOS drops session cookies when it closes: a
  // tapped notification would ask for the password every time.
  remember: useAppHost(),
});

const errors = reactive<Partial<Record<FieldName, string>>>({});

// A message goes when its field changes, not at the next submit: "…este obligatoriu" under a field
// the reader has since filled in reads as the form not having noticed.
watch(
  () => ({ ...form }),
  (now, before) => {
    for (const key of Object.keys(errors) as FieldName[]) {
      if (now[key] !== before[key]) errors[key] = undefined;
    }
  }
);

const onSubmit = () => {
  for (const key of Object.keys(errors) as FieldName[]) {
    errors[key] = undefined;
  }

  const result = loginSchema.safeParse(form);

  if (!result.success) {
    for (const issue of result.error.issues) {
      const field = issue.path[0] as FieldName;
      errors[field] ??= issue.message;
    }
    return;
  }

  emit("login", { ...result.data, remember: form.remember });
};
</script>
