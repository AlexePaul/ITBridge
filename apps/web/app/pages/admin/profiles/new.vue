<template>
  <AdminPage title="Familie nouă" back-to="/admin/profiles">
    <UForm :schema="schema" :state="state" class="space-y-4" @submit="save" @error="showFirstError">
      <UCard>
        <AdminParentFields v-model="state.main" name="main" title="Părinte" required />
      </UCard>

      <UCard>
        <AdminParentFields
          v-model="state.second"
          name="second"
          title="Celălalt părinte"
          hint="Opțional, ca să ai pe cine suna."
        />
      </UCard>
      <AdminReceivers v-model="state.receivers" :main="state.main" :second="state.second" />

      <UCard v-for="(child, index) in state.children" :key="index">
        <template #header>
          <div class="flex items-center justify-between gap-3">
            <h2 class="font-semibold">
              {{ state.children.length > 1 ? `Copilul ${index + 1}` : "Copil" }}
            </h2>
            <UButton
              color="neutral"
              variant="ghost"
              icon="i-lucide-x"
              class="min-h-11 min-w-11 justify-center"
              :aria-label="`Scoate copilul ${index + 1} din formular`"
              @click="state.children.splice(index, 1)"
            />
          </div>
        </template>
        <AdminChildFields
          v-model="state.children[index]!"
          :groups="groups"
          :name="`children.${index}`"
          :number="index + 1"
        />
      </UCard>

      <UButton variant="soft" icon="i-lucide-plus" class="min-h-11" @click="addChild">
        {{ state.children.length > 0 ? "Încă un copil" : "Adaugă un copil" }}
      </UButton>

      <UCard>
        <UFormField
          name="address"
          label="Adresa"
          hint="opțional; pe factură merge cea din SmartBill"
        >
          <UInput v-model="state.address" autocomplete="off" class="w-full" />
        </UFormField>
      </UCard>

      <AdminFormActions
        submit-label="Salvează familia"
        cancel-to="/admin/profiles"
        :loading="saving"
      />
    </UForm>
  </AdminPage>
</template>

<script setup lang="ts">
import * as z from "zod";
import { useGroupsApi } from "~/composables/api/useGroupsApi";
import { useProfileApi } from "~/composables/api/useProfileApi";
import { apiErrorMessage } from "~/composables/useApiError";
import {
  ageWarning,
  childSchema,
  emptyChild,
  useChildSignup,
  type ChildForm,
} from "~/composables/useChildSignup";
import {
  emptyParent,
  familyPayload,
  invoicedParentHasName,
  mainParentSchema,
  receiversSchema,
  sameReceiver,
  otherRelation,
  secondParentSchema,
} from "~/composables/useFamilyForm";
import { showFirstError } from "~/composables/useFormErrors";
import { useNotifications } from "~/composables/useNotifications";
import type { Group } from "~/types/group.types";

/**
 * A family, typed once: the parents, the children, and the group each one joins. It used to be
 * three screens — a profile, then a child, then the group's own page.
 */
definePageMeta({
  layout: "dashboard" as any,
  middleware: "admin-check" as any,
  title: "Familie nouă",
});

const profileApi = useProfileApi();
const groupsApi = useGroupsApi();
const { signUp } = useChildSignup();
const { success, error } = useNotifications();

const groups = ref<Group[]>([]);
const saving = ref(false);

const schema = z
  .object({
    main: mainParentSchema,
    second: secondParentSchema,
    children: z.array(childSchema),
    address: z.string(),
    receivers: receiversSchema,
  })
  .refine(invoicedParentHasName, {
    message: "Scrie și numele, fiindcă factura e pe numele lui",
    path: ["second", "lastName"],
  });

const state = reactive({
  main: emptyParent("mother"),
  second: emptyParent("father"),
  receivers: sameReceiver(),
  children: [emptyChild()] as ChildForm[],
  address: "",
});

// The other parent is whoever the first one is not, until somebody says otherwise.
watch(
  () => state.main.relation,
  (relation) => {
    if (relation && state.second.relation === relation)
      state.second.relation = otherRelation(relation);
  }
);

// A child nearly always has the parent's name; it follows while it is typed, until it is changed.
watch(
  () => state.main.lastName,
  (name, before) => {
    for (const child of state.children) if (child.lastName === before) child.lastName = name;
  }
);

// So does the other parent, once there is one: an untouched section stays empty and saves nothing.
watch(
  () => state.second.firstName,
  (name) => {
    if (name.trim() && !state.second.lastName) state.second.lastName = state.main.lastName;
  }
);

const addChild = () => {
  state.children.push(emptyChild(state.main.lastName));
};

onMounted(async () => {
  try {
    groups.value = await groupsApi.fetchGroups();
  } catch (err: unknown) {
    error(apiErrorMessage(err, "Nu am putut încărca grupele. Familia se poate salva și fără."));
  }
});

async function save() {
  saving.value = true;
  try {
    const family = await profileApi.createProfile(
      familyPayload(state.main, state.second, state.address, state.receivers)
    );
    const problems: string[] = [];
    for (const child of state.children) {
      let created = false;
      try {
        await signUp(family.id, child, {
          warned: !!ageWarning(
            child,
            groups.value.find((group) => group.id === child.groupId)
          ),
          onCreated: () => (created = true),
        });
      } catch (err: unknown) {
        const what = created ? "nu e în grupă" : "nu s-a salvat";
        problems.push(`${child.firstName} ${what}: ${apiErrorMessage(err)}`);
      }
    }
    // The family is on file either way, so the page that shows it is where the rest gets finished.
    if (problems.length > 0)
      error("Familia e salvată, dar mai e ceva de făcut", problems.join(" "));
    else success("Familia a fost salvată.");
    await navigateTo(`/admin/profiles/${family.id}`);
  } catch (err: unknown) {
    error(apiErrorMessage(err, "Nu am putut salva familia."));
  } finally {
    saving.value = false;
  }
}
</script>
