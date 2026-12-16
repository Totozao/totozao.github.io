<script setup lang="ts">
const { name } = defineProps<{
  name: string;
}>();

const emit = defineEmits<{
  (e: "removePlayer", name: string): void;
}>();
</script>

<template>
  <div class="w-full flex justify-between items-center">
    <h3 class="font-medium">{{ name }}</h3>
    <button class="cursor-pointer" :aria-label="`Удалить ${name}`" @click="emit('removePlayer', name)">
      <SharedUiIcon icon="cross" />
    </button>
  </div>
</template>
