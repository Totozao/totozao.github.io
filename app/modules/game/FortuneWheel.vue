<script setup lang="ts">
/** Purely visual: the result (`chosen`) is decided by the store before the animation starts. */
const { candidates, chosen } = defineProps<{
  candidates: string[];
  chosen: string;
}>();

const emit = defineEmits<{ (e: "done"): void }>();

const shown = ref("");
let timer: ReturnType<typeof setTimeout> | undefined;

onMounted(() => {
  let spins = 0;
  let delay = 50;
  const spin = () => {
    if (spins++ < 25) {
      shown.value = candidates[Math.floor(Math.random() * candidates.length)] ?? "";
      delay += 15;
      timer = setTimeout(spin, delay);
    } else {
      shown.value = chosen;
      timer = setTimeout(() => emit("done"), 1500);
    }
  };
  spin();
});

onBeforeUnmount(() => clearTimeout(timer));
</script>

<template>
  <div
    class="text-center space-y-4 w-full bg-neutral-900 border border-purple-500 rounded-2xl p-8 shadow-[0_0_30px_rgba(168,85,247,0.3)] flex flex-col items-center justify-center min-h-[350px]"
  >
    <h1 class="text-3xl sm:text-4xl font-bold bg-gradient-to-r from-purple-500 to-pink-500 bg-clip-text text-transparent animate-pulse">
      Колесо Фортуны
    </h1>
    <p class="text-neutral-400 font-medium mb-8">Боги решают судьбу...</p>
    <div
      class="relative w-48 h-48 rounded-full border-4 border-purple-500 flex items-center justify-center bg-neutral-800 overflow-hidden"
    >
      <div class="absolute inset-0 bg-gradient-to-tr from-purple-500/20 to-pink-500/20 animate-spin" style="animation-duration: 3s" />
      <span class="text-2xl font-bold text-neutral-100 z-10 text-center px-4 break-words">{{ shown || "..." }}</span>
    </div>
  </div>
</template>
