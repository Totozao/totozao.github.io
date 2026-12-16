<script setup lang="ts">
import { ROLES } from "~/game/roles";
import type { Player } from "~/game/engine";

const game = useGameStore();

// Which card is on screen is intentionally not persisted: after a reload the
// screen goes back to the player list instead of showing someone's role.
const revealed = ref<Player | null>(null);
const justConfirmed = ref(false);

const remainingPlayers = computed(() => game.players.filter((p) => !game.dealtSeen.includes(p.name)));
const allDone = computed(() => remainingPlayers.value.length === 0);

const reveal = (player: Player) => {
  revealed.value = player;
  justConfirmed.value = false;
};

const confirmSeen = () => {
  if (revealed.value) game.markRoleSeen(revealed.value.name);
  revealed.value = null;
  justConfirmed.value = !allDone.value;
};

const goToGame = () => {
  game.finishDealing();
  navigateTo("/game");
};

const backToSetup = () => {
  game.newGame();
  navigateTo("/");
};

useHead({
  title: "Мафия - Раздача ролей",
  meta: [{ name: "description", content: "Каждый игрок узнаёт свою роль" }],
});
</script>

<template>
  <div class="flex flex-col items-center gap-8 w-full max-w-lg mx-auto py-8 px-4">
    <div class="text-center space-y-2">
      <h1 class="text-3xl font-bold bg-gradient-to-r from-indigo-400 to-purple-400 bg-clip-text text-transparent">
        Раздача ролей
      </h1>
      <p class="text-neutral-400 font-medium">
        {{ allDone ? "Все роли розданы!" : `Осталось: ${remainingPlayers.length} из ${game.players.length}` }}
      </p>
    </div>

    <Transition name="fade" mode="out-in">
      <div
        v-if="revealed"
        key="reveal"
        class="w-full rounded-2xl shadow-2xl overflow-hidden"
      >
        <div
          class="flex flex-col items-center justify-center gap-6 p-10 bg-gradient-to-br text-white min-h-[320px]"
          :class="ROLES[revealed.role ?? 'civilian'].color"
        >
          <p class="text-sm uppercase tracking-[0.3em] text-white/60">{{ revealed.name }}, ваша роль</p>
          <h2 class="text-5xl font-extrabold text-center drop-shadow-lg">{{ ROLES[revealed.role ?? "civilian"].name }}</h2>
          <p class="text-white/80 text-sm text-center">{{ ROLES[revealed.role ?? "civilian"].description }}</p>
          <p class="text-white/60 text-xs text-center">Запомните свою роль и никому не показывайте экран.</p>
          <button
            class="mt-4 rounded-xl border border-white/30 bg-white/10 px-8 py-3 font-semibold text-white hover:bg-white/20 transition-all"
            @click="confirmSeen"
          >
            Понял, передаю устройство
          </button>
        </div>
      </div>

      <div
        v-else-if="justConfirmed"
        key="confirmed"
        class="w-full bg-neutral-900 border border-neutral-800 rounded-2xl p-10 shadow-xl flex flex-col items-center gap-6 min-h-[280px] justify-center"
      >
        <div class="w-16 h-16 rounded-full bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center">
          <span class="text-3xl">✓</span>
        </div>
        <p class="text-neutral-200 font-semibold text-lg text-center">
          Роль получена. Передайте устройство следующему игроку.
        </p>
        <SharedUiButton text="Следующий игрок" class="w-full max-w-xs" @click="justConfirmed = false" />
      </div>

      <div
        v-else-if="!allDone"
        key="select"
        class="w-full bg-neutral-900 border border-neutral-800 rounded-2xl p-6 shadow-xl flex flex-col gap-4"
      >
        <p class="text-neutral-300 font-medium text-center">Кто передо мной?</p>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            v-for="player in remainingPlayers"
            :key="player.name"
            class="rounded-xl border border-neutral-700 bg-neutral-800 px-4 py-3 text-left font-semibold text-neutral-200 hover:border-indigo-500/60 hover:bg-neutral-700 transition-all"
            @click="reveal(player)"
          >
            {{ player.name }}
          </button>
        </div>
      </div>

      <div
        v-else
        key="done"
        class="w-full bg-neutral-900 border border-emerald-500/30 rounded-2xl p-8 shadow-xl flex flex-col items-center gap-6 text-center"
      >
        <h2 class="text-2xl font-bold text-emerald-400">Все роли розданы!</h2>
        <p class="text-neutral-400">Каждый игрок знает свою роль. Передайте устройство ведущему и начните игру.</p>
        <SharedUiButton
          text="Начать игру"
          class="w-full max-w-xs !bg-gradient-to-r !from-rose-600 !to-purple-600 border-none"
          @click="goToGame"
        />
      </div>
    </Transition>

    <div class="flex gap-2 flex-wrap justify-center">
      <div
        v-for="player in game.players"
        :key="player.name"
        class="w-2.5 h-2.5 rounded-full transition-all duration-300"
        :class="game.dealtSeen.includes(player.name) ? 'bg-emerald-400' : 'bg-neutral-700'"
        :title="player.name"
      />
    </div>

    <button class="text-sm text-neutral-500 hover:text-neutral-300" @click="backToSetup">← Вернуться к настройкам</button>
  </div>
</template>
