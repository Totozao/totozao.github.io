<script setup lang="ts">
import { ROLES } from "~/game/roles";
import { targetCountFor, type NightStep } from "~/game/engine";

/** Form for one night step. Re-created (via :key) for every step, so local state resets. */
const { step } = defineProps<{ step: NightStep }>();

const game = useGameStore();
const toast = useToast();

const role = computed(() => ROLES[step.role]);
const identified = ref<string[]>(Array(step.identifyCount).fill(""));
/** Holders of this role (incl. ones being identified) who were all recruited by the sect tonight. */
const recruitedHolders = computed(() => {
  const holders = [...game.currentHolders.map((p) => p.name), ...identified.value.filter(Boolean)];
  return holders.length && holders.every((name) => game.recruitedTonight.includes(name)) ? holders : [];
});
const targetCount = computed(() =>
  step.act && recruitedHolders.value.length === 0 ? targetCountFor(step.role, game.config) : 0,
);
const targets = ref<string[]>(Array(targetCount.value).fill(""));

const toOptions = (names: string[]) => names.map((name) => ({ label: name, value: name }));
const others = (list: string[], index: number) => new Set(list.filter((name, i) => name && i !== index));

const identifyOptions = (index: number) => {
  const taken = others(identified.value, index);
  return toOptions(game.alivePlayers.filter((p) => p.role === null && !taken.has(p.name)).map((p) => p.name));
};

const actorNames = computed(() => new Set([...game.currentActors.map((p) => p.name), ...identified.value.filter(Boolean)]));

const healBlocked = computed(() => (step.role === "doctor" && step.act ? game.doctorBlockedTarget : null));

const targetOptions = (index: number) => {
  const taken = others(targets.value, index);
  return toOptions(
    game.alivePlayers
      .filter((p) => !actorNames.value.has(p.name) && !taken.has(p.name) && p.name !== healBlocked.value)
      .map((p) => p.name),
  );
};

const identificationDone = computed(() => identified.value.every(Boolean));
const canSubmit = computed(() => identificationDone.value && targets.value.every(Boolean));
const actorsDead = computed(
  () => step.act && step.identifyCount === 0 && game.night > 0 && game.currentHolders.length === 0,
);
const actorsText = computed(() => game.currentActors.map((p) => p.name).join(", "));

const submit = (skip = false) => {
  try {
    const feedback = game.submitStep({
      identified: identified.value,
      targets: skip ? [] : targets.value,
    });
    if (feedback) toast[feedback.tone](feedback.message, feedback.title, 5000);
  } catch (error) {
    toast.warning(error instanceof Error ? error.message : "Не удалось выполнить действие");
  }
};
</script>

<template>
  <div class="flex flex-col gap-4">
    <p v-if="step.act && actorsText" class="w-full rounded-xl border border-emerald-400/20 bg-emerald-400/10 px-3 py-1 text-sm font-medium text-emerald-200">
      {{ step.role === "mafia" ? `Мафия действует командой: ${actorsText}` : `Ходит ${actorsText}` }}.
      Себя выбрать нельзя.
    </p>
    <p v-if="healBlocked" class="w-full rounded-xl border border-sky-400/20 bg-sky-400/10 px-3 py-1 text-sm font-medium text-sky-200">
      {{ healBlocked }} лечили прошлой ночью — две ночи подряд лечить одного игрока нельзя.
    </p>
    <p
      v-if="step.act && recruitedHolders.length"
      class="w-full rounded-xl border border-purple-400/30 bg-purple-400/10 px-3 py-1 text-sm font-medium text-purple-200"
    >
      {{ recruitedHolders.join(", ") }} завербован(а) в секту этой ночью — пропускает ход.
    </p>
    <p v-if="actorsDead" class="w-full rounded-xl border border-amber-400/30 bg-amber-400/10 px-3 py-1 text-sm font-medium text-amber-300">
      Игрок с этой ролью выбыл — выбор ни на что не влияет. Разыграйте ход для вида.
    </p>

    <div v-if="step.identifyCount > 0" class="flex flex-col gap-3">
      <p class="text-sm text-neutral-400">Кто играет роль «{{ role.name }}»?</p>
      <SharedUiDropDown
        v-for="(_, index) in identified"
        :key="`identify-${index}`"
        v-model="identified[index]"
        :label="step.identifyCount > 1 ? `${role.name} ${index + 1}` : role.name"
        :options="identifyOptions(index)"
      />
    </div>

    <div v-if="targetCount > 0" class="flex flex-col gap-3">
      <p class="text-sm text-neutral-400">{{ role.prompt }}</p>
      <p v-if="step.role === 'maniac' && targetCount > 1" class="text-sm text-purple-300">
        Маньяк выбирает двух игроков — Колесо Фортуны решит, на кого он нападёт.
      </p>
      <SharedUiDropDown
        v-for="(_, index) in targets"
        :key="`target-${index}`"
        v-model="targets[index]"
        :label="targetCount > 1 ? `Цель ${index + 1}` : 'Цель'"
        :options="targetOptions(index)"
      />
    </div>

    <div class="flex flex-col sm:flex-row gap-3 pt-2">
      <SharedUiButton
        class="w-full"
        :text="targetCount > 0 ? 'Подтвердить' : 'Далее'"
        :disabled="!canSubmit"
        @click="submit()"
      />
      <SharedUiButton
        v-if="targetCount > 0"
        class="w-full !bg-neutral-800 !text-neutral-400"
        :text="step.role === 'sectarian' ? 'Не выбирать цель' : 'Пропустить ход'"
        :disabled="!identificationDone"
        @click="submit(true)"
      />
    </div>
    <button
      v-if="step.identifyCount > 0"
      class="text-sm text-neutral-500 hover:text-neutral-300 self-center"
      @click="game.dropCurrentRole()"
    >
      Этой роли нет в игре
    </button>
  </div>
</template>
