<script setup lang="ts">
import { ROLES } from "~/game/roles";

const game = useGameStore();
const toast = useToast();

const onWheelDone = () => {
  const victim = game.finishNightWheel();
  if (victim) toast.error(`Маньяк нападает на игрока ${victim}`, "Колесо Фортуны", 6000);
};

const finishEarly = () => {
  const remaining = game.steps.length - game.stepIndex;
  if (remaining > 0 && !confirm(`Завершить ночь? Оставшиеся ходы (${remaining}) будут пропущены.`)) return;
  game.finishNight();
};
</script>

<template>
  <div class="w-full flex flex-col gap-6">
    <div class="text-center space-y-2">
      <h1 class="text-3xl font-bold bg-gradient-to-r from-blue-500 to-indigo-400 bg-clip-text text-transparent">
        {{ game.night === 0 ? "Первая ночь" : `Ночь ${game.night + 1}` }}
      </h1>
      <p class="text-neutral-400 font-medium">
        {{ game.night === 0 && game.mode === "manual" ? "Ведущий знакомится с ролями..." : "Просыпаются ночные жители..." }}
      </p>
    </div>

    <GameFortuneWheel
      v-if="game.nightWheel"
      :candidates="game.nightWheel.candidates"
      :chosen="game.nightWheel.chosen"
      @done="onWheelDone"
    />

    <div v-else class="w-full bg-neutral-900 border border-neutral-800 rounded-2xl p-6 shadow-xl relative overflow-hidden">
      <div class="absolute inset-0 bg-gradient-to-br from-blue-500/10 via-indigo-500/5 to-purple-500/10 pointer-events-none" />

      <Transition name="role-card" mode="out-in">
        <div v-if="game.currentStep" :key="`${game.night}-${game.stepIndex}`" class="flex flex-col gap-6 relative z-10">
          <div class="flex items-start justify-between gap-4">
            <div class="space-y-1">
              <p class="text-xs uppercase tracking-[0.3em] text-blue-300/70">
                {{ game.currentStep.act ? "Текущий ход" : "Знакомство" }}
              </p>
              <h2 class="text-2xl font-bold text-neutral-100">{{ ROLES[game.currentStep.role].name }}</h2>
            </div>
            <span class="rounded-full border border-blue-400/20 bg-blue-400/10 px-3 py-1 text-sm font-semibold text-blue-200">
              {{ game.stepIndex + 1 }}/{{ game.steps.length }}
            </span>
          </div>

          <GameNightStepForm
            :key="`${game.night}-${game.stepIndex}-${game.currentStep.identifyCount}`" :step="game.currentStep" />
        </div>

        <div v-else class="relative z-10 text-center text-neutral-400">Нет активных ролей этой ночью.</div>
      </Transition>
    </div>

    <SharedUiButton
      v-if="!game.nightWheel"
      class="w-full !bg-neutral-800 !text-neutral-300 hover:!bg-neutral-700"
      text="Завершить ночь"
      @click="finishEarly"
    />
  </div>
</template>
