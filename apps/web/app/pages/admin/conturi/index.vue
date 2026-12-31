<template>
  <AdminPage title="Conturi și profesori" back-to="/admin/setari">
    <template #actions>
      <UButton icon="i-lucide-plus" class="min-h-11" @click="openForm(null)">Profesor nou</UButton>
    </template>

    <AdminLoading v-if="loading" />
    <AdminError v-else-if="loadError" :message="loadError" @retry="load" />

    <template v-else>
      <ul
        class="divide-y divide-default overflow-hidden rounded-lg border border-default bg-default"
      >
        <li v-for="person in people" :key="person.id">
          <button
            type="button"
            class="flex min-h-16 w-full items-center gap-4 px-4 py-3 text-left transition-colors hover:bg-elevated"
            @click="openForm(person)"
          >
            <span class="min-w-0 flex-1">
              <span class="block truncate font-medium">{{ accountName(person) }}</span>
              <span class="block truncate text-sm text-muted"
                >Intră în cont cu „{{ person.username }}”</span
              >
            </span>
            <UBadge :color="isAdmin(person.role) ? 'primary' : 'neutral'" variant="subtle">{{
              isAdmin(person.role) ? "Admin" : "Profesor"
            }}</UBadge>
            <UIcon name="i-lucide-pencil" class="size-5 shrink-0 text-muted" />
          </button>
        </li>
      </ul>
      <p class="text-sm text-muted">
        Un profesor poate face tot ce faci tu, în afară de conturi. Notificările despre prezență
        ajung la cine ține ora, după ce le pornește pe telefonul propriu, din „Azi”.
      </p>

      <section v-if="activeGroups.length > 0" class="space-y-3" aria-labelledby="groups-heading">
        <h2 id="groups-heading" class="text-lg font-semibold">Cine ține fiecare grupă</h2>
        <ul
          class="divide-y divide-default overflow-hidden rounded-lg border border-default bg-default"
        >
          <li
            v-for="group in activeGroups"
            :key="group.id"
            class="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3"
          >
            <span class="min-w-40 flex-1">
              <span class="block truncate font-medium">{{ group.name }}</span>
              <span class="block text-sm text-muted"
                >{{ getWeekdayName(group.weekday) }}, {{ formatTime(group.startTime) }}</span
              >
            </span>
            <AdminTeacherSelect
              :model-value="group.teacher?.id ?? null"
              :people="people"
              nobody="Fără profesor"
              class="sm:w-56"
              :aria-label="`Profesorul grupei ${group.name}, ${getWeekdayName(group.weekday)} ${formatTime(group.startTime)}`"
              :disabled="savingGroupId === group.id"
              @update:model-value="(teacherId) => assign(group, teacherId)"
            />
          </li>
        </ul>
        <p class="text-sm text-muted">
          Pentru o singură oră, alege pe altcineva din
          <ULink to="/admin/orar" class="text-primary underline">Orar</ULink>.
        </p>
      </section>
    </template>

    <AdminConfirmModal
      v-model:open="formOpen"
      :title="editing ? accountName(editing) : 'Profesor nou'"
      :confirm-label="editing ? 'Salvează' : 'Creează contul'"
      :loading="saving"
      @confirm="save"
    >
      <template #body>
        <form class="space-y-4" novalidate @submit.prevent="save">
          <UFormField label="Numele" :error="problems.name">
            <UInput v-model="form.name" placeholder="Ana" size="lg" class="w-full" />
          </UFormField>
          <UFormField
            label="Utilizator"
            help="Cu el intră în cont. Fără spații."
            :error="problems.username"
          >
            <UInput
              v-model="form.username"
              autocomplete="off"
              autocapitalize="none"
              size="lg"
              class="w-full"
            />
          </UFormField>
          <!-- Shown as it is typed: the admin has to pass it on. -->
          <UFormField
            v-if="!editing || !isAdmin(editing.role)"
            :label="editing ? 'Parolă nouă' : 'Parola'"
            :help="
              editing
                ? 'Las-o goală ca să rămână cea de acum. Una nouă închide contul pe toate dispozitivele.'
                : `Cel puțin ${MIN_PASSWORD_LENGTH} caractere. Și-o poate schimba din „Parola și dispozitivele”.`
            "
            :error="problems.password"
          >
            <UInput
              v-model="form.password"
              autocomplete="off"
              autocapitalize="none"
              spellcheck="false"
              size="lg"
              class="w-full"
            />
          </UFormField>
          <!-- Enter saves; the visible button is the window's own. -->
          <button type="submit" class="hidden" />
        </form>
        <UButton
          v-if="editing && !isAdmin(editing.role)"
          color="error"
          variant="ghost"
          icon="i-lucide-trash-2"
          class="mt-4 min-h-11"
          @click="askRemove"
        >
          Închide contul
        </UButton>
      </template>
    </AdminConfirmModal>

    <AdminConfirmModal
      v-model:open="removeOpen"
      title="Închizi contul?"
      confirm-label="Închide contul"
      danger
      :loading="saving"
      @confirm="remove"
    >
      <template #body>
        <p v-if="editing">
          {{ accountName(editing) }} nu mai poate intra în aplicație, iar grupele rămân fără
          profesor. Prezențele făcute se păstrează.
        </p>
      </template>
    </AdminConfirmModal>
  </AdminPage>
</template>

<script setup lang="ts">
import { useGroupsApi } from "~/composables/api/useGroupsApi";
import { useUsersApi } from "~/composables/api/useUsersApi";
import { apiErrorCode, apiErrorMessage } from "~/composables/useApiError";
import { MIN_PASSWORD_LENGTH } from "~/composables/useAuthForms";
import { byMainLocation } from "~/composables/useMainLocation";
import { useNotifications } from "~/composables/useNotifications";
import {
  accountName,
  accountProblems,
  isAdmin,
  type AccountField,
} from "~/composables/useTeachers";
import { formatTime, getWeekdayName } from "~/composables/useUtils";
import type { Group } from "~/types/group.types";
import type { User } from "~/types/user.types";

/** Who signs in, and who teaches what. The admin's alone: a teacher does everything but this. */
definePageMeta({
  layout: "dashboard" as any,
  middleware: "admin-check" as any,
  title: "Conturi și profesori",
  adminOnly: true,
});

const usersApi = useUsersApi();
const groupsApi = useGroupsApi();
const { success, error } = useNotifications();

const loading = ref(true);
const loadError = ref<string | null>(null);
const people = ref<User[]>([]);
const groups = ref<Group[]>([]);
const activeGroups = computed(() => byMainLocation(groups.value.filter((group) => group.isActive)));

const fetchAll = async () => {
  [people.value, groups.value] = await Promise.all([
    usersApi.fetchUsers(),
    groupsApi.fetchGroups(),
  ]);
};

const load = async () => {
  loading.value = true;
  loadError.value = null;
  try {
    await fetchAll();
  } catch (err: unknown) {
    loadError.value = apiErrorMessage(err, "Nu am putut încărca conturile.");
  } finally {
    loading.value = false;
  }
};

const formOpen = ref(false);
const removeOpen = ref(false);
const saving = ref(false);
const editing = ref<User | null>(null);
const form = reactive({ name: "", username: "", password: "" });
const problems = ref<Partial<Record<AccountField, string>>>({});

const openForm = (person: User | null) => {
  editing.value = person;
  Object.assign(form, { name: person?.name ?? "", username: person?.username ?? "", password: "" });
  problems.value = {};
  formOpen.value = true;
};

const save = async () => {
  problems.value = accountProblems(form, editing.value !== null);
  if (saving.value || Object.keys(problems.value).length > 0) return;
  saving.value = true;
  try {
    const name = form.name.trim();
    if (editing.value) {
      await usersApi.updateAccount(editing.value.id, {
        name,
        username: form.username.trim(),
        password: form.password || undefined,
      });
      success("Contul a fost salvat.");
    } else {
      await usersApi.createTeacher({
        name,
        username: form.username.trim(),
        password: form.password,
      });
      success("Contul e gata.", `${name} poate intra acum în aplicație.`);
    }
    formOpen.value = false;
    await reload();
  } catch (err: unknown) {
    if (apiErrorCode(err) === "USERNAME_TAKEN") problems.value = { username: apiErrorMessage(err) };
    else error("Nu am putut salva contul", apiErrorMessage(err));
  } finally {
    saving.value = false;
  }
};

const askRemove = () => {
  formOpen.value = false;
  removeOpen.value = true;
};
const remove = async () => {
  if (!editing.value) return;
  saving.value = true;
  try {
    await usersApi.removeTeacher(editing.value.id);
    success("Contul a fost închis.");
    removeOpen.value = false;
    await reload();
  } catch (err: unknown) {
    error("Nu am putut închide contul", apiErrorMessage(err));
  } finally {
    saving.value = false;
  }
};

/** After a change, without the page flashing empty; a failed read leaves what is on screen. */
const reload = async () => {
  try {
    await fetchAll();
  } catch (err: unknown) {
    error("Nu am putut reîncărca lista", apiErrorMessage(err));
  }
};

const savingGroupId = ref<number | null>(null);
const assign = async (group: Group, teacherId: number | null | undefined) => {
  if (teacherId === undefined) return;
  savingGroupId.value = group.id;
  try {
    const updated = await groupsApi.updateGroup(String(group.id), { teacherId });
    group.teacher = updated.teacher;
    success(
      group.name,
      updated.teacher ? `O ține ${accountName(updated.teacher)}.` : "A rămas fără profesor."
    );
  } catch (err: unknown) {
    error("Nu am putut schimba profesorul", apiErrorMessage(err));
  } finally {
    savingGroupId.value = null;
  }
};

onMounted(load);
</script>
