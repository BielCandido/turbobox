<script setup lang="ts">
// Janela que sobe de baixo no celular e aparece centralizada no computador.
defineProps<{ titulo: string }>()
const aberta = defineModel<boolean>({ required: true })
</script>

<template>
  <Transition name="janela">
    <div
      v-if="aberta"
      class="fixed inset-0 z-40 flex items-end justify-center bg-black/60 sm:items-center sm:p-4"
      @click.self="aberta = false"
    >
      <div class="max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-cartao p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:rounded-3xl">
        <div class="mb-4 flex items-center justify-between">
          <h2 class="text-lg font-bold">{{ titulo }}</h2>
          <button class="rounded-full p-2 text-suave hover:bg-painel" aria-label="Fechar" @click="aberta = false">✕</button>
        </div>
        <slot />
      </div>
    </div>
  </Transition>
</template>

<style scoped>
.janela-enter-active,
.janela-leave-active {
  transition: opacity 0.2s ease;
}
.janela-enter-from,
.janela-leave-to {
  opacity: 0;
}
</style>
