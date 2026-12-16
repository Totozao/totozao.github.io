<script setup lang="ts">
const game = useGameStore();

const newGame = () => {
  game.newGame();
  navigateTo("/");
};

const abortGame = () => {
  if (confirm("Прервать текущую игру?")) newGame();
};

useHead({
  title: "Мафия - Игра",
  meta: [{ name: "description", content: "Ведение игры в Мафию" }],
});
</script>

<template>
  <div class="flex flex-col items-center gap-8 w-full max-w-lg mx-auto py-8 px-4">
    <template v-if="game.phase === 'gameOver' && game.winner">
      <div class="text-center space-y-4 w-full bg-neutral-900 border border-green-500 rounded-2xl p-6 shadow-[0_0_30px_rgba(34,197,94,0.3)]">
        <h1 class="text-3xl font-bold text-green-400">Игра окончена</h1>
        <p class="text-xl text-neutral-200">{{ game.winner.message }}</p>
        <SharedUiButton text="Новая игра" class="mt-4" @click="newGame" />
      </div>
      <GameRolesPanel start-open />
    </template>

    <template v-else>
      <GameNightPhase v-if="game.phase === 'night'" />
      <GameDayPhase v-else-if="game.phase === 'day'" />
      <GameVotingPhase v-else-if="game.phase === 'voting'" />

      <GameRolesPanel />
      <button class="text-sm text-neutral-500 hover:text-rose-400" @click="abortGame">Прервать игру</button>
    </template>
  </div>
</template>

<style>
.role-card-enter-active {
  transition: opacity 0.25s ease, transform 0.25s ease;
}
.role-card-leave-active {
  transition: opacity 0.2s ease, transform 0.2s ease;
}
.role-card-enter-from {
  opacity: 0;
  transform: translateX(24px);
}
.role-card-leave-to {
  opacity: 0;
  transform: translateX(-24px);
}
</style>
