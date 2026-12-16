<script setup lang="ts">
import { ROLE_IDS, ROLES } from "~/game/roles";

const { startOpen = false } = defineProps<{ startOpen?: boolean }>();

const game = useGameStore();
const isOpen = ref(startOpen);

const groups = computed(() =>
  ROLE_IDS.map((role) => {
    const holders = game.players.filter((p) => (p.role ?? "civilian") === role);
    return {
      role,
      name: ROLES[role].name,
      players: holders,
      allDead: holders.every((p) => !p.alive),
    };
  }).filter((group) => group.players.length > 0),
);
</script>

<template>
  <div class="w-full">
    <button
      class="w-full flex items-center justify-between rounded-2xl border border-indigo-500/30 bg-indigo-500/10 px-5 py-3 text-indigo-200 hover:bg-indigo-500/20 transition-all"
      @click="isOpen = !isOpen"
    >
      <span class="font-semibold">Роли игроков (для ведущего)</span>
      <span class="text-lg">{{ isOpen ? "▲" : "▼" }}</span>
    </button>
    <Transition name="role-card">
      <div v-if="isOpen" class="mt-2 w-full rounded-2xl border border-neutral-800 bg-neutral-900 p-4 flex flex-col gap-3">
        <p v-if="game.players.some((p) => p.role === null)" class="text-sm text-neutral-500">
          Неопознанные игроки показаны как мирные.
        </p>
        <div
          v-for="group in groups"
          :key="group.role"
          class="flex items-center justify-between gap-3 rounded-xl border px-4 py-2"
          :class="group.allDead ? 'border-neutral-700 bg-neutral-800/30 opacity-50' : 'border-neutral-800 bg-neutral-800/50'"
        >
          <span class="font-semibold min-w-[90px]" :class="group.allDead ? 'text-neutral-500 line-through' : 'text-neutral-300'">
            {{ group.name }}
          </span>
          <span class="text-neutral-400 text-sm text-right">
            <template v-for="(player, i) in group.players" :key="player.name">
              <span :class="player.alive ? '' : 'line-through text-neutral-600'">{{ player.name }}</span>
              <span v-if="i < group.players.length - 1">, </span>
            </template>
          </span>
        </div>
      </div>
    </Transition>
  </div>
</template>
