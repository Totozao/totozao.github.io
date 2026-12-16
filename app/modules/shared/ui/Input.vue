<script setup lang="ts">
// Extra attributes (min, placeholder, ...) belong on the <input>, not the wrapper.
defineOptions({ inheritAttrs: false });

const { label, type = "text" } = defineProps<{
  label: string;
  type?: string;
}>();

const model = defineModel<string | number>();

const emit = defineEmits<{
  (e: "enterPressed"): void;
}>();
</script>

<template>
  <label class="flex flex-col gap-2 w-full">
    <span class="text-sm font-medium text-neutral-400 ml-1">{{ label }}</span>
    <input
      v-model="model"
      v-bind="$attrs"
      :type="type"
      class="w-full outline-none bg-neutral-900 border border-neutral-800 text-neutral-100 rounded-xl px-4 py-3 focus:border-rose-500 focus:ring-1 focus:ring-rose-500/50 transition-all placeholder-neutral-600 shadow-inner hover:border-neutral-700"
      @keydown.enter="emit('enterPressed')"
    >
  </label>
</template>
