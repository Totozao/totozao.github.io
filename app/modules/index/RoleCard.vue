<script setup lang="ts">
import type { RoleDef } from "~/game/roles";

const { role, disabled } = defineProps<{
  role: RoleDef;
  disabled: boolean;
}>();

const emit = defineEmits<{
  (e: "toggle"): void;
}>();
</script>

<template>
  <div
    class="flex w-full items-center justify-between gap-3 max-sm:flex-col max-sm:border-b max-sm:border-neutral-800 max-sm:pb-[10px]"
    :title="role.description"
  >
    <span class="font-medium" :class="disabled ? 'text-neutral-500 line-through' : ''">{{ role.name }}</span>
    <SharedUiButton :text="disabled ? 'Включить' : 'Выключить'" @click="emit('toggle')" />
  </div>
</template>
