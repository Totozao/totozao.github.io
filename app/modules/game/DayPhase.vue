<script setup lang="ts">
const game = useGameStore();
const isLogVisible = ref(false);
</script>

<template>
  <div class="w-full flex flex-col gap-6">
    <div class="text-center space-y-2">
      <h1 class="text-3xl font-bold bg-gradient-to-r from-yellow-500 to-orange-400 bg-clip-text text-transparent">
        День {{ game.day }}
      </h1>
      <p class="text-neutral-400 font-medium">Город просыпается. Обсуждение и голосование.</p>
    </div>

    <div class="w-full bg-neutral-900 border border-neutral-800 rounded-2xl p-6 shadow-xl text-center flex flex-col gap-4">
      <h2 class="text-xl font-bold text-neutral-200">Итоги ночи</h2>
      <p v-if="game.lastLog?.deaths.length" class="text-rose-300 font-medium">
        Погибли: {{ game.lastLog.deaths.join(", ") }}
      </p>
      <p v-else class="text-emerald-300 font-medium">Этой ночью никто не погиб.</p>
      <p
        v-if="game.lastLog?.recruitedButDied?.length"
        class="rounded-xl border border-purple-400/30 bg-purple-400/10 px-3 py-2 text-sm text-purple-200"
      >
        {{ game.lastLog.recruitedButDied.join(", ") }} — завербован(а) сектой, но погиб(ла) этой ночью.
        Сообщите, что это была последняя ночь.
      </p>
      <p class="text-neutral-400">Живые игроки: {{ game.alivePlayers.length }}</p>
      <p v-if="game.isFortuneDay" class="text-sm text-purple-300">Сегодня изгнанного может спасти Колесо Фортуны.</p>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-2">
        <SharedUiButton text="Перейти к голосованию" class="w-full" @click="game.startVoting()" />
        <SharedUiButton
          text="Лог прошлой ночи"
          class="w-full !bg-neutral-800 !text-neutral-300 hover:!bg-neutral-700"
          :disabled="!game.lastLog"
          @click="isLogVisible = true"
        />
      </div>
    </div>

    <SharedUiModal :is-modal-visible="isLogVisible">
      <div v-if="game.lastLog" class="relative z-10 flex flex-col gap-5">
        <div class="flex items-start justify-between gap-4">
          <div>
            <p class="text-xs uppercase tracking-[0.3em] text-purple-300/70">История (только для ведущего)</p>
            <h2 class="mt-2 text-2xl font-bold text-neutral-100">Лог прошлой ночи</h2>
          </div>
          <button
            class="rounded-full border border-neutral-700 bg-neutral-800/80 px-3 py-1 text-sm text-neutral-300 hover:border-purple-400/60"
            @click="isLogVisible = false"
          >
            Закрыть
          </button>
        </div>

        <div v-if="game.lastLog.actions.length" class="flex flex-col gap-3">
          <GameNightLogCard v-for="(action, i) in game.lastLog.actions" :key="i" :action="action" />
        </div>
        <p v-else class="rounded-2xl border border-neutral-800 p-5 text-center text-neutral-400">Действий не было.</p>

        <ul class="text-sm text-neutral-300 space-y-1">
          <li>Погибли: {{ game.lastLog.deaths.join(", ") || "никто" }}</li>
          <li v-if="game.lastLog.saved.length">Спасены доктором: {{ game.lastLog.saved.join(", ") }}</li>
          <li v-if="game.lastLog.luckyUsed.length">Везунчик пережил попадание: {{ game.lastLog.luckyUsed.join(", ") }}</li>
          <li v-if="game.lastLog.recruited.length">Завербованы в секту: {{ game.lastLog.recruited.join(", ") }}</li>
          <li v-if="game.lastLog.recruitedButDied?.length">
            Завербованы, но погибли: {{ game.lastLog.recruitedButDied.join(", ") }}
          </li>
        </ul>
      </div>
    </SharedUiModal>
  </div>
</template>
