<script setup lang="ts">
const { isModalVisible } = defineProps<{
  isModalVisible: boolean;
}>();

const emit = defineEmits<{
  (e: "closeModal"): void;
  (e: "addPlayer", playerName: string): void;
}>();

const playerName = ref("");

// Start with an empty field every time the modal opens.
watch(
  () => isModalVisible,
  (visible) => {
    if (visible) playerName.value = "";
  },
);

const submit = () => {
  if (playerName.value.trim()) emit("addPlayer", playerName.value);
};
</script>

<template>
  <SharedUiModal :is-modal-visible="isModalVisible">
    <div class="relative z-10 flex flex-col gap-[12px] select-none">
      <button
        class="absolute flex items-center justify-center -top-2 -right-2 cursor-pointer"
        aria-label="Закрыть"
        @click="emit('closeModal')"
      >
        <SharedUiIcon icon="cross" />
      </button>
      <SharedUiInput v-model="playerName" label="Имя" @enter-pressed="submit" />
      <SharedUiButton :disabled="!playerName.trim()" text="Добавить" @click="submit" />
    </div>
  </SharedUiModal>
</template>
