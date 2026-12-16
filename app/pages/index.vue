<script setup lang="ts">
import { MIN_PLAYERS } from "~/game/engine";
import { ROLES } from "~/game/roles";

const game = useGameStore();
const toast = useToast();

const isAddPlayerModalVisible = ref(false);
const toggleableRoles = Object.values(ROLES).filter((role) => role.toggleable);

const restorableLastCircle = computed(() => {
  const inRoster = new Set(game.roster.map((name) => name.toLowerCase()));
  return game.lastCircle.filter((name) => !inRoster.has(name.toLowerCase()));
});

const errorMessage = (error: unknown, fallback: string) => (error instanceof Error ? error.message : fallback);

const handleAddPlayer = (playerName: string) => {
  try {
    const name = game.addPlayer(playerName);
    isAddPlayerModalVisible.value = false;
    toast.success(`Игрок ${name} добавлен`);
  } catch (error) {
    toast.error(errorMessage(error, "Ошибка при добавлении игрока"));
  }
};

const handleRemovePlayer = (playerName: string) => {
  game.removePlayer(playerName);
  toast.success(`Игрок ${playerName} удалён`);
};

const restorePlayers = (names: string[]) => {
  const restored = names.filter((name) => {
    try {
      game.addPlayer(name);
      return true;
    } catch {
      return false;
    }
  });
  if (restored.length) toast.success(`Восстановлено игроков: ${restored.length}`);
};

const start = (kind: "manual" | "dealt") => {
  try {
    if (kind === "manual") game.startManualGame();
    else game.startDealtGame();
    navigateTo(kind === "manual" ? "/game" : "/players-choose");
  } catch (error) {
    toast.warning(errorMessage(error, "Не удалось начать игру"));
  }
};

useHead({
  title: "Мафия - Настройка игры",
  meta: [{ name: "description", content: "Настройте игру и добавьте участников перед началом" }],
});
</script>

<template>
  <div class="flex flex-col items-center gap-8 w-full max-w-2xl mx-auto py-12 px-6">
    <div class="text-center space-y-4">
      <h1 class="text-4xl sm:text-5xl font-extrabold bg-gradient-to-r from-rose-500 via-purple-500 to-indigo-500 bg-clip-text text-transparent">
        Добро пожаловать в Мафию
      </h1>
      <p class="text-neutral-400">Настройте игру и добавьте участников перед началом</p>
    </div>

    <section class="w-full bg-neutral-900 border border-neutral-800 rounded-2xl p-6 shadow-xl flex flex-col gap-6">
      <div class="flex justify-between items-center border-b border-neutral-800 pb-4">
        <h2 class="text-xl font-bold text-neutral-200">
          Список игроков <span class="text-rose-500">({{ game.roster.length }})</span>
        </h2>
        <SharedUiButton text="+ Добавить" class="!py-2 !px-4 text-sm" @click="isAddPlayerModalVisible = true" />
      </div>

      <TransitionGroup name="fade" tag="div" class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <IndexPlayerCard
          v-for="name in game.roster"
          :key="name"
          :name="name"
          class="bg-neutral-800/50 p-3 rounded-xl border border-neutral-700"
          @remove-player="handleRemovePlayer"
        />
      </TransitionGroup>

      <div v-if="game.roster.length === 0" class="text-center py-8 text-neutral-500">
        Пока нет ни одного игрока. Добавьте участников чтобы начать игру.
      </div>
    </section>

    <section
      v-if="game.lastCircle.length > 0"
      class="w-full bg-neutral-900 border border-neutral-800 rounded-2xl p-6 shadow-xl flex flex-col gap-5"
    >
      <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-neutral-800 pb-4">
        <div>
          <h2 class="text-xl font-bold text-neutral-200">Прошлый круг</h2>
          <p class="text-sm text-neutral-500">Добавьте игроков из сохранённого круга в список настройки.</p>
        </div>
        <SharedUiButton
          text="Добавить всех"
          class="!py-2 !px-4 text-sm"
          :disabled="restorableLastCircle.length === 0"
          @click="restorePlayers(restorableLastCircle)"
        />
      </div>

      <div v-if="restorableLastCircle.length > 0" class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div
          v-for="name in restorableLastCircle"
          :key="name"
          class="flex items-center justify-between gap-3 rounded-xl border border-neutral-800 bg-neutral-950/60 p-3"
        >
          <span class="font-medium text-neutral-200">{{ name }}</span>
          <SharedUiButton text="+" class="!py-1 !px-3 text-sm" @click="restorePlayers([name])" />
        </div>
      </div>
      <div v-else class="rounded-xl border border-neutral-800 bg-neutral-950/60 p-4 text-center text-sm text-neutral-500">
        Все игроки прошлого круга уже в списке.
      </div>
    </section>

    <section class="w-full bg-neutral-900 border border-neutral-800 rounded-2xl p-6 shadow-xl flex flex-col gap-6">
      <h2 class="text-xl font-bold text-neutral-200 border-b border-neutral-800 pb-4">Настройки сессии</h2>

      <div class="flex flex-col gap-4">
        <h3 class="font-medium text-neutral-400">Роли в игре</h3>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <IndexRoleCard
            v-for="role in toggleableRoles"
            :key="role.id"
            :role="role"
            :disabled="game.isRoleDisabled(role.id)"
            @toggle="game.toggleRole(role.id)"
          />
        </div>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-6 border-t border-neutral-800">
        <SharedUiInput v-model.number="game.config.maxSectarians" label="Максимум сектантов" type="number" min="0" />
        <SharedUiInput v-model.number="game.config.mafiaCount" label="Количество мафий (без Дона)" type="number" min="0" />
        <SharedUiInput v-model.number="game.config.fortuneRounds" label="Колесо Фортуны (дней, 0 — выкл.)" type="number" min="0" />
        <SharedUiInput
          v-model.number="game.config.maniacTargets"
          label="Целей маньяка за ночь (2 — решает Колесо Фортуны)"
          type="number"
          min="1"
          max="2"
        />
      </div>
    </section>

    <div class="w-full max-w-sm mt-4 flex flex-col gap-3">
      <p v-if="game.roster.length < MIN_PLAYERS" class="text-center text-sm text-neutral-500">
        Нужно минимум {{ MIN_PLAYERS }} игроков
      </p>
      <SharedUiButton
        class="w-full text-lg py-4 !bg-gradient-to-r !from-rose-600 !to-purple-600 border-none"
        text="Начать игру (ведущий знакомится с ролями)"
        @click="start('manual')"
      />
      <SharedUiButton
        class="w-full text-lg py-4 !bg-gradient-to-r !from-indigo-600 !to-purple-600 border-none"
        text="Раздать роли случайно"
        @click="start('dealt')"
      />
    </div>

    <IndexAddPlayerModal
      :is-modal-visible="isAddPlayerModalVisible"
      @close-modal="isAddPlayerModalVisible = false"
      @add-player="handleAddPlayer"
    />
  </div>
</template>
