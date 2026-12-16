<script setup lang="ts">
const game = useGameStore();
const toast = useToast();

const finish = () => {
  const result = game.finishVoting();
  if (result.kind === "none") toast.info("Голосов нет. Никто не изгнан.");
  else if (result.kind === "tie") toast.info("Ничья. Никто не изгнан.");
  else if (result.kind === "kicked") toast.error(`Игрок ${result.target} изгнан голосованием!`);
};

const addVote = (name: string) => {
  if (!game.changeVote(name, 1)) toast.warning("Голосов не может быть больше, чем живых игроков.");
};

const skip = () => {
  game.skipVoting();
  toast.info("Голосование пропущено. Никто не изгнан.");
};

const onWheelDone = () => {
  const result = game.applyWheel();
  if (!result) return;
  if (result.saved) {
    toast.success(`Колесо Фортуны спасло игрока ${result.target}! Никто не изгнан.`, "Колесо Фортуны", 6000);
  } else {
    toast.info(`Колесо выбрало ${result.chosen}. ${result.target} изгнан голосованием.`, "Колесо Фортуны", 6000);
  }
};
</script>

<template>
  <GameFortuneWheel
    v-if="game.wheel"
    :candidates="game.alivePlayers.map((p) => p.name)"
    :chosen="game.wheel.chosen"
    @done="onWheelDone"
  />

  <div v-else class="w-full flex flex-col gap-6">
    <div class="text-center space-y-2">
      <h1 class="text-3xl font-bold text-red-500">Голосование — день {{ game.day }}</h1>
      <p class="text-neutral-400 font-medium">Выберите, кого изгнать</p>
      <p class="text-sm" :class="game.votesLeft === 0 ? 'text-amber-300' : 'text-neutral-500'">
        Голосов: {{ game.totalVotes }} из {{ game.alivePlayers.length }}
      </p>
    </div>

    <div class="w-full bg-neutral-900 border border-neutral-800 rounded-2xl p-6 shadow-xl flex flex-col gap-4">
      <div
        v-for="player in game.alivePlayers"
        :key="player.name"
        class="flex justify-between items-center bg-neutral-800 p-3 rounded-xl"
      >
        <span class="text-neutral-200 font-medium">{{ player.name }}</span>
        <div class="flex items-center gap-3">
          <SharedUiButton
            text="−"
            class="!py-1 !px-3 text-sm"
            :disabled="!game.votes[player.name]"
            @click="game.changeVote(player.name, -1)"
          />
          <span class="text-rose-400 font-bold text-lg w-6 text-center">{{ game.votes[player.name] ?? 0 }}</span>
          <SharedUiButton
            text="+"
            class="!py-1 !px-3 text-sm"
            :disabled="game.votesLeft === 0"
            @click="addVote(player.name)"
          />
        </div>
      </div>

      <div class="pt-4 border-t border-neutral-800 flex flex-col gap-3">
        <SharedUiButton text="Завершить голосование" class="w-full !bg-rose-600" @click="finish" />
        <SharedUiButton text="Пропустить голосование" class="w-full !bg-neutral-700" @click="skip" />
      </div>
    </div>
  </div>
</template>
